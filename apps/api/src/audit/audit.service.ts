import { Inject, Injectable } from '@nestjs/common';
import { auditLogs, type Database } from '@aftercare/db';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { getContext } from '../common/async-context';

export interface AuditInput {
  action: string;
  organizationId?: string | null;
  actorUserId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  requestId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

type Executor = Pick<Database, 'insert'>;

const REDACTED_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'tokenHash',
  'csrfToken',
  'secret',
  'authorization',
  'cookie',
]);

/**
 * Append-only audit writer. `before`/`after` are shallow-redacted; nothing in
 * this service ever updates or deletes a row.
 */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Database) {}

  redact(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((entry) => this.redact(entry));
    if (!value || typeof value !== 'object') return value;
    const source = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(source)) {
      output[key] = REDACTED_KEYS.has(key) ? '[redacted]' : this.redact(entry);
    }
    return output;
  }

  async record(input: AuditInput, executor: Executor = this.db): Promise<void> {
    const ctx = getContext();
    await executor.insert(auditLogs).values({
      id: newId(),
      organizationId: input.organizationId ?? ctx?.organizationId ?? null,
      actorUserId: input.actorUserId ?? ctx?.userId ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      before: input.before === undefined ? null : this.redact(input.before),
      after: input.after === undefined ? null : this.redact(input.after),
      requestId: input.requestId ?? ctx?.requestId ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    });
  }
}
