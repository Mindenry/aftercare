import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  caseAttachments,
  db,
  files,
  technicians,
  users,
  workOrders,
} from '@aftercare/db';
import { cleanupOrganization, closeApp, createApp, createOrganization, createUser, login, type TestApp } from './helpers';

const sha = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');

describe('F-18/D-05 customer upload completion', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let org: string;
  let ownerEmail: string;
  let customerEmail: string;
  let otherCustomerEmail: string;
  let technicianEmail: string;
  let customerId: string;
  let caseId: string;
  let assignedWorkOrderId: string;
  const fileIds: string[] = [];

  beforeAll(async () => {
    ({ app, server } = await createApp());
    org = await createOrganization('f18');
    ownerEmail = `f18-owner-${randomUUID().slice(0, 8)}@example.test`;
    customerEmail = `f18-customer-${randomUUID().slice(0, 8)}@example.test`;
    otherCustomerEmail = `f19-other-${randomUUID().slice(0, 8)}@example.test`;
    technicianEmail = `f18-tech-${randomUUID().slice(0, 8)}@example.test`;
    await createUser(org, ownerEmail, { roleKey: 'ORG_OWNER' });
    customerId = await createUser(org, customerEmail, { roleKey: 'CUSTOMER' });
    await createUser(org, otherCustomerEmail, { roleKey: 'CUSTOMER' });
    const techUserId = await createUser(org, technicianEmail, { roleKey: 'TECHNICIAN' });

    const owner = await login(server, ownerEmail);
    caseId = (await owner.agent.post('/api/v1/cases').set('x-csrf-token', owner.csrf)
      .send({ customerUserId: customerId, subject: 'Upload case', category: 'REPAIR', priority: 'LOW' }).expect(201)).body.data.id;

    const technicianId = randomUUID();
    await db.insert(technicians).values({
      id: technicianId, organizationId: org, userId: techUserId, employeeCode: `F18-${randomUUID().slice(0, 6)}`,
    });
    assignedWorkOrderId = randomUUID();
    await db.insert(workOrders).values({
      id: assignedWorkOrderId, organizationId: org, woNumber: `F18-${randomUUID().slice(0, 6)}`,
      caseId, technicianId, title: 'Assigned upload', status: 'ASSIGNED', priority: 'LOW',
    });
  });

  afterAll(async () => {
    for (const id of fileIds) await db.delete(caseAttachments).where(eq(caseAttachments.fileId, id));
    for (const id of fileIds) await db.delete(files).where(eq(files.id, id));
    await db.delete(workOrders).where(eq(workOrders.organizationId, org));
    await db.delete(technicians).where(eq(technicians.organizationId, org));
    await cleanupOrganization(org);
    await closeApp(app);
  });

  it('customer presign -> PUT -> complete 201 -> attach -> download with matching SHA-256', async () => {
    const customer = await login(server, customerEmail);
    const payload = Buffer.from('F-18 customer attachment payload\n', 'utf8');

    const presign = await customer.agent.post('/api/v1/files/presign').set('x-csrf-token', customer.csrf).send({
      purpose: 'case-attachment', fileName: 'customer-proof.txt', mimeType: 'text/plain',
      sizeBytes: payload.length, entityType: 'case', entityId: caseId,
    }).expect(201);
    fileIds.push(presign.body.data.fileId);

    const put = await fetch(presign.body.data.uploadUrl, {
      method: 'PUT',
      headers: { ...presign.body.data.headers, 'content-type': 'text/plain' },
      body: payload,
    });
    expect(put.status).toBe(200);

    // The regression: this used to return 404 because the file was not yet attached.
    const completed = await customer.agent.post('/api/v1/files/complete').set('x-csrf-token', customer.csrf)
      .send({ fileId: presign.body.data.fileId }).expect(201);
    expect(completed.body.data.id).toBe(presign.body.data.fileId);

    await customer.agent.post(`/api/v1/portal/cases/${caseId}/attachments`).set('x-csrf-token', customer.csrf)
      .send({ fileIds: [presign.body.data.fileId] }).expect(201);

    const url = await customer.agent.get(`/api/v1/files/${presign.body.data.fileId}/download-url`).expect(200);
    const download = await fetch(url.body.data.url);
    expect(download.status).toBe(200);
    const downloaded = Buffer.from(await download.arrayBuffer());
    expect(sha(downloaded)).toBe(sha(payload));
  });

  it('customer cannot complete a file uploaded by someone else', async () => {
    const foreignId = randomUUID();
    fileIds.push(foreignId);
    const [owner] = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, ownerEmail)).limit(1);
    await db.insert(files).values({
      id: foreignId, organizationId: org, storageKey: `f18/${foreignId}.txt`, bucket: 'aftercare',
      originalName: 'owner.txt', mimeType: 'text/plain', sizeBytes: 4, uploadedBy: owner!.id,
    });
    const customer = await login(server, customerEmail);
    await customer.agent.post('/api/v1/files/complete').set('x-csrf-token', customer.csrf)
      .send({ fileId: foreignId }).expect(404);
  });

  it('F-19: another user cannot complete someone else presigned intent; owner repeat stays stable', async () => {
    const ownerLogin = await login(server, customerEmail);
    const payload = Buffer.from('F-19 intent ownership\n', 'utf8');
    const presign = await ownerLogin.agent.post('/api/v1/files/presign').set('x-csrf-token', ownerLogin.csrf).send({
      purpose: 'case-attachment', fileName: 'f19.txt', mimeType: 'text/plain',
      sizeBytes: payload.length, entityType: 'case', entityId: caseId,
    }).expect(201);
    const fileId = presign.body.data.fileId;
    fileIds.push(fileId);
    const put = await fetch(presign.body.data.uploadUrl, {
      method: 'PUT',
      headers: { ...presign.body.data.headers, 'content-type': 'text/plain' },
      body: payload,
    });
    expect(put.status).toBe(200);

    const other = await login(server, otherCustomerEmail);
    await other.agent.post('/api/v1/files/complete').set('x-csrf-token', other.csrf)
      .send({ fileId }).expect(404);
    const before = await db.select({ id: files.id }).from(files).where(eq(files.id, fileId));
    expect(before).toHaveLength(0);

    const completed = await ownerLogin.agent.post('/api/v1/files/complete').set('x-csrf-token', ownerLogin.csrf)
      .send({ fileId }).expect(201);
    expect(completed.body.data.id).toBe(fileId);
    const [row] = await db.select({ uploadedBy: files.uploadedBy }).from(files).where(eq(files.id, fileId)).limit(1);
    expect(row?.uploadedBy).toBe(customerId);

    // Repeat completion by the owner is idempotent and keeps ownership.
    const repeated = await ownerLogin.agent.post('/api/v1/files/complete').set('x-csrf-token', ownerLogin.csrf)
      .send({ fileId }).expect(201);
    expect(repeated.body.data.id).toBe(fileId);
    const rows = await db.select({ id: files.id, uploadedBy: files.uploadedBy }).from(files).where(eq(files.id, fileId));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.uploadedBy).toBe(customerId);
  });

  it('technician presign -> PUT -> complete still works for an assigned work order', async () => {
    const technician = await login(server, technicianEmail);
    const payload = Buffer.from('technician photo bytes\n', 'utf8');
    const presign = await technician.agent.post('/api/v1/files/presign').set('x-csrf-token', technician.csrf).send({
      purpose: 'case-attachment', fileName: 'tech-proof.txt', mimeType: 'text/plain',
      sizeBytes: payload.length, entityType: 'work_order', entityId: assignedWorkOrderId,
    }).expect(201);
    fileIds.push(presign.body.data.fileId);
    const put = await fetch(presign.body.data.uploadUrl, {
      method: 'PUT',
      headers: { ...presign.body.data.headers, 'content-type': 'text/plain' },
      body: payload,
    });
    expect(put.status).toBe(200);
    await technician.agent.post('/api/v1/files/complete').set('x-csrf-token', technician.csrf)
      .send({ fileId: presign.body.data.fileId }).expect(201);
  });
});
