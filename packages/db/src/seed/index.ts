import { eq, sql } from 'drizzle-orm';
import {
  ALL_PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  type Role,
} from '@aftercare/shared';
import { closeDatabase, getDb } from '../client.js';
import * as s from '../schema/index.js';
import { requireEnv } from '../env.js';
import { hashPassword } from '../password.js';
import { id } from './ids.js';

/**
 * Deterministic, idempotent demo seed for "Meridian Home Services".
 *
 * Every row has a fixed id derived from a readable key, so a second run takes
 * the ON DUPLICATE KEY path and leaves the row untouched. Append-only tables
 * (history, movements, decisions, audit) use the same no-op, so the seed can
 * never rewrite an audit trail.
 *
 * All times are UTC. Display timezone is Asia/Bangkok (UTC+7).
 */

const ORG_ID = id('org.meridian');
const TZ = 'Asia/Bangkok';
const CURRENCY = 'THB';

const at = (iso: string): Date => new Date(iso);
const day = (isoDate: string): string => isoDate;

const U = {
  owner: id('user.owner'),
  admin: id('user.admin'),
  manager: id('user.manager'),
  agent: id('user.agent'),
  dispatcher: id('user.dispatcher'),
  tech1: id('user.tech1'),
  tech2: id('user.tech2'),
  warehouse: id('user.warehouse'),
  inventory: id('user.inventory'),
  warranty: id('user.warranty'),
  customer1: id('user.customer1'),
  customer2: id('user.customer2'),
  customer3: id('user.customer3'),
  platform: id('user.platform'),
} as const;

const R = (key: string) => id(`role.${key}`);
const P = (key: string) => id(`perm.${key}`);
const DEPT = {
  service: id('department.service'),
  warehouse: id('department.warehouse'),
  warranty: id('department.warranty'),
  care: id('department.care'),
} as const;

const BRAND = {
  daikin: id('brand.daikin'),
  mitsubishi: id('brand.mitsubishi'),
  carrier: id('brand.carrier'),
} as const;

const CAT = {
  aircon: id('category.aircon'),
  split: id('category.split'),
  vrf: id('category.vrf'),
} as const;

const MODEL = {
  ftkm25: id('model.ftkm25'),
  ftkf35: id('model.ftkf35'),
  msxy25: id('model.msxy25'),
  puhy200: id('model.puhy200'),
  tvr018: id('model.tvr018'),
  vma018: id('model.vma018'),
} as const;

const P_PRODUCT = (n: number) => id(`product.${n}`);
const P_REG = (n: number) => id(`registration.${n}`);
const P_POLICY = (code: string) => id(`policy.${code}`);
const P_WARRANTY = (n: number) => id(`warranty-registration.${n}`);
const P_CASE = (n: number) => id(`case.${n}`);
const P_SLA = (n: number) => id(`sla-instance.${n}`);
const P_WO = (n: number) => id(`work-order.${n}`);
const P_WH = (code: string) => id(`warehouse.${code}`);
const P_PART = (sku: string) => id(`part.${sku}`);
const P_SKILL = (code: string) => id(`skill.${code}`);
const P_TECH = (n: number) => id(`technician.${n}`);
const P_TERRITORY = (code: string) => id(`territory.${code}`);
const P_RESERVATION = (n: number) => id(`reservation.${n}`);

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

async function save(tx: Tx, table: Parameters<Tx['insert']>[0], rows: unknown[]): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(table)
    .values(rows as never)
    .onDuplicateKeyUpdate({ set: { id: sql`id` } });
}

async function saveBy(
  tx: Tx,
  table: Parameters<Tx['insert']>[0],
  rows: unknown[],
  keyColumn: string,
): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(table)
    .values(rows as never)
    .onDuplicateKeyUpdate({ set: { [keyColumn]: sql.raw(`\`${columnName(keyColumn)}\``) } });
}

/** Maps the few composite-PK helper properties to their database column name. */
function columnName(key: string): string {
  const map: Record<string, string> = {
    roleId: 'role_id',
    userId: 'user_id',
    technicianId: 'technician_id',
  };
  return map[key] ?? key;
}

async function seed(tx: Tx): Promise<void> {
  const demoPassword = requireEnv('SEED_DEMO_PASSWORD');
  const passwordHash = hashPassword(demoPassword);
  const now = at('2026-11-30T09:00:00.000Z');
  const created = at('2026-01-05T02:00:00.000Z');

  // ---------------------------------------------------------------- identity
  await save(tx, s.organizations, [
    {
      id: ORG_ID,
      name: 'Meridian Home Services',
      slug: 'meridian-home',
      timezone: TZ,
      currency: CURRENCY,
      status: 'ACTIVE',
      settings: {
        defaultWarrantyPolicyId: P_POLICY('WP-STD-24'),
        defaultSlaPolicyId: id('sla-policy.MEDIUM'),
        defaultWarehouseId: P_WH('BKK-HQ'),
        reservationTtlHours: 24,
        businessCalendarId: id('calendar.bangkok'),
        counters: { case: 8, workOrder: 6, report: 1, purchaseRequest: 1, contract: 2 },
      },
      createdAt: created,
      updatedAt: created,
    },
  ]);

  await save(tx, s.departments, [
    { id: DEPT.service, organizationId: ORG_ID, name: 'Service Operations', code: 'SVC', createdAt: created },
    { id: DEPT.warehouse, organizationId: ORG_ID, name: 'Warehouse', code: 'WHS', createdAt: created },
    { id: DEPT.warranty, organizationId: ORG_ID, name: 'Warranty', code: 'WAR', createdAt: created },
    { id: DEPT.care, organizationId: ORG_ID, name: 'Customer Care', code: 'CARE', createdAt: created },
  ]);

  // System roles are shared by all tenants (organization_id NULL).
  await save(
    tx,
    s.roles,
    Object.values(ROLES).map((key) => ({
      id: R(key),
      organizationId: null,
      key,
      name: roleName(key),
      description: `System role ${key}`,
      isSystem: true,
      createdAt: created,
    })),
  );

  await save(
    tx,
    s.permissions,
    ALL_PERMISSIONS.map((key) => {
      const [resource, action] = key.split(':');
      return {
        id: P(key),
        key,
        resource: resource ?? key,
        action: action ?? 'manage',
        description: `Allows ${action ?? 'manage'} on ${resource ?? key}`,
      };
    }),
  );

  const rolePermissionRows = Object.entries(ROLE_PERMISSIONS).flatMap(([role, permissions]) =>
    permissions
      .filter((permission, index, list) => list.indexOf(permission) === index)
      .map((permission) => ({ roleId: R(role), permissionId: P(permission) })),
  );
  await saveBy(tx, s.rolePermissions, rolePermissionRows, 'roleId');

  const userRows: Array<Record<string, unknown>> = [
    user(U.owner, 'owner@meridian.test', 'Anan', 'Srisuk', '+66 2 555 0101'),
    user(U.admin, 'admin@meridian.test', 'Pimchanok', 'Rattanakul', '+66 2 555 0102'),
    user(U.manager, 'manager@meridian.test', 'Krit', 'Wongsuwan', '+66 2 555 0103'),
    user(U.agent, 'agent@meridian.test', 'Nalin', 'Chaiyaporn', '+66 2 555 0104'),
    user(U.dispatcher, 'dispatcher@meridian.test', 'Somchai', 'Boonmee', '+66 2 555 0105'),
    user(U.tech1, 'tech1@meridian.test', 'Wichai', 'Thongsuk', '+66 81 555 0106'),
    user(U.tech2, 'tech2@meridian.test', 'Arthit', 'Khamdee', '+66 81 555 0107'),
    user(U.warehouse, 'warehouse@meridian.test', 'Malee', 'Sae-Lim', '+66 2 555 0108'),
    user(U.inventory, 'inventory@meridian.test', 'Chaiwat', 'Rojana', '+66 2 555 0113'),
    user(U.warranty, 'warranty@meridian.test', 'Thanawat', 'Pongsri', '+66 2 555 0109'),
    user(U.customer1, 'customer1@example.test', 'Suda', 'Jaidee', '+66 89 555 0110'),
    user(U.customer2, 'customer2@example.test', 'Kamon', 'Leelawong', '+66 89 555 0111'),
    user(U.customer3, 'customer3@example.test', 'Preecha', 'Meechai', '+66 89 555 0112'),
    {
      ...user(U.platform, 'platform@aftercare.test', 'Platform', 'Operator', null),
      isPlatformAdmin: true,
    },
  ];
  await save(tx, s.users, userRows);

  const roleByUser: Record<string, Role> = {
    [U.owner]: 'ORG_OWNER',
    [U.admin]: 'ORG_ADMIN',
    [U.manager]: 'SERVICE_MANAGER',
    [U.agent]: 'CS_AGENT',
    [U.dispatcher]: 'DISPATCHER',
    [U.tech1]: 'TECHNICIAN',
    [U.tech2]: 'TECHNICIAN',
    [U.warehouse]: 'WAREHOUSE_MANAGER',
    [U.inventory]: 'INVENTORY_STAFF',
    [U.warranty]: 'WARRANTY_OFFICER',
    [U.customer1]: 'CUSTOMER',
    [U.customer2]: 'CUSTOMER',
    [U.customer3]: 'CUSTOMER',
    [U.platform]: 'PLATFORM_ADMIN',
  };
  await saveBy(
    tx,
    s.userRoles,
    Object.entries(roleByUser).map(([userId, role]) => ({
      userId,
      roleId: R(role),
      assignedBy: U.owner,
      assignedAt: created,
    })),
    'userId',
  );

  // ------------------------------------------------------------------ catalog
  await save(tx, s.brands, [
    { id: BRAND.daikin, organizationId: ORG_ID, name: 'Daikin', slug: 'daikin', createdAt: created },
    {
      id: BRAND.mitsubishi,
      organizationId: ORG_ID,
      name: 'Mitsubishi Electric',
      slug: 'mitsubishi-electric',
      createdAt: created,
    },
    { id: BRAND.carrier, organizationId: ORG_ID, name: 'Carrier', slug: 'carrier', createdAt: created },
  ]);

  await save(tx, s.productCategories, [
    {
      id: CAT.aircon,
      organizationId: ORG_ID,
      parentId: null,
      name: 'Air Conditioning',
      slug: 'air-conditioning',
      description: 'Split, multi-split and VRF climate systems',
      createdAt: created,
    },
    {
      id: CAT.split,
      organizationId: ORG_ID,
      parentId: CAT.aircon,
      name: 'Split Systems',
      slug: 'split-systems',
      createdAt: created,
    },
    {
      id: CAT.vrf,
      organizationId: ORG_ID,
      parentId: CAT.aircon,
      name: 'VRF Systems',
      slug: 'vrf-systems',
      createdAt: created,
    },
  ]);

  await save(tx, s.productModels, [
    model(MODEL.ftkm25, BRAND.daikin, CAT.split, 'Daikin FTKM25 Wall-Mounted Split', 'FTKM25UVMM', {
      coolingKw: 2.5,
      refrigerant: 'R32',
      inverter: true,
    }),
    model(MODEL.ftkf35, BRAND.daikin, CAT.split, 'Daikin FTKF35 Wall-Mounted Split', 'FTKF35UVMM', {
      coolingKw: 3.5,
      refrigerant: 'R32',
      inverter: true,
    }),
    model(MODEL.msxy25, BRAND.mitsubishi, CAT.split, 'Mitsubishi MSXY25 Split', 'MSXY25VF', {
      coolingKw: 2.5,
      refrigerant: 'R32',
      inverter: true,
    }),
    model(MODEL.puhy200, BRAND.mitsubishi, CAT.vrf, 'Mitsubishi PUHY VRF Outdoor', 'PUHY-P200YLM-A', {
      coolingKw: 20,
      refrigerant: 'R410A',
      inverter: true,
    }),
    model(MODEL.tvr018, BRAND.carrier, CAT.split, 'Carrier 42TVR Split', '42TVR018', {
      coolingKw: 1.8,
      refrigerant: 'R32',
      inverter: false,
    }),
    model(MODEL.vma018, BRAND.carrier, CAT.split, 'Carrier 38VMA Outdoor Unit', '38VMA018', {
      coolingKw: 1.8,
      refrigerant: 'R32',
      inverter: false,
    }),
  ]);

  const productSpecs = [
    { model: MODEL.ftkm25, serial: 'FTKM25-2025-0001', sku: 'AC-DK-FTKM25', status: 'SOLD' },
    { model: MODEL.ftkm25, serial: 'FTKM25-2025-0002', sku: 'AC-DK-FTKM25', status: 'SOLD' },
    { model: MODEL.ftkf35, serial: 'FTKF35-2026-0001', sku: 'AC-DK-FTFK35', status: 'IN_STOCK' },
    { model: MODEL.ftkf35, serial: 'FTKF35-2026-0002', sku: 'AC-DK-FTFK35', status: 'IN_STOCK' },
    { model: MODEL.msxy25, serial: 'MSXY25-2026-0001', sku: 'AC-ME-MSXY25', status: 'IN_STOCK' },
    { model: MODEL.msxy25, serial: 'MSXY25-2026-0002', sku: 'AC-ME-MSXY25', status: 'IN_STOCK' },
    { model: MODEL.msxy25, serial: 'MSXY25-2026-0003', sku: 'AC-ME-MSXY25', status: 'SOLD' },
    { model: MODEL.msxy25, serial: 'MSXY25-2026-0004', sku: 'AC-ME-MSXY25', status: 'SOLD' },
    { model: MODEL.puhy200, serial: 'PUHY200-2026-0001', sku: 'AC-ME-PUHY200', status: 'SOLD' },
    { model: MODEL.puhy200, serial: 'PUHY200-2026-0002', sku: 'AC-ME-PUHY200', status: 'IN_STOCK' },
    { model: MODEL.tvr018, serial: '42TVR018-2026-0001', sku: 'AC-CR-42TVR018', status: 'IN_STOCK' },
    { model: MODEL.vma018, serial: '38VMA018-2025-0001', sku: 'AC-CR-38VMA018', status: 'RETURNED' },
  ];
  await save(
    tx,
    s.products,
    productSpecs.map((product, index) => ({
      id: P_PRODUCT(index + 1),
      organizationId: ORG_ID,
      productModelId: product.model,
      sku: product.sku,
      serialNumber: product.serial,
      status: product.status,
      manufacturedAt: at(`2026-0${(index % 8) + 1}-05T00:00:00.000Z`),
      attributes: { colour: 'white', installedAt: product.status === 'SOLD' ? 'customer-site' : null },
      qrToken: `mhs-${String(index + 1).padStart(3, '0')}-${product.serial.slice(-4)}`,
      createdAt: created,
    })),
  );

  await save(tx, s.productRegistrations, [
    registration(1, P_PRODUCT(1), U.customer1, '2025-09-15', 'ACTIVE', '2025-09-15', '2027-09-14'),
    registration(2, P_PRODUCT(2), U.customer2, '2024-03-10', 'ACTIVE', '2024-03-10', '2026-03-09'),
    registration(3, P_PRODUCT(7), U.customer3, '2026-01-20', 'ACTIVE', '2026-01-20', '2029-01-19'),
    registration(4, P_PRODUCT(8), U.customer1, '2025-11-05', 'ACTIVE', '2025-11-05', '2027-11-04'),
    {
      ...registration(5, P_PRODUCT(9), U.customer2, '2026-11-10', 'PENDING', null, null),
      dealerName: 'Meridian Home Services',
      invoiceNumber: 'INV-2026-1110',
    },
  ]);

  // ----------------------------------------------------------------- warranty
  await save(tx, s.warrantyPolicies, [
    policy('WP-STD-24', 'Standard 24-month parts and labour', 24, 'PURCHASE_DATE', true, true, null),
    policy('WP-EXT-36', 'Extended 36-month cover', 36, 'PURCHASE_DATE', true, true, 4),
    policy('WP-INS-12', 'Installation workmanship 12 months', 12, 'REGISTRATION_DATE', false, true, 2),
    policy('WP-COMM-60', 'Commercial VRF 60-month cover', 60, 'MANUFACTURE_DATE', true, true, 6),
  ]);

  await save(tx, s.warrantyRegistrations, [
    warrantyReg(1, 1, 'WP-STD-24', '2025-09-15', '2027-09-14', 'ACTIVE', 'AUTO'),
    warrantyReg(2, 2, 'WP-STD-24', '2024-03-10', '2026-03-09', 'EXPIRED', 'AUTO'),
    warrantyReg(3, 3, 'WP-EXT-36', '2026-01-20', '2029-01-19', 'ACTIVE', 'EXTENDED'),
    warrantyReg(4, 4, 'WP-STD-24', '2025-11-05', '2027-11-04', 'ACTIVE', 'AUTO'),
  ]);

  await save(tx, s.serviceContracts, [
    {
      id: id('contract.1'),
      organizationId: ORG_ID,
      customerUserId: U.customer1,
      productId: P_PRODUCT(1),
      policyId: P_POLICY('WP-STD-24'),
      contractNumber: 'SC-2026-0001',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      price: '8500.00',
      currency: CURRENCY,
      status: 'ACTIVE',
      terms: 'Two preventive maintenance visits per year, parts excluded.',
      createdAt: created,
      updatedAt: created,
    },
    {
      id: id('contract.2'),
      organizationId: ORG_ID,
      customerUserId: U.customer3,
      productId: P_PRODUCT(7),
      policyId: P_POLICY('WP-EXT-36'),
      contractNumber: 'SC-2026-0002',
      startDate: '2026-02-01',
      endDate: '2027-01-31',
      price: '12000.00',
      currency: CURRENCY,
      status: 'ACTIVE',
      terms: 'Priority response and annual deep clean.',
      createdAt: created,
      updatedAt: created,
    },
  ]);

  // -------------------------------------------------------------- technicians
  await save(tx, s.skills, [
    { id: P_SKILL('AC_DIAG'), organizationId: ORG_ID, name: 'Air Conditioning Diagnostics', code: 'AC_DIAG', category: 'HVAC', createdAt: created },
    { id: P_SKILL('REFRIG'), organizationId: ORG_ID, name: 'Refrigerant Handling', code: 'REFRIG', category: 'HVAC', createdAt: created },
    { id: P_SKILL('ELEC'), organizationId: ORG_ID, name: 'Electrical Safety', code: 'ELEC', category: 'Safety', createdAt: created },
    { id: P_SKILL('INSTALL'), organizationId: ORG_ID, name: 'Split System Installation', code: 'INSTALL', category: 'HVAC', createdAt: created },
    { id: P_SKILL('VRF'), organizationId: ORG_ID, name: 'VRF Commissioning', code: 'VRF', category: 'HVAC', createdAt: created },
  ]);

  await save(tx, s.technicians, [
    {
      id: P_TECH(1),
      organizationId: ORG_ID,
      userId: U.tech1,
      employeeCode: 'TECH-001',
      status: 'ACTIVE',
      phone: '+66 81 555 0106',
      level: 'SENIOR',
      hourlyCost: '450.00',
      currentLat: '13.7563310',
      currentLng: '100.5017620',
      rating: '4.80',
      createdAt: created,
    },
    {
      id: P_TECH(2),
      organizationId: ORG_ID,
      userId: U.tech2,
      employeeCode: 'TECH-002',
      status: 'ACTIVE',
      phone: '+66 81 555 0107',
      level: 'TECHNICIAN',
      hourlyCost: '320.00',
      currentLat: '18.7882780',
      currentLng: '98.9853000',
      rating: '4.55',
      createdAt: created,
    },
  ]);

  await saveBy(
    tx,
    s.technicianSkills,
    [
      { technicianId: P_TECH(1), skillId: P_SKILL('AC_DIAG'), level: 5, certifiedAt: '2021-04-12' },
      { technicianId: P_TECH(1), skillId: P_SKILL('REFRIG'), level: 5, certifiedAt: '2021-04-12' },
      { technicianId: P_TECH(1), skillId: P_SKILL('ELEC'), level: 4, certifiedAt: '2022-08-01' },
      { technicianId: P_TECH(1), skillId: P_SKILL('VRF'), level: 4, certifiedAt: '2023-02-20' },
      { technicianId: P_TECH(2), skillId: P_SKILL('AC_DIAG'), level: 3, certifiedAt: '2024-06-10' },
      { technicianId: P_TECH(2), skillId: P_SKILL('INSTALL'), level: 4, certifiedAt: '2024-06-10' },
      { technicianId: P_TECH(2), skillId: P_SKILL('ELEC'), level: 3, certifiedAt: '2024-09-15' },
    ],
    'technicianId',
  );

  await save(tx, s.certifications, [
    {
      id: id('cert.1'),
      organizationId: ORG_ID,
      technicianId: P_TECH(1),
      name: 'Refrigerant Handling Licence',
      issuer: 'Department of Skill Development',
      issuedAt: '2021-04-12',
      expiresAt: '2027-04-11',
      createdAt: created,
    },
    {
      id: id('cert.2'),
      organizationId: ORG_ID,
      technicianId: P_TECH(2),
      name: 'Electrical Safety Certificate',
      issuer: 'Thai Electrical Contractors Association',
      issuedAt: '2024-09-15',
      expiresAt: '2027-09-14',
      createdAt: created,
    },
  ]);

  const availabilityRows: Array<Record<string, unknown>> = [];
  for (const [techIndex, technicianId] of [1, 2].entries()) {
    for (const weekday of [1, 2, 3, 4, 5, 6]) {
      availabilityRows.push({
        id: id(`availability.${techIndex + 1}.${weekday}`),
        organizationId: ORG_ID,
        technicianId: P_TECH(techIndex + 1),
        weekday,
        startTime: '08:30:00',
        endTime: '17:30:00',
        isAvailable: true,
      });
    }
  }
  await save(tx, s.technicianAvailability, availabilityRows);

  await save(tx, s.technicianTimeOff, [
    {
      id: id('time-off.1'),
      organizationId: ORG_ID,
      technicianId: P_TECH(2),
      startAt: at('2026-12-05T01:00:00.000Z'),
      endAt: at('2026-12-05T10:00:00.000Z'),
      reason: 'Personal leave',
      status: 'APPROVED',
      createdAt: created,
    },
  ]);

  await save(tx, s.serviceTerritories, [
    {
      id: P_TERRITORY('BKK'),
      organizationId: ORG_ID,
      name: 'Bangkok Metropolitan',
      region: 'Central Thailand',
      centerLat: '13.7563310',
      centerLng: '100.5017620',
      radiusKm: '40.00',
      createdAt: created,
    },
    {
      id: P_TERRITORY('CNX'),
      organizationId: ORG_ID,
      name: 'Chiang Mai',
      region: 'Northern Thailand',
      centerLat: '18.7882780',
      centerLng: '98.9853000',
      radiusKm: '30.00',
      createdAt: created,
    },
  ]);

  await saveBy(
    tx,
    s.technicianTerritories,
    [
      { technicianId: P_TECH(1), territoryId: P_TERRITORY('BKK') },
      { technicianId: P_TECH(2), territoryId: P_TERRITORY('CNX') },
      { technicianId: P_TECH(2), territoryId: P_TERRITORY('BKK') },
    ],
    'technicianId',
  );

  // ---------------------------------------------------------------------- SLA
  const CALENDAR_ID = id('calendar.bangkok');
  await save(tx, s.businessCalendars, [
    {
      id: CALENDAR_ID,
      organizationId: ORG_ID,
      name: 'Bangkok Business Hours',
      timezone: TZ,
      workdays: [1, 2, 3, 4, 5],
      startTime: '08:30:00',
      endTime: '17:30:00',
      isDefault: true,
      createdAt: created,
    },
  ]);

  await save(tx, s.businessHolidays, [
    {
      id: id('holiday.2026-12-10'),
      organizationId: ORG_ID,
      calendarId: CALENDAR_ID,
      holidayDate: '2026-12-10',
      name: 'Constitution Day',
    },
    {
      id: id('holiday.2026-12-31'),
      organizationId: ORG_ID,
      calendarId: CALENDAR_ID,
      holidayDate: '2026-12-31',
      name: "New Year's Eve",
    },
  ]);

  const SLA_POLICY = {
    URGENT: id('sla-policy.URGENT'),
    HIGH: id('sla-policy.HIGH'),
    MEDIUM: id('sla-policy.MEDIUM'),
    LOW: id('sla-policy.LOW'),
  } as const;
  await save(tx, s.slaPolicies, [
    { id: SLA_POLICY.URGENT, organizationId: ORG_ID, name: 'Urgent response', priority: 'URGENT', responseMinutes: 30, resolutionMinutes: 240, calendarId: CALENDAR_ID, appliesToCategory: null, isActive: true, createdAt: created },
    { id: SLA_POLICY.HIGH, organizationId: ORG_ID, name: 'High priority response', priority: 'HIGH', responseMinutes: 60, resolutionMinutes: 480, calendarId: CALENDAR_ID, appliesToCategory: null, isActive: true, createdAt: created },
    { id: SLA_POLICY.MEDIUM, organizationId: ORG_ID, name: 'Standard response', priority: 'MEDIUM', responseMinutes: 240, resolutionMinutes: 1440, calendarId: CALENDAR_ID, appliesToCategory: null, isActive: true, createdAt: created },
    { id: SLA_POLICY.LOW, organizationId: ORG_ID, name: 'Low priority response', priority: 'LOW', responseMinutes: 480, resolutionMinutes: 2880, calendarId: CALENDAR_ID, appliesToCategory: null, isActive: true, createdAt: created },
  ]);

  await save(tx, s.escalationRules, [
    {
      id: id('escalation.urgent.1'),
      organizationId: ORG_ID,
      policyId: SLA_POLICY.URGENT,
      level: 1,
      triggerAfterMinutes: 15,
      notifyRole: 'SERVICE_MANAGER',
      action: 'NOTIFY',
      createdAt: created,
    },
    {
      id: id('escalation.urgent.2'),
      organizationId: ORG_ID,
      policyId: SLA_POLICY.URGENT,
      level: 2,
      triggerAfterMinutes: 30,
      notifyRole: 'ORG_ADMIN',
      action: 'ESCALATE',
      createdAt: created,
    },
  ]);

  // ---------------------------------------------------------------- inventory
  const BKK = P_WH('BKK-HQ');
  const CNX = P_WH('CNX-01');
  await save(tx, s.warehouses, [
    {
      id: BKK,
      organizationId: ORG_ID,
      code: 'BKK-HQ',
      name: 'Bangkok Central Warehouse',
      address: '88 Lat Phrao Road, Wang Thonglang',
      city: 'Bangkok',
      isActive: true,
      createdAt: created,
      updatedAt: created,
    },
    {
      id: CNX,
      organizationId: ORG_ID,
      code: 'CNX-01',
      name: 'Chiang Mai Depot',
      address: '12 Nimmanhaemin Road, Suthep',
      city: 'Chiang Mai',
      isActive: true,
      createdAt: created,
      updatedAt: created,
    },
  ]);

  await save(tx, s.warehouseLocations, [
    { id: id('location.bkk.a1'), organizationId: ORG_ID, warehouseId: BKK, code: 'A-01', name: 'Racking A, bay 01' },
    { id: id('location.bkk.a2'), organizationId: ORG_ID, warehouseId: BKK, code: 'A-02', name: 'Racking A, bay 02' },
    { id: id('location.cnx.b1'), organizationId: ORG_ID, warehouseId: CNX, code: 'B-01', name: 'Depot shelf B1' },
  ]);

  const partSpecs = [
    ['AC-COMP-01', 'Rotary compressor 2.5 kW', 'Compressor', '18500.00', '24900.00', 2, 4, 5],
    ['AC-CAP-01', 'Run capacitor 35 uF', 'Electrical', '280.00', '450.00', 10, 20, 24],
    ['AC-FAN-01', 'Outdoor fan motor', 'Motor', '3850.00', '5600.00', 3, 5, 4],
    ['AC-PCB-01', 'Inverter control board', 'Electronics', '7200.00', '9800.00', 2, 4, 6],
    ['AC-R32-01', 'Refrigerant R32 800 g', 'Consumable', '620.00', '900.00', 15, 30, 18],
    ['AC-CU-01', 'Copper pipe 1/4 in (5 m)', 'Installation', '890.00', '1250.00', 8, 12, 10],
    ['AC-DRN-01', 'Drain pump', 'Hydraulics', '1650.00', '2350.00', 4, 6, 4],
    ['AC-REM-01', 'Wireless remote control', 'Accessory', '950.00', '1350.00', 6, 12, 9],
    ['AC-FLT-01', 'Washable air filter', 'Consumable', '350.00', '550.00', 20, 40, 30],
    ['AC-THR-01', 'Thermistor sensor', 'Electronics', '480.00', '750.00', 8, 15, 11],
    ['AC-CNT-01', 'Contactor 25 A', 'Electrical', '1250.00', '1800.00', 5, 10, 7],
    ['AC-VLV-01', 'Expansion valve', 'Hydraulics', '2950.00', '4200.00', 3, 5, 3],
    ['AC-PRS-01', 'Pressure switch', 'Electrical', '780.00', '1150.00', 6, 10, 8],
    ['AC-BRK-01', 'Wall mounting bracket', 'Installation', '650.00', '950.00', 12, 20, 14],
    ['AC-INS-01', 'Pipe insulation 2 m', 'Installation', '180.00', '300.00', 25, 50, 42],
    ['AC-DRN-02', 'Drain hose 3 m', 'Installation', '220.00', '380.00', 20, 40, 26],
    ['AC-BLWR-01', 'Indoor blower wheel', 'Motor', '1450.00', '2100.00', 4, 6, 5],
    ['AC-GLS-01', 'Filter drier', 'Hydraulics', '720.00', '1050.00', 10, 15, 12],
    ['AC-WIRE-01', 'Control cable 4-core (10 m)', 'Electrical', '540.00', '820.00', 12, 20, 16],
    ['AC-SIL-01', 'Silicone sealant 300 ml', 'Consumable', '160.00', '260.00', 30, 60, 48],
  ] as const;

  await save(
    tx,
    s.parts,
    partSpecs.map(([sku, name, category, cost, sale, reorderPoint, reorderQty]) => ({
      id: P_PART(sku),
      organizationId: ORG_ID,
      sku,
      name,
      description: null,
      category,
      unit: 'pcs',
      unitCost: cost,
      salePrice: sale,
      reorderPoint,
      reorderQty,
      isActive: true,
      createdAt: created,
      updatedAt: created,
    })),
  );

  const bkkQuantities = [5, 24, 4, 6, 18, 10, 4, 9, 30, 11, 7, 3, 8, 14, 42, 26, 5, 12, 16, 48];
  const cnxQuantities = [2, 8, 1, 2, 6, 4, 2, 3, 10, 4, 0, 1, 3, 5, 12, 8, 2, 4, 6, 14];

  const balanceRows: Array<Record<string, unknown>> = [];
  partSpecs.forEach(([sku], index) => {
    const onHand = bkkQuantities[index] ?? 0;
    const reserved = sku === 'AC-CAP-01' ? 2 : 0;
    balanceRows.push({
      id: id(`balance.bkk.${sku}`),
      organizationId: ORG_ID,
      warehouseId: BKK,
      partId: P_PART(sku),
      quantityOnHand: onHand,
      quantityReserved: reserved,
      updatedAt: now,
    });
  });
  partSpecs.slice(0, 10).forEach(([sku], index) => {
    balanceRows.push({
      id: id(`balance.cnx.${sku}`),
      organizationId: ORG_ID,
      warehouseId: CNX,
      partId: P_PART(sku),
      quantityOnHand: cnxQuantities[index] ?? 0,
      quantityReserved: 0,
      updatedAt: now,
    });
  });
  await save(tx, s.inventoryBalances, balanceRows);

  const movementRows: Array<Record<string, unknown>> = [];
  let movementSeq = 0;
  const addMovement = (row: Omit<Record<string, unknown>, 'id' | 'organizationId'>): void => {
    movementSeq += 1;
    movementRows.push({
      id: id(`movement.${String(movementSeq).padStart(3, '0')}`),
      organizationId: ORG_ID,
      ...row,
    });
  };

  partSpecs.forEach(([sku, , , cost], index) => {
    const onHand = bkkQuantities[index] ?? 0;
    addMovement({
      warehouseId: BKK,
      partId: P_PART(sku),
      type: 'RECEIPT',
      quantity: sku === 'AC-FAN-01' ? onHand + 1 : onHand,
      unitCost: cost,
      referenceType: 'opening_balance',
      referenceId: null,
      balanceAfter: sku === 'AC-FAN-01' ? onHand + 1 : onHand,
      note: 'Seed opening balance',
      createdBy: U.warehouse,
      createdAt: at('2026-10-01T02:00:00.000Z'),
    });
  });
  addMovement({
    warehouseId: BKK,
    partId: P_PART('AC-FAN-01'),
    type: 'CONSUME',
    quantity: -1,
    unitCost: '3850.00',
    referenceType: 'work_order',
    referenceId: P_WO(5),
    balanceAfter: 3,
    note: 'Fan motor replaced on WO-2026-0005',
    createdBy: U.tech1,
    createdAt: at('2026-11-20T05:00:00.000Z'),
  });
  addMovement({
    warehouseId: BKK,
    partId: P_PART('AC-CAP-01'),
    type: 'RESERVE',
    quantity: 0,
    unitCost: '280.00',
    referenceType: 'work_order',
    referenceId: P_WO(3),
    balanceAfter: 24,
    note: 'Reserved for WO-2026-0003',
    createdBy: U.tech2,
    createdAt: at('2026-11-30T03:10:00.000Z'),
  });
  await save(tx, s.inventoryMovements, movementRows);

  const SUPPLIER_1 = id('supplier.siam-cooling');
  await save(tx, s.suppliers, [
    {
      id: SUPPLIER_1,
      organizationId: ORG_ID,
      name: 'Siam Cooling Supply',
      code: 'SUP-001',
      contactName: 'Prasit Nakhon',
      email: 'sales@siamcooling.example',
      phone: '+66 2 444 1200',
      address: '120 Rama III Road, Yannawa, Bangkok',
      status: 'ACTIVE',
      createdAt: created,
    },
    {
      id: id('supplier.bangkok-parts'),
      organizationId: ORG_ID,
      name: 'Bangkok Parts Trading',
      code: 'SUP-002',
      contactName: 'Jiraporn Tantip',
      email: 'orders@bkkparts.example',
      phone: '+66 2 333 8800',
      address: '9 Srinakarin Road, Bang Na, Bangkok',
      status: 'ACTIVE',
      createdAt: created,
    },
  ]);

  const PURCHASE_1 = id('purchase.1');
  await save(tx, s.purchaseRequests, [
    {
      id: PURCHASE_1,
      organizationId: ORG_ID,
      requestNumber: 'PR-2026-0001',
      supplierId: SUPPLIER_1,
      warehouseId: BKK,
      status: 'SUBMITTED',
      requestedBy: U.warehouse,
      approvedBy: null,
      totalAmount: '48500.00',
      currency: CURRENCY,
      neededBy: '2026-12-15',
      createdAt: at('2026-11-26T04:00:00.000Z'),
      updatedAt: at('2026-11-26T04:00:00.000Z'),
    },
  ]);

  await save(tx, s.purchaseRequestItems, [
    {
      id: id('purchase.1.item.1'),
      organizationId: ORG_ID,
      purchaseRequestId: PURCHASE_1,
      partId: P_PART('AC-COMP-01'),
      quantity: 2,
      unitCost: '18500.00',
    },
    {
      id: id('purchase.1.item.2'),
      organizationId: ORG_ID,
      purchaseRequestId: PURCHASE_1,
      partId: P_PART('AC-PCB-01'),
      quantity: 2,
      unitCost: '7200.00',
    },
    {
      id: id('purchase.1.item.3'),
      organizationId: ORG_ID,
      purchaseRequestId: PURCHASE_1,
      partId: P_PART('AC-R32-01'),
      quantity: 8,
      unitCost: '620.00',
    },
  ]);

  await save(tx, s.inventoryTransfers, [
    {
      id: id('transfer.1'),
      organizationId: ORG_ID,
      fromWarehouseId: BKK,
      toWarehouseId: CNX,
      status: 'IN_TRANSIT',
      createdBy: U.warehouse,
      createdAt: at('2026-11-28T02:00:00.000Z'),
    },
  ]);

  // -------------------------------------------------------------------- cases
  const caseRows = [
    {
      n: 1,
      customer: U.customer3,
      product: P_PRODUCT(7),
      reg: P_REG(3),
      subject: 'Air conditioner not cooling in bedroom',
      description: 'The unit runs but the room stays at 29 C. Filter was cleaned last week.',
      category: 'REPAIR',
      priority: 'MEDIUM',
      severity: 'MODERATE',
      status: 'NEW',
      source: 'PORTAL',
      assignedTo: null,
      firstResponseAt: null,
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-30T01:10:00.000Z',
    },
    {
      n: 2,
      customer: U.customer1,
      product: P_PRODUCT(1),
      reg: P_REG(1),
      subject: 'Water leaking from indoor unit',
      description: 'Water drips from the right side of the indoor unit onto the floor.',
      category: 'REPAIR',
      priority: 'HIGH',
      severity: 'MAJOR',
      status: 'TRIAGED',
      source: 'PHONE',
      assignedTo: U.agent,
      firstResponseAt: '2026-11-29T03:20:00.000Z',
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-29T02:40:00.000Z',
    },
    {
      n: 3,
      customer: U.customer2,
      product: P_PRODUCT(2),
      reg: P_REG(2),
      subject: 'Outdoor unit makes loud noise',
      description: 'Grinding noise from the outdoor fan at start-up.',
      category: 'REPAIR',
      priority: 'MEDIUM',
      severity: 'MODERATE',
      status: 'APPROVED',
      source: 'EMAIL',
      assignedTo: U.manager,
      firstResponseAt: '2026-11-27T06:10:00.000Z',
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-27T04:30:00.000Z',
    },
    {
      n: 4,
      customer: U.customer3,
      product: P_PRODUCT(7),
      reg: P_REG(3),
      subject: 'Error code U4 on wall controller',
      description: 'Controller shows U4 and the unit stops after ten minutes.',
      category: 'REPAIR',
      priority: 'URGENT',
      severity: 'CRITICAL',
      status: 'IN_PROGRESS',
      source: 'PORTAL',
      assignedTo: U.agent,
      firstResponseAt: '2026-11-29T08:05:00.000Z',
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-29T07:45:00.000Z',
    },
    {
      n: 5,
      customer: U.customer1,
      product: P_PRODUCT(8),
      reg: P_REG(4),
      subject: 'Compressor trips the breaker',
      description: 'The outdoor unit trips the 20 A breaker after two minutes.',
      category: 'WARRANTY_CLAIM',
      priority: 'HIGH',
      severity: 'MAJOR',
      status: 'WAITING_FOR_PARTS',
      source: 'PHONE',
      assignedTo: U.manager,
      firstResponseAt: '2026-11-25T03:30:00.000Z',
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-25T02:50:00.000Z',
    },
    {
      n: 6,
      customer: U.customer2,
      product: P_PRODUCT(9),
      reg: P_REG(5),
      subject: 'VRF installation incomplete at new office',
      description: 'Two indoor units were not commissioned and the handover pack is missing.',
      category: 'INSTALLATION',
      priority: 'HIGH',
      severity: 'MAJOR',
      status: 'ESCALATED',
      source: 'EMAIL',
      assignedTo: U.manager,
      firstResponseAt: '2026-11-24T02:15:00.000Z',
      resolvedAt: null,
      closedAt: null,
      createdAt: '2026-11-24T01:30:00.000Z',
    },
    {
      n: 7,
      customer: U.customer2,
      product: P_PRODUCT(2),
      reg: P_REG(2),
      subject: 'Thermostat reads wrong temperature',
      description: 'Display shows 18 C while the room is 26 C.',
      category: 'REPAIR',
      priority: 'LOW',
      severity: 'MINOR',
      status: 'RESOLVED',
      source: 'PORTAL',
      assignedTo: U.agent,
      firstResponseAt: '2026-11-18T03:00:00.000Z',
      resolvedAt: '2026-11-20T06:10:00.000Z',
      closedAt: null,
      createdAt: '2026-11-18T02:20:00.000Z',
    },
    {
      n: 8,
      customer: U.customer1,
      product: P_PRODUCT(1),
      reg: P_REG(1),
      subject: 'Annual maintenance visit completed',
      description: 'Scheduled preventive maintenance and coil clean.',
      category: 'MAINTENANCE',
      priority: 'LOW',
      severity: 'MINOR',
      status: 'CLOSED',
      source: 'PORTAL',
      assignedTo: U.agent,
      firstResponseAt: '2026-11-10T02:10:00.000Z',
      resolvedAt: '2026-11-12T08:00:00.000Z',
      closedAt: '2026-11-13T02:00:00.000Z',
      createdAt: '2026-11-10T01:45:00.000Z',
    },
  ] as const;

  await save(
    tx,
    s.serviceCases,
    caseRows.map((row) => ({
      id: P_CASE(row.n),
      organizationId: ORG_ID,
      caseNumber: `CASE-2026-${String(row.n).padStart(4, '0')}`,
      customerUserId: row.customer,
      productId: row.product,
      registrationId: row.reg,
      subject: row.subject,
      description: row.description,
      category: row.category,
      priority: row.priority,
      severity: row.severity,
      status: row.status,
      source: row.source,
      assignedTo: row.assignedTo,
      slaInstanceId: null,
      firstResponseAt: row.firstResponseAt ? at(row.firstResponseAt) : null,
      resolvedAt: row.resolvedAt ? at(row.resolvedAt) : null,
      closedAt: row.closedAt ? at(row.closedAt) : null,
      version: 0,
      createdBy: row.customer === U.customer3 ? U.agent : row.customer,
      createdAt: at(row.createdAt),
      updatedAt: at(row.createdAt),
    })),
  );

  const CASE_HISTORY = [
    [2, null, 'NEW', U.agent, 'Case created from phone call', '2026-11-29T02:40:00.000Z'],
    [2, 'NEW', 'TRIAGED', U.agent, 'Leak confirmed, dispatch required', '2026-11-29T03:25:00.000Z'],
    [3, null, 'NEW', U.agent, 'Case created from email', '2026-11-27T04:30:00.000Z'],
    [3, 'NEW', 'TRIAGED', U.manager, 'Noise reproduced on call', '2026-11-27T06:00:00.000Z'],
    [3, 'TRIAGED', 'APPROVED', U.manager, 'Repair approved under warranty', '2026-11-27T06:20:00.000Z'],
    [4, null, 'NEW', U.agent, 'Portal submission', '2026-11-29T07:45:00.000Z'],
    [4, 'NEW', 'TRIAGED', U.agent, 'U4 is an outdoor unit fault', '2026-11-29T08:00:00.000Z'],
    [4, 'TRIAGED', 'APPROVED', U.manager, 'Urgent repair approved', '2026-11-29T08:10:00.000Z'],
    [4, 'APPROVED', 'IN_PROGRESS', U.manager, 'Technician dispatched', '2026-11-29T09:00:00.000Z'],
    [5, 'APPROVED', 'WAITING_FOR_PARTS', U.manager, 'Compressor on order', '2026-11-25T08:00:00.000Z'],
    [6, 'TRIAGED', 'ESCALATED', U.manager, 'Customer escalation after missed handover', '2026-11-25T02:00:00.000Z'],
    [7, 'NEW', 'RESOLVED', U.manager, 'Thermistor replaced on site', '2026-11-20T06:10:00.000Z'],
    [7, 'RESOLVED', 'CLOSED', U.agent, 'Customer confirmed by phone', '2026-11-21T02:00:00.000Z'],
    [8, 'IN_PROGRESS', 'RESOLVED', U.tech1, 'Maintenance completed', '2026-11-12T08:00:00.000Z'],
    [8, 'RESOLVED', 'CLOSED', U.agent, 'Report sent to customer', '2026-11-13T02:00:00.000Z'],
  ] as const;

  await save(
    tx,
    s.caseStatusHistory,
    CASE_HISTORY.map(([caseNumber, fromStatus, toStatus, changedBy, reason, when], index) => ({
      id: id(`case-history.${index + 1}`),
      organizationId: ORG_ID,
      caseId: P_CASE(caseNumber),
      fromStatus,
      toStatus,
      changedBy,
      reason,
      createdAt: at(when),
    })),
  );

  await save(tx, s.caseComments, [
    {
      id: id('case-comment.1'),
      organizationId: ORG_ID,
      caseId: P_CASE(4),
      authorUserId: U.agent,
      visibility: 'CUSTOMER',
      body: 'A technician will attend this afternoon. Please keep the outdoor unit accessible.',
      createdAt: at('2026-11-29T08:20:00.000Z'),
    },
    {
      id: id('case-comment.2'),
      organizationId: ORG_ID,
      caseId: P_CASE(5),
      authorUserId: U.manager,
      visibility: 'INTERNAL',
      body: 'Warranty approved. Compressor reserved from the next inbound shipment.',
      createdAt: at('2026-11-25T08:05:00.000Z'),
    },
  ]);

  // -------------------------------------------------------- work orders first
  const woRows = [
    {
      n: 1,
      caseN: 3,
      title: 'Replace outdoor fan motor',
      type: 'REPAIR',
      status: 'DRAFT',
      priority: 'MEDIUM',
      tech: null,
      scheduledStart: '2026-12-03T02:00:00.000Z',
      scheduledEnd: '2026-12-03T05:00:00.000Z',
      estimated: 180,
      actual: null,
      confirmed: null,
      completed: null,
      created: '2026-11-27T06:30:00.000Z',
    },
    {
      n: 2,
      caseN: 4,
      title: 'Diagnose U4 error and repair',
      type: 'REPAIR',
      status: 'ASSIGNED',
      priority: 'URGENT',
      tech: P_TECH(1),
      scheduledStart: '2026-12-01T02:00:00.000Z',
      scheduledEnd: '2026-12-01T04:00:00.000Z',
      estimated: 120,
      actual: null,
      confirmed: null,
      completed: null,
      created: '2026-11-29T09:00:00.000Z',
    },
    {
      n: 3,
      caseN: 5,
      title: 'Replace compressor and test circuit',
      type: 'REPAIR',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      tech: P_TECH(2),
      scheduledStart: '2026-11-30T03:00:00.000Z',
      scheduledEnd: '2026-11-30T07:00:00.000Z',
      estimated: 240,
      actual: null,
      confirmed: null,
      completed: null,
      created: '2026-11-25T08:10:00.000Z',
    },
    {
      n: 4,
      caseN: 6,
      title: 'Complete VRF commissioning and handover',
      type: 'INSTALL',
      status: 'PENDING_INSPECTION',
      priority: 'HIGH',
      tech: P_TECH(1),
      scheduledStart: '2026-11-27T02:00:00.000Z',
      scheduledEnd: '2026-11-27T09:00:00.000Z',
      estimated: 420,
      actual: 400,
      confirmed: null,
      completed: null,
      created: '2026-11-25T02:30:00.000Z',
    },
    {
      n: 5,
      caseN: 7,
      title: 'Replace thermistor and verify calibration',
      type: 'REPAIR',
      status: 'COMPLETED',
      priority: 'LOW',
      tech: P_TECH(1),
      scheduledStart: '2026-11-20T02:00:00.000Z',
      scheduledEnd: '2026-11-20T05:00:00.000Z',
      estimated: 180,
      actual: 210,
      confirmed: '2026-11-20T06:00:00.000Z',
      completed: '2026-11-20T05:30:00.000Z',
      created: '2026-11-18T04:00:00.000Z',
    },
    {
      n: 6,
      caseN: 2,
      title: 'Clear condensate drain',
      type: 'REPAIR',
      status: 'CANCELLED',
      priority: 'HIGH',
      tech: P_TECH(2),
      scheduledStart: '2026-11-30T05:00:00.000Z',
      scheduledEnd: '2026-11-30T07:00:00.000Z',
      estimated: 120,
      actual: null,
      confirmed: null,
      completed: null,
      created: '2026-11-29T04:00:00.000Z',
    },
  ] as const;

  await save(
    tx,
    s.workOrders,
    woRows.map((row) => ({
      id: P_WO(row.n),
      organizationId: ORG_ID,
      woNumber: `WO-2026-${String(row.n).padStart(4, '0')}`,
      caseId: P_CASE(row.caseN),
      title: row.title,
      type: row.type,
      status: row.status,
      priority: row.priority,
      description: null,
      serviceAddress: ['88/12 Sukhumvit Soi 31', '215 Ratchadapisek Road', '47 Nimmanhaemin Soi 9', '9 Rama IX Road', '128 Phahonyothin Soi 24', '215 Ratchadapisek Road'][row.n - 1],
      serviceCity: row.n === 4 ? 'Chiang Mai' : 'Bangkok',
      servicePostalCode: row.n === 4 ? '50200' : '10110',
      serviceLat: row.n === 4 ? '18.7961000' : '13.7400000',
      serviceLng: row.n === 4 ? '98.9670000' : '100.5600000',
      technicianId: row.tech,
      scheduledStart: at(row.scheduledStart),
      scheduledEnd: at(row.scheduledEnd),
      estimatedMinutes: row.estimated,
      actualMinutes: row.actual,
      customerConfirmedAt: row.confirmed ? at(row.confirmed) : null,
      completedAt: row.completed ? at(row.completed) : null,
      version: row.n === 5 ? 3 : 0,
      createdBy: row.n === 4 ? U.manager : U.agent,
      createdAt: at(row.created),
      updatedAt: at(row.created),
    })),
  );

  const WO_HISTORY: Record<number, Array<[string | null, string, string | null]>> = {
    1: [[null, 'DRAFT', '2026-11-27T06:30:00.000Z']],
    2: [
      [null, 'DRAFT', '2026-11-29T09:00:00.000Z'],
      ['DRAFT', 'READY', '2026-11-29T09:05:00.000Z'],
      ['READY', 'ASSIGNED', '2026-11-29T09:10:00.000Z'],
    ],
    3: [
      [null, 'DRAFT', '2026-11-25T08:10:00.000Z'],
      ['DRAFT', 'READY', '2026-11-25T08:20:00.000Z'],
      ['READY', 'ASSIGNED', '2026-11-29T02:00:00.000Z'],
      ['ASSIGNED', 'ACCEPTED', '2026-11-29T02:20:00.000Z'],
      ['ACCEPTED', 'EN_ROUTE', '2026-11-30T02:30:00.000Z'],
      ['EN_ROUTE', 'ON_SITE', '2026-11-30T03:00:00.000Z'],
      ['ON_SITE', 'IN_PROGRESS', '2026-11-30T03:10:00.000Z'],
    ],
    4: [
      [null, 'DRAFT', '2026-11-25T02:30:00.000Z'],
      ['DRAFT', 'READY', '2026-11-25T03:00:00.000Z'],
      ['READY', 'ASSIGNED', '2026-11-25T03:20:00.000Z'],
      ['ASSIGNED', 'ACCEPTED', '2026-11-25T04:00:00.000Z'],
      ['ACCEPTED', 'EN_ROUTE', '2026-11-27T01:30:00.000Z'],
      ['EN_ROUTE', 'ON_SITE', '2026-11-27T02:10:00.000Z'],
      ['ON_SITE', 'IN_PROGRESS', '2026-11-27T02:20:00.000Z'],
      ['IN_PROGRESS', 'PENDING_INSPECTION', '2026-11-27T08:50:00.000Z'],
    ],
    5: [
      [null, 'DRAFT', '2026-11-18T04:00:00.000Z'],
      ['DRAFT', 'READY', '2026-11-18T04:10:00.000Z'],
      ['READY', 'ASSIGNED', '2026-11-18T04:20:00.000Z'],
      ['ASSIGNED', 'ACCEPTED', '2026-11-18T05:00:00.000Z'],
      ['ACCEPTED', 'EN_ROUTE', '2026-11-20T01:30:00.000Z'],
      ['EN_ROUTE', 'ON_SITE', '2026-11-20T02:00:00.000Z'],
      ['ON_SITE', 'IN_PROGRESS', '2026-11-20T02:10:00.000Z'],
      ['IN_PROGRESS', 'PENDING_INSPECTION', '2026-11-20T05:00:00.000Z'],
      ['PENDING_INSPECTION', 'COMPLETED', '2026-11-20T05:30:00.000Z'],
    ],
    6: [
      [null, 'DRAFT', '2026-11-29T04:00:00.000Z'],
      ['DRAFT', 'CANCELLED', '2026-11-29T05:00:00.000Z'],
    ],
  };

  const woHistoryRows: Array<Record<string, unknown>> = [];
  for (const [woNumber, transitions] of Object.entries(WO_HISTORY)) {
    transitions.forEach(([fromStatus, toStatus, when], index) => {
      woHistoryRows.push({
        id: id(`wo-history.${woNumber}.${index + 1}`),
        organizationId: ORG_ID,
        workOrderId: P_WO(Number(woNumber)),
        fromStatus,
        toStatus,
        changedBy: Number(woNumber) === 3 ? U.tech2 : U.manager,
        reason: toStatus === 'CANCELLED' ? 'Duplicate of WO-2026-0003 scoped work' : null,
        createdAt: at(when!),
      });
    });
  }
  await save(tx, s.workOrderStatusHistory, woHistoryRows);

  await save(tx, s.inventoryReservations, [
    {
      id: P_RESERVATION(1),
      organizationId: ORG_ID,
      warehouseId: BKK,
      partId: P_PART('AC-CAP-01'),
      workOrderId: P_WO(3),
      quantity: 2,
      status: 'ACTIVE',
      expiresAt: at('2026-12-01T03:00:00.000Z'),
      createdBy: U.tech2,
      createdAt: at('2026-11-30T03:10:00.000Z'),
      releasedAt: null,
    },
    {
      id: P_RESERVATION(2),
      organizationId: ORG_ID,
      warehouseId: BKK,
      partId: P_PART('AC-FAN-01'),
      workOrderId: P_WO(5),
      quantity: 1,
      status: 'CONSUMED',
      expiresAt: at('2026-11-21T05:00:00.000Z'),
      createdBy: U.tech1,
      createdAt: at('2026-11-20T02:10:00.000Z'),
      releasedAt: at('2026-11-20T05:00:00.000Z'),
    },
  ]);

  await save(tx, s.workOrderTasks, [
    { id: id('wo-task.3.1'), organizationId: ORG_ID, workOrderId: P_WO(3), title: 'Isolate power and recover refrigerant', description: null, sortOrder: 1, isDone: true, doneAt: at('2026-11-30T03:40:00.000Z'), doneBy: U.tech2, createdAt: at('2026-11-25T08:20:00.000Z') },
    { id: id('wo-task.3.2'), organizationId: ORG_ID, workOrderId: P_WO(3), title: 'Fit replacement compressor', description: null, sortOrder: 2, isDone: false, doneAt: null, doneBy: null, createdAt: at('2026-11-25T08:20:00.000Z') },
    { id: id('wo-task.4.1'), organizationId: ORG_ID, workOrderId: P_WO(4), title: 'Commission indoor units 3 and 4', description: null, sortOrder: 1, isDone: true, doneAt: at('2026-11-27T06:00:00.000Z'), doneBy: U.tech1, createdAt: at('2026-11-25T03:20:00.000Z') },
    { id: id('wo-task.5.1'), organizationId: ORG_ID, workOrderId: P_WO(5), title: 'Replace thermistor', description: null, sortOrder: 1, isDone: true, doneAt: at('2026-11-20T03:10:00.000Z'), doneBy: U.tech1, createdAt: at('2026-11-18T04:20:00.000Z') },
    { id: id('wo-task.5.2'), organizationId: ORG_ID, workOrderId: P_WO(5), title: 'Verify reading against calibrated probe', description: null, sortOrder: 2, isDone: true, doneAt: at('2026-11-20T04:30:00.000Z'), doneBy: U.tech1, createdAt: at('2026-11-18T04:20:00.000Z') },
    { id: id('wo-task.5.3'), organizationId: ORG_ID, workOrderId: P_WO(5), title: 'Clean condensate drain', description: null, sortOrder: 3, isDone: true, doneAt: at('2026-11-20T04:50:00.000Z'), doneBy: U.tech1, createdAt: at('2026-11-18T04:20:00.000Z') },
  ]);

  await save(tx, s.workOrderParts, [
    {
      id: id('wo-part.1'),
      organizationId: ORG_ID,
      workOrderId: P_WO(1),
      partId: P_PART('AC-FAN-01'),
      quantity: 1,
      reservationId: null,
      unitCost: '3850.00',
      status: 'PLANNED',
      createdAt: at('2026-11-27T06:30:00.000Z'),
    },
    {
      id: id('wo-part.2'),
      organizationId: ORG_ID,
      workOrderId: P_WO(3),
      partId: P_PART('AC-CAP-01'),
      quantity: 2,
      reservationId: P_RESERVATION(1),
      unitCost: '280.00',
      status: 'RESERVED',
      createdAt: at('2026-11-30T03:10:00.000Z'),
    },
    {
      id: id('wo-part.3'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      partId: P_PART('AC-FAN-01'),
      quantity: 1,
      reservationId: P_RESERVATION(2),
      unitCost: '3850.00',
      status: 'CONSUMED',
      createdAt: at('2026-11-20T02:10:00.000Z'),
    },
  ]);

  await save(tx, s.repairDiagnoses, [
    {
      id: id('diagnosis.4'),
      organizationId: ORG_ID,
      workOrderId: P_WO(4),
      symptoms: 'Two indoor units not responding to the controller',
      findings: 'Units were never addressed on the VRF bus',
      diagnosis: 'Commissioning incomplete',
      recommendedAction: 'Address units, run test cycle, issue handover pack',
      createdBy: U.tech1,
      createdAt: at('2026-11-27T06:10:00.000Z'),
    },
    {
      id: id('diagnosis.5'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      symptoms: 'Controller displays 18 C while room is 26 C',
      findings: 'Thermistor resistance out of specification at 25 C',
      diagnosis: 'Failed indoor thermistor',
      recommendedAction: 'Replace thermistor and verify calibration',
      createdBy: U.tech1,
      createdAt: at('2026-11-20T02:40:00.000Z'),
    },
  ]);

  await save(tx, s.repairResults, [
    {
      id: id('result.4'),
      organizationId: ORG_ID,
      workOrderId: P_WO(4),
      workPerformed: 'Addressed both indoor units, ran commissioning and prepared the handover pack',
      rootCause: 'Units were not addressed during the original installation',
      resolution: 'Both units now run under the central controller',
      laborMinutes: 400,
      partsCost: '0.00',
      createdBy: U.tech1,
      createdAt: at('2026-11-27T08:55:00.000Z'),
    },
    {
      id: id('result.5'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      workPerformed: 'Replaced the indoor thermistor, verified the reading and cleaned the drain',
      rootCause: 'Thermistor drift after three years in service',
      resolution: 'Display now matches a calibrated probe within 0.5 C',
      laborMinutes: 210,
      partsCost: '480.00',
      createdBy: U.tech1,
      createdAt: at('2026-11-20T05:20:00.000Z'),
    },
  ]);

  await save(tx, s.serviceAppointments, [
    {
      id: id('appointment.2'),
      organizationId: ORG_ID,
      workOrderId: P_WO(2),
      technicianId: P_TECH(1),
      startAt: at('2026-12-01T02:00:00.000Z'),
      endAt: at('2026-12-01T04:00:00.000Z'),
      status: 'CONFIRMED',
      timezone: TZ,
      notes: 'Customer will leave the outdoor unit accessible',
      createdBy: U.dispatcher,
      createdAt: at('2026-11-29T09:10:00.000Z'),
    },
    {
      id: id('appointment.3'),
      organizationId: ORG_ID,
      workOrderId: P_WO(3),
      technicianId: P_TECH(2),
      startAt: at('2026-11-30T03:00:00.000Z'),
      endAt: at('2026-11-30T07:00:00.000Z'),
      status: 'IN_PROGRESS',
      timezone: TZ,
      notes: null,
      createdBy: U.dispatcher,
      createdAt: at('2026-11-29T02:00:00.000Z'),
    },
    {
      id: id('appointment.5'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      technicianId: P_TECH(1),
      startAt: at('2026-11-20T02:00:00.000Z'),
      endAt: at('2026-11-20T05:00:00.000Z'),
      status: 'COMPLETED',
      timezone: TZ,
      notes: null,
      createdBy: U.dispatcher,
      createdAt: at('2026-11-18T04:20:00.000Z'),
    },
  ]);

  await save(tx, s.serviceReports, [
    {
      id: id('report.1'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      reportNumber: 'RPT-2026-0001',
      summary: 'Thermistor replaced and calibration verified; unit returned to normal operation.',
      workSummary: 'Replaced the indoor thermistor, cleaned the condensate drain and verified the temperature reading against a calibrated probe.',
      recommendations: 'Schedule the next preventive maintenance in six months. Replace the filter monthly.',
      customerSignatureFileId: null,
      pdfFileId: null,
      publishedAt: at('2026-11-20T09:00:00.000Z'),
      createdAt: at('2026-11-20T06:00:00.000Z'),
    },
  ]);

  await save(tx, s.serviceFeedback, [
    {
      id: id('feedback.1'),
      organizationId: ORG_ID,
      caseId: P_CASE(7),
      workOrderId: P_WO(5),
      customerUserId: U.customer2,
      rating: 5,
      comment: 'Fast, clean, and the fault was explained clearly.',
      createdAt: at('2026-11-21T02:30:00.000Z'),
    },
    {
      id: id('feedback.2'),
      organizationId: ORG_ID,
      caseId: P_CASE(8),
      workOrderId: null,
      customerUserId: U.customer1,
      rating: 4,
      comment: 'On time and tidy. The report arrived the next day.',
      createdAt: at('2026-11-13T03:00:00.000Z'),
    },
  ]);

  await save(tx, s.technicianAssignments, [
    {
      id: id('assignment.1'),
      organizationId: ORG_ID,
      workOrderId: P_WO(2),
      technicianId: P_TECH(1),
      assignedBy: U.dispatcher,
      assignedAt: at('2026-11-29T09:10:00.000Z'),
      method: 'MANUAL',
      score: '92.50',
      reasons: { skillMatch: 0.95, territoryMatch: 1, load: 0.6 },
      status: 'ACTIVE',
    },
    {
      id: id('assignment.2'),
      organizationId: ORG_ID,
      workOrderId: P_WO(3),
      technicianId: P_TECH(2),
      assignedBy: U.dispatcher,
      assignedAt: at('2026-11-29T02:00:00.000Z'),
      method: 'MANUAL',
      score: '81.00',
      reasons: { skillMatch: 0.8, territoryMatch: 0.7, load: 0.8 },
      status: 'ACTIVE',
    },
    {
      id: id('assignment.3'),
      organizationId: ORG_ID,
      workOrderId: P_WO(5),
      technicianId: P_TECH(1),
      assignedBy: U.manager,
      assignedAt: at('2026-11-18T04:20:00.000Z'),
      method: 'AUTO',
      score: '88.75',
      reasons: { skillMatch: 1, territoryMatch: 1, load: 0.5 },
      status: 'ACTIVE',
    },
  ]);

  // ---------------------------------------------------------- claims + decisions
  const CLAIM_1 = id('claim.1');
  const CLAIM_2 = id('claim.2');
  await save(tx, s.warrantyClaims, [
    {
      id: CLAIM_1,
      organizationId: ORG_ID,
      caseId: P_CASE(5),
      productId: P_PRODUCT(8),
      customerUserId: U.customer1,
      status: 'APPROVED',
      claimedAt: at('2026-11-25T09:00:00.000Z'),
      amountApproved: '4500.00',
      currency: CURRENCY,
      createdAt: at('2026-11-25T09:00:00.000Z'),
      updatedAt: at('2026-11-25T09:30:00.000Z'),
    },
    {
      id: CLAIM_2,
      organizationId: ORG_ID,
      caseId: P_CASE(7),
      productId: P_PRODUCT(2),
      customerUserId: U.customer2,
      status: 'REJECTED',
      claimedAt: at('2026-11-18T06:00:00.000Z'),
      amountApproved: '0.00',
      currency: CURRENCY,
      createdAt: at('2026-11-18T06:00:00.000Z'),
      updatedAt: at('2026-11-18T06:30:00.000Z'),
    },
  ]);

  await save(tx, s.warrantyDecisions, [
    {
      id: id('decision.1'),
      organizationId: ORG_ID,
      claimId: CLAIM_1,
      eligible: true,
      ruleTrace: {
        policy: 'WP-STD-24',
        rules: [
          { rule: 'REGISTRATION_ACTIVE', passed: true },
          { rule: 'WITHIN_WARRANTY_WINDOW', passed: true, endsOn: '2027-11-04' },
          { rule: 'COVERED_COMPONENT', passed: true, component: 'compressor' },
          { rule: 'CLAIM_LIMIT', passed: true, used: 0, max: null },
        ],
      },
      reasons: [{ code: 'COVERED', message: 'Compressor failure inside the warranty window.' }],
      decidedBy: U.warranty,
      decidedAt: at('2026-11-25T09:30:00.000Z'),
    },
    {
      id: id('decision.2'),
      organizationId: ORG_ID,
      claimId: CLAIM_2,
      eligible: false,
      ruleTrace: {
        policy: 'WP-STD-24',
        rules: [
          { rule: 'REGISTRATION_ACTIVE', passed: true },
          { rule: 'WITHIN_WARRANTY_WINDOW', passed: false, endsOn: '2026-03-09' },
        ],
      },
      reasons: [{ code: 'WARRANTY_EXPIRED', message: 'Cover ended on 2026-03-09.' }],
      decidedBy: U.warranty,
      decidedAt: at('2026-11-18T06:30:00.000Z'),
    },
  ]);

  // ------------------------------------------------------------ SLA instances
  const slaRows = [
    { n: 1, policy: 'MEDIUM', status: 'ON_TRACK', responseDue: '2026-11-30T05:10:00.000Z', resolutionDue: '2026-12-01T01:10:00.000Z', firstResponse: null, resolved: null, breached: null },
    { n: 2, policy: 'HIGH', status: 'AT_RISK', responseDue: '2026-11-29T03:40:00.000Z', resolutionDue: '2026-11-29T10:40:00.000Z', firstResponse: '2026-11-29T03:20:00.000Z', resolved: null, breached: null },
    { n: 3, policy: 'MEDIUM', status: 'BREACHED', responseDue: '2026-11-27T08:30:00.000Z', resolutionDue: '2026-11-28T04:30:00.000Z', firstResponse: '2026-11-27T06:10:00.000Z', resolved: null, breached: '2026-11-28T04:30:00.000Z' },
    { n: 4, policy: 'URGENT', status: 'ON_TRACK', responseDue: '2026-11-29T08:15:00.000Z', resolutionDue: '2026-11-29T11:45:00.000Z', firstResponse: '2026-11-29T08:05:00.000Z', resolved: null, breached: null },
    { n: 5, policy: 'HIGH', status: 'AT_RISK', responseDue: '2026-11-25T03:50:00.000Z', resolutionDue: '2026-11-25T10:50:00.000Z', firstResponse: '2026-11-25T03:30:00.000Z', resolved: null, breached: null },
    { n: 6, policy: 'HIGH', status: 'BREACHED', responseDue: '2026-11-24T02:30:00.000Z', resolutionDue: '2026-11-24T09:30:00.000Z', firstResponse: '2026-11-24T02:15:00.000Z', resolved: null, breached: '2026-11-24T09:30:00.000Z' },
    { n: 7, policy: 'LOW', status: 'MET', responseDue: '2026-11-18T10:20:00.000Z', resolutionDue: '2026-11-20T10:20:00.000Z', firstResponse: '2026-11-18T03:00:00.000Z', resolved: '2026-11-20T06:10:00.000Z', breached: null },
    { n: 8, policy: 'LOW', status: 'MET', responseDue: '2026-11-10T09:45:00.000Z', resolutionDue: '2026-11-12T09:45:00.000Z', firstResponse: '2026-11-10T02:10:00.000Z', resolved: '2026-11-12T08:00:00.000Z', breached: null },
  ] as const;

  await save(
    tx,
    s.slaInstances,
    slaRows.map((row) => ({
      id: P_SLA(row.n),
      organizationId: ORG_ID,
      caseId: P_CASE(row.n),
      policyId: SLA_POLICY[row.policy],
      responseDueAt: at(row.responseDue),
      resolutionDueAt: at(row.resolutionDue),
      firstResponseAt: row.firstResponse ? at(row.firstResponse) : null,
      resolvedAt: row.resolved ? at(row.resolved) : null,
      status: row.status,
      breachedAt: row.breached ? at(row.breached) : null,
      pausedAt: null,
      pausedMinutes: 0,
      createdAt: at(caseRows[row.n - 1]!.createdAt),
    })),
  );

  // The case and its SLA instance reference each other, so the pointer is set
  // after both rows exist. This is the same order the API service uses.
  for (const row of slaRows) {
    await tx
      .update(s.serviceCases)
      .set({ slaInstanceId: P_SLA(row.n) })
      .where(eq(s.serviceCases.id, P_CASE(row.n)));
  }

  // ---------------------------------------------------------------- knowledge
  const KC = {
    troubleshooting: id('knowledge-category.troubleshooting'),
    installation: id('knowledge-category.installation'),
    warranty: id('knowledge-category.warranty'),
  } as const;
  await save(tx, s.knowledgeCategories, [
    { id: KC.troubleshooting, organizationId: ORG_ID, parentId: null, name: 'Troubleshooting', slug: 'troubleshooting', description: 'Diagnostic guides for common faults', createdAt: created },
    { id: KC.installation, organizationId: ORG_ID, parentId: null, name: 'Installation', slug: 'installation', description: 'Installation and commissioning standards', createdAt: created },
    { id: KC.warranty, organizationId: ORG_ID, parentId: null, name: 'Warranty', slug: 'warranty', description: 'Coverage and claim guidance', createdAt: created },
  ]);

  await save(tx, s.knowledgeArticles, [
    {
      id: id('knowledge-article.1'),
      organizationId: ORG_ID,
      categoryId: KC.troubleshooting,
      productModelId: MODEL.msxy25,
      title: 'Diagnosing U4 errors on Mitsubishi split systems',
      slug: 'diagnosing-u4-mitsubishi-split',
      summary: 'U4 usually means communication loss between indoor and outdoor units.',
      bodyMarkdown:
        '# U4 on a Mitsubishi split\n\n1. Confirm the indoor and outdoor breakers are on.\n2. Check the three-core communication cable for continuity.\n3. Inspect the outdoor control board for moisture.\n4. Reset the system at the isolator and retest.\n\nIf U4 returns within ten minutes, replace the communication harness before the board.',
      status: 'PUBLISHED',
      visibility: 'INTERNAL',
      version: 2,
      authorId: U.manager,
      publishedAt: at('2026-10-12T03:00:00.000Z'),
      createdAt: at('2026-10-01T03:00:00.000Z'),
      updatedAt: at('2026-10-12T03:00:00.000Z'),
    },
    {
      id: id('knowledge-article.2'),
      organizationId: ORG_ID,
      categoryId: KC.troubleshooting,
      productModelId: MODEL.ftkm25,
      title: 'How to reset your Daikin remote control',
      slug: 'reset-daikin-remote',
      summary: 'A two-minute reset that fixes most display and pairing issues.',
      bodyMarkdown:
        '# Reset the remote\n\n1. Remove the batteries for 30 seconds.\n2. Hold the reset pin for five seconds.\n3. Refit the batteries and press power twice.\n\nIf the display stays blank, replace both batteries before calling support.',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      version: 1,
      authorId: U.agent,
      publishedAt: at('2026-09-20T02:00:00.000Z'),
      createdAt: at('2026-09-18T02:00:00.000Z'),
      updatedAt: at('2026-09-20T02:00:00.000Z'),
    },
    {
      id: id('knowledge-article.3'),
      organizationId: ORG_ID,
      categoryId: KC.installation,
      productModelId: MODEL.puhy200,
      title: 'VRF commissioning checklist',
      slug: 'vrf-commissioning-checklist',
      summary: 'Addressing, pressure test and handover steps for PUHY systems.',
      bodyMarkdown:
        '# VRF commissioning\n\n- Address every indoor unit before power-up.\n- Pressure test at 4.0 MPa for 24 hours.\n- Record the vacuum hold for the handover pack.\n- Confirm the central controller sees every unit.',
      status: 'PUBLISHED',
      visibility: 'INTERNAL',
      version: 3,
      authorId: U.manager,
      publishedAt: at('2026-11-05T04:00:00.000Z'),
      createdAt: at('2026-08-14T04:00:00.000Z'),
      updatedAt: at('2026-11-05T04:00:00.000Z'),
    },
    {
      id: id('knowledge-article.4'),
      organizationId: ORG_ID,
      categoryId: KC.warranty,
      productModelId: null,
      title: 'What the standard warranty covers',
      slug: 'what-standard-warranty-covers',
      summary: 'Parts and labour for manufacturing faults, with the main exclusions.',
      bodyMarkdown:
        '# Standard warranty\n\nCovered: compressor, control board, fan motor and labour for a manufacturing fault.\n\nNot covered: accidental damage, incorrect installation, blocked drains and consumable filters.\n\nClaims need the invoice and the serial number.',
      status: 'DRAFT',
      visibility: 'INTERNAL',
      version: 1,
      authorId: U.warranty,
      publishedAt: null,
      createdAt: at('2026-11-22T02:00:00.000Z'),
      updatedAt: at('2026-11-22T02:00:00.000Z'),
    },
  ]);

  // ------------------------------------------------------------- notifications
  const NOTIF_1 = id('notification.1');
  const NOTIF_2 = id('notification.2');
  const NOTIF_3 = id('notification.3');
  await save(tx, s.notificationTemplates, [
    {
      id: id('notification-template.case-assigned'),
      organizationId: ORG_ID,
      code: 'case.assigned',
      channel: 'EMAIL',
      subject: 'Case {{caseNumber}} assigned to you',
      body: 'Hello {{firstName}},\n\nCase {{caseNumber}} ({{subject}}) is now assigned to you.\n\nOpen AFTERCARE to review it.',
      isActive: true,
      createdAt: created,
    },
  ]);

  await save(tx, s.notifications, [
    {
      id: NOTIF_1,
      organizationId: ORG_ID,
      userId: U.manager,
      type: 'case.escalated',
      title: 'Case CASE-2026-0006 escalated',
      body: 'Customer escalation after a missed handover on the VRF installation.',
      link: '/app/cases/' + P_CASE(6),
      readAt: null,
      createdAt: at('2026-11-25T02:00:00.000Z'),
    },
    {
      id: NOTIF_2,
      organizationId: ORG_ID,
      userId: U.tech1,
      type: 'work_order.assigned',
      title: 'New work order WO-2026-0002',
      body: 'Diagnose U4 error and repair at 215 Ratchadapisek Road.',
      link: '/tech/work-orders/' + P_WO(2),
      readAt: at('2026-11-29T09:15:00.000Z'),
      createdAt: at('2026-11-29T09:10:00.000Z'),
    },
    {
      id: NOTIF_3,
      organizationId: ORG_ID,
      userId: U.customer1,
      type: 'report.published',
      title: 'Service report RPT-2026-0001 is ready',
      body: 'The report for the thermostat repair is available in your portal.',
      link: '/portal/reports/' + id('report.1'),
      readAt: at('2026-11-20T10:00:00.000Z'),
      createdAt: at('2026-11-20T09:00:00.000Z'),
    },
  ]);

  await save(tx, s.notificationDeliveries, [
    { id: id('delivery.1'), organizationId: ORG_ID, notificationId: NOTIF_1, channel: 'IN_APP', recipient: String(U.manager), status: 'SENT', attempts: 1, lastError: null, sentAt: at('2026-11-25T02:00:01.000Z'), createdAt: at('2026-11-25T02:00:00.000Z') },
    { id: id('delivery.2'), organizationId: ORG_ID, notificationId: NOTIF_2, channel: 'EMAIL', recipient: 'tech1@meridian.test', status: 'SENT', attempts: 1, lastError: null, sentAt: at('2026-11-29T09:10:05.000Z'), createdAt: at('2026-11-29T09:10:00.000Z') },
    { id: id('delivery.3'), organizationId: ORG_ID, notificationId: NOTIF_3, channel: 'EMAIL', recipient: 'customer1@example.test', status: 'SENT', attempts: 1, lastError: null, sentAt: at('2026-11-20T09:00:04.000Z'), createdAt: at('2026-11-20T09:00:00.000Z') },
  ]);

  await save(tx, s.notificationPreferences, [
    { id: id('notification-preference.1'), organizationId: ORG_ID, userId: U.manager, channel: 'EMAIL', type: 'case.escalated', enabled: true },
    { id: id('notification-preference.2'), organizationId: ORG_ID, userId: U.tech1, channel: 'IN_APP', type: 'work_order.assigned', enabled: true },
    { id: id('notification-preference.3'), organizationId: ORG_ID, userId: U.customer1, channel: 'EMAIL', type: 'report.published', enabled: true },
    { id: id('notification-preference.4'), organizationId: ORG_ID, userId: U.customer1, channel: 'IN_APP', type: 'case.updated', enabled: false },
  ]);

  await save(tx, s.outboxEvents, [
    {
      id: id('outbox.1'),
      organizationId: ORG_ID,
      aggregateType: 'service_case',
      aggregateId: P_CASE(1),
      eventType: 'case.created',
      payload: { caseId: P_CASE(1), caseNumber: 'CASE-2026-0001', priority: 'MEDIUM' },
      status: 'PENDING',
      attempts: 0,
      availableAt: at('2026-11-30T01:10:00.000Z'),
      processedAt: null,
      lastError: null,
      createdAt: at('2026-11-30T01:10:00.000Z'),
    },
    {
      id: id('outbox.2'),
      organizationId: ORG_ID,
      aggregateType: 'work_order',
      aggregateId: P_WO(5),
      eventType: 'work_order.completed',
      payload: { workOrderId: P_WO(5), status: 'COMPLETED' },
      status: 'PROCESSED',
      attempts: 1,
      availableAt: at('2026-11-20T05:30:00.000Z'),
      processedAt: at('2026-11-20T05:30:02.000Z'),
      lastError: null,
      createdAt: at('2026-11-20T05:30:00.000Z'),
    },
    {
      id: id('outbox.3'),
      organizationId: ORG_ID,
      aggregateType: 'notification',
      aggregateId: NOTIF_1,
      eventType: 'notification.requested',
      payload: { notificationId: NOTIF_1, channel: 'IN_APP', userId: U.manager },
      status: 'PENDING',
      attempts: 0,
      availableAt: at('2026-11-25T02:00:00.000Z'),
      processedAt: null,
      lastError: null,
      createdAt: at('2026-11-25T02:00:00.000Z'),
    },
  ]);

  // --------------------------------------------------------------- helper defs
  function user(
    userId: string,
    email: string,
    firstName: string,
    lastName: string,
    phone: string | null,
  ): Record<string, unknown> {
    return {
      id: userId,
      organizationId: ORG_ID,
      email,
      passwordHash,
      firstName,
      lastName,
      phone,
      status: 'ACTIVE',
      isPlatformAdmin: false,
      timezone: TZ,
      lastLoginAt: null,
      createdAt: created,
      updatedAt: created,
    };
  }

  function roleName(key: string): string {
    const names: Record<string, string> = {
      PLATFORM_ADMIN: 'Platform Administrator',
      ORG_OWNER: 'Organization Owner',
      ORG_ADMIN: 'Organization Administrator',
      SERVICE_MANAGER: 'Service Manager',
      CS_AGENT: 'Customer Service Agent',
      DISPATCHER: 'Dispatcher',
      TECHNICIAN: 'Technician',
      WAREHOUSE_MANAGER: 'Warehouse Manager',
      INVENTORY_STAFF: 'Inventory Staff',
      WARRANTY_OFFICER: 'Warranty Officer',
      CUSTOMER: 'Customer',
    };
    return names[key] ?? key;
  }

  function model(
    modelId: string,
    brandId: string,
    categoryId: string,
    name: string,
    modelCode: string,
    specs: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      id: modelId,
      organizationId: ORG_ID,
      brandId,
      categoryId,
      name,
      modelCode,
      description: `${name} supplied and serviced by Meridian Home Services.`,
      specs,
      createdAt: created,
    };
  }

  function registration(
    n: number,
    productId: string,
    customerUserId: string,
    purchaseDate: string,
    status: string,
    warrantyStartDate: string | null,
    warrantyEndDate: string | null,
  ): Record<string, unknown> {
    return {
      id: P_REG(n),
      organizationId: ORG_ID,
      productId,
      customerUserId,
      purchaseDate,
      dealerName: 'Meridian Home Services',
      invoiceNumber: `INV-${purchaseDate.slice(0, 4)}-${String(n).padStart(4, '0')}`,
      status,
      registeredAt: at(`${purchaseDate}T04:00:00.000Z`),
      warrantyStartDate,
      warrantyEndDate,
      transferredFromUserId: null,
      createdAt: at(`${purchaseDate}T04:00:00.000Z`),
    };
  }

  function policy(
    code: string,
    name: string,
    durationMonths: number,
    startFrom: string,
    coversParts: boolean,
    coversLabor: boolean,
    maxClaims: number | null,
  ): Record<string, unknown> {
    return {
      id: P_POLICY(code),
      organizationId: ORG_ID,
      name,
      code,
      durationMonths,
      startFrom,
      terms: `${name}. Covers manufacturing defects when the product is registered and maintained as instructed.`,
      exclusions: ['Accidental damage', 'Incorrect installation', 'Consumable filters'],
      coversParts,
      coversLabor,
      maxClaims,
      isActive: true,
      createdAt: created,
      updatedAt: created,
    };
  }

  function warrantyReg(
    n: number,
    registrationNumber: number,
    policyCode: string,
    startDate: string,
    endDate: string,
    status: string,
    source: string,
  ): Record<string, unknown> {
    return {
      id: P_WARRANTY(n),
      organizationId: ORG_ID,
      productRegistrationId: P_REG(registrationNumber),
      policyId: P_POLICY(policyCode),
      startDate,
      endDate,
      status,
      source,
      createdAt: created,
    };
  }
}

async function reportCounts(): Promise<void> {
  const db = getDb();
  const tables = [
    'organizations',
    'departments',
    'users',
    'roles',
    'permissions',
    'role_permissions',
    'user_roles',
    'brands',
    'product_categories',
    'product_models',
    'products',
    'product_registrations',
    'warranty_policies',
    'warranty_registrations',
    'service_contracts',
    'service_cases',
    'case_status_history',
    'case_comments',
    'work_orders',
    'work_order_status_history',
    'work_order_tasks',
    'work_order_parts',
    'repair_diagnoses',
    'repair_results',
    'service_appointments',
    'service_reports',
    'service_feedback',
    'skills',
    'technicians',
    'technician_skills',
    'certifications',
    'technician_availability',
    'technician_time_off',
    'service_territories',
    'technician_territories',
    'technician_assignments',
    'warehouses',
    'warehouse_locations',
    'parts',
    'inventory_balances',
    'inventory_movements',
    'inventory_reservations',
    'suppliers',
    'purchase_requests',
    'purchase_request_items',
    'inventory_transfers',
    'business_calendars',
    'business_holidays',
    'sla_policies',
    'sla_instances',
    'escalation_rules',
    'knowledge_categories',
    'knowledge_articles',
    'notification_templates',
    'notifications',
    'notification_deliveries',
    'notification_preferences',
    'outbox_events',
    'warranty_claims',
    'warranty_decisions',
  ];

  console.info('Seeded row counts:');
  let total = 0;
  for (const table of tables) {
    const result = await db.execute<{ n: number }>(
      sql`SELECT COUNT(*) AS n FROM ${sql.identifier(table)}`,
    );
    const rows = result[0] as unknown as Array<{ n: number }>;
    const count = rows[0]?.n ?? 0;
    total += count;
    console.info(`  ${table.padEnd(32)} ${String(count).padStart(5)}`);
  }
  console.info(`  ${'TOTAL'.padEnd(32)} ${String(total).padStart(5)}`);
}

async function main(): Promise<void> {
  const db = getDb();
  const started = Date.now();
  await db.transaction(async (tx) => {
    await seed(tx as unknown as Tx);
  });
  await reportCounts();
  console.info(`Seed completed in ${Date.now() - started} ms`);
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
