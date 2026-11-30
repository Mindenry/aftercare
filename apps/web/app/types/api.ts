import type { PageMeta } from '@aftercare/shared'

export type { PageMeta }

export interface RoleRef {
  id: string
  key: string
  name?: string
}

export interface UserRow {
  id: string
  email: string
  firstName: string
  lastName: string
  phone?: string | null
  status?: string
  timezone?: string
  isPlatformAdmin?: boolean
  lastLoginAt?: string | null
  createdAt?: string
  roles?: RoleRef[]
}

export interface ProductModelRow {
  id: string
  name: string
  modelCode?: string
  brand?: { id: string; name: string } | null
  category?: { id: string; name: string } | null
}

export interface RegistrationRow {
  id: string
  productId: string
  customerUserId: string
  purchaseDate?: string | null
  dealerName?: string | null
  invoiceNumber?: string | null
  status: string
  warrantyStartDate?: string | null
  warrantyEndDate?: string | null
  product?: ProductRow | null
  warranty?: WarrantyRegistrationRow | null
}

export interface WarrantyRegistrationRow {
  id: string
  productRegistrationId: string
  policyId: string
  startDate: string
  endDate: string
  status: string
  source?: string
  policy?: { id: string; name: string; code?: string } | null
}

export interface ProductRow {
  id: string
  sku: string
  serialNumber: string
  status: string
  productModelId?: string
  qrToken?: string
  manufacturedAt?: string | null
  attributes?: unknown
  model?: ProductModelRow | null
  warrantyStatus?: string | null
  registration?: RegistrationRow | null
  registrations?: RegistrationRow[]
  documents?: ProductDocumentRow[]
}

export interface ProductDocumentRow {
  id: string
  title: string
  kind?: string
  visibility?: string
  file?: { id: string; originalName?: string; mimeType?: string; sizeBytes?: number } | null
}

export interface SlaRow {
  id?: string
  status: string
  responseDueAt?: string | null
  resolutionDueAt?: string | null
  firstResponseAt?: string | null
  resolvedAt?: string | null
  breachedAt?: string | null
  pausedAt?: string | null
  pausedMinutes?: number
}

export interface CaseCommentRow {
  id: string
  caseId?: string
  authorUserId: string
  visibility: string
  body: string
  createdAt: string
  author?: { id: string; firstName: string; lastName: string } | null
}

export interface HistoryRow {
  id: string
  fromStatus?: string | null
  toStatus: string
  changedBy: string
  reason?: string | null
  createdAt: string
  changedByUser?: { id: string; firstName: string; lastName: string } | null
}

export interface AttachmentRow {
  id: string
  fileId: string
  file?: { id: string; originalName?: string; mimeType?: string; sizeBytes?: number } | null
  createdAt?: string
}

export interface WorkOrderRow {
  id: string
  woNumber: string
  caseId?: string | null
  title: string
  type: string
  status: string
  priority: string
  description?: string | null
  serviceAddress?: string | null
  serviceCity?: string | null
  servicePostalCode?: string | null
  technicianId?: string | null
  scheduledStart?: string | null
  scheduledEnd?: string | null
  estimatedMinutes?: number | null
  actualMinutes?: number | null
  customerConfirmedAt?: string | null
  completedAt?: string | null
  version: number
  createdAt: string
  updatedAt?: string
  case?: { id: string; caseNumber: string; subject: string } | null
  technician?: { id: string; user?: { firstName: string; lastName: string } } | null
  tasks?: WorkOrderTaskRow[]
  parts?: WorkOrderPartRow[]
  diagnoses?: DiagnosisRow[]
  result?: RepairResultRow | null
  results?: RepairResultRow[]
  appointments?: AppointmentRow[]
  report?: ServiceReportRow | null
  history?: HistoryRow[]
}

export interface WorkOrderTaskRow {
  id: string
  workOrderId?: string
  title: string
  description?: string | null
  sortOrder?: number
  isDone: boolean
  doneAt?: string | null
}

export interface WorkOrderPartRow {
  id: string
  partId: string
  quantity: number
  status: string
  unitCost?: string | null
  part?: { id: string; sku: string; name: string; unit?: string } | null
}

export interface DiagnosisRow {
  id: string
  symptoms: string
  findings: string
  diagnosis: string
  recommendedAction?: string | null
  createdAt?: string
}

export interface RepairResultRow {
  id: string
  workPerformed: string
  rootCause?: string | null
  resolution?: string | null
  laborMinutes?: number | null
  partsCost?: string | null
}

export interface AppointmentRow {
  id: string
  workOrderId: string
  technicianId?: string | null
  startAt: string
  endAt: string
  status: string
  timezone?: string
  notes?: string | null
  workOrder?: { id: string; woNumber: string; title: string } | null
  technician?: { id: string; user?: { firstName: string; lastName: string } } | null
}

export interface ServiceReportRow {
  id: string
  workOrderId?: string
  reportNumber?: string
  summary?: string
  workSummary?: string
  recommendations?: string | null
  publishedAt?: string | null
  createdAt?: string
  pdfUrl?: string | null
}

export interface CaseRow {
  id: string
  caseNumber: string
  customerUserId: string
  productId?: string | null
  registrationId?: string | null
  subject: string
  description?: string | null
  category: string
  priority: string
  severity?: string | null
  status: string
  source?: string
  assignedTo?: string | null
  slaInstanceId?: string | null
  firstResponseAt?: string | null
  resolvedAt?: string | null
  closedAt?: string | null
  version: number
  createdAt: string
  updatedAt: string
  sla?: SlaRow | null
  customer?: UserRow | null
  product?: ProductRow | null
  assignee?: UserRow | null
  comments?: CaseCommentRow[]
  history?: HistoryRow[]
  workOrders?: WorkOrderRow[]
  attachments?: AttachmentRow[]
  timeline?: Array<{
    id: string
    kind: string
    title?: string
    body?: string
    actorUserId?: string | null
    visibility?: string | null
    createdAt: string
  }>
}

export interface InvitationRow {
  id: string
  email: string
  roleId?: string
  status: string
  expiresAt?: string
  acceptedAt?: string | null
  role?: { id: string; name: string; key: string } | null
}

export interface RoleRow {
  id: string
  key: string
  name: string
  description?: string | null
  isSystem?: boolean
  permissions?: string[]
}

export interface NotificationRow {
  id: string
  type: string
  title: string
  body?: string | null
  link?: string | null
  readAt?: string | null
  createdAt: string
}

export interface ReportOverview {
  range?: { from?: string; to?: string }
  cases?: { total: number; open: number; resolved: number }
  workOrders?: { total: number; completed: number; averageMinutes: number }
  sla?: { instances: number; met: number; breached: number; atRisk: number; breachRate: number }
  warranty?: { claims: number; approved: number; claimRate: number }
  inventory?: { onHandValue: number; lowStock: number }
  mttrMinutes?: number
}

export interface SlaReport {
  instances?: number
  met?: number
  breached?: number
  atRisk?: number
  averageResponseMinutes?: number
  breachRate?: number
}

export interface WarrantyClaimRow {
  id: string
  caseId: string
  productId?: string
  status: string
  claimedAt?: string
  amountApproved?: string | null
  currency?: string
  latestDecision?: {
    id: string
    eligible: boolean
    ruleTrace?: unknown
    reasons?: unknown
    decidedAt?: string
  } | null
}

export interface WarehouseRow {
  id: string
  code: string
  name: string
  address?: string | null
  city?: string | null
  isActive?: boolean
}

export interface WarehouseLocationRow {
  id: string
  warehouseId: string
  code: string
  name: string
}

export interface PartRow {
  id: string
  sku: string
  name: string
  category?: string | null
  unit?: string
  unitCost?: string
  salePrice?: string | null
  reorderPoint?: number
  reorderQty?: number
  isActive?: boolean
}

export interface InventoryBalanceRow {
  id: string
  warehouseId: string
  partId: string
  quantityOnHand: number
  quantityReserved: number
  updatedAt?: string
}

export interface InventoryMovementRow {
  id: string
  warehouseId: string
  partId: string
  type: string
  quantity: number
  unitCost?: string | null
  referenceType?: string | null
  referenceId?: string | null
  balanceAfter?: number
  note?: string | null
  createdBy?: string
  createdAt: string
}

export interface ReservationRow {
  id: string
  warehouseId: string
  partId: string
  workOrderId: string
  quantity: number
  status: string
  expiresAt?: string | null
  createdAt: string
  releasedAt?: string | null
}

export interface TransferRow {
  id: string
  fromWarehouseId: string
  toWarehouseId: string
  status: string
  createdAt: string
  lines?: Array<{ partId: string; quantity: number; movementId?: string }>
}

export interface ReorderSuggestionRow {
  part: PartRow
  warehouse: WarehouseRow
  onHand: number
  reorderPoint: number
  suggestedQuantity: number
}

export interface DispatchBoard {
  date: string
  technicians: Array<{
    technician: {
      id: string
      userId: string
      employeeCode: string
      status: string
      level?: string
      rating?: string
      user?: { firstName?: string; lastName?: string } | null
    }
    appointments: AppointmentRow[]
    workOrders: WorkOrderRow[]
    utilization: number
  }>
  unassigned: WorkOrderRow[]
}

export interface WarrantyPolicyRow {
  id: string
  name: string
  code: string
  durationMonths: number
  startFrom: string
  terms?: string | null
  exclusions?: string[] | null
  coversParts: boolean
  coversLabor: boolean
  maxClaims?: number | null
  isActive: boolean
  createdAt?: string
}

export interface WarrantyClaimDetail extends WarrantyClaimRow {
  productRegistrationId?: string
  notes?: string | null
  decisions?: Array<{
    id: string
    eligible?: boolean
    outcome?: string
    amountApproved?: string | null
    reasonCodes?: string[] | null
    notes?: string | null
    ruleTrace?: unknown
    decidedAt?: string
  }>
}

export interface KnowledgeCategoryRow {
  id: string
  parentId?: string | null
  name: string
  slug: string
  description?: string | null
}

export interface KnowledgeArticleRow {
  id: string
  categoryId?: string | null
  productModelId?: string | null
  title: string
  slug: string
  summary?: string | null
  bodyMarkdown?: string
  status: string
  visibility: string
  version: number
  authorId?: string
  publishedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface AuditLogRow {
  id: string
  actorUserId?: string | null
  action: string
  entityType?: string | null
  entityId?: string | null
  before?: unknown
  after?: unknown
  requestId?: string | null
  ip?: string | null
  userAgent?: string | null
  createdAt: string
}

export interface ReportCasesResult {
  groupBy: string
  totals: { total: number }
  series: Array<{ key: string; count: number }>
  mttrMinutes?: number
}

export interface ReportWorkOrdersResult {
  groupBy: string
  totals: { total: number; completed: number; averageMinutes: number }
  series: Array<{ key: string; count: number }>
  firstTimeFixRate: number
  averageMinutes: number
}

export interface ReportInventoryResult {
  onHandValue: string
  lowStock: number
  movementsByType: Array<{ type: string; count: number; quantity: number }>
  shrinkage: string
}

export interface ReportWarrantyResult {
  claims: number
  approved: number
  rejected: number
  partial: number
  approvedAmount: string
  topReasons: Array<{ reason?: string; count?: number } | string>
}

export interface ExportJobResult {
  id: string
  type?: string
  status: string
  fileId?: string | null
  url?: string | null
  createdAt?: string
}
