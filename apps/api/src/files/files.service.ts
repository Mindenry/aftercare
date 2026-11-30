import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SessionUser } from '@aftercare/shared';
import { and, eq } from 'drizzle-orm';
import {
  caseAttachments,
  files,
  knowledgeDocuments,
  productDocuments,
  productModels,
  serviceCases,
  serviceReports,
  technicians,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB, REDIS } from '../common/platform/tokens';
import type { RedisClient } from '../common/platform/platform.module';
import { StorageService } from '../common/platform/storage.service';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { isCustomerSession } from '../common/subject-scope';
import type { PresignFileDto } from './dto/file.dto';

const PURPOSES = new Set([
  'case-attachment',
  'product-document',
  'report-signature',
  'report-pdf',
  'knowledge-document',
  'certification',
  'organization-logo',
  'import',
]);

/**
 * F-06: SVG (and any other active content) is never accepted for upload, and
 * unknown types are served as an attachment with an octet-stream type.
 */
const ALLOWED_MIME = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument',
  'application/vnd.ms-excel',
  'application/zip',
];

const SAFE_DOWNLOAD_TYPES = new Set(ALLOWED_MIME.filter((mime) => !mime.endsWith('/')));

interface UploadIntent {
  fileId: string;
  key: string;
  organizationId: string;
  userId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: string;
  entityType?: string;
  entityId?: string;
}

@Injectable()
export class FilesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: RedisClient,
    private readonly storage: StorageService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  private async client(): Promise<RedisClient> {
    if (this.redis.status === 'wait' || this.redis.status === 'end') await this.redis.connect();
    return this.redis;
  }

  private async assertEntityAccess(
    user: SessionUser,
    organizationId: string,
    entityType?: string,
    entityId?: string,
  ): Promise<void> {
    const customer = isCustomerSession(user);
    if (!entityType && !entityId) {
      if (customer) {
        throw new ApiException('VALIDATION_FAILED', 400, 'entityType and entityId are required', {
          field: 'entityType',
        });
      }
      return;
    }
    if (!entityType || !entityId) {
      throw new ApiException('VALIDATION_FAILED', 400, 'entityType and entityId must be supplied together');
    }

    switch (entityType) {
      case 'case': {
        const conditions = [eq(serviceCases.id, entityId), eq(serviceCases.organizationId, organizationId)];
        if (customer) conditions.push(eq(serviceCases.customerUserId, user.id));
        const [row] = await this.db.select({ id: serviceCases.id }).from(serviceCases)
          .where(and(...conditions)).limit(1);
        if (!row) throw new ApiException('NOT_FOUND', 404, 'Case not found');
        return;
      }
      case 'work_order': {
        const conditions = [eq(workOrders.id, entityId), eq(workOrders.organizationId, organizationId)];
        if (customer) {
          const [row] = await this.db.select({ id: workOrders.id })
            .from(workOrders)
            .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
            .where(and(...conditions, eq(serviceCases.customerUserId, user.id))).limit(1);
          if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
          return;
        }
        // A technician may only attach files to a work order assigned to them.
        const technicianOnly = user.roles.includes('TECHNICIAN')
          && !user.permissions.includes('case:write');
        if (technicianOnly && !user.isPlatformAdmin) {
          const [technician] = await this.db.select({ id: technicians.id }).from(technicians)
            .where(eq(technicians.userId, user.id)).limit(1);
          if (!technician) throw new ApiException('FORBIDDEN', 403, 'No technician profile');
          const [row] = await this.db.select({ id: workOrders.id }).from(workOrders)
            .where(and(...conditions, eq(workOrders.technicianId, technician.id))).limit(1);
          if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
          return;
        }
        const [row] = await this.db.select({ id: workOrders.id }).from(workOrders)
          .where(and(...conditions)).limit(1);
        if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
        return;
      }
      case 'product_model':
      case 'product-document': {
        if (customer) {
          throw new ApiException('FORBIDDEN', 403, 'Customers cannot upload product documents');
        }
        const [row] = await this.db.select({ id: productModels.id }).from(productModels)
          .where(and(eq(productModels.id, entityId), eq(productModels.organizationId, organizationId))).limit(1);
        if (!row) throw new ApiException('NOT_FOUND', 404, 'Product model not found');
        return;
      }
      case 'knowledge_document': {
        if (customer) throw new ApiException('FORBIDDEN', 403, 'Customers cannot upload knowledge documents');
        const [row] = await this.db.select({ id: knowledgeDocuments.id }).from(knowledgeDocuments)
          .where(and(eq(knowledgeDocuments.id, entityId), eq(knowledgeDocuments.organizationId, organizationId))).limit(1);
        if (!row) throw new ApiException('NOT_FOUND', 404, 'Knowledge document not found');
        return;
      }
      case 'service_report': {
        if (customer) throw new ApiException('FORBIDDEN', 403, 'Customers cannot upload reports');
        const [row] = await this.db.select({ id: serviceReports.id }).from(serviceReports)
          .where(and(eq(serviceReports.id, entityId), eq(serviceReports.organizationId, organizationId))).limit(1);
        if (!row) throw new ApiException('NOT_FOUND', 404, 'Service report not found');
        return;
      }
      default:
        throw new ApiException('VALIDATION_FAILED', 400, 'Unknown entity type', {
          field: 'entityType',
        });
    }
  }

  /**
   * B-04/F-06: a customer may only read a file that is attached to its own
   * case, is its own work-order artefact, or is a PUBLIC product document.
   */
  private async assertFileVisible(user: SessionUser, fileId: string): Promise<void> {
    if (!isCustomerSession(user)) return;
    const ownCase = await this.db.select({ id: caseAttachments.id })
      .from(caseAttachments)
      .innerJoin(serviceCases, eq(caseAttachments.caseId, serviceCases.id))
      .where(and(eq(caseAttachments.fileId, fileId), eq(serviceCases.customerUserId, user.id)))
      .limit(1);
    if (ownCase.length > 0) return;
    const publicDoc = await this.db.select({ id: productDocuments.id })
      .from(productDocuments)
      .where(and(eq(productDocuments.fileId, fileId), eq(productDocuments.visibility, 'PUBLIC')))
      .limit(1);
    if (publicDoc.length > 0) return;
    throw new ApiException('NOT_FOUND', 404, 'File not found');
  }

  async presign(user: SessionUser, dto: PresignFileDto) {
    const organizationId = this.tenancy.organizationId(user);
    if (!PURPOSES.has(dto.purpose)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Unknown file purpose', { field: 'purpose' });
    }
    if (isCustomerSession(user) && dto.purpose !== 'case-attachment') {
      throw new ApiException('FORBIDDEN', 403, 'Customers may only upload case attachments');
    }
    if (!ALLOWED_MIME.some((prefix) => dto.mimeType === prefix || dto.mimeType.startsWith(`${prefix}`))) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Mime type is not allowed', {
        field: 'mimeType',
      });
    }
    if (dto.mimeType.toLowerCase().startsWith('image/svg') || dto.mimeType.toLowerCase() === 'text/html') {
      throw new ApiException('VALIDATION_FAILED', 400, 'Mime type is not allowed', {
        field: 'mimeType',
      });
    }
    await this.assertEntityAccess(user, organizationId, dto.entityType, dto.entityId);
    const maxBytes = (this.config.get<number>('MAX_UPLOAD_MB') ?? 10) * 1024 * 1024;
    if (dto.sizeBytes > maxBytes) {
      throw new ApiException('VALIDATION_FAILED', 400, 'File exceeds the upload limit', {
        field: 'sizeBytes',
        maxBytes,
      });
    }

    const fileId = newId();
    const safeName = dto.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120);
    const key = `${organizationId}/${dto.purpose}/${fileId}-${safeName}`;
    const presigned = await this.storage.presignUpload(key, dto.mimeType, 900);

    const intent: UploadIntent = {
      fileId,
      key,
      organizationId,
      userId: user.id,
      originalName: dto.fileName,
      mimeType: dto.mimeType,
      sizeBytes: dto.sizeBytes,
      purpose: dto.purpose,
      entityType: dto.entityType,
      entityId: dto.entityId,
    };
    const redis = await this.client();
    await redis.set(`upload:${fileId}`, JSON.stringify(intent), 'EX', 3600);

    return {
      fileId,
      uploadUrl: presigned.url,
      method: 'PUT',
      headers: presigned.headers,
      expiresAt: presigned.expiresAt,
    };
  }

  async complete(user: SessionUser, fileId: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [existing] = await this.db
      .select()
      .from(files)
      .where(and(eq(files.id, fileId), eq(files.organizationId, organizationId)))
      .limit(1);
    if (existing) {
      // F-18/D-05: completion is an uploader action, not an entity read. The
      // file may not be attached yet, so visibility must not gate this path.
      if (existing.uploadedBy !== user.id) {
        throw new ApiException('NOT_FOUND', 404, 'File not found');
      }
      return this.present(existing);
    }

    const redis = await this.client();
    const raw = await redis.get(`upload:${fileId}`);
    if (!raw) {
      throw new ApiException('CONFLICT', 409, 'Upload intent is missing or expired');
    }
    const intent = JSON.parse(raw) as UploadIntent;
    if (intent.organizationId !== organizationId) {
      throw new ApiException('NOT_FOUND', 404, 'Upload not found');
    }
    // F-19: the upload intent belongs to the user who presigned it. Knowing the
    // file id is not enough to claim the object.
    if (intent.userId !== user.id) {
      throw new ApiException('NOT_FOUND', 404, 'Upload not found');
    }

    const stat = await this.storage.statObject(intent.key);
    if (!stat) throw new ApiException('CONFLICT', 409, 'Uploaded object was not found');
    if (stat.size > intent.sizeBytes) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Uploaded object exceeds declared size');
    }

    await this.db.insert(files).values({
      id: fileId,
      organizationId,
      storageKey: intent.key,
      bucket: this.storage.bucket,
      originalName: intent.originalName,
      mimeType: intent.mimeType,
      sizeBytes: stat.size,
      uploadedBy: user.id,
    });
    await redis.del(`upload:${fileId}`);

    await this.audit.record({
      action: 'file.uploaded',
      organizationId,
      entityType: 'file',
      entityId: fileId,
      after: { name: intent.originalName, sizeBytes: stat.size, purpose: intent.purpose },
    });
    markAudited();
    const [created] = await this.db.select().from(files).where(eq(files.id, fileId)).limit(1);
    if (!created) throw new ApiException('NOT_FOUND', 404, 'File not found');
    return this.present(created);
  }

  private present(row: typeof files.$inferSelect) {
    return {
      id: row.id,
      originalName: row.originalName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt,
    };
  }

  private async row(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.organizationId, organizationId)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'File not found');
    await this.assertFileVisible(user, id);
    return row;
  }

  async get(user: SessionUser, id: string) {
    const row = await this.row(user, id);
    return this.present(row);
  }

  async downloadUrl(user: SessionUser, id: string) {
    const row = await this.row(user, id);
    const contentType = SAFE_DOWNLOAD_TYPES.has(row.mimeType)
      ? row.mimeType
      : 'application/octet-stream';
    const signed = await this.storage.presignDownload(row.storageKey, 600, {
      contentType,
      fileName: row.originalName,
    });
    return { url: signed.url, expiresAt: signed.expiresAt };
  }

  async remove(user: SessionUser, id: string): Promise<void> {
    const row = await this.row(user, id);
    if (isCustomerSession(user)) {
      throw new ApiException('FORBIDDEN', 403, 'Customers cannot delete files');
    }

    try {
      await this.db.delete(files).where(eq(files.id, id));
    } catch {
      throw new ApiException('CONFLICT', 409, 'File is still referenced');
    }
    await this.storage.deleteObject(row.storageKey).catch(() => undefined);
    await this.audit.record({
      action: 'file.deleted',
      organizationId: row.organizationId,
      entityType: 'file',
      entityId: id,
      before: { originalName: row.originalName },
    });
    markAudited();
  }
}
