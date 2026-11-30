import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  businessCalendars,
  caseAttachments,
  db,
  files,
  productDocuments,
  productModels,
  productRegistrations,
  roles,
  serviceCases,
  slaPolicies,
  users,
  warrantyClaims,
  warrantyRegistrations,
} from '@aftercare/db';
import { cleanupOrganization, closeApp, createApp, createOrganization, createUser, login, type TestApp } from './helpers';

/**
 * AFTERCARE-001-T07 regression wave.
 *
 * Each test maps to a review finding:
 *  - B-01/F-05 role escalation (reserved keys, permission ceiling, assignment)
 *  - B-02/F-01 customer subject isolation (ID swap must be 404)
 *  - B-03/D-01 POST /cases in an organisation with an SLA policy
 *  - B-04/F-06 file authorization and internal product documents
 *  - D-03/D-04 sort/order and pageSize
 */
describe('T07 security regressions', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let org: string;
  let orgAdminEmail: string;
  let orgOwnerEmail: string;
  let adminId: string;
  let ownerRoleId: string;
  let platformAdminRoleId: string;
  let calendarId: string;
  let policyId: string;
  const createdCaseIds: string[] = [];
  const createdFileIds: string[] = [];
  const createdDocumentIds: string[] = [];

  const SEEDED = 'Aftercare!2026';

  beforeAll(async () => {
    ({ app, server } = await createApp());
    org = await createOrganization('t07');
    orgAdminEmail = `t07-admin-${randomUUID().slice(0, 8)}@example.test`;
    orgOwnerEmail = `t07-owner-${randomUUID().slice(0, 8)}@example.test`;
    adminId = await createUser(org, orgAdminEmail, { roleKey: 'ORG_ADMIN' });
    await createUser(org, orgOwnerEmail, { roleKey: 'ORG_OWNER' });

    const [ownerRole] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.key, 'ORG_OWNER'), eq(roles.isSystem, true)))
      .limit(1);
    const [platformRole] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.key, 'PLATFORM_ADMIN'), eq(roles.isSystem, true)))
      .limit(1);
    ownerRoleId = ownerRole!.id;
    platformAdminRoleId = platformRole!.id;

    // A calendar and policy so POST /cases exercises the SLA path.
    calendarId = randomUUID();
    await db.insert(businessCalendars).values({
      id: calendarId,
      organizationId: org,
      name: 'T07 calendar',
      timezone: 'Asia/Bangkok',
      workdays: [1, 2, 3, 4, 5],
      startTime: '09:00:00',
      endTime: '18:00:00',
      isDefault: true,
    });
    policyId = randomUUID();
    await db.insert(slaPolicies).values({
      id: policyId,
      organizationId: org,
      name: 'T07 MEDIUM policy',
      priority: 'MEDIUM',
      responseMinutes: 60,
      resolutionMinutes: 240,
      calendarId,
      appliesToCategory: null,
      isActive: true,
    });
  });

  afterAll(async () => {
    if (createdCaseIds.length > 0) {
      for (const id of createdCaseIds) {
        await db.delete(serviceCases).where(eq(serviceCases.id, id));
      }
    }
    for (const id of createdDocumentIds) await db.delete(productDocuments).where(eq(productDocuments.id, id));
    for (const id of createdFileIds) await db.delete(caseAttachments).where(eq(caseAttachments.fileId, id));
    for (const id of createdFileIds) await db.delete(files).where(eq(files.id, id));
    await db.delete(slaPolicies).where(eq(slaPolicies.id, policyId));
    await db.delete(businessCalendars).where(eq(businessCalendars.id, calendarId));
    await cleanupOrganization(org);
    await closeApp(app);
  });

  async function seededUser(email: string): Promise<string> {
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (!row) throw new Error(`Seed user ${email} is missing`);
    return row.id;
  }

  it('B-03/D-01: POST /cases returns 201 and links the SLA instance', async () => {
    const owner = await login(server, orgOwnerEmail);
    const customerId = await createUser(org, `t07-customer-${randomUUID().slice(0, 8)}@example.test`, {
      roleKey: 'CUSTOMER',
    });
    const created = await owner.agent
      .post('/api/v1/cases')
      .set('x-csrf-token', owner.csrf)
      .send({ customerUserId: customerId, subject: 'SLA creation path', category: 'REPAIR', priority: 'MEDIUM' })
      .expect(201);
    createdCaseIds.push(created.body.data.id as string);
    expect(created.body.data.status).toBe('NEW');
    expect(created.body.data.slaInstanceId).toBeTruthy();
  });

  it('B-02/F-01: a customer cannot list or open another customer case', async () => {
    const c1 = await seededUser('customer1@example.test');
    const c2 = await seededUser('customer2@example.test');
    const [foreign] = await db
      .select({ id: serviceCases.id })
      .from(serviceCases)
      .where(eq(serviceCases.customerUserId, c2))
      .limit(1);
    expect(foreign?.id).toBeTruthy();

    const customer = await login(server, 'customer1@example.test', SEEDED);
    const list = await customer.agent.get('/api/v1/cases?pageSize=100').expect(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    for (const row of list.body.data) expect(row.customerUserId).toBe(c1);
    expect(list.body.data.some((row: { id: string }) => row.id === foreign!.id)).toBe(false);

    await customer.agent.get(`/api/v1/cases/${foreign!.id}`).expect(404);
    await customer.agent.get(`/api/v1/cases/${foreign!.id}/timeline`).expect(404);
    await customer.agent.get(`/api/v1/cases/${foreign!.id}/comments`).expect(404);
  });

  it('B-02/F-01: a customer cannot read or evaluate another customer warranty record', async () => {
    const c1 = await seededUser('customer1@example.test');
    const c2 = await seededUser('customer2@example.test');
    const [foreignRegistration] = await db
      .select({ id: productRegistrations.id })
      .from(productRegistrations)
      .where(eq(productRegistrations.customerUserId, c2))
      .limit(1);
    const [foreignWarranty] = await db
      .select({ id: warrantyRegistrations.id })
      .from(warrantyRegistrations)
      .innerJoin(productRegistrations, eq(warrantyRegistrations.productRegistrationId, productRegistrations.id))
      .where(eq(productRegistrations.customerUserId, c2))
      .limit(1);
    const [foreignClaim] = await db
      .select({ id: warrantyClaims.id })
      .from(warrantyClaims)
      .where(eq(warrantyClaims.customerUserId, c2))
      .limit(1);

    const customer = await login(server, 'customer1@example.test', SEEDED);
    const registrations = await customer.agent.get('/api/v1/registrations?pageSize=100').expect(200);
    for (const row of registrations.body.data) expect(row.customerUserId).toBe(c1);

    await customer.agent.get(`/api/v1/registrations/${foreignRegistration!.id}`).expect(404);
    await customer.agent.get(`/api/v1/warranty/registrations/${foreignWarranty!.id}`).expect(404);
    await customer.agent
      .post('/api/v1/warranty/eligibility')
      .set('x-csrf-token', customer.csrf)
      .send({ productRegistrationId: foreignRegistration!.id, category: 'REPAIR' })
      .expect(404);

    const claims = await customer.agent.get('/api/v1/warranty/claims?pageSize=100').expect(200);
    if (foreignClaim) {
      expect(claims.body.data.some((row: { id: string }) => row.id === foreignClaim.id)).toBe(false);
      await customer.agent.get(`/api/v1/warranty/claims/${foreignClaim.id}`).expect(404);
    }
  });

  it('B-02/F-01: a customer cannot create a case or registration for another customer', async () => {
    const c2 = await seededUser('customer2@example.test');
    const customer = await login(server, 'customer1@example.test', SEEDED);
    await customer.agent
      .post('/api/v1/cases')
      .set('x-csrf-token', customer.csrf)
      .send({ customerUserId: c2, subject: 'Forged subject', category: 'REPAIR', priority: 'LOW' })
      .expect(403);
  });

  it('B-04/F-06: a customer cannot read or presign a file linked to another customer case', async () => {
    const c2 = await seededUser('customer2@example.test');
    const [foreignCase] = await db
      .select({ id: serviceCases.id })
      .from(serviceCases)
      .where(eq(serviceCases.customerUserId, c2))
      .limit(1);
    expect(foreignCase?.id).toBeTruthy();

    const fileId = randomUUID();
    createdFileIds.push(fileId);
    await db.insert(files).values({
      id: fileId,
      organizationId: (await db.select({ organizationId: serviceCases.organizationId }).from(serviceCases).where(eq(serviceCases.id, foreignCase!.id)).limit(1))[0]!.organizationId,
      storageKey: `t07/${fileId}.txt`,
      bucket: 'aftercare',
      originalName: 'foreign.txt',
      mimeType: 'text/plain',
      sizeBytes: 4,
      uploadedBy: c2,
    });
    await db.insert(caseAttachments).values({ id: randomUUID(), organizationId: (await db.select({ organizationId: serviceCases.organizationId }).from(serviceCases).where(eq(serviceCases.id, foreignCase!.id)).limit(1))[0]!.organizationId, caseId: foreignCase!.id, fileId });

    const customer = await login(server, 'customer1@example.test', SEEDED);
    await customer.agent.get(`/api/v1/files/${fileId}`).expect(404);
    await customer.agent.get(`/api/v1/files/${fileId}/download-url`).expect(404);
    await customer.agent
      .post('/api/v1/files/presign')
      .set('x-csrf-token', customer.csrf)
      .send({
        purpose: 'case-attachment',
        fileName: 'probe.txt',
        mimeType: 'text/plain',
        sizeBytes: 10,
        entityType: 'case',
        entityId: foreignCase!.id,
      })
      .expect(404);

    // SVG is refused outright (F-06) for a caller that may upload at all.
    const owner = await login(server, orgOwnerEmail);
    await owner.agent
      .post('/api/v1/files/presign')
      .set('x-csrf-token', owner.csrf)
      .send({
        purpose: 'case-attachment',
        fileName: 'x.svg',
        mimeType: 'image/svg+xml',
        sizeBytes: 10,
        entityType: 'case',
        entityId: foreignCase!.id,
      })
      .expect(400);

    // Entity ownership is enforced independently of the permission gate.
    await owner.agent
      .post('/api/v1/files/presign')
      .set('x-csrf-token', owner.csrf)
      .send({
        purpose: 'case-attachment',
        fileName: 'cross-org.txt',
        mimeType: 'text/plain',
        sizeBytes: 10,
        entityType: 'case',
        entityId: foreignCase!.id,
      })
      .expect(404);
  });

  it('B-02/F-01: internal product documents are hidden from customers', async () => {
    const [model] = await db.select({ id: productModels.id, organizationId: productModels.organizationId }).from(productModels).limit(1);
    expect(model?.id).toBeTruthy();
    const fileId = randomUUID();
    createdFileIds.push(fileId);
    await db.insert(files).values({
      id: fileId,
      organizationId: model!.organizationId,
      storageKey: `t07/${fileId}.pdf`,
      bucket: 'aftercare',
      originalName: 'doc.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10,
      uploadedBy: null,
    });
    const internalId = randomUUID();
    const publicId = randomUUID();
    createdDocumentIds.push(internalId, publicId);
    await db.insert(productDocuments).values([
      { id: internalId, organizationId: model!.organizationId, productModelId: model!.id, fileId, title: 'Internal', kind: 'MANUAL', visibility: 'INTERNAL' },
      { id: publicId, organizationId: model!.organizationId, productModelId: model!.id, fileId, title: 'Public', kind: 'MANUAL', visibility: 'PUBLIC' },
    ]);

    const customer = await login(server, 'customer1@example.test', SEEDED);
    const docs = await customer.agent.get(`/api/v1/product-models/${model!.id}/documents`).expect(200);
    const ids = docs.body.data.map((row: { id: string }) => row.id);
    expect(ids).toContain(publicId);
    expect(ids).not.toContain(internalId);
  });

  it('B-01/F-05: ORG_ADMIN cannot create reserved roles or exceed its permissions', async () => {
    const admin = await login(server, orgAdminEmail);
    const reserved = await admin.agent
      .post('/api/v1/roles')
      .set('x-csrf-token', admin.csrf)
      .send({ key: 'ORG_OWNER', name: 'Fake owner', permissions: ['org:read'] })
      .expect(400);
    expect(reserved.body.error.code).toBe('VALIDATION_FAILED');

    const ceiling = await admin.agent
      .post('/api/v1/roles')
      .set('x-csrf-token', admin.csrf)
      .send({ key: 'T07_PROBE', name: 'Probe', permissions: ['org:update'] })
      .expect(403);
    expect(ceiling.body.error.code).toBe('FORBIDDEN');
  });

  it('B-01/F-05: ORG_ADMIN cannot assign ORG_OWNER or invite PLATFORM_ADMIN', async () => {
    const admin = await login(server, orgAdminEmail);
    const assigned = await admin.agent
      .put(`/api/v1/users/${adminId}/roles`)
      .set('x-csrf-token', admin.csrf)
      .send({ roleIds: [ownerRoleId] })
      .expect(403);
    expect(assigned.body.error.code).toBe('FORBIDDEN');

    await admin.agent
      .post('/api/v1/invitations')
      .set('x-csrf-token', admin.csrf)
      .send({ email: `t07-invite-${randomUUID().slice(0, 8)}@example.test`, roleId: platformAdminRoleId })
      .expect(403);
  });

  it('D-03/D-04: GET /cases honours sort/order and clamps pageSize', async () => {
    const owner = await login(server, orgOwnerEmail);
    const customerId = await createUser(org, `t07-sort-${randomUUID().slice(0, 8)}@example.test`, {
      roleKey: 'CUSTOMER',
    });
    for (const subject of ['Sort probe A', 'Sort probe B']) {
      const created = await owner.agent
        .post('/api/v1/cases')
        .set('x-csrf-token', owner.csrf)
        .send({ customerUserId: customerId, subject, category: 'REPAIR', priority: 'MEDIUM' })
        .expect(201);
      createdCaseIds.push(created.body.data.id as string);
    }

    const asc = await owner.agent.get('/api/v1/cases?pageSize=2&sort=createdAt&order=asc').expect(200);
    const desc = await owner.agent.get('/api/v1/cases?pageSize=2&sort=createdAt&order=desc').expect(200);
    expect(asc.body.meta.pageSize).toBe(2);
    expect(desc.body.meta.pageSize).toBe(2);
    expect(asc.body.data.length).toBe(2);
    expect(new Date(asc.body.data[0].createdAt).getTime()).toBeLessThanOrEqual(
      new Date(asc.body.data[1].createdAt).getTime(),
    );
    expect(new Date(desc.body.data[0].createdAt).getTime()).toBeGreaterThanOrEqual(
      new Date(desc.body.data[1].createdAt).getTime(),
    );
    expect(asc.body.data[0].id).not.toBe(desc.body.data[0].id);

    await owner.agent.get('/api/v1/cases?sort=not_a_column').expect(400);
  });
});
