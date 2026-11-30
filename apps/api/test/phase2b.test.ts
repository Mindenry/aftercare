import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  aiEvaluations,
  aiExecutions,
  aiModels,
  aiProviders,
  aiSessions,
  aiToolCalls,
  businessCalendars,
  businessHolidays,
  caseAttachments,
  db,
  documentVersions,
  escalationRules,
  files,
  inventoryBalances,
  inventoryMovements,
  inventoryReservations,
  inventoryTransfers,
  knowledgeArticles,
  knowledgeCategories,
  knowledgeDocuments,
  notificationDeliveries,
  organizations,
  parts,
  productDocuments,
  serviceCases,
  serviceFeedback,
  slaPolicies,
  slaInstances,
  users,
  warehouseLocations,
  warehouses,
  webhookEndpoints,
  workOrders,
} from '@aftercare/db';
import { cleanupOrganization, closeApp, createApp, createOrganization, createUser, login, type TestApp } from './helpers';
import { addBusinessMinutes, type BusinessCalendar } from '../src/sla/business-time';

async function cleanupPhase2bOrg(organizationId: string): Promise<void> {
  await db.delete(aiEvaluations).where(eq(aiEvaluations.organizationId, organizationId));
  await db.delete(aiToolCalls).where(eq(aiToolCalls.organizationId, organizationId));
  await db.delete(aiExecutions).where(eq(aiExecutions.organizationId, organizationId));
  await db.delete(aiSessions).where(eq(aiSessions.organizationId, organizationId));
  await db.delete(aiModels).where(eq(aiModels.organizationId, organizationId));
  await db.delete(aiProviders).where(eq(aiProviders.organizationId, organizationId));
  await db.delete(notificationDeliveries).where(eq(notificationDeliveries.organizationId, organizationId));
  await db.delete(webhookEndpoints).where(eq(webhookEndpoints.organizationId, organizationId));
  await db.delete(escalationRules).where(eq(escalationRules.organizationId, organizationId));
  await db.delete(slaInstances).where(eq(slaInstances.organizationId, organizationId));
  await db.delete(slaPolicies).where(eq(slaPolicies.organizationId, organizationId));
  await db.delete(businessHolidays).where(eq(businessHolidays.organizationId, organizationId));
  await db.delete(businessCalendars).where(eq(businessCalendars.organizationId, organizationId));
  await db.delete(inventoryTransfers).where(eq(inventoryTransfers.organizationId, organizationId));
  await db.delete(inventoryMovements).where(eq(inventoryMovements.organizationId, organizationId));
  await db.delete(inventoryReservations).where(eq(inventoryReservations.organizationId, organizationId));
  await db.delete(inventoryBalances).where(eq(inventoryBalances.organizationId, organizationId));
  await db.delete(parts).where(eq(parts.organizationId, organizationId));
  await db.delete(warehouseLocations).where(eq(warehouseLocations.organizationId, organizationId));
  await db.delete(warehouses).where(eq(warehouses.organizationId, organizationId));
  await db.delete(documentVersions).where(eq(documentVersions.organizationId, organizationId));
  await db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.organizationId, organizationId));
  await db.delete(knowledgeArticles).where(eq(knowledgeArticles.organizationId, organizationId));
  await db.delete(knowledgeCategories).where(eq(knowledgeCategories.organizationId, organizationId));
  await db.delete(caseAttachments).where(eq(caseAttachments.organizationId, organizationId));
  await db.delete(productDocuments).where(eq(productDocuments.organizationId, organizationId));
  await db.delete(files).where(eq(files.organizationId, organizationId));
  await cleanupOrganization(organizationId);
}

describe('phase 2b wave A+B', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let org: string;
  let ownerEmail: string;
  let customerEmail: string;
  let customerId: string;
  let workOrderId: string;
  let warehouseId: string;
  let warehouse2Id: string;
  let partId: string;
  let calendarId: string;
  let policyId: string;
  let caseId: string;
  let articleId: string;
  let webhookServer: Server;
  let webhookUrl: string;
  const webhookBodies: Array<{ body: string; signature: string; timestamp: string; event: string }> = [];

  beforeAll(async () => {
    ({ app, server } = await createApp());
    org = await createOrganization('p2b');
    ownerEmail = `p2b-owner-${randomUUID().slice(0, 8)}@example.test`;
    customerEmail = `p2b-customer-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(org, ownerEmail, { roleKey: 'ORG_OWNER' });
    customerId = await createUser(org, customerEmail, { roleKey: 'CUSTOMER' });

    workOrderId = randomUUID();
    await db.insert(workOrders).values({
      id: workOrderId, organizationId: org, woNumber: `WO-P2B-${randomUUID().slice(0, 6)}`,
      title: 'Phase 2b fixture work order', status: 'IN_PROGRESS', priority: 'MEDIUM',
    });

    webhookServer = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk as Buffer));
      req.on('end', () => {
        webhookBodies.push({
          body: Buffer.concat(chunks).toString('utf8'),
          signature: String(req.headers['x-aftercare-signature'] ?? ''),
          timestamp: String(req.headers['x-aftercare-timestamp'] ?? ''),
          event: String(req.headers['x-aftercare-event'] ?? ''),
        });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((resolve) => webhookServer.listen(0, '127.0.0.1', resolve));
    const address = webhookServer.address();
    webhookUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/hook`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => webhookServer.close(() => resolve()));
    await cleanupPhase2bOrg(org);
    await closeApp(app);
  });

  it('inventory: receive, issue, reserve, consume, transfer, adjust, low-stock', async () => {
    const owner = await login(server, ownerEmail);
    const auth = (extra: Record<string, string> = {}) => ({ 'x-csrf-token': owner.csrf, ...extra });

    warehouseId = (await owner.agent.post('/api/v1/inventory/warehouses').set(auth()).send({ code: 'WH1', name: 'Main' }).expect(201)).body.data.id;
    warehouse2Id = (await owner.agent.post('/api/v1/inventory/warehouses').set(auth()).send({ code: 'WH2', name: 'Branch' }).expect(201)).body.data.id;
    await owner.agent.post(`/api/v1/inventory/warehouses/${warehouseId}/locations`).set(auth()).send({ code: 'A1', name: 'Aisle 1' }).expect(201);
    const part = await owner.agent.post('/api/v1/inventory/parts').set(auth()).send({
      sku: 'P2B-FILTER', name: 'Filter', unit: 'pcs', unitCost: '120.00', reorderPoint: 10, reorderQty: 25,
    }).expect(201);
    partId = part.body.data.id;

    const receipt = await owner.agent.post('/api/v1/inventory/movements').set(auth({ 'idempotency-key': 'p2b-receipt-1' })).send({
      warehouseId, partId, type: 'RECEIPT', quantity: 10, unitCost: '120.00', note: 'Opening stock',
    }).expect(201);
    const replay = await owner.agent.post('/api/v1/inventory/movements').set(auth({ 'idempotency-key': 'p2b-receipt-1' })).send({
      warehouseId, partId, type: 'RECEIPT', quantity: 10, unitCost: '120.00', note: 'Opening stock',
    }).expect(201);
    expect(replay.body.data.id).toBe(receipt.body.data.id);
    expect(receipt.body.data.balance.quantityOnHand).toBe(10);

    await owner.agent.post('/api/v1/inventory/movements').set(auth({ 'idempotency-key': 'p2b-issue-1' })).send({
      warehouseId, partId, type: 'ISSUE', quantity: 2,
    }).expect(201);

    const reserved = await owner.agent.post('/api/v1/inventory/reservations').set(auth({ 'idempotency-key': 'p2b-reserve-1' })).send({
      warehouseId, partId, workOrderId, quantity: 3,
    }).expect(201);
    const reservationId = reserved.body.data.id;

    const consumed = await owner.agent.post(`/api/v1/inventory/reservations/${reservationId}/consume`).set(auth({ 'idempotency-key': 'p2b-consume-1' })).send({ quantity: 2 }).expect(201);
    expect(consumed.body.data.reservation.quantity).toBe(1);
    expect(consumed.body.data.movement.type).toBe('CONSUME');

    const released = await owner.agent.post(`/api/v1/inventory/reservations/${reservationId}/release`).set(auth()).send({ note: 'Job done' }).expect(201);
    expect(released.body.data.status).toBe('RELEASED');

    const transfer = await owner.agent.post('/api/v1/inventory/transfers').set(auth({ 'idempotency-key': 'p2b-transfer-1' })).send({
      fromWarehouseId: warehouseId, toWarehouseId: warehouse2Id, items: [{ partId, quantity: 2 }],
    }).expect(201);
    expect(transfer.body.data.status).toBe('IN_TRANSIT');
    const received = await owner.agent.post(`/api/v1/inventory/transfers/${transfer.body.data.id}/receive`).set(auth({ 'idempotency-key': 'p2b-receive-1' })).send({ note: 'Arrived' }).expect(201);
    expect(received.body.data.status).toBe('RECEIVED');
    expect(received.body.data.lines.filter((line: { type: string }) => line.type === 'TRANSFER_IN').length).toBe(1);

    await owner.agent.post('/api/v1/inventory/movements').set(auth({ 'idempotency-key': 'p2b-adjust-1' })).send({
      warehouseId, partId, type: 'ADJUSTMENT', quantity: -1, note: 'Damaged unit',
    }).expect(201);

    const oversell = await owner.agent.post('/api/v1/inventory/movements').set(auth({ 'idempotency-key': 'p2b-oversell-1' })).send({
      warehouseId, partId, type: 'ISSUE', quantity: 999,
    }).expect(409);
    expect(oversell.body.error.code).toBe('INSUFFICIENT_STOCK');

    const low = await owner.agent.get(`/api/v1/inventory/parts/low-stock?warehouseId=${warehouseId}`).expect(200);
    expect(low.body.data.some((row: { part: { id: string } }) => row.part.id === partId)).toBe(true);
    const suggestions = await owner.agent.get(`/api/v1/inventory/reorder-suggestions?warehouseId=${warehouseId}`).expect(200);
    expect(suggestions.body.data[0].suggestedQuantity).toBeGreaterThan(0);

    const balances = await owner.agent.get(`/api/v1/inventory/balances?warehouseId=${warehouseId}&partId=${partId}`).expect(200);
    expect(balances.body.data[0].quantityOnHand).toBe(3);
    await owner.agent.get('/api/v1/inventory/movements?pageSize=100').expect(200);
  });

  it('SLA: business minutes skip weekends and holidays', () => {
    const calendar: BusinessCalendar = { timezone: 'Asia/Bangkok', workdays: [1, 2, 3, 4, 5], startTime: '09:00:00', endTime: '18:00:00' };
    const friday1730 = new Date('2026-12-04T10:30:00.000Z');
    expect(addBusinessMinutes(friday1730, 120, calendar, new Set()).toISOString()).toBe('2026-12-07T03:30:00.000Z');
    expect(addBusinessMinutes(friday1730, 120, calendar, new Set(['2026-12-07'])).toISOString()).toBe('2026-12-08T03:30:00.000Z');
    const saturday = new Date('2026-12-05T05:00:00.000Z');
    expect(addBusinessMinutes(saturday, 60, calendar, new Set()).toISOString()).toBe('2026-12-07T03:00:00.000Z');
  });

  it('SLA: calendar, holiday, policy, escalation, instance pause/resume/recalculate', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const calendar = await owner.agent.post('/api/v1/sla/calendars').set(auth).send({
      name: 'Bangkok weekdays', timezone: 'Asia/Bangkok', workdays: [1, 2, 3, 4, 5], startTime: '09:00:00', endTime: '18:00:00', isDefault: 'true',
    }).expect(201);
    calendarId = calendar.body.data.id;
    await owner.agent.post(`/api/v1/sla/calendars/${calendarId}/holidays`).set(auth).send({ holidayDate: '2026-12-07', name: 'Test holiday' }).expect(201);

    const policy = await owner.agent.post('/api/v1/sla/policies').set(auth).send({
      name: 'HIGH 60/120', priority: 'HIGH', responseMinutes: 60, resolutionMinutes: 120, calendarId, appliesToCategory: 'REPAIR',
    }).expect(201);
    policyId = policy.body.data.id;
    await owner.agent.post(`/api/v1/sla/policies/${policyId}/escalations`).set(auth).send({
      level: 1, triggerAfterMinutes: 30, notifyRole: 'ORG_OWNER', action: 'NOTIFY_MANAGER',
    }).expect(201);

    const created = await owner.agent.post('/api/v1/cases').set(auth).send({
      customerUserId: customerId, subject: 'SLA business calendar probe', category: 'REPAIR', priority: 'HIGH',
    }).expect(201);
    caseId = created.body.data.id;
    expect(created.body.data.slaInstanceId).toBeTruthy();

    const instances = await owner.agent.get(`/api/v1/sla/instances?caseId=${caseId}`).expect(200);
    const instance = instances.body.data[0];
    expect(new Date(instance.resolutionDueAt).getTime()).toBeGreaterThan(Date.now());

    const paused = await owner.agent.post(`/api/v1/sla/instances/${instance.id}/pause`).set(auth).send({ reason: 'Waiting for parts' }).expect(201);
    expect(paused.body.data.pausedAt).toBeTruthy();
    const resumed = await owner.agent.post(`/api/v1/sla/instances/${instance.id}/resume`).set(auth).send({}).expect(201);
    expect(resumed.body.data.pausedAt).toBeNull();
    await owner.agent.post(`/api/v1/sla/instances/${instance.id}/recalculate`).set(auth).send({ reason: 'Policy check' }).expect(201);

    const sweep = await owner.agent.post('/api/v1/sla/sweep').set(auth).send({}).expect(201);
    expect(sweep.body.data).toHaveProperty('breached');
  });

  it('reports: real aggregates and CSV export round trip', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    for (const path of ['overview', 'cases', 'work-orders', 'sla', 'warranty', 'inventory', 'technicians', 'customers']) {
      await owner.agent.get(`/api/v1/reports/${path}?from=2026-11-01&to=2026-12-31`).expect(200);
    }
    const overview = await owner.agent.get('/api/v1/reports/overview?from=2026-11-01&to=2026-12-31').expect(200);
    expect(overview.body.data.cases.total).toBeGreaterThanOrEqual(1);

    const exported = await owner.agent.post('/api/v1/reports/export').set(auth).send({ type: 'cases', format: 'csv', filters: { from: '2026-11-01', to: '2026-12-31' } }).expect(202);
    const job = await owner.agent.get(`/api/v1/reports/exports/${exported.body.data.jobId}`).expect(200);
    expect(job.body.data.url).toBeTruthy();
    const csv = await fetch(job.body.data.url);
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain('group,count');
    await owner.agent.post('/api/v1/reports/export').set(auth).send({ type: 'cases', format: 'xlsx' }).expect(400);
  });

  it('knowledge: draft, publish, search, document, version, link to case, public read', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const category = await owner.agent.post('/api/v1/knowledge/categories').set(auth).send({ name: 'Repair guides' }).expect(201);
    const article = await owner.agent.post('/api/v1/knowledge/articles').set(auth).send({
      categoryId: category.body.data.id, title: 'Thermostat calibration', summary: 'How to calibrate',
      bodyMarkdown: 'Step one. Step two.', visibility: 'PUBLIC',
    }).expect(201);
    articleId = article.body.data.id;
    expect(article.body.data.status).toBe('DRAFT');

    await owner.agent.post(`/api/v1/knowledge/articles/${articleId}/publish`).set(auth).send({}).expect(201);
    const search = await owner.agent.get('/api/v1/knowledge/articles?search=Thermostat').expect(200);
    expect(search.body.data.length).toBeGreaterThanOrEqual(1);

    const fileId = randomUUID();
    await db.insert(files).values({
      id: fileId, organizationId: org, storageKey: `p2b/${fileId}.pdf`, bucket: 'aftercare',
      originalName: 'guide.pdf', mimeType: 'application/pdf', sizeBytes: 12, uploadedBy: null,
    });
    const document = await owner.agent.post(`/api/v1/knowledge/articles/${articleId}/documents`).set(auth).send({ fileId, title: 'Guide', kind: 'MANUAL' }).expect(201);
    await owner.agent.post(`/api/v1/knowledge/documents/${document.body.data.id}/versions`).set(auth).send({ fileId, changelog: 'v2' }).expect(201);
    await owner.agent.post(`/api/v1/knowledge/articles/${articleId}/link-case`).set(auth).send({ caseId }).expect(201);

    const orgRow = (await db.select({ slug: organizations.slug }).from(organizations).where(eq(organizations.id, org)).limit(1))[0]!;
    const publicList = await owner.agent.get(`/api/v1/public/knowledge?organization=${orgRow.slug}`).expect(200);
    expect(publicList.body.data.some((row: { id: string }) => row.id === articleId)).toBe(true);
    await owner.agent.get(`/api/v1/public/knowledge/${article.body.data.slug}?organization=${orgRow.slug}`).expect(200);

    await owner.agent.post(`/api/v1/knowledge/articles/${articleId}/archive`).set(auth).send({ reason: 'superseded' }).expect(201);
  });

  it('audit: list, read, export', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const list = await owner.agent.get('/api/v1/audit-logs?pageSize=10').expect(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    await owner.agent.get(`/api/v1/audit-logs/${list.body.data[0].id}`).expect(200);
    const exported = await owner.agent.post('/api/v1/audit-logs/export').set(auth).send({ from: '2026-11-01', to: '2026-12-31' }).expect(202);
    expect(exported.body.data.jobId).toBeTruthy();
  });

  it('webhooks and email adapters sign and deliver', async () => {
    const owner = await login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const created = await owner.agent.post('/api/v1/webhooks').set(auth).send({ url: webhookUrl, events: ['case.created'] }).expect(201);
    expect(created.body.data.secret).toBeTruthy();
    const webhookId = created.body.data.id;
    const list = await owner.agent.get('/api/v1/webhooks').expect(200);
    expect(JSON.stringify(list.body.data)).not.toContain(created.body.data.secret);
    await owner.agent.patch(`/api/v1/webhooks/${webhookId}`).set(auth).send({ events: ['case.created', 'work_order.completed'] }).expect(200);
    const rotated = await owner.agent.post(`/api/v1/webhooks/${webhookId}/rotate-secret`).set(auth).send({}).expect(201);
    expect(rotated.body.data.secret).not.toBe(created.body.data.secret);

    const testDelivery = await owner.agent.post(`/api/v1/webhooks/${webhookId}/test`).set(auth).send({}).expect(201);
    expect(testDelivery.body.data.delivered).toBe(true);
    expect(webhookBodies.length).toBe(1);
    const expected = createHmac('sha256', rotated.body.data.secret)
      .update(`${webhookBodies[0]!.timestamp}.${webhookBodies[0]!.body}`)
      .digest('hex');
    expect(webhookBodies[0]!.signature).toBe(`sha256=${expected}`);
    expect(webhookBodies[0]!.event).toBe('webhook.test');
  });

  it('AI: tools work while AI is disabled and chat degrades with 503', async () => {
    const owner = await login(server, ownerEmail);
    await owner.agent.get('/api/v1/ai/tools').expect(200);
    const readiness = await owner.agent.get('/api/v1/ai/readiness').expect(200);
    expect(readiness.body.data.enabled).toBe(false);
    const chat = await owner.agent.post('/api/v1/ai/chat').set('x-csrf-token', owner.csrf).send({ message: 'Summarise the case' }).expect(503);
    expect(chat.body.error.message).toBe('AI is not configured');
  });
});

describe('phase 2b portal on the demo seed', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  const SEEDED = 'Aftercare!2026';
  const createdWorkOrders: string[] = [];
  const createdPortalCases: string[] = [];

  beforeAll(async () => {
    ({ app, server } = await createApp());
  });
  afterAll(async () => {
    for (const id of createdWorkOrders) await db.delete(workOrders).where(eq(workOrders.id, id));
    for (const id of createdPortalCases) await db.delete(serviceCases).where(eq(serviceCases.id, id));
    await closeApp(app);
  });

  it('serves every portal surface for customer1 with own rows only', async () => {
    const customer = await login(server, 'customer1@example.test', SEEDED);
    const profile = await customer.agent.get('/api/v1/portal/profile').expect(200);
    expect(profile.body.data.email).toBe('customer1@example.test');
    await customer.agent.get('/api/v1/portal/summary').expect(200);
    const products = await customer.agent.get('/api/v1/portal/products?pageSize=100').expect(200);
    expect(products.body.data.length).toBeGreaterThan(0);
    await customer.agent.get(`/api/v1/portal/products/${products.body.data[0].id}`).expect(200);
    await customer.agent.get(`/api/v1/portal/products/${products.body.data[0].id}/documents`).expect(200);
    await customer.agent.get('/api/v1/portal/registrations').expect(200);
    const cases = await customer.agent.get('/api/v1/portal/cases?pageSize=100').expect(200);
    expect(cases.body.data.every((row: { customerUserId: string }) => row.customerUserId === profile.body.data.id)).toBe(true);
    await customer.agent.get('/api/v1/portal/appointments').expect(200);
    await customer.agent.get('/api/v1/portal/work-orders').expect(200);
    await customer.agent.get('/api/v1/portal/reports').expect(200);
    await customer.agent.get('/api/v1/portal/notifications').expect(200);
    await customer.agent.get('/api/v1/portal/knowledge').expect(200);

    const created = await customer.agent.post('/api/v1/portal/cases').set('x-csrf-token', customer.csrf).send({
      subject: 'Portal-created case', description: 'From the portal test', category: 'REPAIR',
    }).expect(201);
    const portalCaseId = created.body.data.id;
    createdPortalCases.push(portalCaseId);
    await customer.agent.post(`/api/v1/portal/cases/${portalCaseId}/comments`).set('x-csrf-token', customer.csrf).send({ body: 'Please call me' }).expect(201);
    await customer.agent.get(`/api/v1/portal/cases/${portalCaseId}?include=comments,attachments,workOrders`).expect(200);
  });

  it('confirms a completed work order and records feedback once', async () => {
    const customer = await login(server, 'customer1@example.test', SEEDED);
    const [customerRow] = await db.select({ id: users.id, organizationId: users.organizationId }).from(users).where(eq(users.email, 'customer1@example.test')).limit(1);
    const [ownCase] = await db.select({ id: serviceCases.id }).from(serviceCases)
      .where(and(eq(serviceCases.customerUserId, customerRow!.id), eq(serviceCases.organizationId, customerRow!.organizationId))).limit(1);
    expect(ownCase?.id).toBeTruthy();
    const woId = randomUUID();
    createdWorkOrders.push(woId);
    await db.insert(workOrders).values({
      id: woId, organizationId: customerRow!.organizationId, woNumber: `WO-PORTAL-${randomUUID().slice(0, 6)}`,
      caseId: ownCase!.id, title: 'Portal confirmation fixture', status: 'COMPLETED', priority: 'LOW', completedAt: new Date(),
    });

    await customer.agent.get(`/api/v1/portal/work-orders/${woId}?include=tasks,parts,report`).expect(200);
    const confirmed = await customer.agent.post(`/api/v1/portal/work-orders/${woId}/confirmation`).set('x-csrf-token', customer.csrf).send({ accepted: true }).expect(201);
    expect(confirmed.body.data.customerConfirmedAt).toBeTruthy();
    await customer.agent.post(`/api/v1/portal/work-orders/${woId}/feedback`).set('x-csrf-token', customer.csrf).send({ rating: 5, comment: 'Good work' }).expect(201);
    await customer.agent.post(`/api/v1/portal/work-orders/${woId}/feedback`).set('x-csrf-token', customer.csrf).send({ rating: 4 }).expect(409);
    await db.delete(serviceFeedback).where(eq(serviceFeedback.workOrderId, woId));
  });
});

