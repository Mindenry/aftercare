import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import {
  notificationPreferences,
  notifications,
  type Database,
} from '@aftercare/db';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { ApiException } from '../common/api-error';
import { normalizePagination, pageOf } from '../common/pagination';
import { TenancyService } from '../tenancy/tenancy.service';

export const NOTIFICATION_TYPES = [
  'case.created',
  'case.transitioned',
  'case.commented',
  'case.assigned',
  'work_order.created',
  'work_order.transitioned',
  'work_order.assigned',
  'work_order.completed',
  'warranty.decided',
] as const;

const CHANNELS = ['IN_APP', 'EMAIL', 'WEBHOOK'] as const;
const PROTECTED_TYPES = new Set(['security.password_changed', 'security.session_revoked', 'security.role_changed']);

type Executor = Pick<Database, 'insert'>;

export interface NotifyInput {
  organizationId: string;
  userIds: string[];
  type: string;
  title: string;
  body?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
  ) {}

  async list(
    user: SessionUser,
    query: { unread?: string; type?: string; from?: string; to?: string; page?: number; pageSize?: number },
  ) {
    const organizationId = this.tenancy.organizationId(user);
    const pagination = normalizePagination(query, 'createdAt');
    const conditions = [
      eq(notifications.organizationId, organizationId),
      eq(notifications.userId, user.id),
    ];
    if (query.unread === 'true') conditions.push(isNull(notifications.readAt));
    if (query.unread === 'false') conditions.push(sql`${notifications.readAt} IS NOT NULL`);
    if (query.type) conditions.push(eq(notifications.type, query.type));
    if (query.from) conditions.push(gte(notifications.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(notifications.createdAt, new Date(query.to)));

    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(notifications).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), pagination);
  }

  async markRead(user: SessionUser, id: string, read: boolean) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.id, id),
          eq(notifications.organizationId, organizationId),
          eq(notifications.userId, user.id),
        ),
      )
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Notification not found');

    await this.db
      .update(notifications)
      .set({ readAt: read ? new Date() : null })
      .where(eq(notifications.id, id));

    const [updated] = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);
    return updated;
  }

  async readAll(user: SessionUser, before?: string) {
    const organizationId = this.tenancy.organizationId(user);
    const conditions = [
      eq(notifications.organizationId, organizationId),
      eq(notifications.userId, user.id),
      isNull(notifications.readAt),
    ];
    if (before) conditions.push(lte(notifications.createdAt, new Date(before)));
    const result = await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(...conditions));
    return { updated: result[0]?.affectedRows ?? 0 };
  }

  async preferences(user: SessionUser) {
    const organizationId = this.tenancy.organizationId(user);
    return this.db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.organizationId, organizationId),
          eq(notificationPreferences.userId, user.id),
        ),
      );
  }

  async updatePreferences(
    user: SessionUser,
    input: Array<{ channel: string; type: string; enabled: boolean }>,
  ) {
    const organizationId = this.tenancy.organizationId(user);
    for (const preference of input) {
      if (!(CHANNELS as readonly string[]).includes(preference.channel)) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Unknown notification channel', {
          field: 'channel',
        });
      }
      if (PROTECTED_TYPES.has(preference.type) && !preference.enabled) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Security notifications cannot be disabled');
      }
    }

    for (const preference of input) {
      const [existing] = await this.db
        .select({ id: notificationPreferences.id })
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.userId, user.id),
            eq(notificationPreferences.channel, preference.channel),
            eq(notificationPreferences.type, preference.type),
          ),
        )
        .limit(1);
      if (existing) {
        await this.db
          .update(notificationPreferences)
          .set({ enabled: preference.enabled })
          .where(eq(notificationPreferences.id, existing.id));
      } else {
        await this.db.insert(notificationPreferences).values({
          id: newId(),
          organizationId,
          userId: user.id,
          channel: preference.channel,
          type: preference.type,
          enabled: preference.enabled,
        });
      }
    }
    return this.preferences(user);
  }

  /** Writes in-app notifications inside the caller's transaction. */
  async notify(executor: Executor, input: NotifyInput): Promise<void> {
    const targets = [...new Set(input.userIds)].filter(Boolean);
    if (targets.length === 0) return;
    await executor.insert(notifications).values(
      targets.map((userId) => ({
        id: newId(),
        organizationId: input.organizationId,
        userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
      })),
    );
  }
}
