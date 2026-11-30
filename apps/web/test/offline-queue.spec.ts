import { describe, expect, it } from 'vitest'
import {
  backoffDelay,
  classifyReplayStatus,
  createQueueOp,
  markReplayFailure,
  markSynced,
  markSyncing,
  MAX_ATTEMPTS,
  nextReadyOp,
  nextRetryDelay,
  orderedQueue,
  queueCounts,
  resolveConflict,
  retryOp,
  type QueueConflict,
  type QueueOp,
} from '../app/composables/useOfflineCore'

function makeOp(overrides: Partial<QueueOp> = {}): QueueOp {
  return {
    ...createQueueOp(
      {
        id: 'op-1',
        kind: 'status.transition',
        workOrderId: 'wo-1',
        label: 'Status · Work complete',
        method: 'POST',
        path: '/work-orders/wo-1/transition',
        body: { to: 'PENDING_INSPECTION' },
        ifMatch: '3',
        idempotencyKey: 'idem-1',
      },
      { now: 1_000, sequence: 1 },
    ),
    ...overrides,
  }
}

function conflict(overrides: Partial<QueueConflict> = {}): QueueConflict {
  return {
    status: 412,
    code: 'PRECONDITION_FAILED',
    message: 'The work order changed',
    localStatus: 'PENDING_INSPECTION',
    localVersion: 3,
    serverStatus: 'PAUSED',
    serverVersion: 5,
    serverTitle: 'Replace compressor and test circuit',
    serverUpdatedAt: '2026-11-30T05:00:00.000Z',
    capturedAt: '2026-11-30T05:05:00.000Z',
    ...overrides,
  }
}

describe('queue creation', () => {
  it('starts queued with a stable idempotency key and sequence', () => {
    const op = makeOp()
    expect(op.status).toBe('queued')
    expect(op.attempts).toBe(0)
    expect(op.nextAttemptAt).toBe(0)
    expect(op.idempotencyKey).toBe('idem-1')
    expect(op.sequence).toBe(1)
    expect(op.createdAt).toBe(new Date(1_000).toISOString())
  })
})

describe('replay classification', () => {
  it('treats network, timeout, throttling and 5xx as retryable', () => {
    for (const status of [0, 408, 425, 429, 500, 503]) {
      expect(classifyReplayStatus(status)).toBe('retry')
    }
  })

  it('treats 409 and 412 as conflicts, never silent overwrites', () => {
    expect(classifyReplayStatus(409)).toBe('conflict')
    expect(classifyReplayStatus(412)).toBe('conflict')
  })

  it('treats validation and permission errors as failed without retry', () => {
    for (const status of [400, 401, 403, 404, 422]) {
      expect(classifyReplayStatus(status)).toBe('failed')
    }
  })
})

describe('retry and backoff', () => {
  it('doubles the delay per attempt within the cap', () => {
    const fixed = () => 0.5
    expect(backoffDelay(1, fixed)).toBe(1_000)
    expect(backoffDelay(2, fixed)).toBe(2_000)
    expect(backoffDelay(3, fixed)).toBe(4_000)
    expect(backoffDelay(8, fixed)).toBe(30_000)
  })

  it('keeps a 5xx action queued with a future retry time', () => {
    const op = markReplayFailure(
      makeOp(),
      { status: 503, message: 'API unavailable' },
      10_000,
      () => 0.5,
    )
    expect(op.status).toBe('queued')
    expect(op.attempts).toBe(1)
    expect(op.nextAttemptAt).toBe(11_000)
    expect(op.lastHttpStatus).toBe(503)
  })

  it('moves to failed after the attempt budget is spent', () => {
    let op = makeOp({ attempts: MAX_ATTEMPTS - 1 })
    op = markReplayFailure(op, { status: 500, message: 'Still down' }, 20_000, () => 0.5)
    expect(op.status).toBe('failed')
    expect(op.attempts).toBe(MAX_ATTEMPTS)
    expect(op.nextAttemptAt).toBe(0)
  })

  it('fails a 4xx immediately with the server reason', () => {
    const op = markReplayFailure(makeOp(), { status: 400, code: 'VALIDATION_FAILED', message: 'Quantity is invalid' }, 5_000)
    expect(op.status).toBe('failed')
    expect(op.lastError).toBe('Quantity is invalid')
    expect(op.lastHttpStatus).toBe(400)
  })

  it('does not let an expired session retry forever', () => {
    const op = markReplayFailure(makeOp(), { status: 401, message: 'Session expired' }, 5_000)
    expect(op.status).toBe('failed')
    expect(op.attempts).toBe(1)
  })
})

describe('conflict handling', () => {
  it('stores a 412 as conflict with both versions and no automatic retry', () => {
    const op = markReplayFailure(
      makeOp(),
      { status: 412, code: 'PRECONDITION_FAILED', message: 'The work order changed', conflict: conflict() },
      6_000,
      () => 0.5,
    )
    expect(op.status).toBe('conflict')
    expect(op.nextAttemptAt).toBe(0)
    expect(op.conflict?.localVersion).toBe(3)
    expect(op.conflict?.serverVersion).toBe(5)
    expect(op.conflict?.serverStatus).toBe('PAUSED')
  })

  it('stores a 409 state collision as conflict too', () => {
    const op = markReplayFailure(
      makeOp(),
      { status: 409, code: 'CONFLICT', message: 'Work order is closed', conflict: conflict({ status: 409, code: 'CONFLICT' }) },
      6_000,
    )
    expect(op.status).toBe('conflict')
    expect(op.conflict?.status).toBe(409)
  })

  it('keeps the server version by default and discards only the local action', () => {
    const conflicted = makeOp({ status: 'conflict', conflict: conflict(), attempts: 1 })
    const settled = resolveConflict(conflicted, 'server', 7_000)
    expect(settled.status).toBe('synced')
    expect(settled.resolution).toBe('server')
    expect(settled.lastError).toBe('Kept the server version')
    expect(settled.body).toEqual({ to: 'PENDING_INSPECTION' })
  })

  it('retries against the server version only when the technician chooses', () => {
    const conflicted = makeOp({ status: 'conflict', conflict: conflict(), attempts: 2 })
    const settled = resolveConflict(conflicted, 'local', 8_000)
    expect(settled.status).toBe('queued')
    expect(settled.resolution).toBe('local')
    expect(settled.attempts).toBe(0)
    expect(settled.ifMatch).toBe('5')
    expect(settled.nextAttemptAt).toBe(0)
  })
})

describe('reducer helpers', () => {
  it('replays in FIFO order and only when due', () => {
    const a = makeOp({ id: 'a', sequence: 1, nextAttemptAt: 10_000 })
    const b = makeOp({ id: 'b', sequence: 2, nextAttemptAt: 5_000 })
    const c = makeOp({ id: 'c', sequence: 3, nextAttemptAt: 0, status: 'syncing' })
    expect(nextReadyOp([b, c, a], 1_000)).toBeUndefined()
    expect(nextReadyOp([b, c, a], 6_000)?.id).toBe('b')
    expect(nextReadyOp([b, c, a], 11_000)?.id).toBe('a')
    expect(orderedQueue([b, a]).map((op) => op.id)).toEqual(['a', 'b'])
  })

  it('counts pending without counting synced, failed or conflicted rows', () => {
    const ops = [
      makeOp({ id: '1', status: 'queued' }),
      makeOp({ id: '2', status: 'syncing' }),
      makeOp({ id: '3', status: 'synced' }),
      makeOp({ id: '4', status: 'failed' }),
      makeOp({ id: '5', status: 'conflict' }),
    ]
    expect(queueCounts(ops)).toEqual({
      queued: 1,
      syncing: 1,
      synced: 1,
      failed: 1,
      conflict: 1,
      pending: 2,
    })
  })

  it('marks a successful replay synced and clears its error', () => {
    const syncing = markSyncing(makeOp({ attempts: 2, lastError: 'old' }), 2_000)
    const synced = markSynced(syncing, 3_000)
    expect(synced.status).toBe('synced')
    expect(synced.lastError).toBeUndefined()
    expect(synced.updatedAt).toBe(new Date(3_000).toISOString())
  })

  it('manual retry resets attempts and becomes immediately ready', () => {
    const retried = retryOp(makeOp({ status: 'failed', attempts: 4, lastError: 'nope' }), 9_000)
    expect(retried.status).toBe('queued')
    expect(retried.attempts).toBe(0)
    expect(retried.nextAttemptAt).toBe(0)
    expect(retried.lastError).toBeUndefined()
  })

  it('schedules the next automatic retry from the earliest queued backoff', () => {
    const later = makeOp({ id: 'later', nextAttemptAt: 9_000 })
    const sooner = makeOp({ id: 'sooner', nextAttemptAt: 6_000 })
    expect(nextRetryDelay([later, sooner], 5_000)).toBe(1_000)
    expect(nextRetryDelay([later], 5_000, 2_500)).toBe(4_000)
    expect(nextRetryDelay([makeOp({ nextAttemptAt: 6_000 })], 5_000, 2_500)).toBe(2_500)
    expect(nextRetryDelay([makeOp({ nextAttemptAt: 1_000 })], 5_000)).toBe(500)
    expect(nextRetryDelay([makeOp({ status: 'synced' })], 5_000)).toBeNull()
  })
})
