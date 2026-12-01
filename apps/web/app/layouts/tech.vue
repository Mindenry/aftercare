<script setup lang="ts">
import { CalendarDays, RefreshCw, UserRound, Wrench } from '@lucide/vue'
import type { NavGroup } from '~/utils/navigation'

const nav: NavGroup[] = [
  {
    items: [
      { label: 'Today', to: '/tech', icon: CalendarDays },
      { label: 'Jobs', to: '/tech/jobs', icon: Wrench },
      { label: 'Sync', to: '/tech/sync', icon: RefreshCw },
      { label: 'Account', to: '/tech/profile', icon: UserRound },
    ],
  },
]

const { updateReady, applyUpdate, dismissUpdate } = useOfflineServiceWorker()
const offline = useOfflineStore()

function onOnline(): void {
  void offline.sync()
}

function onWorkerMessage(event: MessageEvent): void {
  if (event.data?.type === 'AFTERCARE_SYNC') void offline.sync()
}

onMounted(() => {
  // Warm the session cache through the worker so an offline reload passes the auth guard.
  if (navigator.onLine && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then(() => fetch('/api/v1/auth/me', { credentials: 'include' }))
      .catch(() => undefined)
  }

  window.addEventListener('online', onOnline)
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
  if (navigator.onLine) void offline.sync()
})

onBeforeUnmount(() => {
  window.removeEventListener('online', onOnline)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
})
</script>

<template>
  <UiAppShell surface="tech" :nav="nav" section="Technician">
    <div
      v-if="updateReady"
      class="mx-auto mb-4 flex max-w-[640px] items-start gap-3 rounded-[var(--ac-radius-md)] border border-info-line bg-info-bg px-3 py-2.5 text-info-fg"
      role="status"
    >
      <RefreshCw class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="text-[14px] font-semibold leading-5">A new version is ready</p>
        <p class="text-[12.5px] leading-5 opacity-90">
          Reload when you are between jobs. Queued actions stay on this device.
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="min-h-11 rounded-[var(--ac-radius-sm)] px-2 text-[14px] font-medium hover:bg-hover"
          @click="applyUpdate"
        >
          Reload
        </button>
        <button
          type="button"
          class="grid size-11 place-items-center rounded-[var(--ac-radius-sm)] hover:bg-hover"
          aria-label="Dismiss update notice"
          @click="dismissUpdate"
        >
          <span aria-hidden="true" class="text-[16px] leading-none">&times;</span>
        </button>
      </div>
    </div>

    <slot />
  </UiAppShell>
</template>
