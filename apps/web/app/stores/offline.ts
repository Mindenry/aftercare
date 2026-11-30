import { defineStore } from 'pinia'
import { ApiClientError } from '~/composables/useApi'
import { isOfflineSignal } from '~/composables/useConnection'
import {
  createQueueOp,
  markReplayFailure,
  markSynced,
  markSyncing,
  nextReadyOp,
  nextRetryDelay,
  orderedQueue,
  queueCounts,
  resolveConflict,
  retryOp,
  type CachedPhoto,
  type CachedSignature,
  type QueueConflict,
  type QueueCounts,
  type QueueKind,
  type QueueOp,
  type TodayPayload,
  type WorkOrderDetail,
  type WorkOrderSummary,
} from '~/composables/useOfflineCore'
import {
  clearOfflineData,
  deleteQueueOp,
  deleteSyncedQueue,
  estimateStorage,
  getMeta,
  loadJobDetail,
  loadJobs,
  loadPhotos,
  loadQueue,
  loadSignature,
  loadSignatures,
  markPhotoUploaded,
  markSignatureUploaded,
  newLocalId,
  saveJobDetail,
  saveJobs,
  savePhoto,
  saveQueueOp,
  saveSignature,
  setMeta,
} from '~/composables/useOfflineDb'

interface EnqueueInput {
  kind: QueueKind
  workOrderId: string
  label: string
  path: string
  body?: Record<string, unknown>
  ifMatch?: string
  localFileId?: string
}

const TODAY_KEY = 'today'
const JOBS_KEY = 'jobs'
const LAST_SYNC_KEY = 'lastSyncAt'
const LAST_ERROR_KEY = 'lastSyncError'

function messageFrom(error: unknown): string {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'The action could not be sent'
}

function httpStatusOf(error: unknown): number {
  return error instanceof ApiClientError ? error.status : 0
}

function codeOf(error: unknown): string {
  return error instanceof ApiClientError ? error.code : 'NETWORK_ERROR'
}

async function fileToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl)
  return response.blob()
}

export const useOfflineStore = defineStore('offline', () => {
  const queue = ref<QueueOp[]>([])
  const jobs = ref<WorkOrderSummary[]>([])
  const details = ref<Record<string, WorkOrderDetail>>({})
  const today = ref<TodayPayload | null>(null)
  const lastSyncAt = ref<string | null>(null)
  const lastSyncError = ref<string | null>(null)
  const hydrated = ref(false)
  const syncing = ref(false)
  const storage = ref<{ usage: number; quota: number } | null>(null)

  let sequence = 1
  let hydratePromise: Promise<void> | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  const counts = computed<QueueCounts>(() => queueCounts(queue.value))
  const conflicts = computed(() => queue.value.filter((op) => op.status === 'conflict'))
  const failed = computed(() => queue.value.filter((op) => op.status === 'failed'))
  const pending = computed(() => counts.value.pending)
  const hasWork = computed(() => counts.value.pending + counts.value.conflict + counts.value.failed > 0)

  function isOnline(): boolean {
    return import.meta.client && !isOfflineSignal()
  }

  function replaceOp(next: QueueOp): void {
    const index = queue.value.findIndex((op) => op.id === next.id)
    if (index === -1) queue.value = [...queue.value, next]
    else queue.value = queue.value.map((op) => (op.id === next.id ? next : op))
  }

  async function persistOp(next: QueueOp): Promise<void> {
    replaceOp(next)
    await saveQueueOp(next)
  }

  async function hydrate(): Promise<void> {
    if (!import.meta.client) return
    if (hydrated.value) return
    if (hydratePromise) return hydratePromise

    hydratePromise = (async () => {
      try {
        const [ops, cachedJobs, cachedToday, syncAt, error] = await Promise.all([
          loadQueue(),
          loadJobs(),
          getMeta<TodayPayload>(TODAY_KEY),
          getMeta<string>(LAST_SYNC_KEY),
          getMeta<string>(LAST_ERROR_KEY),
        ])
        queue.value = orderedQueue(ops)
        jobs.value = cachedJobs
        today.value = cachedToday
        lastSyncAt.value = syncAt
        lastSyncError.value = error
        const maxSequence = queue.value.reduce((max, op) => Math.max(max, op.sequence), 0)
        sequence = maxSequence + 1
        hydrated.value = true
      } finally {
        hydratePromise = null
      }
    })()

    return hydratePromise
  }

  async function cacheToday(payload: TodayPayload): Promise<void> {
    today.value = payload
    await setMeta(TODAY_KEY, payload)
  }

  async function cacheJobs(list: WorkOrderSummary[]): Promise<void> {
    const byId = new Map(jobs.value.map((job) => [job.id, job]))
    for (const job of list) byId.set(job.id, { ...byId.get(job.id), ...job })
    jobs.value = [...byId.values()]
    await saveJobs(list)
    await setMeta(JOBS_KEY, jobs.value.length)
  }

  /** Record a successful online read so "Synced" reflects the real last fetch. */
  async function markSyncedAt(value = new Date().toISOString()): Promise<void> {
    lastSyncAt.value = value
    await setMeta(LAST_SYNC_KEY, value)
  }

  /** Keep queued local edits visible when a server read is older than the queue. */
  function overlayPending(detail: WorkOrderDetail): WorkOrderDetail {
    const ops = queue.value.filter(
      (op) => op.workOrderId === detail.id && (op.status === 'queued' || op.status === 'syncing'),
    )
    if (ops.length === 0) return detail

    const tasks = detail.tasks?.map((task) => {
      const op = ops.find(
        (row) => row.kind === 'task.complete' && row.path.includes(`/tasks/${task.id}/complete`),
      )
      if (!op) return task
      const isDone = Boolean(op.body?.isDone)
      return { ...task, isDone, doneAt: isDone ? task.doneAt ?? op.createdAt : null }
    })

    return { ...detail, ...(tasks ? { tasks } : {}) }
  }

  async function cacheJob(detail: WorkOrderDetail): Promise<void> {
    const merged = overlayPending(detail)
    details.value = { ...details.value, [merged.id]: merged }
    await saveJobDetail(merged)
    await cacheJobs([merged])
  }

  async function applyServerJob(job: WorkOrderSummary): Promise<void> {
    const existing = details.value[job.id]
    if (existing) {
      await cacheJob({ ...existing, ...job })
    }
    await cacheJobs([job])
  }

  async function getJob(id: string, force = false): Promise<WorkOrderDetail | null> {
    if (!import.meta.client) return null
    if (!force && details.value[id]) return details.value[id] ?? null

    const cached = await loadJobDetail(id)
    if (cached) {
      const merged = overlayPending(cached)
      details.value = { ...details.value, [id]: merged }
    }

    if (!isOnline()) return cached ? overlayPending(cached) : null

    const api = useApi()
    try {
      const detail = await api.get<WorkOrderDetail>(
        `/work-orders/${id}?include=tasks,parts,diagnoses,result,appointments,report,history`,
        { suppressAuthRedirect: true },
      )
      await cacheJob(detail)
      return details.value[detail.id] ?? overlayPending(detail)
    } catch (error) {
      if (cached) return overlayPending(cached)
      throw error
    }
  }

  function nextSequence(): number {
    const value = sequence
    sequence += 1
    return value
  }

  async function enqueue(input: EnqueueInput): Promise<QueueOp> {
    const op = createQueueOp(
      {
        id: newLocalId('op'),
        kind: input.kind,
        workOrderId: input.workOrderId,
        label: input.label,
        method: 'POST',
        path: input.path,
        body: input.body,
        ifMatch: input.ifMatch,
        idempotencyKey: newLocalId('idem'),
        localFileId: input.localFileId,
      },
      { now: Date.now(), sequence: nextSequence() },
    )
    await persistOp(op)
    return op
  }

  // ---- actions the screens call -------------------------------------------------

  async function setTaskDone(
    workOrderId: string,
    taskId: string,
    title: string,
    isDone: boolean,
    version: number,
  ): Promise<void> {
    const detail = details.value[workOrderId]
    if (detail?.tasks) {
      detail.tasks = detail.tasks.map((task) =>
        task.id === taskId ? { ...task, isDone, doneAt: isDone ? new Date().toISOString() : null } : task,
      )
      await saveJobDetail(detail)
    }
    await enqueue({
      kind: 'task.complete',
      workOrderId,
      label: `Checklist · ${title}`,
      path: `/work-orders/${workOrderId}/tasks/${taskId}/complete`,
      body: { isDone },
      ifMatch: String(version),
    })
    void sync()
  }

  async function addDiagnosis(
    workOrderId: string,
    payload: { symptoms: string; findings: string; diagnosis: string; recommendedAction: string },
    version: number,
  ): Promise<void> {
    await enqueue({
      kind: 'diagnosis.create',
      workOrderId,
      label: 'Diagnosis note',
      path: `/work-orders/${workOrderId}/diagnoses`,
      body: { ...payload },
      ifMatch: String(version),
    })
    void sync()
  }

  async function consumePart(
    workOrderId: string,
    lineId: string,
    quantity: number,
    version: number,
  ): Promise<void> {
    await enqueue({
      kind: 'part.consume',
      workOrderId,
      label: `Parts · consume ${quantity}`,
      path: `/work-orders/${workOrderId}/parts/${lineId}/consume`,
      body: { quantity },
      ifMatch: String(version),
    })
    void sync()
  }

  async function returnPart(
    workOrderId: string,
    lineId: string,
    quantity: number,
    version: number,
  ): Promise<void> {
    await enqueue({
      kind: 'part.return',
      workOrderId,
      label: `Parts · return ${quantity}`,
      path: `/work-orders/${workOrderId}/parts/${lineId}/return`,
      body: { quantity },
      ifMatch: String(version),
    })
    void sync()
  }

  async function transition(
    workOrderId: string,
    to: string,
    label: string,
    version: number,
    reason?: string,
  ): Promise<void> {
    await enqueue({
      kind: 'status.transition',
      workOrderId,
      label: `Status · ${label}`,
      path: `/work-orders/${workOrderId}/transition`,
      body: { to, ...(reason ? { reason } : {}) },
      ifMatch: String(version),
    })
    void sync()
  }

  async function addPhoto(workOrderId: string, file: File, caption: string): Promise<CachedPhoto> {
    const photo: CachedPhoto = {
      id: newLocalId('photo'),
      workOrderId,
      caption,
      blob: file,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
    }
    await savePhoto(photo)
    await enqueue({
      kind: 'photo.upload',
      workOrderId,
      label: `Photo · ${caption || file.name}`,
      path: `/work-orders/${workOrderId}/photos`,
      localFileId: photo.id,
      ifMatch: undefined,
    })
    void sync()
    return photo
  }

  async function addSignature(workOrderId: string, dataUrl: string): Promise<CachedSignature> {
    const signature: CachedSignature = {
      id: newLocalId('signature'),
      workOrderId,
      dataUrl,
      createdAt: new Date().toISOString(),
    }
    await saveSignature(signature)
    await enqueue({
      kind: 'signature.upload',
      workOrderId,
      label: 'Customer signature',
      path: `/work-orders/${workOrderId}/signature`,
      localFileId: signature.id,
      ifMatch: undefined,
    })
    void sync()
    return signature
  }

  async function listPhotos(workOrderId: string): Promise<CachedPhoto[]> {
    return loadPhotos(workOrderId)
  }

  async function listSignatures(workOrderId: string): Promise<CachedSignature[]> {
    return loadSignatures(workOrderId)
  }

  // ---- replay -------------------------------------------------------------------

  async function replayUpload(op: QueueOp): Promise<{ fileId?: string }> {
    const api = useApi()
    if (!op.localFileId) throw new Error('The local file is missing')

    let blob: Blob
    let fileName: string
    let purpose: string
    if (op.kind === 'photo.upload') {
      const photo = await loadPhotos(op.workOrderId).then((rows) => rows.find((row) => row.id === op.localFileId))
      if (!photo) throw new Error('The photo is no longer on this device')
      blob = photo.blob
      fileName = `work-order-${op.workOrderId.slice(0, 8)}-${photo.id.slice(-8)}.jpg`
      purpose = 'case-attachment'
    } else {
      const signature = await loadSignature(op.localFileId)
      if (!signature) throw new Error('The signature is no longer on this device')
      blob = await fileToBlob(signature.dataUrl)
      fileName = `signature-${op.workOrderId.slice(0, 8)}.png`
      purpose = 'report-signature'
    }

    const presign = await api.post<{
      fileId: string
      uploadUrl: string
      method: 'PUT'
      headers: Record<string, string>
    }>(
      '/files/presign',
      {
        purpose,
        fileName,
        mimeType: blob.type || 'application/octet-stream',
        sizeBytes: blob.size,
        entityType: 'work_order',
        entityId: op.workOrderId,
      },
      { suppressAuthRedirect: true },
    )

    const upload = await fetch(presign.uploadUrl, {
      method: presign.method,
      headers: presign.headers,
      body: blob,
    })
    if (!upload.ok) {
      const detail = (await upload.text().catch(() => '')).slice(0, 300)
      throw new ApiClientError({
        code: 'STORAGE_REJECTED',
        message: `Storage rejected the upload (${upload.status})${detail ? `: ${detail}` : ''}`,
        status: upload.status,
      })
    }

    const file = await api.post<{ id: string }>(
      '/files/complete',
      { fileId: presign.fileId },
      { suppressAuthRedirect: true },
    )

    if (op.kind === 'photo.upload' && op.localFileId) {
      await markPhotoUploaded(op.localFileId, file.id)
    }
    if (op.kind === 'signature.upload' && op.localFileId) {
      await markSignatureUploaded(op.localFileId, file.id)
    }
    return { fileId: file.id }
  }

  async function replayOp(op: QueueOp): Promise<Record<string, unknown> | undefined> {
    if (op.kind === 'photo.upload' || op.kind === 'signature.upload') {
      await replayUpload(op)
      return undefined
    }

    const api = useApi()
    const headers: Record<string, string> = {
      'idempotency-key': op.idempotencyKey,
    }
    if (op.ifMatch) headers['if-match'] = `"${op.ifMatch}"`

    return api.post<Record<string, unknown>>(op.path, op.body ?? {}, {
      headers,
      suppressAuthRedirect: true,
    })
  }

  async function conflictFrom(op: QueueOp, error: unknown): Promise<QueueConflict> {
    const conflict: QueueConflict = {
      status: httpStatusOf(error),
      code: codeOf(error),
      message: messageFrom(error),
      localStatus: typeof op.body?.to === 'string' ? op.body.to : null,
      localVersion: op.ifMatch ? Number(op.ifMatch) : null,
      capturedAt: new Date().toISOString(),
    }

    if (!isOnline()) return conflict

    try {
      const api = useApi()
      const server = await api.get<WorkOrderDetail>(`/work-orders/${op.workOrderId}`, {
        suppressAuthRedirect: true,
      })
      conflict.serverStatus = server.status
      conflict.serverVersion = server.version
      conflict.serverTitle = server.title
      conflict.serverUpdatedAt = server.updatedAt
      await cacheJob(server)
    } catch {
      // The conflict stays visible with the local side even when the readback fails.
    }
    return conflict
  }

  function scheduleRetry(): void {
    if (!import.meta.client) return
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    const delay = nextRetryDelay(queue.value, Date.now())
    if (delay === null) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      void sync()
    }, delay)
  }

  async function sync(): Promise<void> {
    if (!import.meta.client) return
    await hydrate()
    if (syncing.value) return
    if (!isOnline()) return
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }

    syncing.value = true
    lastSyncError.value = null
    let guard = 0

    try {
      while (guard < 200) {
        guard += 1
        const next = nextReadyOp(queue.value, Date.now())
        if (!next) break

        await persistOp(markSyncing(next, Date.now()))

        try {
          const result = await replayOp(next)
          await persistOp(markSynced(next, Date.now()))
          if (result && typeof result.id === 'string' && typeof result.woNumber === 'string') {
            await applyServerJob(result as unknown as WorkOrderSummary)
          }
          if (result && typeof result.id === 'string' && typeof result.title === 'string' && 'isDone' in result) {
            const detail = details.value[next.workOrderId]
            if (detail?.tasks) {
              detail.tasks = detail.tasks.map((task) =>
                task.id === result.id ? { ...task, ...(result as unknown as Record<string, unknown>) } as typeof task : task,
              )
              await saveJobDetail(detail)
            }
          }
          lastSyncAt.value = new Date().toISOString()
          await setMeta(LAST_SYNC_KEY, lastSyncAt.value)
        } catch (error) {
          const status = httpStatusOf(error)
          const conflict = status === 409 || status === 412 ? await conflictFrom(next, error) : undefined
          const failure = markReplayFailure(
            next,
            { status, code: codeOf(error), message: messageFrom(error), conflict },
            Date.now(),
          )
          await persistOp(failure)
          lastSyncError.value = failure.lastError ?? null
          await setMeta(LAST_ERROR_KEY, lastSyncError.value)
          if (status === 0 || status >= 500) break
        }
      }
    } finally {
      syncing.value = false
      scheduleRetry()
    }
  }

  async function retry(id: string): Promise<void> {
    const op = queue.value.find((row) => row.id === id)
    if (!op) return
    await persistOp(retryOp(op, Date.now()))
    void sync()
  }

  async function retryAllFailed(): Promise<void> {
    const rows = queue.value.filter((op) => op.status === 'failed')
    for (const op of rows) {
      await persistOp(retryOp(op, Date.now()))
    }
    void sync()
  }

  async function settleConflict(id: string, action: 'server' | 'local'): Promise<void> {
    const op = queue.value.find((row) => row.id === id)
    if (!op) return

    if (action === 'server' && op.conflict?.serverStatus) {
      const detail = details.value[op.workOrderId]
      if (detail) {
        detail.status = op.conflict.serverStatus
        detail.version = op.conflict.serverVersion ?? detail.version
        detail.title = op.conflict.serverTitle ?? detail.title
        detail.updatedAt = op.conflict.serverUpdatedAt ?? detail.updatedAt
        await saveJobDetail(detail)
        await applyServerJob(detail)
      }
    }

    await persistOp(resolveConflict(op, action, Date.now()))
    if (action === 'local') void sync()
  }

  async function discard(id: string): Promise<void> {
    await deleteQueueOp(id)
    queue.value = queue.value.filter((op) => op.id !== id)
  }

  async function clearSynced(): Promise<void> {
    await deleteSyncedQueue(true)
    queue.value = queue.value.filter((op) => op.status !== 'synced')
    await refreshStorage()
  }

  async function refreshStorage(): Promise<void> {
    storage.value = await estimateStorage()
  }

  async function clearAll(): Promise<void> {
    await clearOfflineData()
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    queue.value = []
    jobs.value = []
    details.value = {}
    today.value = null
    lastSyncAt.value = null
    lastSyncError.value = null
    storage.value = null
    sequence = 1
    hydrated.value = false
  }

  return {
    queue,
    jobs,
    details,
    today,
    lastSyncAt,
    lastSyncError,
    hydrated,
    syncing,
    storage,
    counts,
    conflicts,
    failed,
    pending,
    hasWork,
    hydrate,
    cacheToday,
    cacheJobs,
    cacheJob,
    markSyncedAt,
    getJob,
    enqueue,
    setTaskDone,
    addDiagnosis,
    consumePart,
    returnPart,
    transition,
    addPhoto,
    addSignature,
    listPhotos,
    listSignatures,
    sync,
    retry,
    retryAllFailed,
    settleConflict,
    discard,
    clearSynced,
    refreshStorage,
    clearAll,
  }
})
