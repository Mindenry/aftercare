import { describe, expect, it } from 'vitest'
import { describeJobError, describeJobsError, describeScheduleError } from '../app/composables/useOfflineErrors'

describe('technician schedule error copy', () => {
  it('explains a missing technician profile for 404 and keeps the request reference', () => {
    const copy = describeScheduleError({ status: 404, message: 'Caller is not a technician', requestId: 'req_abc123' })
    expect(copy.title).toBe('Technician profile needed')
    expect(copy.message).toContain('not linked to a technician profile')
    expect(copy.requestId).toBe('req_abc123')
    expect(JSON.stringify(copy)).not.toContain('Caller is not a technician')
  })

  it('uses written copy for permission and session failures', () => {
    expect(describeScheduleError({ status: 403 }).title).toBe('No access to the field schedule')
    expect(describeScheduleError({ status: 401 }).title).toBe('Session expired')
  })

  it('treats a transport failure as a connection problem, not a server crash', () => {
    const copy = describeScheduleError({ status: 0, network: true, message: 'fetch failed' })
    expect(copy.title).toBe('Schedule unavailable')
    expect(copy.message).toContain('could not be reached')
    expect(copy.requestId).toBeNull()
  })

  it('never leaks an arbitrary raw message for 5xx', () => {
    const copy = describeScheduleError({ status: 500, message: 'SQLSTATE[HY000] secret internals' })
    expect(copy.title).toBe('Schedule unavailable')
    expect(copy.message).toContain('Nothing was changed')
    expect(JSON.stringify(copy)).not.toContain('SQLSTATE')
  })

  it('ignores empty or non-string request ids', () => {
    expect(describeScheduleError({ status: 500, requestId: '   ' }).requestId).toBeNull()
    expect(describeScheduleError({ status: 500, requestId: 42 }).requestId).toBeNull()
    expect(describeScheduleError(null).requestId).toBeNull()
  })

  it('uses the same technician explanation on the jobs list without raw text', () => {
    const copy = describeJobsError({ status: 404, message: 'Caller is not a technician', requestId: 'req_jobs' })
    expect(copy.title).toBe('Technician profile needed')
    expect(copy.requestId).toBe('req_jobs')
    expect(JSON.stringify(copy)).not.toContain('Caller is not a technician')
  })

  it('keeps a failed job load distinct from a 404 assignment', () => {
    const copy = describeJobError({ status: 500, message: 'boom internals', requestId: 'req_job' })
    expect(copy.title).toBe('Job unavailable')
    expect(copy.requestId).toBe('req_job')
    expect(JSON.stringify(copy)).not.toContain('boom')
  })
})
