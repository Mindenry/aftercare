/**
 * Friendly copy for technician load failures. The API's raw message never reaches the DOM:
 * pages pick copy by status and show the request id separately.
 */

export interface TechErrorCopy {
  title: string
  message: string
  requestId: string | null
}

function requestIdOf(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const value = (error as { requestId?: unknown }).requestId
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

function statusOf(error: unknown): number {
  if (!error || typeof error !== 'object') return 0
  const value = (error as { status?: unknown }).status
  return typeof value === 'number' ? value : 0
}

export function describeJobsError(error: unknown): TechErrorCopy {
  const requestId = requestIdOf(error)
  const status = statusOf(error)
  if (status === 404) return describeScheduleError(error)
  if (status === 403) return describeScheduleError(error)
  if (status === 401) return describeScheduleError(error)
  if (status === 0) {
    return {
      title: 'Jobs unavailable',
      message: 'The job list could not be reached. Check the connection and try again.',
      requestId,
    }
  }
  return {
    title: 'Jobs unavailable',
    message: 'Your jobs could not be loaded. Nothing was changed. Try again in a moment.',
    requestId,
  }
}

export function describeJobError(error: unknown): TechErrorCopy {
  const requestId = requestIdOf(error)
  const status = statusOf(error)
  if (status === 403) {
    return {
      title: 'No access to this job',
      message: 'This account does not have permission to open this work order.',
      requestId,
    }
  }
  if (status === 401) return describeScheduleError(error)
  if (status === 0) {
    return {
      title: 'Job unavailable',
      message: 'This job could not be reached and is not saved on this device. Check the connection and try again.',
      requestId,
    }
  }
  return {
    title: 'Job unavailable',
    message: 'This job could not be loaded. Nothing was changed. Try again in a moment.',
    requestId,
  }
}

export function describeScheduleError(error: unknown): TechErrorCopy {
  const requestId = requestIdOf(error)
  const status = statusOf(error)

  if (status === 404) {
    return {
      title: 'Technician profile needed',
      message:
        'This account is not linked to a technician profile. Ask an administrator to add the TECHNICIAN role and a technician record.',
      requestId,
    }
  }

  if (status === 403) {
    return {
      title: 'No access to the field schedule',
      message: 'This account does not have permission to view technician jobs. Ask an administrator for access.',
      requestId,
    }
  }

  if (status === 401) {
    return {
      title: 'Session expired',
      message: 'Sign in again to load the field schedule. Saved jobs stay on this device.',
      requestId,
    }
  }

  if (status === 0) {
    return {
      title: 'Schedule unavailable',
      message: 'The field schedule could not be reached. Check the connection and try again.',
      requestId,
    }
  }

  return {
    title: 'Schedule unavailable',
    message: "Today's jobs could not be loaded. Nothing was changed. Try again in a moment.",
    requestId,
  }
}
