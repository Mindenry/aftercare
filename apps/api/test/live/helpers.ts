import 'reflect-metadata';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { eq, inArray, like, or } from 'drizzle-orm';
import {
  auditLogs,
  caseAttachments,
  caseComments,
  caseStatusHistory,
  db,
  inventoryReservations,
  notificationPreferences,
  notifications,
  outboxEvents,
  passwordResetTokens,
  repairDiagnoses,
  repairResults,
  serviceAppointments,
  serviceCases,
  serviceReports,
  sessions,
  slaInstances,
  technicianAssignments,
  userRoles,
  users,
  workOrderParts,
  workOrderStatusHistory,
  workOrderTasks,
  workOrders,
} from '@aftercare/db';

/**
 * Live HTTP target. These tests talk to a running API process, not an
 * in-process Nest app, so they catch wiring, middleware and boot problems that
 * the unit harness cannot.
 */
export const BASE_URL = process.env.API_URL ?? 'http://localhost:3001';
export const SEEDED_PASSWORD = 'Aftercare!2026';

export const SEEDED_ACCOUNTS = {
  owner: 'owner@meridian.test',
  admin: 'admin@meridian.test',
  manager: 'manager@meridian.test',
  agent: 'agent@meridian.test',
  dispatcher: 'dispatcher@meridian.test',
  tech1: 'tech1@meridian.test',
  tech2: 'tech2@meridian.test',
  warehouse: 'warehouse@meridian.test',
  warranty: 'warranty@meridian.test',
  customer1: 'customer1@example.test',
  customer2: 'customer2@example.test',
  customer3: 'customer3@example.test',
} as const;

export interface LiveSession {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  user: {
    id: string;
    email: string;
    organizationId: string;
    roles: string[];
    permissions: string[];
  };
}

export async function login(
  email: string,
  password = SEEDED_PASSWORD,
): Promise<LiveSession> {
  const agent = request.agent(BASE_URL);
  const response = await agent
    .post('/api/v1/auth/login')
    .send({ email, password });

  if (response.status !== 200) {
    throw new Error(
      `Login failed for ${email}: ${response.status} ${JSON.stringify(response.body)}. ` +
        'Is the demo seed loaded and the API on ' + BASE_URL + '?',
    );
  }

  const csrfResponse = await agent.get('/api/v1/auth/csrf');
  if (csrfResponse.status !== 200) {
    throw new Error(`CSRF bootstrap failed: ${csrfResponse.status}`);
  }

  return {
    agent,
    csrf: csrfResponse.body.data.csrfToken as string,
    user: response.body.data as LiveSession['user'],
  };
}

export async function requireReady(): Promise<void> {
  const response = await request(BASE_URL).get('/health/ready');
  if (response.status !== 200) {
    throw new Error(
      `API is not ready at ${BASE_URL}/health/ready: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }
}

/** A case row inserted straight into MySQL, used when the API cannot create one. */
export async function insertCaseFixture(
  organizationId: string,
  customerUserId: string,
  createdBy: string,
  status = 'NEW',
): Promise<string> {
  const id = randomUUID();
  await db.insert(serviceCases).values({
    id,
    organizationId,
    caseNumber: `QA-${randomUUID().slice(0, 8).toUpperCase()}`,
    customerUserId,
    subject: 'QA fixture case',
    category: 'REPAIR',
    priority: 'LOW',
    status,
    source: 'PHONE',
    createdBy,
  });
  await db.insert(caseStatusHistory).values({
    id: randomUUID(),
    organizationId,
    caseId: id,
    fromStatus: null,
    toStatus: status,
    changedBy: createdBy,
  });
  return id;
}

export async function deleteCaseCascade(id: string): Promise<void> {
  await db.delete(caseAttachments).where(eq(caseAttachments.caseId, id));
  await db.delete(caseComments).where(eq(caseComments.caseId, id));
  await db.delete(caseStatusHistory).where(eq(caseStatusHistory.caseId, id));
  await db.delete(slaInstances).where(eq(slaInstances.caseId, id));
  await db.delete(notifications).where(like(notifications.link, `%${id}%`));
  await db.delete(outboxEvents).where(eq(outboxEvents.aggregateId, id));
  await db.delete(auditLogs).where(eq(auditLogs.entityId, id));
  await db.delete(serviceCases).where(eq(serviceCases.id, id));
}

export async function deleteWorkOrderCascade(id: string): Promise<void> {
  await db.delete(serviceAppointments).where(eq(serviceAppointments.workOrderId, id));
  await db.delete(technicianAssignments).where(eq(technicianAssignments.workOrderId, id));
  await db.delete(inventoryReservations).where(eq(inventoryReservations.workOrderId, id));
  await db.delete(workOrderParts).where(eq(workOrderParts.workOrderId, id));
  await db.delete(workOrderTasks).where(eq(workOrderTasks.workOrderId, id));
  await db.delete(repairDiagnoses).where(eq(repairDiagnoses.workOrderId, id));
  await db.delete(repairResults).where(eq(repairResults.workOrderId, id));
  await db.delete(serviceReports).where(eq(serviceReports.workOrderId, id));
  await db.delete(workOrderStatusHistory).where(eq(workOrderStatusHistory.workOrderId, id));
  await db.delete(notifications).where(like(notifications.link, `%${id}%`));
  await db.delete(outboxEvents).where(eq(outboxEvents.aggregateId, id));
  await db.delete(auditLogs).where(eq(auditLogs.entityId, id));
  await db.delete(workOrders).where(eq(workOrders.id, id));
}

/** Removes a disposable organisation created through POST /auth/register. */
export async function deleteOrganizationCascade(organizationId: string): Promise<void> {
  const orgUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.organizationId, organizationId));
  const userIds = orgUsers.map((row) => row.id);

  if (userIds.length > 0) {
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
    await db.delete(passwordResetTokens).where(inArray(passwordResetTokens.userId, userIds));
    await db.delete(userRoles).where(inArray(userRoles.userId, userIds));
    await db.delete(notificationPreferences).where(inArray(notificationPreferences.userId, userIds));
  }
  await db.delete(auditLogs).where(eq(auditLogs.organizationId, organizationId));
  await db.delete(outboxEvents).where(eq(outboxEvents.organizationId, organizationId));
  await db.delete(notifications).where(eq(notifications.organizationId, organizationId));
  await db.delete(users).where(eq(users.organizationId, organizationId));
  const { organizations } = await import('@aftercare/db');
  await db.delete(organizations).where(eq(organizations.id, organizationId));
}

/** Finds a seeded row id through the API so tests do not hard-code UUIDs. */
export async function findSeededId(
  session: LiveSession,
  path: string,
  predicate: (row: Record<string, unknown>) => boolean,
): Promise<string> {
  const response = await session.agent.get(path);
  if (response.status !== 200) {
    throw new Error(`GET ${path} returned ${response.status}`);
  }
  const rows = Array.isArray(response.body.data)
    ? (response.body.data as Array<Record<string, unknown>>)
    : ((response.body.data as { rows?: Array<Record<string, unknown>> }).rows ?? []);
  const row = rows.find(predicate);
  if (!row || typeof row.id !== 'string') {
    throw new Error(`No row from ${path} matched the predicate`);
  }
  return row.id;
}

export { request };
