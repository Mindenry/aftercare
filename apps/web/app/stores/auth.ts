import type { SessionUser } from '@aftercare/shared'
import { defineStore } from 'pinia'
import { ApiClientError } from '~/composables/useApi'

export interface LoginPayload {
  email: string
  password: string
  organizationSlug?: string
}

export interface RegisterPayload {
  organizationName: string
  organizationSlug?: string
  firstName: string
  lastName: string
  email: string
  password: string
  timezone?: string
  currency?: string
}

type SessionStatus = 'idle' | 'loading' | 'ready'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<SessionUser | null>(null)
  const status = ref<SessionStatus>('idle')
  const offline = ref(false)
  const lastError = ref<ApiClientError | null>(null)

  let pending: Promise<void> | null = null

  const isAuthenticated = computed(() => user.value !== null)

  const displayName = computed(() =>
    user.value ? `${user.value.firstName} ${user.value.lastName}`.trim() : '',
  )

  const initials = computed(() => {
    if (!user.value) return ''
    return `${user.value.firstName.charAt(0)}${user.value.lastName.charAt(0)}`.toUpperCase()
  })

  const defaultRoute = computed(() => {
    const roles = user.value?.roles ?? []
    if (roles.includes('CUSTOMER')) return '/portal'
    if (roles.includes('TECHNICIAN')) return '/tech'
    return '/app'
  })

  function hasPermission(permission: string): boolean {
    return user.value?.permissions.includes(permission) ?? false
  }

  async function load(): Promise<void> {
    status.value = 'loading'
    const api = useApi()
    try {
      user.value = await api.get<SessionUser>('/auth/me', { suppressAuthRedirect: true })
      offline.value = false
      lastError.value = null
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        user.value = null
        offline.value = false
      } else {
        user.value = null
        offline.value = error instanceof ApiClientError ? error.network : true
        lastError.value = error instanceof ApiClientError ? error : null
      }
    } finally {
      status.value = 'ready'
    }
  }

  function ensureSession(force = false): Promise<void> {
    if (status.value === 'ready' && !force) return Promise.resolve()
    if (!pending) {
      pending = load().finally(() => {
        pending = null
      })
    }
    return pending
  }

  async function login(payload: LoginPayload): Promise<SessionUser> {
    const api = useApi()
    const session = await api.post<SessionUser>('/auth/login', payload)
    user.value = session
    status.value = 'ready'
    offline.value = false
    lastError.value = null
    return session
  }

  async function register(payload: RegisterPayload): Promise<SessionUser> {
    const api = useApi()
    const session = await api.post<SessionUser>('/auth/register', payload)
    user.value = session
    status.value = 'ready'
    offline.value = false
    lastError.value = null
    return session
  }

  async function logout(): Promise<void> {
    const api = useApi()
    try {
      await api.post<void>('/auth/logout')
    } catch {
      // A failed logout still clears local state; the cookie may already be gone.
    } finally {
      user.value = null
      status.value = 'ready'
    }
  }

  function clear(): void {
    user.value = null
    status.value = 'idle'
  }

  return {
    user,
    status,
    offline,
    lastError,
    isAuthenticated,
    displayName,
    initials,
    defaultRoute,
    hasPermission,
    ensureSession,
    login,
    register,
    logout,
    clear,
  }
})
