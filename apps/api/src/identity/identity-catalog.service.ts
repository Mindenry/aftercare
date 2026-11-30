import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  invitations,
  permissions as permissionsTable,
  roles,
  type Database,
} from '@aftercare/db';
import { ALL_PERMISSIONS, ALL_ROLES, ROLES, type Role } from '@aftercare/shared';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';

/**
 * Keeps the permission catalog and the system role rows present. This is not a
 * demo seed: it writes only the invariant, shared catalog and is idempotent.
 * Demo data remains the job of `db:seed`.
 */
@Injectable()
export class IdentityCatalogService implements OnApplicationBootstrap {
  private readonly logger = new Logger(IdentityCatalogService.name);

  constructor(@Inject(DB) private readonly db: Database) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.ensureCatalog();
    } catch (error) {
      this.logger.warn(
        `Identity catalog bootstrap skipped: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  async ensureCatalog(): Promise<void> {
    const existingPermissions = await this.db
      .select({ key: permissionsTable.key })
      .from(permissionsTable);
    const knownPermissions = new Set(existingPermissions.map((row) => row.key));
    const missingPermissions = ALL_PERMISSIONS.filter((key) => !knownPermissions.has(key));

    if (missingPermissions.length > 0) {
      await this.db.insert(permissionsTable).values(
        missingPermissions.map((key) => {
          const [resource, action] = key.split(':');
          return {
            id: newId(),
            key,
            resource: resource ?? 'unknown',
            action: action ?? 'unknown',
            description: null,
          };
        }),
      );
    }

    const existingRoles = await this.db
      .select({ key: roles.key })
      .from(roles)
      .where(isNull(roles.organizationId));
    const knownRoles = new Set(existingRoles.map((row) => row.key));
    const missingRoles = ALL_ROLES.filter((key) => !knownRoles.has(key));

    if (missingRoles.length > 0) {
      await this.db.insert(roles).values(
        missingRoles.map((key) => ({
          id: newId(),
          organizationId: null,
          key,
          name: titleCase(key),
          description: `System role ${key}`,
          isSystem: true,
        })),
      );
    }
  }

  async systemRoleId(key: Role): Promise<string> {
    const [row] = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.key, key), isNull(roles.organizationId)))
      .limit(1);

    if (row) return row.id;
    await this.ensureCatalog();
    const [created] = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.key, key), isNull(roles.organizationId)))
      .limit(1);
    if (!created) throw new Error(`System role ${key} is not available`);
    return created.id;
  }

  async findRoleForOrganization(roleId: string, organizationId: string) {
    const [row] = await this.db
      .select({
        id: roles.id,
        organizationId: roles.organizationId,
        key: roles.key,
        isSystem: roles.isSystem,
      })
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    if (!row) return null;
    if (row.organizationId !== null && row.organizationId !== organizationId) return null;
    return row;
  }

  async pendingInvitation(organizationId: string, email: string) {
    const [row] = await this.db
      .select({ id: invitations.id })
      .from(invitations)
      .where(
        and(
          eq(invitations.organizationId, organizationId),
          eq(invitations.email, email),
          eq(invitations.status, 'PENDING'),
        ),
      )
      .limit(1);
    return row ?? null;
  }
}

function titleCase(key: string): string {
  return key
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const SYSTEM_ROLE_KEYS = ROLES;
