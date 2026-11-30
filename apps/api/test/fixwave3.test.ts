import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  caseAttachments,
  db,
  files,
  knowledgeArticles,
  knowledgeCategories,
  organizations,
  productRegistrations,
  products,
  serviceCases,
  technicians,
  users,
  warrantyPolicies,
  warrantyRegistrations,
  webhookEndpoints,
  workOrders,
} from '@aftercare/db';
import { cleanupOrganization, closeApp, createApp, createOrganization, createUser, login, type TestApp } from './helpers';

async function cleanupOrgExtras(organizationId: string): Promise<void> {
  await db.delete(webhookEndpoints).where(eq(webhookEndpoints.organizationId, organizationId));
  await db.delete(knowledgeArticles).where(eq(knowledgeArticles.organizationId, organizationId));
  await db.delete(knowledgeCategories).where(eq(knowledgeCategories.organizationId, organizationId));
  await db.delete(caseAttachments).where(eq(caseAttachments.organizationId, organizationId));
  await db.delete(files).where(eq(files.organizationId, organizationId));
  await db.delete(technicians).where(eq(technicians.organizationId, organizationId));
  await cleanupOrganization(organizationId);
}

describe('fix wave 3', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let org: string;
  let ownerEmail: string;
  let customerEmail: string;
  let otherCustomerEmail: string;
  let technicianEmail: string;
  let customerId: string;
  let otherCustomerId: string;
  let ownCaseId: string;
  let foreignCaseId: string;
  let assignedWorkOrderId: string;
  let foreignWorkOrderId: string;
  let receiver: Server;
  let receiverUrl: string;

  beforeAll(async () => {
    ({ app, server } = await createApp());
    org = await createOrganization('w3');
    ownerEmail = `w3-owner-${randomUUID().slice(0, 8)}@example.test`;
    customerEmail = `w3-customer-${randomUUID().slice(0, 8)}@example.test`;
    otherCustomerEmail = `w3-other-${randomUUID().slice(0, 8)}@example.test`;
    technicianEmail = `w3-tech-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(org, ownerEmail, { roleKey: 'ORG_OWNER' });
    customerId = await createUser(org, customerEmail, { roleKey: 'CUSTOMER' });
    otherCustomerId = await createUser(org, otherCustomerEmail, { roleKey: 'CUSTOMER' });
    const techUserId = await createUser(org, technicianEmail, { roleKey: 'TECHNICIAN' });

    const owner = await login(server, ownerEmail);
    ownCaseId = (await owner.agent.post('/api/v1/cases').set('x-csrf-token', owner.csrf)
      .send({ customerUserId: customerId, subject: 'Own case', category: 'REPAIR', priority: 'LOW' }).expect(201)).body.data.id;
    foreignCaseId = (await owner.agent.post('/api/v1/cases').set('x-csrf-token', owner.csrf)
      .send({ customerUserId: otherCustomerId, subject: 'Other case', category: 'REPAIR', priority: 'LOW' }).expect(201)).body.data.id;

    const technicianId = randomUUID();
    await db.insert(technicians).values({ id: technicianId, organizationId: org, userId: techUserId, employeeCode: `W3-${randomUUID().slice(0, 6)}` });
    assignedWorkOrderId = randomUUID();
    foreignWorkOrderId = randomUUID();
    await db.insert(workOrders).values([
      { id: assignedWorkOrderId, organizationId: org, woNumber: `W3-A-${randomUUID().slice(0, 6)}`, caseId: ownCaseId, technicianId, title: 'Assigned', status: 'ASSIGNED', priority: 'LOW' },
      { id: foreignWorkOrderId, organizationId: org, woNumber: `W3-B-${randomUUID().slice(0, 6)}`, caseId: foreignCaseId, title: 'Foreign', status: 'ASSIGNED', priority: 'LOW' },
    ]);

    receiver = createServer((_req, res) => { res.writeHead(200); res.end('ok'); });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    const address = receiver.address();
    receiverUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/hook`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => receiver.close(() => resolve()));
    await db.delete(workOrders).where(eq(workOrders.organizationId, org));
    await cleanupOrgExtras(org);
    await closeApp(app);
  });

  it('B-02 catalog: a customer cannot read another customer product or registrations', async () => {
    const [orgRow] = await db.select({ id: organizations.id }).from(organizations).limit(1);
    const [c2] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'customer2@example.test')).limit(1);
    const [c1] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'customer1@example.test')).limit(1);
    expect(c2 && c1 && orgRow).toBeTruthy();
    const [foreignReg] = await db.select({ productId: productRegistrations.productId })
      .from(productRegistrations).where(eq(productRegistrations.customerUserId, c2!.id)).limit(1);
    const [ownReg] = await db.select({ productId: productRegistrations.productId })
      .from(productRegistrations).where(eq(productRegistrations.customerUserId, c1!.id)).limit(1);
    const customer = await login(server, 'customer1@example.test', 'Aftercare!2026');

    await customer.agent.get(`/api/v1/products/${foreignReg!.productId}?include=registrations`).expect(404);
    const own = await customer.agent.get(`/api/v1/products/${ownReg!.productId}?include=registrations,warranty`).expect(200);
    expect(own.body.data.registrations.length).toBeGreaterThan(0);
    expect(own.body.data.registrations.every((row: { customerUserId: string }) => row.customerUserId === c1!.id)).toBe(true);
  });

  it('B-02 knowledge: a customer sees only PUBLISHED + PUBLIC', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const category = await owner.agent.post('/api/v1/knowledge/categories').set(auth).send({ name: 'W3' }).expect(201);
    const publicArticle = await owner.agent.post('/api/v1/knowledge/articles').set(auth).send({
      categoryId: category.body.data.id, title: 'Public guide', bodyMarkdown: 'public', visibility: 'PUBLIC',
    }).expect(201);
    await owner.agent.post(`/api/v1/knowledge/articles/${publicArticle.body.data.id}/publish`).set(auth).send({}).expect(201);

    const internal = await owner.agent.post('/api/v1/knowledge/articles').set(auth).send({
      categoryId: category.body.data.id, title: 'Internal guide', bodyMarkdown: 'internal', visibility: 'INTERNAL',
    }).expect(201);
    await owner.agent.post(`/api/v1/knowledge/articles/${internal.body.data.id}/publish`).set(auth).send({}).expect(201);

    const draft = await owner.agent.post('/api/v1/knowledge/articles').set(auth).send({
      categoryId: category.body.data.id, title: 'Draft guide', bodyMarkdown: 'draft', visibility: 'PUBLIC',
    }).expect(201);

    const customer = await login(server, customerEmail);
    const list = await customer.agent.get('/api/v1/knowledge/articles?pageSize=100').expect(200);
    const ids = list.body.data.map((row: { id: string }) => row.id);
    expect(ids).toContain(publicArticle.body.data.id);
    expect(ids).not.toContain(internal.body.data.id);
    expect(ids).not.toContain(draft.body.data.id);
    await customer.agent.get(`/api/v1/knowledge/articles/${internal.body.data.id}`).expect(404);
    await customer.agent.get(`/api/v1/knowledge/articles/${draft.body.data.id}`).expect(404);
  });

  it('B-04 file permissions: customer case and technician assigned work order can presign', async () => {
    const customer = await login(server, customerEmail);
    const own = await customer.agent.post('/api/v1/files/presign').set('x-csrf-token', customer.csrf).send({
      purpose: 'case-attachment', fileName: 'own.txt', mimeType: 'text/plain', sizeBytes: 10,
      entityType: 'case', entityId: ownCaseId,
    }).expect(201);
    expect(own.body.data.uploadUrl).toBeTruthy();
    await customer.agent.post('/api/v1/files/presign').set('x-csrf-token', customer.csrf).send({
      purpose: 'case-attachment', fileName: 'foreign.txt', mimeType: 'text/plain', sizeBytes: 10,
      entityType: 'case', entityId: foreignCaseId,
    }).expect(404);

    const technician = await login(server, technicianEmail);
    const assigned = await technician.agent.post('/api/v1/files/presign').set('x-csrf-token', technician.csrf).send({
      purpose: 'case-attachment', fileName: 'job.txt', mimeType: 'text/plain', sizeBytes: 10,
      entityType: 'work_order', entityId: assignedWorkOrderId,
    }).expect(201);
    expect(assigned.body.data.uploadUrl).toBeTruthy();
    await technician.agent.post('/api/v1/files/presign').set('x-csrf-token', technician.csrf).send({
      purpose: 'case-attachment', fileName: 'other.txt', mimeType: 'text/plain', sizeBytes: 10,
      entityType: 'work_order', entityId: foreignWorkOrderId,
    }).expect(404);
  });

  it('F-15 eligibility: own registration returns 200, foreign returns 404, expired is ineligible', async () => {
    const customer = await login(server, 'customer1@example.test', 'Aftercare!2026');
    const [c1] = await db.select({ id: users.id, organizationId: users.organizationId }).from(users).where(eq(users.email, 'customer1@example.test')).limit(1);
    const [c2] = await db.select({ id: users.id }).from(users).where(eq(users.email, 'customer2@example.test')).limit(1);
    const [own] = await db.select({ id: productRegistrations.id }).from(productRegistrations)
      .where(eq(productRegistrations.customerUserId, c1!.id)).limit(1);
    const [foreign] = await db.select({ id: productRegistrations.id }).from(productRegistrations)
      .where(eq(productRegistrations.customerUserId, c2!.id)).limit(1);
    const active = await customer.agent.get(`/api/v1/warranty/registrations/${own!.id}/eligibility?category=REPAIR`).expect(200);
    expect(typeof active.body.data.eligible).toBe('boolean');
    await customer.agent.get(`/api/v1/warranty/registrations/${foreign!.id}/eligibility?category=REPAIR`).expect(404);

    // Create an expired registration for customer1 on an unregistered product.
    const used = await db.select({ productId: productRegistrations.productId }).from(productRegistrations)
      .where(eq(productRegistrations.organizationId, c1!.organizationId));
    const usedIds = new Set(used.map((row) => row.productId));
    const [freeProduct] = (await db.select({ id: products.id }).from(products)
      .where(eq(products.organizationId, c1!.organizationId))).filter((row) => !usedIds.has(row.id));
    const [policy] = await db.select({ id: warrantyPolicies.id }).from(warrantyPolicies)
      .where(eq(warrantyPolicies.organizationId, c1!.organizationId)).limit(1);
    expect(freeProduct && policy).toBeTruthy();
    const regId = randomUUID();
    const warrantyId = randomUUID();
    await db.insert(productRegistrations).values({
      id: regId, organizationId: c1!.organizationId, productId: freeProduct!.id, customerUserId: c1!.id,
      purchaseDate: '2018-01-01', status: 'ACTIVE', warrantyStartDate: '2018-01-01', warrantyEndDate: '2020-01-01',
    });
    await db.insert(warrantyRegistrations).values({
      id: warrantyId, organizationId: c1!.organizationId, productRegistrationId: regId, policyId: policy!.id,
      startDate: '2018-01-01', endDate: '2020-01-01', status: 'EXPIRED', source: 'AUTO',
    });
    try {
      const expired = await customer.agent.get(`/api/v1/warranty/registrations/${regId}/eligibility?category=REPAIR`).expect(200);
      expect(expired.body.data.eligible).toBe(false);
      expect(expired.body.data.reasons.some((reason: { code: string }) => reason.code === 'WARRANTY_EXPIRED')).toBe(true);
    } finally {
      await db.delete(warrantyRegistrations).where(eq(warrantyRegistrations.id, warrantyId));
      await db.delete(productRegistrations).where(eq(productRegistrations.id, regId));
    }
  });

  it('F-17 webhooks: route is mounted and private/reserved targets are rejected', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    for (const url of ['http://169.254.169.254/x', 'http://100.64.0.1/x', 'http://localhost:9999/x', 'http://[fc00::1]/x']) {
      const response = await owner.agent.post('/api/v1/webhooks').set(auth).send({ url, events: ['case.created'] });
      expect(response.status, `${url} -> ${response.status}`).toBe(400);
    }
    const created = await owner.agent.post('/api/v1/webhooks').set(auth).send({ url: receiverUrl, events: ['case.created'] }).expect(201);
    expect(created.body.data.secret).toBeTruthy();
    await owner.agent.delete(`/api/v1/webhooks/${created.body.data.id}`).set(auth).expect(204);
  });
});
