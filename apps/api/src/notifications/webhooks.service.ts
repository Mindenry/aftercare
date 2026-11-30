import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { notificationDeliveries, webhookEndpoints, type Database } from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { DeliveryService } from './delivery.service';
import { assertWebhookUrl } from './webhook-url';
import type { DeliveryQueryDto, UpdateWebhookDto, WebhookDto } from './dto/webhook.dto';

const bool = (value: string | undefined): boolean | undefined =>
  value === undefined ? undefined : value === 'true' || value === '1';

@Injectable()
export class WebhooksService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly config: ConfigService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly delivery: DeliveryService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  private async assertUrl(url: string): Promise<void> {
    await assertWebhookUrl(url, {
      production: this.config.get<string>('NODE_ENV') === 'production',
      allowLoopback: this.config.get<string>('NODE_ENV') !== 'production',
    });
  }

  async list(user: SessionUser) {
    const organizationId = this.org(user);
    const rows = await this.db.select().from(webhookEndpoints)
      .where(eq(webhookEndpoints.organizationId, organizationId)).orderBy(desc(webhookEndpoints.createdAt));
    return pageOf(rows.map(({ secret, ...rest }) => ({ ...rest, secret: undefined })), rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async create(user: SessionUser, dto: WebhookDto) {
    const organizationId = this.org(user);
    await this.assertUrl(dto.url);
    const id = newId();
    const secret = this.delivery.newSecret();
    await this.db.insert(webhookEndpoints).values({
      id, organizationId, url: dto.url, secret, events: dto.events,
      isActive: bool(dto.isActive) ?? true,
    });
    await this.audit.record({
      action: 'webhook.created', organizationId, entityType: 'webhook_endpoint', entityId: id,
      after: { url: dto.url, events: dto.events, isActive: bool(dto.isActive) ?? true },
    });
    markAudited();
    const row = await this.get(user, id);
    return { ...row, secret };
  }

  async get(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(webhookEndpoints)
      .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Webhook not found');
    const { secret, ...rest } = row;
    void secret;
    return rest;
  }

  async update(user: SessionUser, id: string, dto: UpdateWebhookDto) {
    const before = await this.get(user, id);
    if (dto.url) await this.assertUrl(dto.url);
    await this.db.update(webhookEndpoints).set({
      ...(dto.url !== undefined ? { url: dto.url } : {}),
      ...(dto.events !== undefined ? { events: dto.events } : {}),
      ...(dto.isActive !== undefined ? { isActive: bool(dto.isActive) ?? true } : {}),
    }).where(eq(webhookEndpoints.id, id));
    await this.audit.record({ action: 'webhook.updated', organizationId: before.organizationId, entityType: 'webhook_endpoint', entityId: id, before, after: dto });
    markAudited();
    return this.get(user, id);
  }

  async remove(user: SessionUser, id: string): Promise<void> {
    const before = await this.get(user, id);
    await this.db.delete(webhookEndpoints).where(eq(webhookEndpoints.id, id));
    await this.audit.record({ action: 'webhook.deleted', organizationId: before.organizationId, entityType: 'webhook_endpoint', entityId: id, before });
    markAudited();
  }

  async rotate(user: SessionUser, id: string) {
    const before = await this.get(user, id);
    const secret = this.delivery.newSecret();
    await this.db.update(webhookEndpoints).set({ secret }).where(eq(webhookEndpoints.id, id));
    await this.audit.record({ action: 'webhook.secret_rotated', organizationId: before.organizationId, entityType: 'webhook_endpoint', entityId: id });
    markAudited();
    return { ...before, secret };
  }

  /** Sends a signed test event to this endpoint only, regardless of subscriptions. */
  async test(user: SessionUser, id: string) {
    const organizationId = this.org(user);
    const [endpoint] = await this.db.select().from(webhookEndpoints)
      .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.organizationId, organizationId))).limit(1);
    if (!endpoint) throw new ApiException('NOT_FOUND', 404, 'Webhook not found');
    await assertWebhookUrl(endpoint.url, {
      production: this.config.get<string>('NODE_ENV') === 'production',
      allowLoopback: this.config.get<string>('NODE_ENV') !== 'production',
    });
    const body = JSON.stringify({ event: 'webhook.test', data: { endpointId: id }, at: new Date().toISOString() });
    const timestamp = String(Date.now());
    const signature = createHmac('sha256', endpoint.secret).update(`${timestamp}.${body}`).digest('hex');
    const response = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-aftercare-event': 'webhook.test',
        'x-aftercare-timestamp': timestamp,
        'x-aftercare-signature': `sha256=${signature}`,
      },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    await this.audit.record({
      action: 'webhook.tested', organizationId, entityType: 'webhook_endpoint', entityId: id,
      after: { status: response.status },
    });
    markAudited();
    return { delivered: response.ok, status: response.status };
  }

  async deliveries(user: SessionUser, query: DeliveryQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const conditions = [eq(notificationDeliveries.organizationId, organizationId)];
    if (query.status) conditions.push(eq(notificationDeliveries.status, query.status));
    if (query.channel) conditions.push(eq(notificationDeliveries.channel, query.channel));
    if (query.from) conditions.push(gte(notificationDeliveries.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(notificationDeliveries.createdAt, new Date(query.to)));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(notificationDeliveries).where(where).orderBy(desc(notificationDeliveries.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(notificationDeliveries).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }
}
