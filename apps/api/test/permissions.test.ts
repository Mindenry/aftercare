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

describe('permission enforcement', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let organizationId: string;
  let agentEmail: string;

  beforeAll(async () => {
    ({ app, server } = await createApp());
    organizationId = await createOrganization('permission-suite');
    agentEmail = `cs-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(organizationId, agentEmail, { roleKey: 'CS_AGENT' });
  });

  afterAll(async () => {
    await cleanupOrganization(organizationId);
    await closeApp(app);
  });

  it('allows a CS agent to read their own session', async () => {
    const { agent } = await login(server, agentEmail);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.data.roles).toContain('CS_AGENT');
  });

  it('denies a route the role does not grant and names the missing permission', async () => {
    const { agent } = await login(server, agentEmail);
    const response = await agent.get('/api/v1/users').expect(403);

    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(response.body.error.details.missing).toContain('user:read');
    expect(response.body.error.requestId).toBeTruthy();
  });

  it('requires a session for non-public routes', async () => {
    const { request } = await import('./helpers');
    const response = await request(server).get('/api/v1/users').expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
