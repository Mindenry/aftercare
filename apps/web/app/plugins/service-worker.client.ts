import { registerServiceWorker } from '~/composables/useOfflineSw'

/**
 * Registers the hand-written service worker in built output only. In `nuxt dev` the worker
 * would cache HMR modules and hide changes, so offline checks run against `nuxt build` +
 * `nuxt preview` (documented in service-worker/OFFLINE_TEST.md).
 */
export default defineNuxtPlugin(() => {
  if (!import.meta.client || import.meta.dev) return
  if (window.self !== window.top) return

  const register = (): void => {
    void registerServiceWorker()
  }

  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
