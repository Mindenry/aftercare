<script setup lang="ts">
import {
  CircleAlert,
  CircleCheck,
  HardDrive,
  Info,
  RefreshCw,
  RotateCcw,
  Trash2,
} from '@lucide/vue'
import type { QueueOp } from '~/composables/useOfflineCore'
import { PWA_VERSION } from '~/composables/useOfflineCore'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })
useHead({ title: 'Sync' })

const offline = useOfflineStore()
const connection = useConnection()
const { push } = useToasts()
const { supported: swSupported, requestBackgroundSync } = useOfflineServiceWorker()

const ready = ref(false)
const busy = ref<string | null>(null)
const confirmClear = ref(false)
const backgroundSync = ref(false)

const active = computed(() =>
  offline.queue.filter((op) => ['queued', 'syncing'].includes(op.status)),
)
const failed = computed(() => offline.queue.filter((op) => op.status === 'failed'))
const conflicts = computed(() => offline.queue.filter((op) => op.status === 'conflict'))
const recent = computed(() =>
  offline.queue.filter((op) => op.status === 'synced').slice(-8).reverse(),
)

const statusTone = (status: string) => {
  if (status === 'synced') return 'text-success-fg'
  if (status === 'failed' || status === 'conflict') return 'text-danger-fg'
  if (status === 'syncing') return 'text-info-fg'
  return 'text-ink-2'
}

const storageLabel = computed(() => {
  const info = offline.storage
  if (!info) return 'Storage usage is not available in this browser'
  const used = info.usage > 1024 * 1024 ? `${(info.usage / 1024 / 1024).toFixed(1)} MB` : `${Math.round(info.usage / 1024)} KB`
  return `${used} on this device`
})

function label(op: QueueOp): string {
  return op.label
}

function when(op: QueueOp): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(op.updatedAt))
}

async function syncNow(): Promise<void> {
  if (!navigator.onLine) {
    push({ title: 'You are offline', message: 'Actions will send when the connection returns.', tone: 'warning' })
    return
  }
  busy.value = 'sync'
  await offline.sync()
  await offline.refreshStorage()
  busy.value = null
  if (offline.pending === 0 && offline.conflicts.length === 0) {
    push({ title: 'Everything is synced', message: `Sent at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, tone: 'success' })
  } else if (offline.counts.conflict > 0) {
    push({ title: 'A conflict needs your decision', message: 'Review both versions below.', tone: 'danger' })
  } else {
    push({ title: 'Some actions are still waiting', message: 'The list below shows the reason for each one.', tone: 'warning' })
  }
}

async function retry(id: string): Promise<void> {
  busy.value = id
  await offline.retry(id)
  busy.value = null
}

async function retryFailed(): Promise<void> {
  busy.value = 'retry-all'
  await offline.retryAllFailed()
  busy.value = null
}

async function settle(id: string, action: 'server' | 'local'): Promise<void> {
  busy.value = id
  await offline.settleConflict(id, action)
  busy.value = null
  if (action === 'server') {
    push({ title: 'Kept the server version', message: 'The queued action was discarded.', tone: 'neutral' })
  } else {
    push({ title: 'Retrying with your version', message: 'The action is sending against the current version.', tone: 'info' })
  }
}

async function clearSynced(): Promise<void> {
  await offline.clearSynced()
  await offline.refreshStorage()
  push({ title: 'Synced actions cleared', message: 'Saved jobs and photos stay on the device.', tone: 'neutral' })
}

async function clearEverything(): Promise<void> {
  confirmClear.value = false
  await offline.clearAll()
  push({ title: 'Local data cleared', message: 'Open a job while online to cache it again.', tone: 'warning' })
}

async function registerBackgroundSync(): Promise<void> {
  backgroundSync.value = await requestBackgroundSync()
  push({
    title: backgroundSync.value ? 'Background sync registered' : 'Background sync is not available',
    message: backgroundSync.value
      ? 'The browser will ask the app to send when connectivity returns.'
      : 'Open the app and press Sync now after reconnecting.',
    tone: backgroundSync.value ? 'success' : 'warning',
  })
}

onMounted(async () => {
  connection.start()
  await offline.hydrate()
  await offline.refreshStorage()
  ready.value = true
  if (navigator.onLine) void offline.sync()
})
</script>

<template>
  <div class="mx-auto max-w-[680px] space-y-6">
    <UiPageHeader
      title="Sync"
      eyebrow="Saved on this device"
      :description="connection.online ? 'The queue sends as soon as the connection allows.' : 'The queue is readable offline. Sending waits for a connection.'"
    />

    <section class="ac-panel px-4 py-3.5" aria-labelledby="sync-status">
      <h2 id="sync-status" class="sr-only">Connection and queue status</h2>
      <div class="flex items-start gap-3">
        <span
          class="mt-1 size-2 shrink-0 rounded-full"
          :class="connection.online ? 'bg-success-fg' : 'bg-warning-fg'"
          aria-hidden="true"
        />
        <div class="min-w-0 flex-1">
          <p class="text-[14.5px] font-semibold leading-[21px] text-ink">
            {{ connection.online ? 'Online' : 'Offline' }}
          </p>
          <p class="mt-0.5 text-[14.5px] leading-[21px] text-ink-2">
            <template v-if="connection.online">
              {{ offline.pending }} waiting · {{ failed.length }} failed · {{ conflicts.length }} conflict
            </template>
            <template v-else>
              {{ offline.pending }} actions will send automatically when you reconnect.
            </template>
          </p>
          <p class="mt-1 ac-mono text-[12.5px] leading-[18px] text-muted">
            Last successful sync:
            {{ offline.lastSyncAt ? formatDateTime(offline.lastSyncAt) : 'not yet' }}
          </p>
        </div>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-2">
        <UiButton class="min-h-11" :loading="busy === 'sync'" :disabled="!connection.online" @click="syncNow">
          <RefreshCw class="size-4" aria-hidden="true" />
          Sync now
        </UiButton>
        <UiButton
          variant="secondary"
          class="min-h-11"
          :disabled="failed.length === 0"
          :loading="busy === 'retry-all'"
          @click="retryFailed"
        >
          <RotateCcw class="size-4" aria-hidden="true" />
          Retry failed
        </UiButton>
      </div>

      <p v-if="offline.lastSyncError" class="mt-2 text-[12.5px] leading-[18px] text-danger-fg">
        Last error: {{ offline.lastSyncError }}
      </p>
    </section>

    <!-- Conflicts -->
    <section v-if="conflicts.length" class="space-y-2" aria-labelledby="conflicts-heading">
      <h2 id="conflicts-heading" class="ac-eyebrow flex items-center gap-1.5">
        <CircleAlert class="size-3.5 text-danger-fg" aria-hidden="true" />
        Conflicts · {{ conflicts.length }}
      </h2>

      <article
        v-for="op in conflicts"
        :key="op.id"
        class="ac-panel border-danger-line p-4"
      >
        <p class="text-[14.5px] font-semibold leading-[21px] text-ink">{{ label(op) }}</p>
        <p class="mt-0.5 text-[14.5px] leading-[21px] text-ink-2">{{ op.conflict?.message }}</p>
        <p class="mt-1 ac-mono text-[12.5px] leading-[18px] text-muted">
          {{ op.conflict?.code }} · {{ when(op) }}
        </p>

        <dl class="mt-3 grid gap-2 text-[14.5px] sm:grid-cols-2">
          <div class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-sunken p-2.5">
            <dt class="text-[12.5px] leading-[18px] text-muted">Your action</dt>
            <dd class="mt-0.5 font-medium text-ink">
              {{ op.conflict?.localStatus ? statusLabel(op.conflict.localStatus) : op.label }}
              <span v-if="op.conflict?.localVersion != null" class="ac-mono block text-[12.5px] text-muted">
                version {{ op.conflict.localVersion }}
              </span>
            </dd>
          </div>
          <div class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-sunken p-2.5">
            <dt class="text-[12.5px] leading-[18px] text-muted">Server now</dt>
            <dd class="mt-0.5 font-medium text-ink">
              {{ op.conflict?.serverStatus ? statusLabel(op.conflict.serverStatus) : 'Not readable' }}
              <span v-if="op.conflict?.serverVersion != null" class="ac-mono block text-[12.5px] text-muted">
                version {{ op.conflict.serverVersion }} · {{ formatDateTime(op.conflict.serverUpdatedAt) }}
              </span>
            </dd>
          </div>
        </dl>

        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton variant="secondary" size="sm" class="min-h-11" :loading="busy === op.id" @click="settle(op.id, 'server')">
            Keep server version
          </UiButton>
          <UiButton variant="secondary" size="sm" class="min-h-11" @click="settle(op.id, 'local')">
            Use my version
          </UiButton>
        </div>
        <p class="mt-2 text-[12.5px] leading-[18px] text-muted">
          The server version wins by default. Nothing is overwritten until you choose.
        </p>
      </article>
    </section>

    <!-- Queue -->
    <section class="ac-panel overflow-hidden" aria-labelledby="queue-heading">
      <h2
        id="queue-heading"
        class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5 text-[14.5px] font-semibold leading-[21px] text-ink"
      >
        <span>Waiting to send</span>
        <span class="ac-mono text-[12.5px] leading-[18px] font-normal text-muted">{{ active.length }}</span>
      </h2>
      <p v-if="active.length === 0" class="px-4 py-4 text-[14.5px] leading-[21px] text-ink-2">
        No actions waiting.
      </p>
      <ul v-else class="divide-y divide-line">
        <li v-for="op in active" :key="op.id" class="flex min-h-16 items-start gap-3 px-4 py-3">
          <span
            class="mt-2 size-1.5 shrink-0 rounded-full"
            :class="op.status === 'syncing' ? 'animate-pulse bg-info-fg' : 'bg-muted'"
            aria-hidden="true"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate text-[14.5px] font-medium leading-[21px] text-ink">{{ label(op) }}</p>
            <p class="mt-0.5 text-[12.5px] leading-[18px] text-muted">
              {{ op.status === 'syncing' ? 'Sending' : 'Queued' }} at {{ when(op) }}
              <template v-if="op.attempts"> · attempt {{ op.attempts + 1 }}</template>
            </p>
          </div>
        </li>
      </ul>
    </section>

    <!-- Failed -->
    <section v-if="failed.length" class="ac-panel overflow-hidden border-danger-line" aria-labelledby="failed-heading">
      <h2
        id="failed-heading"
        class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5 text-[14.5px] font-semibold leading-[21px] text-danger-fg"
      >
        <span>Needs attention</span>
        <span class="ac-mono text-[12.5px] leading-[18px] font-normal text-muted">{{ failed.length }}</span>
      </h2>
      <ul class="divide-y divide-line">
        <li v-for="op in failed" :key="op.id" class="px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[14.5px] font-medium leading-[21px] text-ink">{{ label(op) }}</p>
              <p class="mt-0.5 text-[14.5px] leading-[21px] text-danger-fg">{{ op.lastError || 'Send failed' }}</p>
              <p class="mt-0.5 ac-mono text-[12.5px] leading-[18px] text-muted">{{ op.lastHttpStatus ?? 0 }} · {{ when(op) }}</p>
            </div>
            <UiButton variant="secondary" size="sm" class="min-h-11 shrink-0" :loading="busy === op.id" @click="retry(op.id)">
              Retry
            </UiButton>
          </div>
        </li>
      </ul>
    </section>

    <!-- Recent -->
    <section v-if="recent.length" class="ac-panel overflow-hidden" aria-labelledby="recent-heading">
      <h2 id="recent-heading" class="border-b border-line px-4 py-2.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        Recently synced
      </h2>
      <ul class="divide-y divide-line">
        <li v-for="op in recent" :key="op.id" class="flex min-h-14 items-start gap-2 px-4 py-2.5">
          <CircleCheck class="mt-0.5 size-4 shrink-0 text-success-fg" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-[14.5px] leading-[21px] text-ink">{{ label(op) }}</p>
            <p class="text-[12.5px] leading-[18px] text-muted">
              {{ op.resolution === 'server' ? 'Discarded, kept server' : 'Sent' }} · {{ when(op) }}
            </p>
          </div>
        </li>
      </ul>
      <div class="border-t border-line px-4 py-2">
        <UiButton variant="quiet" size="sm" class="min-h-11" @click="clearSynced">
          <Trash2 class="size-3.5" aria-hidden="true" />
          Clear synced actions
        </UiButton>
      </div>
    </section>

    <!-- Storage -->
    <section class="ac-panel px-4 py-3.5" aria-labelledby="storage-heading">
      <h2 id="storage-heading" class="flex items-center gap-1.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        <HardDrive class="size-4 text-muted" aria-hidden="true" />
        Device storage
      </h2>
      <p class="mt-1 text-[14.5px] leading-[21px] text-ink-2">
        {{ storageLabel }} · {{ offline.jobs.length }} cached jobs
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <UiButton variant="secondary" size="sm" class="min-h-11" @click="offline.refreshStorage()">Refresh usage</UiButton>
        <UiButton variant="quiet" size="sm" class="min-h-11" @click="confirmClear = true">Clear all local data</UiButton>
      </div>

      <div class="mt-4 border-t border-line pt-3">
        <p class="text-[14.5px] font-medium leading-[21px] text-ink">Background sync</p>
        <p class="mt-0.5 text-[12.5px] leading-[18px] text-muted">
          {{ swSupported ? 'Service worker is registered in the installed build.' : 'Not supported in this browser.' }}
          Chrome and Android support background sync; iOS Safari does not. On iPhone, open the app and
          press Sync now.
        </p>
        <UiButton variant="secondary" size="sm" class="mt-2 min-h-11" :disabled="!swSupported" @click="registerBackgroundSync">
          Register background sync
        </UiButton>
      </div>

      <p class="mt-4 border-t border-line pt-3 ac-mono text-[12.5px] leading-[18px] text-muted">
        PWA shell {{ PWA_VERSION }} · data stays on this device until you sign out or clear it.
      </p>
    </section>

    <UiDialog v-model:open="confirmClear" title="Clear all local data?" description="Cached jobs, photos, signatures and unsent actions are removed from this device. Anything already synced stays on the server.">
      <p class="text-[14.5px] leading-[21px] text-ink-2">
        If actions are still queued, they are lost. Sync first unless you mean to discard them.
      </p>
      <template #footer>
        <UiButton variant="quiet" @click="confirmClear = false">Keep data</UiButton>
        <UiButton variant="danger" @click="clearEverything">Clear this device</UiButton>
      </template>
    </UiDialog>

    <p v-if="!ready" class="sr-only" aria-live="polite">Loading saved actions</p>
    <p v-if="!connection.online" class="flex items-start gap-2 text-[12.5px] leading-[18px] text-muted">
      <Info class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      The queue and its reasons are readable offline. Sending needs a connection.
    </p>
  </div>
</template>
