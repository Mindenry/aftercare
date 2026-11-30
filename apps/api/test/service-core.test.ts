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
  request,
  type TestApp,
} from './helpers';

const SEEDED_EMAIL = 'owner@meridian.test';
const SEEDED_PASSWORD = 'Aftercare!2026';

describe('service core (phase 2a)', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let orgA: string;
  let orgB: string;
  let ownerAEmail: string;
  let customerEmail: string;
  let adminBEmail: string;

  beforeAll(async () => {
    ({ app, server } = await createApp());
    orgA = await createOrganization('core-a');
    orgB = await createOrganization('core-b');
    ownerAEmail = `owner-${randomUUID().slice(0, 8)}@example.test`;
    customerEmail = `customer-${randomUUID().slice(0, 8)}@example.test`;
    adminBEmail = `admin-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(orgA, ownerAEmail, { roleKey: 'ORG_OWNER' });
    await createUser(orgA, customerEmail, { roleKey: 'CUSTOMER' });
    await createUser(orgB, adminBEmail, { roleKey: 'ORG_ADMIN' });
  });

  afterAll(async () => {
    await cleanupOrganization(orgA);
    await cleanupOrganization(orgB);
    await closeApp(app);
  });

  it('reads seeded rows from every phase-2a module as the demo owner', async () => {
    const { agent } = await login(server, SEEDED_EMAIL, SEEDED_PASSWORD);
    const endpoints = [
      '/api/v1/brands',
      '/api/v1/product-categories',
      '/api/v1/product-models',
      '/api/v1/products',
      '/api/v1/registrations',
      '/api/v1/warranty/policies',
      '/api/v1/warranty/registrations',
      '/api/v1/cases',
      '/api/v1/work-orders',
      '/api/v1/technicians',
      '/api/v1/skills',
      '/api/v1/territories',
      '/api/v1/appointments',
      '/api/v1/notifications',
      '/api/v1/dispatch/calendar?from=2026-11-30T00:00:00.000Z&to=2026-12-07T00:00:00.000Z',
    ];

    for (const path of endpoints) {
      const response = await agent.get(path);
      expect(response.status, `${path} returned ${response.status}`).toBe(200);
      expect(response.body.data, `${path} has no data`).toBeTruthy();
    }
  });

  it('creates a case, enforces If-Match and rejects an invalid transition', async () => {
    const { agent, csrf } = await login(server, ownerAEmail);
    const created = await agent
      .post('/api/v1/cases')
      .set('x-csrf-token', csrf)
      .send({
        customerUserId: await userId(orgA, customerEmail),
        subject: 'Air conditioner is not cooling',
        description: 'Warm air from the indoor unit.',
        category: 'REPAIR',
        priority: 'HIGH',
        source: 'PHONE',
      })
      .expect(201);

    const caseId = created.body.data.id as string;
    expect(created.body.data.status).toBe('NEW');
    expect(created.body.data.version).toBe(0);

    const invalid = await agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set('x-csrf-token', csrf)
      .set('if-match', '0')
      .send({ to: 'RESOLVED' })
      .expect(409);
    expect(invalid.body.error.code).toBe('INVALID_TRANSITION');
    const missing = await agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set('x-csrf-token', csrf)
      .send({ to: 'TRIAGED' })
      .expect(400);
    expect(missing.body.error.details.field).toBe('If-Match');

    const stale = await agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set('x-csrf-token', csrf)
      .set('if-match', '99')
      .send({ to: 'TRIAGED' })
      .expect(412);
    expect(stale.body.error.code).toBe('PRECONDITION_FAILED');
    expect(stale.body.error.details.currentVersion).toBe(0);

    const moved = await agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set('x-csrf-token', csrf)
      .set('if-match', '0')
      .send({ to: 'TRIAGED', reason: 'Diagnosis scheduled' })
      .expect(201);
    expect(moved.body.data.status).toBe('TRIAGED');
    expect(moved.body.data.version).toBe(1);

    const history = await agent.get(`/api/v1/cases/${caseId}/history`).expect(200);
    expect(history.body.data.length).toBe(2);
  });

  it('keeps internal comments hidden from the customer and shows customer comments', async () => {
    const owner = await login(server, ownerAEmail);
    const customerId = await userId(orgA, customerEmail);
    const created = await owner.agent
      .post('/api/v1/cases')
      .set('x-csrf-token', owner.csrf)
      .send({
        customerUserId: customerId,
        subject: 'Internal note visibility',
        category: 'INSPECTION',
        priority: 'LOW',
      })
      .expect(201);
    const caseId = created.body.data.id as string;

    await owner.agent
      .post(`/api/v1/cases/${caseId}/comments`)
      .set('x-csrf-token', owner.csrf)
      .send({ body: 'Internal diagnostics only', visibility: 'INTERNAL' })
      .expect(201);
    await owner.agent
      .post(`/api/v1/cases/${caseId}/comments`)
      .set('x-csrf-token', owner.csrf)
      .send({ body: 'We will visit tomorrow', visibility: 'CUSTOMER' })
      .expect(201);

    const customer = await login(server, customerEmail);
    const visible = await customer.agent.get(`/api/v1/cases/${caseId}/comments`).expect(200);
    expect(visible.body.data).toHaveLength(1);
    expect(visible.body.data[0].visibility).toBe('CUSTOMER');
  });

  it('returns 404 for a case in another organization', async () => {
    const owner = await login(server, ownerAEmail);
    const customerId = await userId(orgA, customerEmail);
    const created = await owner.agent
      .post('/api/v1/cases')
      .set('x-csrf-token', owner.csrf)
      .send({ customerUserId: customerId, subject: 'Tenant boundary', category: 'OTHER', priority: 'LOW' })
      .expect(201);

    const other = await login(server, adminBEmail);
    const response = await other.agent.get(`/api/v1/cases/${created.body.data.id}`).expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('requires an Idempotency-Key on work-order creation and returns the same row on replay', async () => {
    const { agent, csrf } = await login(server, ownerAEmail);
    const customerId = await userId(orgA, customerEmail);
    const createdCase = await agent
      .post('/api/v1/cases')
      .set('x-csrf-token', csrf)
      .send({ customerUserId: customerId, subject: 'Work order parent', category: 'REPAIR', priority: 'HIGH' })
      .expect(201);
    const caseId = createdCase.body.data.id as string;

    const dto = {
      caseId,
      title: 'Repair the cooling unit',
      type: 'REPAIR',
      priority: 'HIGH',
      serviceAddress: '88 Sukhumvit Road',
      serviceCity: 'Bangkok',
      taskTitles: ['Check refrigerant', 'Clean coils'],
    };

    const missing = await agent
      .post('/api/v1/work-orders')
      .set('x-csrf-token', csrf)
      .send(dto)
      .expect(400);
    expect(missing.body.error.details.field).toBe('Idempotency-Key');

    const key = `test-${randomUUID()}`;
    const first = await agent
      .post('/api/v1/work-orders')
      .set('x-csrf-token', csrf)
      .set('idempotency-key', key)
      .send(dto)
      .expect(201);
    const replay = await agent
      .post('/api/v1/work-orders')
      .set('x-csrf-token', csrf)
      .set('idempotency-key', key)
      .send(dto)
      .expect(201);
    expect(replay.body.data.id).toBe(first.body.data.id);

    const workOrderId = first.body.data.id as string;
    const ready = await agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set('x-csrf-token', csrf)
      .set('if-match', '0')
      .send({ to: 'READY' })
      .expect(201);
    expect(ready.body.data.status).toBe('READY');
  });

  it('returns warranty eligibility for a seeded registration', async () => {
    const { agent, csrf } = await login(server, SEEDED_EMAIL, SEEDED_PASSWORD);
    const registrations = await agent.get('/api/v1/registrations').expect(200);
    const registrationId = registrations.body.data[0]?.id as string;
    expect(registrationId).toBeTruthy();

    const response = await agent
      .post('/api/v1/warranty/eligibility')
      .set('x-csrf-token', csrf)
      .send({ productRegistrationId: registrationId, category: 'REPAIR', laborRequested: true })
      .expect(201);
    expect(typeof response.body.data.eligible).toBe('boolean');
    expect(Array.isArray(response.body.data.reasons)).toBe(true);
    expect(Array.isArray(response.body.data.ruleTrace)).toBe(true);
  });

  it('scores technicians for a seeded work order with human-readable reasons', async () => {
    const { agent } = await login(server, SEEDED_EMAIL, SEEDED_PASSWORD);
    const workOrders = await agent.get('/api/v1/work-orders?pageSize=100').expect(200);
    const candidates = (workOrders.body.data as Array<{ id: string; status: string }>)
      .filter((row) => !['COMPLETED', 'CANCELLED'].includes(row.status));
    expect(candidates.length).toBeGreaterThan(0);

    const response = await agent
      .get(`/api/v1/dispatch/recommendations?workOrderId=${candidates[0]!.id}&limit=3`)
      .expect(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(Array.isArray(response.body.data[0].reasons)).toBe(true);
    expect(typeof response.body.data[0].score).toBe('number');
  });

  it('reads and updates notification preferences', async () => {
    const { agent, csrf } = await login(server, ownerAEmail);
    await agent
      .put('/api/v1/notification-preferences')
      .set('x-csrf-token', csrf)
      .send({ preferences: [{ channel: 'IN_APP', type: 'case.created', enabled: true }] })
      .expect(200);

    const preferences = await agent.get('/api/v1/notification-preferences').expect(200);
    expect(responseArray(preferences.body.data).some((row) => row.type === 'case.created')).toBe(true);
  });

  it('creates catalog records and looks up a product by serial', async () => {
    const { agent, csrf } = await login(server, ownerAEmail);
    const suffix = randomUUID().slice(0, 6);

    const brand = await agent
      .post('/api/v1/brands')
      .set('x-csrf-token', csrf)
      .send({ name: `Brand ${suffix}` })
      .expect(201);
    const category = await agent
      .post('/api/v1/product-categories')
      .set('x-csrf-token', csrf)
      .send({ name: `Category ${suffix}` })
      .expect(201);
    const model = await agent
      .post('/api/v1/product-models')
      .set('x-csrf-token', csrf)
      .send({
        brandId: brand.body.data.id,
        categoryId: category.body.data.id,
        name: `Model ${suffix}`,
        modelCode: `MC-${suffix}`,
      })
      .expect(201);
    const serial = `SN-${suffix}`;
    const product = await agent
      .post('/api/v1/products')
      .set('x-csrf-token', csrf)
      .send({ productModelId: model.body.data.id, sku: `SKU-${suffix}`, serialNumber: serial })
      .expect(201);

    expect(product.body.data.qrToken).toBeTruthy();
    const lookup = await agent.get(`/api/v1/products/lookup?serial=${serial}`).expect(200);
    expect(lookup.body.data.id).toBe(product.body.data.id);
  });
});

async function userId(organizationId: string, email: string): Promise<string> {
  const { db, users } = await import('@aftercare/db');
  const { and, eq } = await import('drizzle-orm');
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.organizationId, organizationId), eq(users.email, email)))
    .limit(1);
  if (!row) throw new Error(`User ${email} not found`);
  return row.id;
}

function responseArray(value: unknown): Array<{ type: string }> {
  return Array.isArray(value) ? (value as Array<{ type: string }>) : [];
}
