import type { ApiSuccess, ErrorCode, PageMeta } from '@aftercare/shared'

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, unknown>
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Do not bounce to /login on 401 (the caller handles it, e.g. session probes). */
  suppressAuthRedirect?: boolean
}

export interface ApiPage<T> {
  data: T[]
  meta: PageMeta
}

/** A typed transport error. Network failures have status 0 and network=true. */
export class ApiClientError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: unknown
  readonly requestId?: string
  readonly network: boolean

  constructor(input: {
    code: string
    message: string
    status: number
    details?: unknown
    requestId?: string
    network?: boolean
  }) {
    super(input.message)
    this.name = 'ApiClientError'
    this.code = input.code
    this.status = input.status
    this.details = input.details
    this.requestId = input.requestId
    this.network = input.network ?? input.status === 0
  }
}

interface ApiErrorEnvelope {
  error?: {
    code?: ErrorCode | string
    message?: string
    details?: unknown
    requestId?: string
  }
}

const CSRF_COOKIE = 'aftercare_csrf'
const CSRF_EXEMPT = ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password']
const NETWORK_MESSAGE = "We can't reach AFTERCARE right now. Check your connection and try again."

let csrfToken: string | null = null
let csrfRequest: Promise<string> | null = null

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match?.[1] ? decodeURIComponent(match[1]) : null
}

function toClientError(error: unknown): ApiClientError {
  const candidate = error as {
    status?: number
    statusCode?: number
    response?: { status?: number }
    data?: ApiErrorEnvelope
    message?: string
  }
  const status = candidate?.response?.status ?? candidate?.status ?? candidate?.statusCode ?? 0
  const payload = candidate?.data?.error

  if (status === 0) {
    return new ApiClientError({ code: 'NETWORK_ERROR', message: NETWORK_MESSAGE, status: 0, network: true })
  }

  return new ApiClientError({
    code: payload?.code ?? 'INTERNAL_ERROR',
    message: payload?.message ?? candidate?.message ?? 'The request could not be completed.',
    status,
    details: payload?.details,
    requestId: payload?.requestId,
  })
}

function requestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `web-${Date.now()}-${Math.round(Math.random() * 1e9)}`
}

/**
 * The single HTTP entry point for the app.
 * - session cookies travel with every call (`credentials: include`)
 * - non-GET calls carry the double-submit CSRF header
 * - `{ data, meta }` envelopes are unwrapped
 * - errors become ApiClientError with the API's code and request id
 */
export function useApi() {
  const config = useRuntimeConfig()
  const base = config.public.apiBase
  const router = useRouter()

  async function ensureCsrf(): Promise<string> {
    const fromCookie = readCookie(CSRF_COOKIE)
    if (fromCookie) return fromCookie
    if (csrfToken) return csrfToken

    if (!csrfRequest) {
      csrfRequest = $fetch<ApiSuccess<{ csrfToken: string }>>(`${base}/auth/csrf`, {
        credentials: 'include',
      })
        .then((response) => {
          csrfToken = response.data.csrfToken
          return readCookie(CSRF_COOKIE) ?? response.data.csrfToken
        })
        .finally(() => {
          csrfRequest = null
        })
    }

    return csrfRequest
  }

  async function send<T>(
    path: string,
    options: ApiRequestOptions = {},
  ): Promise<{ data: T; meta?: PageMeta }> {
    const method = options.method ?? 'GET'
    const headers: Record<string, string> = {
      'x-request-id': requestId(),
      ...options.headers,
    }

    if (method !== 'GET' && !CSRF_EXEMPT.some((prefix) => path.startsWith(prefix))) {
      headers['x-csrf-token'] = await ensureCsrf()
    }

    try {
      const response = await $fetch<ApiSuccess<T> | undefined>(`${base}${path}`, {
        method,
        body: options.body as never,
        query: options.query as never,
        headers,
        credentials: 'include',
        signal: options.signal,
      })

      if (!response) return { data: undefined as T }
      return { data: response.data, meta: response.meta as PageMeta | undefined }
    } catch (error) {
      const clientError = toClientError(error)

      if (
        clientError.status === 401 &&
        !options.suppressAuthRedirect &&
        !path.startsWith('/auth/') &&
        import.meta.client
      ) {
        const current = router.currentRoute.value
        if (current.path !== '/login') {
          void router.push({ path: '/login', query: { redirect: current.fullPath } })
        }
      }

      throw clientError
    }
  }

  return {
    get: <T>(path: string, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}) =>
      send<T>(path, { ...options, method: 'GET' }).then((result) => result.data),

    post: <T>(path: string, body?: unknown, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}) =>
      send<T>(path, { ...options, method: 'POST', body }).then((result) => result.data),

    patch: <T>(path: string, body?: unknown, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}) =>
      send<T>(path, { ...options, method: 'PATCH', body }).then((result) => result.data),

    delete: <T>(path: string, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}) =>
      send<T>(path, { ...options, method: 'DELETE' }).then((result) => result.data),

    page: <T>(path: string, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}): Promise<ApiPage<T>> =>
      send<T[]>(path, { ...options, method: 'GET' }).then((result) => ({
        data: result.data ?? [],
        meta:
          result.meta ??
          ({ page: 1, pageSize: 25, total: 0, totalPages: 0, hasNext: false, hasPrev: false } as PageMeta),
      })),

    /** Real health probe used by the auth screens and shells; never faked. */
    probe: async (): Promise<{ ok: boolean; latencyMs: number; error?: ApiClientError }> => {
      const started = performance.now()
      try {
        // Health is mounted at the origin, outside the /api/v1 prefix by design.
        await $fetch('/health/live', { credentials: 'include' })
        return { ok: true, latencyMs: Math.round(performance.now() - started) }
      } catch (error) {
        return {
          ok: false,
          latencyMs: Math.round(performance.now() - started),
          error: toClientError(error),
        }
      }
    },

    ensureCsrf,
    readCookie,
  }
}

export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError
}
