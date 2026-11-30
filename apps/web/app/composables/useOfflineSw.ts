/**
 * Service worker registration, update prompt and background-sync registration.
 * The worker lives at /sw.js (served from apps/web/service-worker) and never activates a new
 * version while the technician is mid-job: the layout shows a prompt, and reload is explicit.
 */

let registration: ServiceWorkerRegistration | null = null
let registered = false
let reloading = false

export function swSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!import.meta.client || !swSupported() || registered) return registration

  registered = true
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    registration = reg

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return
      reloading = true
      window.location.reload()
    })

    const updateState = useState<boolean>('aftercare-sw-update', () => false)
    if (reg.waiting && navigator.serviceWorker.controller) updateState.value = true

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          updateState.value = true
        }
      })
    })

    return reg
  } catch {
    // A failed registration must not break the technician screens. Offline cache still works.
    registered = false
    return null
  }
}

export function useOfflineServiceWorker() {
  const updateReady = useState<boolean>('aftercare-sw-update', () => false)
  const supported = useState<boolean>('aftercare-sw-supported', () => swSupported())

  function applyUpdate(): void {
    const waiting = registration?.waiting
    if (!waiting) {
      window.location.reload()
      return
    }
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }

  function dismissUpdate(): void {
    updateReady.value = false
  }

  async function requestBackgroundSync(): Promise<boolean> {
    if (!registration) return false
    const sync = (registration as ServiceWorkerRegistration & {
      sync?: { register(tag: string): Promise<void> }
    }).sync
    if (!sync) return false
    try {
      await sync.register('aftercare-sync')
      return true
    } catch {
      return false
    }
  }

  return {
    supported,
    updateReady: readonly(updateReady),
    applyUpdate,
    dismissUpdate,
    requestBackgroundSync,
  }
}
