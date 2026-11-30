import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { auditLogs, db } from '@aftercare/db';
import type { INestApplication } from '@nestjs/common';
import {
  PASSWORD,
  cleanupOrganization,
  closeApp,
  createApp,
  createOrganization,
  createUser,
  login,
  request,
  type TestApp,
} from './helpers';

describe('auth, session and CSRF', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let organizationId: string;
  let email: string;

  beforeAll(async () => {
    ({ app, server } = await createApp());
    organizationId = await createOrganization('auth-suite');
    email = `owner-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(organizationId, email, { roleKey: 'ORG_OWNER' });
  });

  afterAll(async () => {
    await cleanupOrganization(organizationId);
    await closeApp(app);
  });

  it('issues a readable CSRF cookie', async () => {
    const response = await request(server).get('/api/v1/auth/csrf').expect(200);
    expect(typeof response.body.data.csrfToken).toBe('string');
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith('aftercare_csrf='))).toBe(true);
  });

  it('logs in, returns the session user and reads /auth/me', async () => {
    const { agent, body } = await login(server, email);
    expect(body.data.email).toBe(email);
    expect(body.data.organizationId).toBe(organizationId);
    expect(body.data.permissions).toContain('user:read');

    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.data.email).toBe(email);
  });

  it('rejects a wrong password without revealing the account', async () => {
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPassword!2026' })
      .expect(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects logout without the CSRF header, then accepts it and revokes the session', async () => {
    const { agent, csrf } = await login(server, email);

    const denied = await agent.post('/api/v1/auth/logout').expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
    expect(denied.body.error.details.reason).toBe('csrf_failed');

    await agent.post('/api/v1/auth/logout').set('x-csrf-token', csrf).expect(204);
    const me = await agent.get('/api/v1/auth/me').expect(401);
    expect(me.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('writes an append-only audit row with the request id for a login', async () => {
    const { agent } = await login(server, email);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    const requestId = me.headers['x-request-id'] as string;
    expect(requestId).toBeTruthy();

    const [row] = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, 'auth.login')))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);

    expect(row).toBeTruthy();
    expect(row!.actorUserId).toBeTruthy();
    expect(row!.requestId).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain(PASSWORD);
  });

  it('registers a new organization and signs the owner in', async () => {
    const slug = `register-${randomUUID().slice(0, 8)}`;
    const ownerEmail = `new-owner-${randomUUID().slice(0, 8)}@example.test`;
    const response = await request(server)
      .post('/api/v1/auth/register')
      .send({
        organizationName: 'Register Test Co',
        organizationSlug: slug,
        firstName: 'New',
        lastName: 'Owner',
        email: ownerEmail,
        password: PASSWORD,
      })
      .expect(201);

    const organization = response.body.data.organizationId as string;
    expect(response.body.data.roles).toContain('ORG_OWNER');
    expect(response.body.data.permissions).toContain('org:read');

    await cleanupOrganization(organization);
  });
});
