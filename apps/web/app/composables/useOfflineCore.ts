/**
 * Pure offline queue rules. No Vue, Nuxt, IndexedDB or network code lives here so the
 * reducer and conflict logic can be unit tested in plain Node (see test/offline-queue.spec.ts).
 */

export type QueueStatus = 'queued' | 'syncing' | 'synced' | 'failed' | 'conflict'

export type QueueKind =
  | 'task.complete'
  | 'diagnosis.create'
  | 'part.consume'
  | 'part.return'
  | 'status.transition'
  | 'photo.upload'
  | 'signature.upload'

export type ReplayOutcome = 'success' | 'retry' | 'conflict' | 'failed'

export interface QueueConflict {
  /** HTTP code that raised it: 409 for a state collision, 412 for a stale version. */
  status: number
  code: string
  message: string
  /** What the local action tried to set. */
  localStatus?: string | null
  localVersion?: number | null
  /** What the server holds now, read back with GET /work-orders/:id. */
  serverStatus?: string | null
  serverVersion?: number | null
  serverTitle?: string | null
  serverUpdatedAt?: string | null
  capturedAt: string
}

export interface QueueOp {
  id: string
  kind: QueueKind
  workOrderId: string
  /** Human label used by the sync screen, e.g. "Checklist · Fit replacement compressor". */
  label: string
  method: 'POST'
  path: string
  body?: Record<string, unknown>
  /** Captured work-order version at the time of the action; replayed as If-Match. */
  ifMatch?: string
  idempotencyKey: string
  status: QueueStatus
  attempts: number
  sequence: number
  createdAt: string
  updatedAt: string
  /** Epoch ms. 0 means ready now. */
  nextAttemptAt: number
  lastError?: string
  lastHttpStatus?: number
  conflict?: QueueConflict
  /** How a conflict was settled. "server" discards the local action. */
  resolution?: 'server' | 'local'
  /** Local file row this upload refers to (photos / signatures table). */
  localFileId?: string
}

export interface WorkOrderSummary {
  id: string
  woNumber: string
  caseId: string | null
  title: string
  type: string
  status: string
  priority: string
  description: string | null
  serviceAddress: string
  serviceCity: string | null
  servicePostalCode: string | null
  serviceLat: string | null
  serviceLng: string | null
  technicianId: string | null
  scheduledStart: string | null
  scheduledEnd: string | null
  estimatedMinutes: number | null
  actualMinutes?: number | null
  version: number
  updatedAt: string
  createdAt?: string
}

export interface WorkOrderTask {
  id: string
  workOrderId: string
  title: string
  description: string | null
  sortOrder: number
  isDone: boolean
  doneAt: string | null
  doneBy: string | null
}

export interface WorkOrderPart {
  id: string
  workOrderId: string
  partId: string
  quantity: number
  status: string
  unitCost?: string
  reservationId?: string | null
}

export interface RepairDiagnosis {
  id: string
  workOrderId: string
  symptoms: string
  findings: string
  diagnosis: string
  recommendedAction: string
  createdAt: string
}

export interface WorkOrderDetail extends WorkOrderSummary {
  tasks?: WorkOrderTask[]
  parts?: WorkOrderPart[]
  diagnoses?: RepairDiagnosis[]
  results?: Array<Record<string, unknown>>
  appointments?: Array<Record<string, unknown>>
  report?: Record<string, unknown> | null
  history?: Array<Record<string, unknown>>
}

export interface TechnicianProfile {
  id: string
  userId: string
  employeeCode: string
  status: string
  phone: string | null
  level: string
  rating?: string | null
  [key: string]: unknown
}

export interface TodayPayload {
  technician: TechnicianProfile
  appointments: Array<Record<string, unknown>>
  workOrders: WorkOrderSummary[]
  unreadNotifications: number
}

export interface CachedPhoto {
  id: string
  workOrderId: string
  caption: string
  blob: Blob
  mimeType: string
  sizeBytes: number
  createdAt: string
  uploadedFileId?: string
}

export interface CachedSignature {
  id: string
  workOrderId: string
  dataUrl: string
  createdAt: string
  uploadedFileId?: string
}

export interface QueueCounts {
  queued: number
  syncing: number
  synced: number
  failed: number
  conflict: number
  pending: number
}

export const MAX_ATTEMPTS = 5
export const BASE_RETRY_MS = 1_000
export const MAX_RETRY_MS = 30_000

/** Exponential backoff with jitter. `random` is injectable so tests are deterministic. */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const step = Math.max(0, attempts - 1)
  const base = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * 2 ** step)
  const jitter = 0.8 + random() * 0.4
  return Math.round(base * jitter)
}

/** Map an HTTP status or transport error to how the queue should react. */
export function classifyReplayStatus(status: number): ReplayOutcome {
  if (status === 0 || status === 408 || status === 425 || status === 429) return 'retry'
  if (status >= 500) return 'retry'
  if (status === 409 || status === 412) return 'conflict'
  return 'failed'
}

export function createQueueOp(
  input: Omit<QueueOp, 'status' | 'attempts' | 'sequence' | 'createdAt' | 'updatedAt' | 'nextAttemptAt'>,
  options: { now: number; sequence: number },
): QueueOp {
  const stamp = new Date(options.now).toISOString()
  return {
    ...input,
    status: 'queued',
    attempts: 0,
    sequence: options.sequence,
    createdAt: stamp,
    updatedAt: stamp,
    nextAttemptAt: 0,
  }
}

export function markSyncing(op: QueueOp, now: number): QueueOp {
  return {
    ...op,
    status: 'syncing',
    updatedAt: new Date(now).toISOString(),
    lastError: undefined,
  }
}

export function markSynced(op: QueueOp, now: number): QueueOp {
  return {
    ...op,
    status: 'synced',
    attempts: op.attempts,
    updatedAt: new Date(now).toISOString(),
    nextAttemptAt: 0,
    lastError: undefined,
    lastHttpStatus: 200,
  }
}

export interface ReplayFailure {
  status: number
  code?: string
  message: string
  conflict?: QueueConflict
}

/**
 * Fold a failed replay into the next queue state.
 * - 409/412 become `conflict`; nothing is retried automatically.
 * - 5xx/network retry with backoff until MAX_ATTEMPTS, then `failed`.
 * - 4xx stay `failed` so the technician sees the reason and a next step.
 */
export function markReplayFailure(
  op: QueueOp,
  failure: ReplayFailure,
  now: number,
  random: () => number = Math.random,
): QueueOp {
  const attempts = op.attempts + 1
  const stamp = new Date(now).toISOString()
  const outcome = classifyReplayStatus(failure.status)

  if (outcome === 'conflict') {
    return {
      ...op,
      status: 'conflict',
      attempts,
      updatedAt: stamp,
      nextAttemptAt: 0,
      lastError: failure.message,
      lastHttpStatus: failure.status,
      conflict: failure.conflict,
    }
  }

  if (outcome === 'retry' && attempts < MAX_ATTEMPTS) {
    return {
      ...op,
      status: 'queued',
      attempts,
      updatedAt: stamp,
      nextAttemptAt: now + backoffDelay(attempts, random),
      lastError: failure.message,
      lastHttpStatus: failure.status,
    }
  }

  return {
    ...op,
    status: 'failed',
    attempts,
    updatedAt: stamp,
    nextAttemptAt: 0,
    lastError: failure.message,
    lastHttpStatus: failure.status,
  }
}

/** FIFO per device. Uploads and metadata both keep their enqueue order. */
export function nextReadyOp(ops: QueueOp[], now: number): QueueOp | undefined {
  return ops
    .filter((op) => op.status === 'queued' && op.nextAttemptAt <= now)
    .sort((a, b) => a.sequence - b.sequence)[0]
}

export function orderedQueue(ops: QueueOp[]): QueueOp[] {
  return [...ops].sort((a, b) => a.sequence - b.sequence)
}

export function queueCounts(ops: QueueOp[]): QueueCounts {
  const counts: QueueCounts = { queued: 0, syncing: 0, synced: 0, failed: 0, conflict: 0, pending: 0 }
  for (const op of ops) {
    counts[op.status] += 1
  }
  counts.pending = counts.queued + counts.syncing
  return counts
}

/** Delay until the earliest queued retry is due, or null when nothing is waiting. */
export function nextRetryDelay(ops: QueueOp[], now: number, minimum = 500): number | null {
  const next = ops
    .filter((op) => op.status === 'queued')
    .sort((a, b) => a.nextAttemptAt - b.nextAttemptAt)[0]
  if (!next) return null
  return Math.max(minimum, next.nextAttemptAt - now)
}

export function retryOp(op: QueueOp, now: number): QueueOp {
  return {
    ...op,
    status: 'queued',
    attempts: 0,
    nextAttemptAt: 0,
    updatedAt: new Date(now).toISOString(),
    lastError: undefined,
  }
}

/**
 * Settle a conflict. "server" keeps the server value and drops the local action.
 * "local" retries once against the server's current version, which is an explicit choice.
 */
export function resolveConflict(
  op: QueueOp,
  resolution: 'server' | 'local',
  now: number,
): QueueOp {
  const stamp = new Date(now).toISOString()
  if (resolution === 'server') {
    return {
      ...op,
      status: 'synced',
      resolution: 'server',
      updatedAt: stamp,
      nextAttemptAt: 0,
      lastError: 'Kept the server version',
    }
  }

  return {
    ...op,
    status: 'queued',
    resolution: 'local',
    attempts: 0,
    updatedAt: stamp,
    nextAttemptAt: 0,
    ifMatch: op.conflict?.serverVersion != null ? String(op.conflict.serverVersion) : op.ifMatch,
    lastError: undefined,
  }
}

export const PWA_VERSION = '1.0.0'

/** Technician-legal next states, mirroring WORK_ORDER_TRANSITIONS in @aftercare/shared. */
export const TECH_NEXT_STATUS: Record<string, { to: string; label: string }[]> = {
  ASSIGNED: [{ to: 'ACCEPTED', label: 'Accept job' }],
  ACCEPTED: [
    { to: 'EN_ROUTE', label: 'Start driving' },
    { to: 'ON_SITE', label: 'Mark on site' },
  ],
  EN_ROUTE: [{ to: 'ON_SITE', label: 'Mark on site' }],
  ON_SITE: [{ to: 'IN_PROGRESS', label: 'Start work' }],
  IN_PROGRESS: [{ to: 'PENDING_INSPECTION', label: 'Work complete' }],
  PAUSED: [{ to: 'IN_PROGRESS', label: 'Resume work' }],
}
