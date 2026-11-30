import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  auditLogs,
  brands,
  caseAttachments,
  caseComments,
  caseStatusHistory,
  db,
  hashPassword,
  inventoryMovements,
  inventoryReservations,
  invitations,
  notificationPreferences,
  notifications,
  organizations,
  outboxEvents,
  passwordResetTokens,
  productCategories,
  productDocuments,
  productModels,
  productRegistrations,
  products,
  repairDiagnoses,
  repairResults,
  roles,
  serviceAppointments,
  serviceCases,
  serviceReports,
  sessions,
  slaInstances,
  technicianAssignments,
  userRoles,
  users,
  warrantyClaims,
  warrantyDecisions,
  warrantyRegistrations,
  workOrderParts,
  workOrders,
  workOrderStatusHistory,
  workOrderTasks,
} from '@aftercare/db';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/bootstrap.js';

export interface TestApp {
  app: INestApplication;
  server: ReturnType<INestApplication['getHttpServer']>;
}

export const PASSWORD = 'CorrectHorse!2026';

export async function createApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return { app, server: app.getHttpServer() };
}

export async function closeApp(app: INestApplication | undefined): Promise<void> {
  if (!app) return;
  await app.close();
}

export async function createOrganization(label: string): Promise<string> {
  const id = randomUUID();
  const suffix = randomUUID().slice(0, 8);
  await db.insert(organizations).values({
    id,
    name: `${label} ${suffix}`,
    slug: `${label}-${suffix}`,
    timezone: 'Asia/Bangkok',
    currency: 'THB',
    status: 'ACTIVE',
  });
  return id;
}

async function systemRoleId(key: string): Promise<string> {
  const [row] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(and(eq(roles.key, key), isNull(roles.organizationId)))
    .limit(1);
  if (!row) throw new Error(`System role ${key} is missing; identity catalog did not seed`);
  return row.id;
}

export async function createUser(
  organizationId: string,
  email: string,
  options: { roleKey?: string; status?: string; password?: string } = {},
): Promise<string> {
  const id = randomUUID();
  await db.insert(users).values({
    id,
    organizationId,
    email,
    passwordHash: hashPassword(options.password ?? PASSWORD),
    firstName: 'Test',
    lastName: 'User',
    status: options.status ?? 'ACTIVE',
    timezone: 'Asia/Bangkok',
  });

  if (options.roleKey) {
    await db.insert(userRoles).values({
      userId: id,
      roleId: await systemRoleId(options.roleKey),
      assignedBy: null,
    });
  }
  return id;
}

export async function cleanupOrganization(organizationId: string): Promise<void> {
  await db.delete(auditLogs).where(eq(auditLogs.organizationId, organizationId));
  await db.delete(outboxEvents).where(eq(outboxEvents.organizationId, organizationId));
  await db.delete(notifications).where(eq(notifications.organizationId, organizationId));
  await db.delete(notificationPreferences).where(eq(notificationPreferences.organizationId, organizationId));
  await db.delete(serviceReports).where(eq(serviceReports.organizationId, organizationId));
  await db.delete(technicianAssignments).where(eq(technicianAssignments.organizationId, organizationId));
  await db.delete(inventoryReservations).where(eq(inventoryReservations.organizationId, organizationId));
  await db.delete(inventoryMovements).where(eq(inventoryMovements.organizationId, organizationId));
  await db.delete(workOrderParts).where(eq(workOrderParts.organizationId, organizationId));
  await db.delete(workOrderTasks).where(eq(workOrderTasks.organizationId, organizationId));
  await db.delete(workOrderStatusHistory).where(eq(workOrderStatusHistory.organizationId, organizationId));
  await db.delete(caseAttachments).where(eq(caseAttachments.organizationId, organizationId));
  await db.delete(caseComments).where(eq(caseComments.organizationId, organizationId));
  await db.delete(caseStatusHistory).where(eq(caseStatusHistory.organizationId, organizationId));
  await db.delete(repairDiagnoses).where(eq(repairDiagnoses.organizationId, organizationId));
  await db.delete(repairResults).where(eq(repairResults.organizationId, organizationId));
  await db.delete(serviceAppointments).where(eq(serviceAppointments.organizationId, organizationId));
  await db.delete(slaInstances).where(eq(slaInstances.organizationId, organizationId));
  await db.delete(warrantyDecisions).where(eq(warrantyDecisions.organizationId, organizationId));
  await db.delete(warrantyClaims).where(eq(warrantyClaims.organizationId, organizationId));
  await db.delete(warrantyRegistrations).where(eq(warrantyRegistrations.organizationId, organizationId));
  await db.delete(productRegistrations).where(eq(productRegistrations.organizationId, organizationId));
  await db.delete(workOrders).where(eq(workOrders.organizationId, organizationId));
  await db.delete(serviceCases).where(eq(serviceCases.organizationId, organizationId));
  await db.delete(productDocuments).where(eq(productDocuments.organizationId, organizationId));
  await db.delete(products).where(eq(products.organizationId, organizationId));
  await db.delete(productModels).where(eq(productModels.organizationId, organizationId));
  await db.delete(productCategories).where(eq(productCategories.organizationId, organizationId));
  await db.delete(brands).where(eq(brands.organizationId, organizationId));

  const orgUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.organizationId, organizationId));
  const userIds = orgUsers.map((row) => row.id);

  if (userIds.length > 0) {
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
    await db.delete(passwordResetTokens).where(inArray(passwordResetTokens.userId, userIds));
    await db.delete(userRoles).where(inArray(userRoles.userId, userIds));
  }
  await db.delete(invitations).where(eq(invitations.organizationId, organizationId));
  await db.delete(users).where(eq(users.organizationId, organizationId));
  await db.delete(roles).where(eq(roles.organizationId, organizationId));
  await db.delete(organizations).where(eq(organizations.id, organizationId));
}

function csrfFrom(setCookie: string[] | string | undefined): string {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const header of headers) {
    const match = /aftercare_csrf=([^;]+)/.exec(header);
    if (match) return match[1]!;
  }
  throw new Error('aftercare_csrf cookie was not set');
}

export interface LoggedIn {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  body: { data: Record<string, unknown> };
}

export async function login(
  server: TestApp['server'],
  email: string,
  password = PASSWORD,
): Promise<LoggedIn> {
  const agent = request.agent(server);
  const response = await agent
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);
  return {
    agent,
    csrf: csrfFrom(response.headers['set-cookie']),
    body: response.body as { data: Record<string, unknown> },
  };
}

export { request };
