import type { Role } from './identity.js';

export const CASE_STATUSES = [
  'NEW',
  'TRIAGED',
  'APPROVED',
  'IN_PROGRESS',
  'WAITING_FOR_CUSTOMER',
  'WAITING_FOR_PARTS',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'CANCELLED',
  'REOPENED',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const WORK_ORDER_STATUSES = [
  'DRAFT',
  'READY',
  'ASSIGNED',
  'ACCEPTED',
  'EN_ROUTE',
  'ON_SITE',
  'IN_PROGRESS',
  'PAUSED',
  'PENDING_INSPECTION',
  'FAILED_INSPECTION',
  'REOPENED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const SEVERITIES = ['MINOR', 'MODERATE', 'MAJOR', 'CRITICAL'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INVENTORY_MOVEMENT_TYPES = [
  'RECEIPT',
  'ISSUE',
  'RESERVE',
  'RELEASE',
  'CONSUME',
  'RETURN',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'ADJUSTMENT',
] as const;
export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

const MANAGE: Role[] = ['ORG_OWNER', 'ORG_ADMIN', 'SERVICE_MANAGER'];
const AGENT: Role[] = ['CS_AGENT'];
const SYS: Role[] = ['PLATFORM_ADMIN'];

/**
 * Allowed case transitions and the roles that may perform them.
 * The API validates this map server-side; the UI only uses it to render actions.
 */
export const CASE_TRANSITIONS: Record<CaseStatus, Partial<Record<CaseStatus, Role[]>>> = {
  NEW: {
    TRIAGED: [...MANAGE, ...AGENT],
    REJECTED: [...MANAGE],
    CANCELLED: [...MANAGE, ...AGENT],
  },
  TRIAGED: {
    APPROVED: [...MANAGE],
    REJECTED: [...MANAGE],
    ESCALATED: [...MANAGE, ...AGENT],
    WAITING_FOR_CUSTOMER: [...MANAGE, ...AGENT],
    CANCELLED: [...MANAGE],
  },
  APPROVED: {
    IN_PROGRESS: [...MANAGE],
    WAITING_FOR_PARTS: [...MANAGE],
    CANCELLED: [...MANAGE],
  },
  IN_PROGRESS: {
    WAITING_FOR_CUSTOMER: [...MANAGE, ...AGENT],
    WAITING_FOR_PARTS: [...MANAGE],
    ESCALATED: [...MANAGE],
    RESOLVED: [...MANAGE],
    CANCELLED: [...MANAGE],
  },
  WAITING_FOR_CUSTOMER: {
    IN_PROGRESS: [...MANAGE, ...AGENT],
    RESOLVED: [...MANAGE],
    CANCELLED: [...MANAGE],
  },
  WAITING_FOR_PARTS: {
    IN_PROGRESS: [...MANAGE],
    ESCALATED: [...MANAGE],
    CANCELLED: [...MANAGE],
  },
  ESCALATED: {
    IN_PROGRESS: [...MANAGE],
    RESOLVED: [...MANAGE],
    CLOSED: [...MANAGE],
    CANCELLED: [...MANAGE],
  },
  RESOLVED: {
    CLOSED: [...MANAGE, ...AGENT],
    REOPENED: [...MANAGE],
  },
  CLOSED: {
    REOPENED: [...MANAGE],
  },
  REJECTED: {
    REOPENED: [...MANAGE],
    CLOSED: [...MANAGE],
  },
  CANCELLED: {
    REOPENED: [...MANAGE],
  },
  REOPENED: {
    TRIAGED: [...MANAGE, ...AGENT],
    IN_PROGRESS: [...MANAGE],
    CANCELLED: [...MANAGE],
    REJECTED: [...MANAGE],
  },
};

const TECH: Role[] = ['TECHNICIAN'];
const DISPATCH: Role[] = ['DISPATCHER'];
const OPS: Role[] = ['ORG_OWNER', 'ORG_ADMIN', 'SERVICE_MANAGER'];

/** Allowed work-order transitions with the roles allowed to perform them. */
export const WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, Partial<Record<WorkOrderStatus, Role[]>>> = {
  DRAFT: {
    READY: [...OPS, ...DISPATCH],
    CANCELLED: [...OPS],
  },
  READY: {
    ASSIGNED: [...OPS, ...DISPATCH],
    CANCELLED: [...OPS],
  },
  ASSIGNED: {
    ACCEPTED: [...TECH, ...OPS],
    READY: [...OPS, ...DISPATCH],
    CANCELLED: [...OPS],
  },
  ACCEPTED: {
    EN_ROUTE: [...TECH],
    ON_SITE: [...TECH],
    READY: [...OPS, ...DISPATCH],
    CANCELLED: [...OPS],
  },
  EN_ROUTE: {
    ON_SITE: [...TECH],
    PAUSED: [...TECH, ...OPS],
    CANCELLED: [...OPS],
  },
  ON_SITE: {
    IN_PROGRESS: [...TECH],
    PAUSED: [...TECH, ...OPS],
    CANCELLED: [...OPS],
  },
  IN_PROGRESS: {
    PAUSED: [...TECH, ...OPS],
    PENDING_INSPECTION: [...TECH],
    CANCELLED: [...OPS],
  },
  PAUSED: {
    IN_PROGRESS: [...TECH, ...OPS],
    PENDING_INSPECTION: [...TECH],
    CANCELLED: [...OPS],
  },
  PENDING_INSPECTION: {
    COMPLETED: [...OPS],
    FAILED_INSPECTION: [...OPS],
  },
  FAILED_INSPECTION: {
    REOPENED: [...OPS],
    CANCELLED: [...OPS],
  },
  REOPENED: {
    ASSIGNED: [...OPS, ...DISPATCH],
    IN_PROGRESS: [...TECH],
    CANCELLED: [...OPS],
  },
  COMPLETED: {},
  CANCELLED: {},
};

export const WARRANTY_STARTS = ['PURCHASE_DATE', 'MANUFACTURE_DATE', 'REGISTRATION_DATE'] as const;
export type WarrantyStart = (typeof WARRANTY_STARTS)[number];

export const WARRANTY_STATUSES = ['ACTIVE', 'EXPIRED', 'VOID', 'CLAIMED', 'PENDING'] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

export const CASE_CATEGORIES = [
  'REPAIR',
  'INSTALLATION',
  'MAINTENANCE',
  'INSPECTION',
  'WARRANTY_CLAIM',
  'COMPLAINT',
  'OTHER',
] as const;
export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const APPOINTMENT_STATUSES = ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Lifecycle of a physical unit (products.status). */
export const PRODUCT_STATUSES = ['IN_STOCK', 'SOLD', 'RETURNED', 'SCRAPPED'] as const;
/** Lifecycle of a catalog model (product_models), not a unit. */
export const PRODUCT_MODEL_STATUSES = ['ACTIVE', 'DISCONTINUED', 'RECALLED'] as const;

export const TECHNICIAN_STATUSES = ['ACTIVE', 'ON_LEAVE', 'INACTIVE'] as const;

export const DATA_PAGE_SIZES = [10, 25, 50, 100] as const;
