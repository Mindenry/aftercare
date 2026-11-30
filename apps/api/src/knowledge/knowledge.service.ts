import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  caseAttachments,
  documentVersions,
  files,
  knowledgeArticles,
  knowledgeCategories,
  knowledgeDocuments,
  organizations,
  serviceCases,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { isCustomerSession } from '../common/subject-scope';
import type {
  ArticleQueryDto,
  DocumentVersionDto,
  KnowledgeArticleDto,
  KnowledgeCategoryDto,
  KnowledgeDocumentDto,
  KnowledgeListQueryDto,
  PublicKnowledgeQueryDto,
  UpdateKnowledgeArticleDto,
  UpdateKnowledgeCategoryDto,
} from './dto/knowledge.dto';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110) || `article-${Date.now()}`;
}

@Injectable()
export class KnowledgeService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  // ---- categories ----
  async listCategories(user: SessionUser, parentId?: string) {
    const organizationId = this.org(user);
    const conditions = [eq(knowledgeCategories.organizationId, organizationId)];
    if (parentId) conditions.push(eq(knowledgeCategories.parentId, parentId));
    const rows = await this.db.select().from(knowledgeCategories)
      .where(and(...conditions)).orderBy(asc(knowledgeCategories.name));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'name'));
  }

  async createCategory(user: SessionUser, dto: KnowledgeCategoryDto) {
    const organizationId = this.org(user);
    if (dto.parentId) await this.requireCategory(organizationId, dto.parentId);
    const id = newId();
    try {
      await this.db.insert(knowledgeCategories).values({
        id, organizationId, parentId: dto.parentId ?? null,
        name: dto.name, slug: dto.slug ?? slugify(dto.name), description: dto.description ?? null,
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Category slug already exists', { field: 'slug' });
      }
      throw error;
    }
    await this.audit.record({ action: 'knowledge_category.created', organizationId, entityType: 'knowledge_category', entityId: id, after: dto });
    markAudited();
    return this.getCategory(user, id);
  }

  async getCategory(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(knowledgeCategories)
      .where(and(eq(knowledgeCategories.id, id), eq(knowledgeCategories.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Category not found');
    return row;
  }

  async updateCategory(user: SessionUser, id: string, dto: UpdateKnowledgeCategoryDto) {
    const before = await this.getCategory(user, id);
    if (dto.parentId) {
      if (dto.parentId === id) throw new ApiException('VALIDATION_FAILED', 400, 'Category cannot be its own parent', { field: 'parentId' });
      await this.requireCategory(before.organizationId, dto.parentId);
      let cursor: string | null = dto.parentId;
      for (let depth = 0; depth < 100 && cursor; depth += 1) {
        if (cursor === id) throw new ApiException('VALIDATION_FAILED', 400, 'Category cycle detected', { field: 'parentId' });
        const [parent] = await this.db.select({ parentId: knowledgeCategories.parentId })
          .from(knowledgeCategories).where(eq(knowledgeCategories.id, cursor)).limit(1);
        cursor = parent?.parentId ?? null;
      }
    }
    try {
      await this.db.update(knowledgeCategories).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      }).where(eq(knowledgeCategories.id, id));
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Category slug already exists', { field: 'slug' });
      }
      throw error;
    }
    await this.audit.record({ action: 'knowledge_category.updated', organizationId: before.organizationId, entityType: 'knowledge_category', entityId: id, before, after: dto });
    markAudited();
    return this.getCategory(user, id);
  }

  async removeCategory(user: SessionUser, id: string): Promise<void> {
    const before = await this.getCategory(user, id);
    const [children] = await this.db.select({ count: sql<number>`count(*)` }).from(knowledgeCategories)
      .where(eq(knowledgeCategories.parentId, id));
    const [articles] = await this.db.select({ count: sql<number>`count(*)` }).from(knowledgeArticles)
      .where(eq(knowledgeArticles.categoryId, id));
    if (Number(children?.count ?? 0) > 0 || Number(articles?.count ?? 0) > 0) {
      throw new ApiException('CONFLICT', 409, 'Category has children or articles');
    }
    await this.db.delete(knowledgeCategories).where(eq(knowledgeCategories.id, id));
    await this.audit.record({ action: 'knowledge_category.deleted', organizationId: before.organizationId, entityType: 'knowledge_category', entityId: id, before });
    markAudited();
  }

  private async requireCategory(organizationId: string, id: string) {
    const [row] = await this.db.select({ id: knowledgeCategories.id }).from(knowledgeCategories)
      .where(and(eq(knowledgeCategories.id, id), eq(knowledgeCategories.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Category not found');
    return row;
  }

  // ---- articles ----
  async listArticles(user: SessionUser, query: ArticleQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'updatedAt');
    const conditions = [eq(knowledgeArticles.organizationId, organizationId)];
    // B-02: customers only ever see published public knowledge.
    if (isCustomerSession(user)) {
      conditions.push(eq(knowledgeArticles.status, 'PUBLISHED'));
      conditions.push(eq(knowledgeArticles.visibility, 'PUBLIC'));
    }
    if (query.status && !isCustomerSession(user)) conditions.push(eq(knowledgeArticles.status, query.status));
    if (query.visibility && !isCustomerSession(user)) conditions.push(eq(knowledgeArticles.visibility, query.visibility));
    if (query.categoryId) conditions.push(eq(knowledgeArticles.categoryId, query.categoryId));
    if (query.productModelId) conditions.push(eq(knowledgeArticles.productModelId, query.productModelId));
    if (query.search) {
      conditions.push(or(
        sql`${knowledgeArticles.title} LIKE ${`%${query.search}%`}`,
        sql`${knowledgeArticles.summary} LIKE ${`%${query.search}%`}`,
      )!);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: knowledgeArticles.id,
        categoryId: knowledgeArticles.categoryId,
        productModelId: knowledgeArticles.productModelId,
        title: knowledgeArticles.title,
        slug: knowledgeArticles.slug,
        summary: knowledgeArticles.summary,
        status: knowledgeArticles.status,
        visibility: knowledgeArticles.visibility,
        version: knowledgeArticles.version,
        publishedAt: knowledgeArticles.publishedAt,
        createdAt: knowledgeArticles.createdAt,
        updatedAt: knowledgeArticles.updatedAt,
      }).from(knowledgeArticles).where(where)
        .orderBy(p.order === 'asc' ? asc(knowledgeArticles.updatedAt) : desc(knowledgeArticles.updatedAt))
        .limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(knowledgeArticles).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createArticle(user: SessionUser, dto: KnowledgeArticleDto) {
    const organizationId = this.org(user);
    if (dto.categoryId) await this.requireCategory(organizationId, dto.categoryId);
    const id = newId();
    try {
      await this.db.insert(knowledgeArticles).values({
        id,
        organizationId,
        categoryId: dto.categoryId ?? null,
        productModelId: dto.productModelId ?? null,
        title: dto.title,
        slug: dto.slug ?? slugify(dto.title),
        summary: dto.summary ?? null,
        bodyMarkdown: dto.bodyMarkdown,
        visibility: dto.visibility,
        status: 'DRAFT',
        authorId: user.id,
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Article slug already exists', { field: 'slug' });
      }
      throw error;
    }
    await this.audit.record({ action: 'knowledge_article.created', organizationId, entityType: 'knowledge_article', entityId: id, after: dto });
    markAudited();
    return this.getArticle(user, id);
  }

  async getArticle(user: SessionUser, id: string) {
    const conditions = [eq(knowledgeArticles.id, id), eq(knowledgeArticles.organizationId, this.org(user))];
    if (isCustomerSession(user)) {
      conditions.push(eq(knowledgeArticles.status, 'PUBLISHED'));
      conditions.push(eq(knowledgeArticles.visibility, 'PUBLIC'));
    }
    const [row] = await this.db.select().from(knowledgeArticles)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Article not found');
    return row;
  }

  async updateArticle(user: SessionUser, id: string, dto: UpdateKnowledgeArticleDto) {
    const before = await this.getArticle(user, id);
    if (before.status === 'ARCHIVED') throw new ApiException('CONFLICT', 409, 'Archived article cannot be edited');
    if (dto.categoryId) await this.requireCategory(before.organizationId, dto.categoryId);
    try {
      await this.db.update(knowledgeArticles).set({
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.productModelId !== undefined ? { productModelId: dto.productModelId } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
        ...(dto.bodyMarkdown !== undefined ? { bodyMarkdown: dto.bodyMarkdown } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        version: before.version + 1,
        updatedAt: new Date(),
      }).where(eq(knowledgeArticles.id, id));
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Article slug already exists', { field: 'slug' });
      }
      throw error;
    }
    await this.audit.record({ action: 'knowledge_article.updated', organizationId: before.organizationId, entityType: 'knowledge_article', entityId: id, before, after: dto });
    markAudited();
    return this.getArticle(user, id);
  }

  async removeArticle(user: SessionUser, id: string): Promise<void> {
    const before = await this.getArticle(user, id);
    if (before.status === 'PUBLISHED') throw new ApiException('CONFLICT', 409, 'Published article must be archived first');
    await this.db.delete(knowledgeArticles).where(eq(knowledgeArticles.id, id));
    await this.audit.record({ action: 'knowledge_article.deleted', organizationId: before.organizationId, entityType: 'knowledge_article', entityId: id, before });
    markAudited();
  }

  async publishArticle(user: SessionUser, id: string) {
    const before = await this.getArticle(user, id);
    if (before.status === 'PUBLISHED') return before;
    if (!before.bodyMarkdown.trim()) throw new ApiException('CONFLICT', 409, 'Article body is empty');
    const publishedAt = before.publishedAt ?? new Date();
    await this.db.update(knowledgeArticles).set({ status: 'PUBLISHED', publishedAt, updatedAt: new Date() })
      .where(eq(knowledgeArticles.id, id));
    await this.audit.record({ action: 'knowledge_article.published', organizationId: before.organizationId, entityType: 'knowledge_article', entityId: id });
    markAudited();
    return this.getArticle(user, id);
  }

  async archiveArticle(user: SessionUser, id: string, reason?: string) {
    const before = await this.getArticle(user, id);
    if (before.status === 'DRAFT') throw new ApiException('CONFLICT', 409, 'Draft article cannot be archived');
    if (before.status === 'ARCHIVED') return before;
    await this.db.update(knowledgeArticles).set({ status: 'ARCHIVED', updatedAt: new Date() })
      .where(eq(knowledgeArticles.id, id));
    await this.audit.record({ action: 'knowledge_article.archived', organizationId: before.organizationId, entityType: 'knowledge_article', entityId: id, after: { reason: reason ?? null } });
    markAudited();
    return this.getArticle(user, id);
  }

  // ---- documents ----
  async listDocuments(user: SessionUser, articleId: string) {
    await this.getArticle(user, articleId);
    const rows = await this.db.select().from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.articleId, articleId)).orderBy(asc(knowledgeDocuments.createdAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async createDocument(user: SessionUser, articleId: string, dto: KnowledgeDocumentDto) {
    const article = await this.getArticle(user, articleId);
    await this.requireFile(article.organizationId, dto.fileId);
    const id = newId();
    await this.db.insert(knowledgeDocuments).values({
      id, organizationId: article.organizationId, articleId, fileId: dto.fileId,
      title: dto.title, kind: dto.kind ?? 'ATTACHMENT',
    });
    await this.audit.record({ action: 'knowledge_document.created', organizationId: article.organizationId, entityType: 'knowledge_document', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(knowledgeDocuments).where(eq(knowledgeDocuments.id, id)).limit(1);
    return row;
  }

  async removeDocument(user: SessionUser, documentId: string): Promise<void> {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(knowledgeDocuments)
      .where(and(eq(knowledgeDocuments.id, documentId), eq(knowledgeDocuments.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Document not found');
    await this.db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, documentId));
    await this.audit.record({ action: 'knowledge_document.deleted', organizationId, entityType: 'knowledge_document', entityId: documentId, before: row });
    markAudited();
  }

  async listVersions(user: SessionUser, documentId: string) {
    const organizationId = this.org(user);
    const [doc] = await this.db.select({ id: knowledgeDocuments.id }).from(knowledgeDocuments)
      .where(and(eq(knowledgeDocuments.id, documentId), eq(knowledgeDocuments.organizationId, organizationId))).limit(1);
    if (!doc) throw new ApiException('NOT_FOUND', 404, 'Document not found');
    const rows = await this.db.select().from(documentVersions)
      .where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.version));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'version'));
  }

  async createVersion(user: SessionUser, documentId: string, dto: DocumentVersionDto) {
    const organizationId = this.org(user);
    const [doc] = await this.db.select().from(knowledgeDocuments)
      .where(and(eq(knowledgeDocuments.id, documentId), eq(knowledgeDocuments.organizationId, organizationId))).limit(1);
    if (!doc) throw new ApiException('NOT_FOUND', 404, 'Document not found');
    await this.requireFile(organizationId, dto.fileId);
    const [latest] = await this.db.select({ version: documentVersions.version }).from(documentVersions)
      .where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.version)).limit(1);
    const id = newId();
    await this.db.insert(documentVersions).values({
      id, organizationId, documentId, version: (latest?.version ?? 0) + 1,
      fileId: dto.fileId, changelog: dto.changelog, createdBy: user.id,
    });
    await this.audit.record({ action: 'knowledge_document.version_created', organizationId, entityType: 'document_version', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(documentVersions).where(eq(documentVersions.id, id)).limit(1);
    return row;
  }

  /** Links an article to a case by attaching its first document to the case. */
  async linkCase(user: SessionUser, articleId: string, caseId: string) {
    const article = await this.getArticle(user, articleId);
    const [serviceCase] = await this.db.select({ id: serviceCases.id }).from(serviceCases)
      .where(and(eq(serviceCases.id, caseId), eq(serviceCases.organizationId, article.organizationId))).limit(1);
    if (!serviceCase) throw new ApiException('NOT_FOUND', 404, 'Case not found');
    const [document] = await this.db.select().from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.articleId, articleId)).orderBy(asc(knowledgeDocuments.createdAt)).limit(1);
    if (!document) throw new ApiException('VALIDATION_FAILED', 400, 'Article has no document to attach', { field: 'articleId' });
    const [existing] = await this.db.select({ id: caseAttachments.id }).from(caseAttachments)
      .where(and(eq(caseAttachments.caseId, caseId), eq(caseAttachments.fileId, document.fileId))).limit(1);
    if (existing) return existing;
    const id = newId();
    await this.db.insert(caseAttachments).values({
      id, organizationId: article.organizationId, caseId, fileId: document.fileId,
    });
    await this.audit.record({
      action: 'knowledge_article.linked_to_case', organizationId: article.organizationId,
      entityType: 'knowledge_article', entityId: articleId, after: { caseId, fileId: document.fileId },
    });
    markAudited();
    return { id, caseId, fileId: document.fileId };
  }

  private async requireFile(organizationId: string, fileId: string) {
    const [row] = await this.db.select({ id: files.id }).from(files)
      .where(and(eq(files.id, fileId), eq(files.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('VALIDATION_FAILED', 400, 'File is not complete', { field: 'fileId' });
    return row;
  }

  // ---- public ----
  async publicList(query: PublicKnowledgeQueryDto) {
    const organizationId = await this.organizationBySlug(query.organization);
    const p = normalizePagination(query, 'publishedAt');
    const conditions = [
      eq(knowledgeArticles.organizationId, organizationId),
      eq(knowledgeArticles.status, 'PUBLISHED'),
      eq(knowledgeArticles.visibility, 'PUBLIC'),
    ];
    if (query.categoryId) conditions.push(eq(knowledgeArticles.categoryId, query.categoryId));
    if (query.productModelId) conditions.push(eq(knowledgeArticles.productModelId, query.productModelId));
    if (query.q) {
      conditions.push(or(
        sql`${knowledgeArticles.title} LIKE ${`%${query.q}%`}`,
        sql`${knowledgeArticles.summary} LIKE ${`%${query.q}%`}`,
        sql`${knowledgeArticles.bodyMarkdown} LIKE ${`%${query.q}%`}`,
      )!);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: knowledgeArticles.id, title: knowledgeArticles.title, slug: knowledgeArticles.slug,
        summary: knowledgeArticles.summary, publishedAt: knowledgeArticles.publishedAt,
      }).from(knowledgeArticles).where(where).orderBy(desc(knowledgeArticles.publishedAt))
        .limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(knowledgeArticles).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async publicArticle(organization: string, slug: string) {
    const organizationId = await this.organizationBySlug(organization);
    const [row] = await this.db.select().from(knowledgeArticles)
      .where(and(
        eq(knowledgeArticles.organizationId, organizationId),
        eq(knowledgeArticles.slug, slug),
        eq(knowledgeArticles.status, 'PUBLISHED'),
        eq(knowledgeArticles.visibility, 'PUBLIC'),
      )).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Article not found');
    return row;
  }

  private async organizationBySlug(slug: string): Promise<string> {
    const [row] = await this.db.select({ id: organizations.id }).from(organizations)
      .where(and(eq(organizations.slug, slug), eq(organizations.status, 'ACTIVE'))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Organization not found');
    return row.id;
  }

  /** Used by the report export to keep article counts available without a second query. */
  async articleCount(organizationId: string): Promise<number> {
    const [row] = await this.db.select({ count: sql<number>`count(*)` }).from(knowledgeArticles)
      .where(and(eq(knowledgeArticles.organizationId, organizationId), inArray(knowledgeArticles.status, ['DRAFT', 'PUBLISHED'])));
    return Number(row?.count ?? 0);
  }
}
