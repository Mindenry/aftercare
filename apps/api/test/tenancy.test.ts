import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  cleanupOrganization,
  closeApp,
  createApp,
  createOrganization,
  createUser,
  login,
  type TestApp,
} from './helpers';

describe('tenant isolation', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let orgA: string;
  let orgB: string;
  let adminEmail: string;
  let foreignUserId: string;

  beforeAll(async () => {
    ({ app, server } = await createApp());
    orgA = await createOrganization('tenant-a');
    orgB = await createOrganization('tenant-b');
    adminEmail = `admin-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(orgA, adminEmail, { roleKey: 'ORG_ADMIN' });
    foreignUserId = await createUser(orgB, `foreign-${randomUUID().slice(0, 8)}@example.test`, {
      roleKey: 'ORG_ADMIN',
    });
  });

  afterAll(async () => {
    await cleanupOrganization(orgA);
    await cleanupOrganization(orgB);
    await closeApp(app);
  });

  it('lists only users from the session organization', async () => {
    const { agent } = await login(server, adminEmail);
    const response = await agent.get('/api/v1/users').expect(200);

    const ids = (response.body.data as Array<{ id: string }>).map((row) => row.id);
    expect(ids).toHaveLength(1);
    expect(ids).not.toContain(foreignUserId);
  });

  it('returns 404, not 403, for a user in another organization', async () => {
    const { agent } = await login(server, adminEmail);
    const response = await agent.get(`/api/v1/users/${foreignUserId}`).expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('resolves the organization from the session, not the request', async () => {
    const { agent } = await login(server, adminEmail);
    const response = await agent.get('/api/v1/organizations/current').expect(200);
    expect(response.body.data.id).toBe(orgA);
    expect(response.body.data.id).not.toBe(orgB);
  });
});
