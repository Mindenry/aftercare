/**
 * Live connection state for the technician surface.
 * `online` is the browser signal; `apiReachable` is a real health probe, so a captive portal
 * or a stopped API is not mistaken for "synced".
 */

let started = false
let interval: ReturnType<typeof setInterval> | null = null
let browserOffline = false

/** Synchronous offline signal for the queue, updated by the same listeners as the UI. */
export function isOfflineSignal(): boolean {
  if (browserOffline) return true
  return typeof navigator !== 'undefined' && !navigator.onLine
}

export function useConnection() {
  const online = useState<boolean>('aftercare-online', () => true)
  const apiReachable = useState<boolean>('aftercare-api-reachable', () => false)
  const checking = useState<boolean>('aftercare-connection-checking', () => false)
  const lastCheckedAt = useState<string | null>('aftercare-connection-checked', () => null)

  async function probe(): Promise<boolean> {
    if (!import.meta.client) return false
    checking.value = true
    try {
      await $fetch('/health/live', { credentials: 'include' })
      apiReachable.value = true
    } catch {
      apiReachable.value = false
    } finally {
      checking.value = false
      lastCheckedAt.value = new Date().toISOString()
    }
    return apiReachable.value
  }

  function start(): void {
    if (!import.meta.client || started) return
    started = true
    online.value = navigator.onLine
    browserOffline = !navigator.onLine

    window.addEventListener('online', () => {
      browserOffline = false
      online.value = true
      void probe()
    })
    window.addEventListener('offline', () => {
      browserOffline = true
      online.value = false
      apiReachable.value = false
    })

    void probe()
    interval = setInterval(() => {
      if (navigator.onLine && !browserOffline) void probe()
    }, 30_000)
  }

  function stop(): void {
    if (!import.meta.client) return
    if (interval) clearInterval(interval)
    interval = null
    started = false
  }

  const effectiveOnline = computed(() => online.value && apiReachable.value)

  return reactive({
    /** Browser reports a network. */
    online,
    /** A health request actually succeeded recently. */
    apiReachable,
    checking,
    lastCheckedAt,
    effectiveOnline,
    probe,
    start,
    stop,
  })
}
