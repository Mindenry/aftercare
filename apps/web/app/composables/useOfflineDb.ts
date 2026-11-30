import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type {
  CachedPhoto,
  CachedSignature,
  QueueOp,
  WorkOrderDetail,
  WorkOrderSummary,
} from './useOfflineCore'

/**
 * Everything the technician can read offline lives in one IndexedDB database.
 * Photos are stored as Blobs, signatures as PNG data URLs, and every mutation as a queue row.
 */

interface OfflineDbSchema extends DBSchema {
  jobs: {
    key: string
    value: { id: string; data: WorkOrderSummary; cachedAt: string }
  }
  details: {
    key: string
    value: { id: string; data: WorkOrderDetail; cachedAt: string }
  }
  queue: {
    key: string
    value: QueueOp
    indexes: { 'by-status': string; 'by-work-order': string }
  }
  photos: {
    key: string
    value: CachedPhoto
    indexes: { 'by-work-order': string }
  }
  signatures: {
    key: string
    value: CachedSignature
    indexes: { 'by-work-order': string }
  }
  meta: {
    key: string
    value: { key: string; value: unknown }
  }
}

const DB_NAME = 'aftercare-offline'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<OfflineDbSchema>> | null = null

function unavailable(): never {
  throw new Error('Offline storage is only available in the browser')
}

/** IndexedDB refuses Vue reactive proxies; jobs, details and queue rows are JSON data. */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function getDb(): Promise<IDBPDatabase<OfflineDbSchema>> {
  if (typeof indexedDB === 'undefined') unavailable()
  if (!dbPromise) {
    dbPromise = openDB<OfflineDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('jobs')) {
          db.createObjectStore('jobs', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('details')) {
          db.createObjectStore('details', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('queue')) {
          const queue = db.createObjectStore('queue', { keyPath: 'id' })
          queue.createIndex('by-status', 'status')
          queue.createIndex('by-work-order', 'workOrderId')
        }
        if (!db.objectStoreNames.contains('photos')) {
          const photos = db.createObjectStore('photos', { keyPath: 'id' })
          photos.createIndex('by-work-order', 'workOrderId')
        }
        if (!db.objectStoreNames.contains('signatures')) {
          const signatures = db.createObjectStore('signatures', { keyPath: 'id' })
          signatures.createIndex('by-work-order', 'workOrderId')
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

export async function saveJobs(jobs: WorkOrderSummary[]): Promise<void> {
  const db = await getDb()
  const tx = db.transaction('jobs', 'readwrite')
  const now = new Date().toISOString()
  await Promise.all([
    ...jobs.map((job) => tx.store.put({ id: job.id, data: toPlain(job), cachedAt: now })),
    tx.done,
  ])
}

export async function loadJobs(): Promise<WorkOrderSummary[]> {
  const db = await getDb()
  const rows = await db.getAll('jobs')
  return rows.map((row) => row.data)
}

export async function saveJobDetail(detail: WorkOrderDetail): Promise<void> {
  const db = await getDb()
  await db.put('details', { id: detail.id, data: toPlain(detail), cachedAt: new Date().toISOString() })
}

export async function loadJobDetail(id: string): Promise<WorkOrderDetail | null> {
  const db = await getDb()
  const row = await db.get('details', id)
  return row?.data ?? null
}

export async function loadAllDetails(): Promise<WorkOrderDetail[]> {
  const db = await getDb()
  const rows = await db.getAll('details')
  return rows.map((row) => row.data)
}

export async function saveQueueOp(op: QueueOp): Promise<void> {
  const db = await getDb()
  await db.put('queue', toPlain(op))
}

export async function loadQueue(): Promise<QueueOp[]> {
  const db = await getDb()
  return db.getAll('queue')
}

export async function deleteQueueOp(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('queue', id)
}

export async function deleteSyncedQueue(keepConflicts = true): Promise<number> {
  const db = await getDb()
  const tx = db.transaction('queue', 'readwrite')
  let removed = 0
  for await (const cursor of tx.store) {
    const op = cursor.value
    if (op.status === 'synced' || (!keepConflicts && op.status === 'failed')) {
      await cursor.delete()
      removed += 1
    }
  }
  await tx.done
  return removed
}

export async function savePhoto(photo: CachedPhoto): Promise<void> {
  const db = await getDb()
  await db.put('photos', photo)
}

export async function loadPhoto(id: string): Promise<CachedPhoto | null> {
  const db = await getDb()
  return (await db.get('photos', id)) ?? null
}

export async function loadPhotos(workOrderId: string): Promise<CachedPhoto[]> {
  const db = await getDb()
  const rows = await db.getAllFromIndex('photos', 'by-work-order', workOrderId)
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function markPhotoUploaded(id: string, fileId: string): Promise<void> {
  const db = await getDb()
  const photo = await db.get('photos', id)
  if (!photo) return
  await db.put('photos', { ...photo, uploadedFileId: fileId })
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('photos', id)
}

export async function saveSignature(signature: CachedSignature): Promise<void> {
  const db = await getDb()
  await db.put('signatures', signature)
}

export async function loadSignature(id: string): Promise<CachedSignature | null> {
  const db = await getDb()
  return (await db.get('signatures', id)) ?? null
}

export async function loadSignatures(workOrderId: string): Promise<CachedSignature[]> {
  const db = await getDb()
  const rows = await db.getAllFromIndex('signatures', 'by-work-order', workOrderId)
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function markSignatureUploaded(id: string, fileId: string): Promise<void> {
  const db = await getDb()
  const signature = await db.get('signatures', id)
  if (!signature) return
  await db.put('signatures', { ...signature, uploadedFileId: fileId })
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await getDb()
  const row = await db.get('meta', key)
  return (row?.value as T | undefined) ?? null
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.put('meta', { key, value })
}

export async function clearOfflineData(): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['jobs', 'details', 'queue', 'photos', 'signatures', 'meta'], 'readwrite')
  await Promise.all([
    tx.objectStore('jobs').clear(),
    tx.objectStore('details').clear(),
    tx.objectStore('queue').clear(),
    tx.objectStore('photos').clear(),
    tx.objectStore('signatures').clear(),
    tx.objectStore('meta').clear(),
    tx.done,
  ])
}

export async function estimateStorage(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null
  const estimate = await navigator.storage.estimate()
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 }
}

export function newLocalId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.round(Math.random() * 1e9)}`
  return `${prefix}-${uuid}`
}
