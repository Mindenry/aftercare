import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  BASE_URL,
  SEEDED_ACCOUNTS,
  deleteCaseCascade,
  deleteOrganizationCascade,
  deleteWorkOrderCascade,
  insertCaseFixture,
  login,
  request,
  requireReady,
  type LiveSession,
} from './helpers';

/**
 * Live HTTP integration suite for AFTERCARE phase 2a.
 *
 * These tests run against the API process on :3001 and the seeded MySQL data,
 * exactly as a browser would. They do not boot an in-process Nest app, so a
 * stale build, a missing guard or a broken transaction shows up here.
 *
 * Test data:
 *  - Reads use the deterministic demo seed (meridian-home).
 *  - Writes that need a case use a MySQL fixture because POST /cases is
 *    currently broken (see docs/TESTING.md defect D-01). The transition and
 *    work-order calls that follow are real HTTP calls.
 *  - Everything created here is deleted in afterAll.
 */

let owner: LiveSession;
let agent: LiveSession;
let dispatcher: LiveSession;
let tech1: LiveSession;
let tech2: LiveSession;
let customer1: LiveSession;
let customer2: LiveSession;

let customer1Id: string;
let customer2Id: string;
let tech1Id: string;
let tech2Id: string;
let activeRegistrationId: string;
let expiredRegistrationId: string;
let seededCaseId: string;
let seededProductId: string;
let orgB: LiveSession | undefined;
let orgBId: string | undefined;

const createdCaseIds: string[] = [];
const createdWorkOrderIds: string[] = [];

function auth(session: LiveSession): Record<string, string> {
  return { 'x-csrf-token': session.csrf };
}

async function listRows(
  session: LiveSession,
  path: string,
): Promise<Array<Record<string, unknown>>> {
  const response = await session.agent.get(path);
  expect(response.status, `GET ${path}`).toBe(200);
  const data = response.body.data;
  return Array.isArray(data) ? data : (data.rows as Array<Record<string, unknown>>);
}

beforeAll(async () => {
  await requireReady();
  owner = await login(SEEDED_ACCOUNTS.owner);
  agent = await login(SEEDED_ACCOUNTS.agent);
  dispatcher = await login(SEEDED_ACCOUNTS.dispatcher);
  tech1 = await login(SEEDED_ACCOUNTS.tech1);
  tech2 = await login(SEEDED_ACCOUNTS.tech2);
  customer1 = await login(SEEDED_ACCOUNTS.customer1);
  customer2 = await login(SEEDED_ACCOUNTS.customer2);

  const users = await listRows(owner, '/api/v1/users?pageSize=100');
  customer1Id = String(users.find((row) => row.email === SEEDED_ACCOUNTS.customer1)?.id);
  customer2Id = String(users.find((row) => row.email === SEEDED_ACCOUNTS.customer2)?.id);
  if (!customer1Id || !customer2Id) throw new Error('Seeded customer users were not found');

  const technicians = await listRows(owner, '/api/v1/technicians?pageSize=50');
  tech1Id = String(technicians.find((row) => row.employeeCode === 'TECH-001')?.id);
  tech2Id = String(technicians.find((row) => row.employeeCode === 'TECH-002')?.id);
  if (!tech1Id || !tech2Id) throw new Error('Seeded technicians were not found');

  const warrantyRows = await listRows(owner, '/api/v1/warranty/registrations?pageSize=50');
  expect(warrantyRows.some((row) => row.status === 'EXPIRED')).toBe(true);

  const registrationRows = await listRows(owner, '/api/v1/registrations?pageSize=50');
  activeRegistrationId = String(
    registrationRows.find(
      (row) =>
        row.status === 'ACTIVE' &&
        typeof row.warrantyEndDate === 'string' &&
        row.warrantyEndDate >= '2026-11-30',
    )?.id,
  );
  expiredRegistrationId = String(
    registrationRows.find(
      (row) =>
        typeof row.warrantyEndDate === 'string' && row.warrantyEndDate < '2026-11-30',
    )?.id,
  );
  if (!activeRegistrationId || !expiredRegistrationId) {
    throw new Error('Seeded active and expired product registrations were not found');
  }

  const cases = await listRows(owner, '/api/v1/cases?pageSize=50');
  seededCaseId = String(cases.find((row) => row.customerUserId === customer2Id)?.id);

  const products = await listRows(owner, '/api/v1/products?pageSize=50');
  seededProductId = String(products[0]?.id);
}, 60_000);

afterAll(async () => {
  for (const id of createdWorkOrderIds) await deleteWorkOrderCascade(id);
  for (const id of createdCaseIds) await deleteCaseCascade(id);
  if (orgBId) await deleteOrganizationCascade(orgBId);
}, 60_000);

describe('service availability and envelopes', () => {
  it('reports readiness for MySQL, Redis and S3', async () => {
    const response = await request(BASE_URL).get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      checks: { db: 'ok', redis: 'ok', s3: 'ok' },
    });
  });

  it('echoes a caller supplied request id', async () => {
    const requestId = `qa-${randomUUID()}`;
    const response = await request(BASE_URL)
      .get('/health/live')
      .set('x-request-id', requestId);
    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe(requestId);
  });

  it('returns the contract error envelope for an unknown route', async () => {
    const response = await request(BASE_URL).get('/api/v1/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: 'NOT_FOUND',
      requestId: expect.any(String),
    });
  });
});

describe('authentication and CSRF', () => {
  it('issues a CSRF token and a readable aftercare_csrf cookie', async () => {
    const response = await request(BASE_URL).get('/api/v1/auth/csrf');
    expect(response.status).toBe(200);
    expect(typeof response.body.data.csrfToken).toBe('string');
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith('aftercare_csrf='))).toBe(true);
  });

  it('signs in with the seeded password and returns session permissions', async () => {
    expect(owner.user.email).toBe(SEEDED_ACCOUNTS.owner);
    expect(owner.user.roles).toContain('ORG_OWNER');
    expect(owner.user.permissions).toContain('case:read');

    const me = await owner.agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(SEEDED_ACCOUNTS.owner);
  });

  it('rejects a wrong password without revealing whether the account exists', async () => {
    const response = await request(BASE_URL)
      .post('/api/v1/auth/login')
      .send({ email: SEEDED_ACCOUNTS.owner, password: 'NotThePassword!2026' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.body.error.message).toBe('Email or password is incorrect');
  });

  it('rejects an unauthenticated protected request', async () => {
    const response = await request(BASE_URL).get('/api/v1/users');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a mutation without the CSRF header', async () => {
    const response = await owner.agent
      .post('/api/v1/brands')
      .send({ name: `CSRF probe ${randomUUID()}` });
    expect(response.status).toBe(403);
    expect(response.body.error.details.reason).toBe('csrf_failed');
  });

  it('requires CSRF to log out and revokes the session', async () => {
    const temporary = await login(SEEDED_ACCOUNTS.customer2);

    const denied = await temporary.agent.post('/api/v1/auth/logout');
    expect(denied.status).toBe(403);
    expect(denied.body.error.details.reason).toBe('csrf_failed');

    const accepted = await temporary.agent
      .post('/api/v1/auth/logout')
      .set(auth(temporary));
    expect(accepted.status).toBe(204);

    const me = await temporary.agent.get('/api/v1/auth/me');
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('RBAC on live routes', () => {
  it('denies the user list to a CS agent and names the missing permission', async () => {
    const response = await agent.agent.get('/api/v1/users');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(response.body.error.details.missing).toContain('user:read');
  });

  it('denies catalog writes to a CS agent', async () => {
    const response = await agent.agent
      .post('/api/v1/brands')
      .set(auth(agent))
      .send({ name: `Agent brand ${randomUUID()}` });
    expect(response.status).toBe(403);
    expect(response.body.error.details.missing).toContain('product:write');
  });

  it('denies case creation to a technician', async () => {
    const response = await tech1.agent
      .post('/api/v1/cases')
      .set(auth(tech1))
      .send({ customerUserId: customer1Id, subject: 'Technician case', category: 'REPAIR', priority: 'LOW' });
    expect(response.status).toBe(403);
    expect(response.body.error.details.missing).toContain('case:create');
  });

  it('denies warranty policy reads to a dispatcher', async () => {
    const response = await dispatcher.agent.get('/api/v1/warranty/policies');
    expect(response.status).toBe(403);
    expect(response.body.error.details.missing).toContain('warranty:read');
  });

  it('denies the technician directory to a customer', async () => {
    const response = await customer1.agent.get('/api/v1/technicians');
    expect(response.status).toBe(403);
    expect(response.body.error.details.missing).toContain('technician:read');
  });

  it('denies a case transition the role cannot perform', async () => {
    const caseId = await insertCaseFixture(
      owner.user.organizationId,
      customer1Id,
      owner.user.id,
      'NEW',
    );
    createdCaseIds.push(caseId);

    const response = await agent.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(agent))
      .set('if-match', '0')
      .send({ to: 'REJECTED' });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('tenant isolation', () => {
  beforeAll(async () => {
    const slug = `qa-org-${randomUUID().slice(0, 8)}`;
    const email = `${slug}@example.test`;
    const session = request.agent(BASE_URL);
    const registered = await session.post('/api/v1/auth/register').send({
      organizationName: `QA Tenant ${slug}`,
      organizationSlug: slug,
      firstName: 'Tenant',
      lastName: 'Owner',
      email,
      password: 'CorrectHorse!2026',
    });
    expect(registered.status).toBe(201);
    orgBId = registered.body.data.organizationId as string;
    const csrf = await session.get('/api/v1/auth/csrf');
    orgB = {
      agent: session,
      csrf: csrf.body.data.csrfToken,
      user: registered.body.data as LiveSession['user'],
    };
  });

  it('does not expose another organisation case by id', async () => {
    const response = await orgB!.agent.get(`/api/v1/cases/${seededCaseId}`);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('does not expose another organisation product by id', async () => {
    const response = await orgB!.agent.get(`/api/v1/products/${seededProductId}`);
    expect(response.status).toBe(404);
  });

  it('lists only users from the session organisation', async () => {
    const response = await orgB!.agent.get('/api/v1/users');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].email).toContain('@example.test');
  });

  it('keeps lists empty for a fresh organisation', async () => {
    const cases = await orgB!.agent.get('/api/v1/cases');
    expect(cases.status).toBe(200);
    expect(cases.body.meta.total).toBe(0);

    const brands = await orgB!.agent.get('/api/v1/brands');
    expect(brands.status).toBe(200);
    expect(brands.body.meta.total).toBe(0);
  });

  it('rejects a cross-tenant work-order assignment with 404', async () => {
    const caseId = await insertCaseFixture(
      owner.user.organizationId,
      customer1Id,
      owner.user.id,
      'APPROVED',
    );
    createdCaseIds.push(caseId);

    const created = await owner.agent
      .post('/api/v1/work-orders')
      .set(auth(owner))
      .set('Idempotency-Key', `tenant-${randomUUID()}`)
      .send({
        caseId,
        title: 'Tenant boundary work order',
        type: 'REPAIR',
        priority: 'LOW',
        serviceAddress: '1 QA Road',
      });
    expect(created.status).toBe(201);
    const workOrderId = created.body.data.id as string;
    createdWorkOrderIds.push(workOrderId);

    const response = await orgB!.agent
      .post(`/api/v1/work-orders/${workOrderId}/assignments`)
      .set(auth(orgB!))
      .send({ technicianId: tech1Id, method: 'MANUAL' });
    expect(response.status).toBe(404);
  });

  it('stores notification preferences per organisation', async () => {
    const updated = await orgB!.agent
      .put('/api/v1/notification-preferences')
      .set(auth(orgB!))
      .send({ preferences: [{ channel: 'IN_APP', type: 'case.created', enabled: false }] });
    expect(updated.status).toBe(200);

    const response = await orgB!.agent.get('/api/v1/notification-preferences');
    expect(response.status).toBe(200);
    const rows = Array.isArray(response.body.data)
      ? response.body.data
      : response.body.data.rows;
    expect(rows.some((row: { type: string; enabled: boolean }) => row.type === 'case.created' && row.enabled === false)).toBe(true);
  });
});

describe('catalog', () => {
  it('lists seeded brands with pagination metadata', async () => {
    const response = await owner.agent.get('/api/v1/brands?pageSize=10');
    expect(response.status).toBe(200);
    expect(response.body.meta.pageSize).toBe(10);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(3);
  });

  it('pages products through server-side pagination', async () => {
    const response = await owner.agent.get('/api/v1/products?pageSize=10&page=2');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.meta.page).toBe(2);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(10);
    expect(response.body.meta.totalPages).toBe(2);
  });

  it('looks up a product by serial and returns 404 for an unknown serial', async () => {
    const found = await owner.agent.get('/api/v1/products/lookup?serial=FTKM25-2025-0001');
    expect(found.status).toBe(200);
    expect(found.body.data.serialNumber).toBe('FTKM25-2025-0001');
    expect(found.body.data.qrToken).toBeTruthy();

    const missing = await owner.agent.get('/api/v1/products/lookup?serial=NO-SUCH-SERIAL');
    expect(missing.status).toBe(404);
  });

  it('creates and deletes an unreferenced brand', async () => {
    const name = `QA Brand ${randomUUID().slice(0, 8)}`;
    const created = await owner.agent
      .post('/api/v1/brands')
      .set(auth(owner))
      .send({ name });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;

    const fetched = await owner.agent.get(`/api/v1/brands/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.name).toBe(name);

    const removed = await owner.agent
      .delete(`/api/v1/brands/${id}`)
      .set(auth(owner));
    expect(removed.status).toBe(204);

    const gone = await owner.agent.get(`/api/v1/brands/${id}`);
    expect(gone.status).toBe(404);
  });

  it('rejects an invalid catalog payload with a field-level error', async () => {
    const response = await owner.agent
      .post('/api/v1/brands')
      .set(auth(owner))
      .send({ name: '' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('registrations and warranty eligibility', () => {
  it('lists registrations and their warranty row', async () => {
    const response = await owner.agent.get('/api/v1/registrations?pageSize=50');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(5);

    const warranty = await owner.agent.get(
      `/api/v1/registrations/${activeRegistrationId}/warranty`,
    );
    expect(warranty.status).toBe(200);
    expect(warranty.body.data.active.status).toBe('ACTIVE');
    expect(warranty.body.data.active.endDate).toBe('2029-01-19');
  });

  it('lists warranty registrations including one expired policy', async () => {
    const rows = await listRows(owner, '/api/v1/warranty/registrations?pageSize=50');
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows.some((row) => row.status === 'EXPIRED')).toBe(true);
  });

  it('returns an eligible deterministic decision with a rule trace', async () => {
    const response = await owner.agent
      .post('/api/v1/warranty/eligibility')
      .set(auth(owner))
      .send({
        productRegistrationId: activeRegistrationId,
        category: 'REPAIR',
        laborRequested: true,
        claimDate: '2026-11-30',
      });
    expect(response.status).toBe(201);
    expect(response.body.data.eligible).toBe(true);
    expect(Array.isArray(response.body.data.ruleTrace)).toBe(true);
    expect(response.body.data.ruleTrace.length).toBeGreaterThan(0);
  });

  it('refuses an expired warranty and names the reason', async () => {
    const response = await owner.agent
      .post('/api/v1/warranty/eligibility')
      .set(auth(owner))
      .send({
        productRegistrationId: expiredRegistrationId,
        category: 'REPAIR',
        laborRequested: true,
      });
    expect(response.status).toBe(201);
    expect(response.body.data.eligible).toBe(false);
    const codes = (response.body.data.reasons as Array<{ code: string }>).map((row) => row.code);
    expect(codes).toContain('WARRANTY_EXPIRED');
  });

  it('rejects an unsupported eligibility category', async () => {
    const response = await owner.agent
      .post('/api/v1/warranty/eligibility')
      .set(auth(owner))
      .send({
        productRegistrationId: activeRegistrationId,
        category: 'NOT_A_CATEGORY',
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('serialises money as a decimal string on claims', async () => {
    const response = await owner.agent.get('/api/v1/warranty/claims?pageSize=10');
    expect(response.status).toBe(200);
    for (const claim of response.body.data) {
      if (claim.amountApproved !== null && claim.amountApproved !== undefined) {
        expect(typeof claim.amountApproved).toBe('string');
        expect(claim.amountApproved).toMatch(/^\d+\.\d{2}$/);
      }
    }
  });
});

describe('cases', () => {
  it('creates a case as NEW and returns it with version 0', async () => {
    const response = await owner.agent
      .post('/api/v1/cases')
      .set(auth(owner))
      .send({
        customerUserId: customer1Id,
        subject: `QA case ${randomUUID().slice(0, 6)}`,
        description: 'Created by the live API suite.',
        category: 'REPAIR',
        priority: 'LOW',
        source: 'PHONE',
      });

    if (response.status === 201) createdCaseIds.push(response.body.data.id as string);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(response.body.data.status).toBe('NEW');
    expect(response.body.data.version).toBe(0);
    expect(response.body.data.caseNumber).toMatch(/^CASE-\d{4}-/);
  });

  it('applies the transition map and If-Match versioning', async () => {
    const caseId = await insertCaseFixture(
      owner.user.organizationId,
      customer1Id,
      owner.user.id,
    );
    createdCaseIds.push(caseId);

    const invalid = await owner.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(owner))
      .set('if-match', '0')
      .send({ to: 'RESOLVED' });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe('INVALID_TRANSITION');

    const missing = await owner.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(owner))
      .send({ to: 'TRIAGED' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.field).toBe('If-Match');

    const stale = await owner.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(owner))
      .set('if-match', '99')
      .send({ to: 'TRIAGED' });
    expect(stale.status).toBe(412);
    expect(stale.body.error.details.currentVersion).toBe(0);

    const triaged = await owner.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(owner))
      .set('if-match', '0')
      .send({ to: 'TRIAGED', reason: 'Live suite' });
    expect(triaged.status).toBe(201);
    expect(triaged.body.data.status).toBe('TRIAGED');
    expect(triaged.body.data.version).toBe(1);

    const approved = await owner.agent
      .post(`/api/v1/cases/${caseId}/transition`)
      .set(auth(owner))
      .set('if-match', '1')
      .send({ to: 'APPROVED' });
    expect(approved.status).toBe(201);
    expect(approved.body.data.status).toBe('APPROVED');

    const history = await owner.agent.get(`/api/v1/cases/${caseId}/history`);
    expect(history.status).toBe(200);
    expect(history.body.data.map((row: { toStatus: string }) => row.toStatus)).toEqual([
      'NEW',
      'TRIAGED',
      'APPROVED',
    ]);
  });

  it('keeps internal comments out of the customer view', async () => {
    const caseId = await insertCaseFixture(
      owner.user.organizationId,
      customer1Id,
      owner.user.id,
    );
    createdCaseIds.push(caseId);

    await owner.agent
      .post(`/api/v1/cases/${caseId}/comments`)
      .set(auth(owner))
      .send({ body: 'Internal only', visibility: 'INTERNAL' })
      .expect(201);
    await owner.agent
      .post(`/api/v1/cases/${caseId}/comments`)
      .set(auth(owner))
      .send({ body: 'Customer visible', visibility: 'CUSTOMER' })
      .expect(201);

    const response = await customer1.agent.get(`/api/v1/cases/${caseId}/comments`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].visibility).toBe('CUSTOMER');
  });

  it('scopes a customer to their own cases and registrations', async () => {
    const cases = await customer1.agent.get('/api/v1/cases?pageSize=50');
    expect(cases.status).toBe(200);
    expect.soft(
      cases.body.data.every(
        (row: { customerUserId: string }) => row.customerUserId === customer1Id,
      ),
      'customer1 can list cases that belong to other customers',
    ).toBe(true);

    const foreignCase = await customer1.agent.get(`/api/v1/cases/${seededCaseId}`);
    expect.soft(foreignCase.status, 'customer1 can open another customer case by id').toBe(404);

    const registrations = await customer1.agent.get('/api/v1/registrations?pageSize=50');
    expect.soft(
      registrations.body.data?.every(
        (row: { customerUserId: string }) => row.customerUserId === customer1Id,
      ),
      'customer1 can list registrations owned by other customers',
    ).toBe(true);
  });
});

describe('work orders, technicians, notifications and appointments', () => {
  let caseId: string;
  let workOrderId: string;

  beforeAll(async () => {
    caseId = await insertCaseFixture(
      owner.user.organizationId,
      customer1Id,
      owner.user.id,
      'APPROVED',
    );
    createdCaseIds.push(caseId);
  });

  it('lists technicians and reads the signed-in technician profile', async () => {
    const directory = await owner.agent.get('/api/v1/technicians?pageSize=50');
    expect(directory.status).toBe(200);
    expect(directory.body.meta.total).toBeGreaterThanOrEqual(2);

    const me = await tech1.agent.get('/api/v1/technicians/me');
    expect(me.status).toBe(200);
    expect(me.body.data.employeeCode).toBe('TECH-001');

    const availability = await owner.agent.get(`/api/v1/technicians/${tech1Id}/availability`);
    expect(availability.status).toBe(200);
  });

  it('returns today\'s technician payload with appointments, work orders and unread count', async () => {
    const response = await tech1.agent.get('/api/v1/technicians/me/today?date=2026-11-30');
    expect(response.status).toBe(200);
    expect(response.body.data.technician.employeeCode).toBe('TECH-001');
    expect(Array.isArray(response.body.data.appointments)).toBe(true);
    expect(Array.isArray(response.body.data.workOrders)).toBe(true);
    expect(typeof response.body.data.unreadNotifications).toBe('number');
  });

  it('scores technicians for a work order before assignment', async () => {
    const created = await owner.agent
      .post('/api/v1/work-orders')
      .set(auth(owner))
      .set('Idempotency-Key', `recommend-${randomUUID()}`)
      .send({
        caseId,
        title: 'Recommendation probe',
        type: 'REPAIR',
        priority: 'LOW',
        serviceAddress: '1 QA Road',
        serviceCity: 'Bangkok',
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    createdWorkOrderIds.push(id);

    const response = await dispatcher.agent.get(
      `/api/v1/dispatch/recommendations?workOrderId=${id}&limit=3`,
    );
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(Array.isArray(response.body.data[0].reasons)).toBe(true);
  });

  it('requires an Idempotency-Key and replays the same work order', async () => {
    // A fixed future window keeps assignment availability deterministic: with no window the
    // API falls back to "now", which collides with the seeded jobs on the day the suite runs.
    const body = {
      caseId,
      title: 'Idempotent work order',
      type: 'REPAIR',
      priority: 'LOW',
      serviceAddress: '1 QA Road',
      scheduledStart: '2027-01-04T02:00:00.000Z',
      scheduledEnd: '2027-01-04T04:00:00.000Z',
      taskTitles: ['Check refrigerant'],
    };

    const missing = await owner.agent
      .post('/api/v1/work-orders')
      .set(auth(owner))
      .send(body);
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.field).toBe('Idempotency-Key');

    const key = `idem-${randomUUID()}`;
    const first = await owner.agent
      .post('/api/v1/work-orders')
      .set(auth(owner))
      .set('Idempotency-Key', key)
      .send(body);
    expect(first.status).toBe(201);
    workOrderId = first.body.data.id as string;
    createdWorkOrderIds.push(workOrderId);
    expect(first.body.data.status).toBe('DRAFT');

    const replay = await owner.agent
      .post('/api/v1/work-orders')
      .set(auth(owner))
      .set('Idempotency-Key', key)
      .send(body);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(workOrderId);

    const tasks = await owner.agent.get(`/api/v1/work-orders/${workOrderId}/tasks`);
    expect(tasks.status).toBe(200);
    expect(tasks.body.data.length ?? tasks.body.meta.total).toBe(1);
  });

  it('applies work-order transitions with version checks and role limits', async () => {
    const invalid = await owner.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(owner))
      .set('if-match', '0')
      .send({ to: 'COMPLETED' });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe('INVALID_TRANSITION');

    const missing = await owner.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(owner))
      .send({ to: 'READY' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.field).toBe('If-Match');

    const stale = await owner.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(owner))
      .set('if-match', '99')
      .send({ to: 'READY' });
    expect(stale.status).toBe(412);

    const ready = await owner.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(owner))
      .set('if-match', '0')
      .send({ to: 'READY' });
    expect(ready.status).toBe(201);
    expect(ready.body.data.status).toBe('READY');

    const forbidden = await tech2.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(tech2))
      .set('if-match', '1')
      .send({ to: 'ASSIGNED' });
    expect(forbidden.status).toBe(403);
  });

  it('assigns the work order, notifies the technician and books a non-conflicting appointment', async () => {
    const before = await tech1.agent.get('/api/v1/notifications?pageSize=50');
    const beforeTotal = before.body.meta.total as number;

    const assigned = await owner.agent
      .post(`/api/v1/work-orders/${workOrderId}/assignments`)
      .set(auth(owner))
      .set('if-match', '1')
      .send({ technicianId: tech1Id, method: 'MANUAL', note: 'QA assignment' });
    expect(assigned.status).toBe(201);

    const readBack = await owner.agent.get(`/api/v1/work-orders/${workOrderId}`);
    expect(readBack.status).toBe(200);
    expect(readBack.body.data.status).toBe('ASSIGNED');
    expect(readBack.body.data.technicianId).toBe(tech1Id);

    const after = await tech1.agent.get('/api/v1/notifications?pageSize=50');
    expect(after.body.meta.total).toBeGreaterThan(beforeTotal);

    const appointment = await owner.agent
      .post('/api/v1/appointments')
      .set(auth(owner))
      .send({
        workOrderId,
        technicianId: tech1Id,
        startAt: '2027-01-04T02:00:00.000Z',
        endAt: '2027-01-04T04:00:00.000Z',
        timezone: 'Asia/Bangkok',
        notes: 'QA slot',
      });
    expect(appointment.status).toBe(201);
    expect(appointment.body.data.status).toBe('SCHEDULED');

    const overlap = await owner.agent
      .post('/api/v1/appointments')
      .set(auth(owner))
      .send({
        workOrderId,
        technicianId: tech1Id,
        startAt: '2027-01-04T03:00:00.000Z',
        endAt: '2027-01-04T05:00:00.000Z',
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('CONFLICT');

    const confirmed = await owner.agent
      .post(`/api/v1/appointments/${appointment.body.data.id}/transition`)
      .set(auth(owner))
      .send({ status: 'CONFIRMED' });
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.data.status).toBe('CONFIRMED');

    // Booking updates scheduledStart/End and bumps the work-order version.
    const current = await owner.agent.get(`/api/v1/work-orders/${workOrderId}`);
    const currentVersion = current.body.data.version as number;

    const accepted = await tech1.agent
      .post(`/api/v1/work-orders/${workOrderId}/transition`)
      .set(auth(tech1))
      .set('if-match', String(currentVersion))
      .send({ to: 'ACCEPTED' });
    expect(accepted.status).toBe(201);
  });

  it('returns a clear error for an appointment on an unknown work order', async () => {
    const response = await owner.agent
      .post('/api/v1/appointments')
      .set(auth(owner))
      .send({
        workOrderId: randomUUID(),
        technicianId: tech1Id,
        startAt: '2027-02-01T02:00:00.000Z',
        endAt: '2027-02-01T04:00:00.000Z',
      });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('lists appointments and the dispatch calendar', async () => {
    const appointments = await owner.agent.get('/api/v1/appointments?pageSize=20');
    expect(appointments.status).toBe(200);

    const calendar = await owner.agent.get(
      '/api/v1/dispatch/calendar?from=2026-11-29T00:00:00.000Z&to=2027-01-10T00:00:00.000Z',
    );
    expect(calendar.status).toBe(200);
    expect(Array.isArray(calendar.body.data.events)).toBe(true);
  });

  it('marks an unknown notification read as 404 without side effects', async () => {
    const response = await tech1.agent
      .patch(`/api/v1/notifications/${randomUUID()}/read`)
      .set(auth(tech1))
      .send({ read: true });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
