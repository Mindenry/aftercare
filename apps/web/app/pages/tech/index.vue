<script setup lang="ts">
import {
  ArrowRight,
  CircleAlert,
  CloudOff,
  MapPin,
  RefreshCw,
  Wrench,
} from '@lucide/vue'
import type { TodayPayload, WorkOrderSummary } from '~/composables/useOfflineCore'
import { describeScheduleError, type TechErrorCopy } from '~/composables/useOfflineErrors'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })
useHead({ title: 'Today' })

const auth = useAuthStore()
const offline = useOfflineStore()
const connection = useConnection()
const api = useApi()
const { push } = useToasts()

const loading = ref(true)
const refreshing = ref(false)
const loadError = ref<TechErrorCopy | null>(null)
const pullDistance = ref(0)
const page = ref<HTMLElement | null>(null)
const todayLabel = ref('')
let touchStart: number | null = null

const today = computed(() => offline.today)
const todayJobs = computed(() => today.value?.workOrders ?? [])
const laterJobs = computed(() => {
  const known = new Set(todayJobs.value.map((job) => job.id))
  return offline.jobs
    .filter((job) => !known.has(job.id) && !['COMPLETED', 'CANCELLED'].includes(job.status))
    .sort((a, b) => (a.scheduledStart ?? '').localeCompare(b.scheduledStart ?? ''))
})
const nextJob = computed(
  () =>
    todayJobs.value
      .filter((job) => !['COMPLETED', 'CANCELLED'].includes(job.status))
      .sort((a, b) => (a.scheduledStart ?? '').localeCompare(b.scheduledStart ?? ''))[0] ?? null,
)
const otherToday = computed(() =>
  todayJobs.value.filter(
    (job) => job.id !== nextJob.value?.id && !['COMPLETED', 'CANCELLED'].includes(job.status),
  ),
)
const stale = computed(() => {
  const stamp = offline.lastSyncAt ?? today.value?.workOrders?.[0]?.updatedAt
  if (!stamp) return false
  return Date.now() - new Date(stamp).getTime() > 12 * 60 * 60 * 1000
})

const syncLabel = computed(() => {
  if (offline.syncing) return 'Syncing'
  if (!connection.online) return offline.pending > 0 ? `Offline · ${offline.pending} queued` : 'Offline'
  if (offline.counts.conflict > 0) return `${offline.counts.conflict} conflict`
  if (offline.pending > 0) return `${offline.pending} queued`
  if (offline.lastSyncAt) {
    return `Synced ${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(offline.lastSyncAt))}`
  }
  return 'Not synced'
})

const syncTone = computed(() => {
  if (!connection.online) return 'text-warning-fg'
  if (offline.counts.conflict > 0) return 'text-danger-fg'
  if (offline.pending > 0 || offline.syncing) return 'text-info-fg'
  return 'text-success-fg'
})

const syncDot = computed(() => {
  if (!connection.online) return 'bg-warning-fg'
  if (offline.counts.conflict > 0) return 'bg-danger-fg'
  if (offline.pending > 0 || offline.syncing) return 'bg-info-fg'
  return 'bg-success-fg'
})

const daySummary = computed(() => {
  const count = todayJobs.value.filter((job) => job.status !== 'CANCELLED').length
  return `${count} ${count === 1 ? 'job' : 'jobs'}`
})

const cachedJobCount = computed(() => offline.jobs.length)
const pendingCount = computed(() => offline.pending)
const conflictCount = computed(() => offline.counts.conflict)
const hasUsableData = computed(() => Boolean(today.value) || offline.jobs.length > 0)
const errorBlocked = computed(() => Boolean(loadError.value) && !hasUsableData.value)

async function refresh(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  loadError.value = null

  if (!navigator.onLine) {
    await offline.hydrate()
    refreshing.value = false
    loading.value = false
    if (hasUsableData.value) {
      push({ title: 'Showing saved jobs', message: 'Reconnect to refresh the schedule.', tone: 'warning' })
    } else {
      loadError.value = {
        title: 'You are offline',
        message: "Today's jobs are not saved on this device. Reconnect and try again.",
        requestId: null,
      }
    }
    return
  }

  try {
    const payload = await api.get<TodayPayload>('/technicians/me/today', { suppressAuthRedirect: true })
    await offline.cacheToday(payload)
    const mine = await api.page<WorkOrderSummary>('/work-orders', {
      query: { mine: 'true', pageSize: 50 },
    })
    await offline.cacheJobs(mine.data)
    await offline.markSyncedAt()
    loadError.value = null
    void offline.sync()
  } catch (error) {
    loadError.value = describeScheduleError(error)
  } finally {
    refreshing.value = false
    loading.value = false
  }
}

function onTouchStart(event: TouchEvent): void {
  if (window.scrollY <= 0 && event.touches[0]) touchStart = event.touches[0].clientY
}

function onTouchMove(event: TouchEvent): void {
  if (touchStart === null || !event.touches[0] || window.scrollY > 0) return
  const delta = event.touches[0].clientY - touchStart
  if (delta <= 0) return
  pullDistance.value = Math.min(88, delta * 0.5)
  if (delta > 12) event.preventDefault()
}

function onTouchEnd(): void {
  if (pullDistance.value > 52) void refresh()
  pullDistance.value = 0
  touchStart = null
}

function onWorkerMessage(event: MessageEvent): void {
  if (event.data?.type === 'AFTERCARE_SYNC') void offline.sync()
}

onMounted(async () => {
  todayLabel.value = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  connection.start()
  await offline.hydrate()
  await refresh()
  void offline.refreshStorage()

  page.value?.addEventListener('touchstart', onTouchStart, { passive: true })
  page.value?.addEventListener('touchmove', onTouchMove, { passive: false })
  page.value?.addEventListener('touchend', onTouchEnd, { passive: true })
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage)

  window.addEventListener('online', () => void offline.sync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) void offline.sync()
  })
})

onBeforeUnmount(() => {
  page.value?.removeEventListener('touchstart', onTouchStart)
  page.value?.removeEventListener('touchmove', onTouchMove)
  page.value?.removeEventListener('touchend', onTouchEnd)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
})
</script>

<template>
  <div ref="page" class="mx-auto max-w-[680px] space-y-6">
    <div
      class="flex items-center justify-center overflow-hidden text-[12.5px] text-muted transition-[height]"
      :style="{ height: `${pullDistance}px` }"
      aria-hidden="true"
    >
      <RefreshCw class="mr-1.5 size-3.5" :class="pullDistance > 52 ? 'animate-spin' : ''" />
      {{ pullDistance > 52 ? 'Release to refresh' : 'Pull to refresh' }}
    </div>

    <UiPageHeader
      title="Today"
      :eyebrow="todayLabel || 'Field schedule'"
      :description="`${auth.displayName || 'Technician'} · ${daySummary}`"
    >
      <template #actions>
        <NuxtLink
          to="/tech/sync"
          class="inline-flex min-h-11 items-center gap-2 rounded-[var(--ac-radius-sm)] border border-line-default px-2.5 text-[12.5px] text-ink-2 transition-colors hover:border-ink hover:text-ink"
          :aria-label="`Sync status: ${syncLabel}`"
        >
          <span class="size-1.5 rounded-full" :class="syncDot" aria-hidden="true" />
          <span :class="syncTone">{{ syncLabel }}</span>
        </NuxtLink>
        <NuxtLink
          to="/tech/profile"
          class="grid size-11 place-items-center rounded-full border border-line-control bg-surface text-[12.5px] font-semibold text-ink"
          :aria-label="`Account: ${auth.displayName || 'technician'}`"
        >
          {{ auth.initials || 'A' }}
        </NuxtLink>
      </template>
    </UiPageHeader>

    <div
      v-if="!connection.online"
      class="flex items-start gap-2.5 rounded-[var(--ac-radius-sm)] border border-warning-line bg-warning-bg px-3 py-2.5 text-warning-fg"
      role="status"
    >
      <CloudOff class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p class="text-[14.5px] leading-[21px]">
        Offline. Showing jobs saved on this device. Completed work is queued and sends when you
        reconnect.
      </p>
    </div>

    <div
      v-else-if="stale"
      class="flex items-start gap-2.5 rounded-[var(--ac-radius-sm)] border border-warning-line bg-warning-bg px-3 py-2.5 text-warning-fg"
      role="status"
    >
      <CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p class="text-[14.5px] leading-[21px]">
        Saved jobs are over 12 hours old. Refresh before starting a job.
      </p>
    </div>

    <UiErrorState
      v-if="loadError"
      :title="loadError.title"
      :message="loadError.message"
      :request-id="loadError.requestId"
      :compact="hasUsableData"
      @retry="refresh"
    />

    <template v-if="loading && !today && !loadError">
      <div class="ac-panel p-4">
        <UiSkeleton width="38%" height="10px" />
        <UiSkeleton width="72%" height="20px" class="mt-3" />
        <UiSkeleton width="52%" height="14px" class="mt-2" />
      </div>
      <UiSkeleton v-for="n in 3" :key="n" height="56px" />
    </template>

    <template v-else-if="!errorBlocked">
      <section v-if="nextJob" class="ac-panel" aria-labelledby="next-job-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <p id="next-job-heading" class="ac-eyebrow">Next up</p>
          <UiStatusPill :tone="statusTone(nextJob.status)">{{ statusLabel(nextJob.status) }}</UiStatusPill>
        </div>

        <div class="p-4">
          <NuxtLink :to="`/tech/jobs/${nextJob.id}`" class="block">
            <p class="ac-mono text-[12.5px] leading-[18px] text-muted">
              {{ formatTime(nextJob.scheduledStart) }}–{{ formatTime(nextJob.scheduledEnd) }} ·
              {{ nextJob.woNumber }}
            </p>
            <p class="mt-1.5 text-[20px] font-semibold leading-[26px] tracking-[-0.02em] text-ink">
              {{ nextJob.title }}
            </p>
            <p class="mt-1.5 flex items-start gap-1.5 text-[14.5px] leading-[21px] text-ink-2">
              <MapPin class="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
              <span>{{ nextJob.serviceAddress }}{{ nextJob.serviceCity ? `, ${nextJob.serviceCity}` : '' }}</span>
            </p>
          </NuxtLink>

          <div class="mt-4 flex flex-wrap items-center gap-2">
            <UiButton :to="`/tech/jobs/${nextJob.id}`" size="lg" class="min-h-11 flex-1">
              Open job
              <ArrowRight class="size-4" aria-hidden="true" />
            </UiButton>
            <UiButton
              v-if="nextJob.serviceLat && nextJob.serviceLng"
              :to="`https://www.google.com/maps/dir/?api=1&destination=${nextJob.serviceLat},${nextJob.serviceLng}`"
              variant="secondary"
              size="lg"
              class="min-h-11"
              aria-label="Navigate to the service address"
            >
              <MapPin class="size-4" aria-hidden="true" />
              Navigate
            </UiButton>
          </div>
        </div>
      </section>

      <UiEmptyState
        v-else-if="!loadError"
        title="No jobs today"
        description="Dispatch will add work here. Pull down to refresh."
      >
        <template #action>
          <UiButton variant="quiet" size="sm" :loading="refreshing" @click="refresh">
            <RefreshCw class="size-3.5" aria-hidden="true" />
            Refresh
          </UiButton>
        </template>
      </UiEmptyState>

      <section
        v-if="otherToday.length > 0"
        class="ac-panel overflow-hidden"
        aria-labelledby="today-heading"
      >
        <div class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="today-heading" class="text-[14.5px] font-semibold leading-[21px] text-ink">
            Later today
          </h2>
          <span class="ac-mono text-[12.5px] text-muted">{{ otherToday.length }}</span>
        </div>
        <ul class="divide-y divide-line">
          <li v-for="job in otherToday" :key="job.id">
            <NuxtLink
              :to="`/tech/jobs/${job.id}`"
              class="flex min-h-[72px] items-start gap-3 px-4 py-3 transition-colors hover:bg-hover"
            >
              <span class="ac-mono w-12 shrink-0 pt-0.5 text-[12.5px] leading-[18px] text-muted">
                {{ formatTime(job.scheduledStart) }}
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[14.5px] font-medium leading-[21px] text-ink">{{ job.title }}</span>
                <span class="mt-0.5 block truncate text-[12.5px] leading-[18px] text-muted">{{ job.woNumber }}</span>
              </span>
              <UiStatusPill :tone="statusTone(job.status)">{{ statusLabel(job.status) }}</UiStatusPill>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section
        v-if="laterJobs.length > 0"
        class="ac-panel overflow-hidden"
        aria-labelledby="later-heading"
      >
        <div class="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="later-heading" class="text-[14.5px] font-semibold leading-[21px] text-ink">
            Assigned, not today
          </h2>
          <span class="ac-mono text-[12.5px] text-muted">{{ laterJobs.length }}</span>
        </div>
        <ul class="divide-y divide-line">
          <li v-for="job in laterJobs" :key="job.id">
            <NuxtLink
              :to="`/tech/jobs/${job.id}`"
              class="flex min-h-[72px] items-start gap-3 px-4 py-3 transition-colors hover:bg-hover"
            >
              <span class="ac-mono shrink-0 whitespace-nowrap pt-0.5 text-[12.5px] leading-[18px] text-muted">
                {{ monthDay(job.scheduledStart) }}
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[14.5px] font-medium leading-[21px] text-ink">{{ job.title }}</span>
                <span class="mt-0.5 block truncate text-[12.5px] leading-[18px] text-muted">{{ job.woNumber }}</span>
              </span>
              <UiStatusPill :tone="statusTone(job.status)">{{ statusLabel(job.status) }}</UiStatusPill>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section class="ac-panel px-4 py-3.5" aria-labelledby="device-heading">
        <div class="flex items-baseline justify-between gap-3">
          <h2 id="device-heading" class="text-[14.5px] font-semibold leading-[21px] text-ink">
            On this device
          </h2>
          <NuxtLink
            to="/tech/sync"
            class="ac-target text-[12.5px] text-ink-2 underline underline-offset-4 hover:text-ink"
          >
            Sync
          </NuxtLink>
        </div>
        <dl class="mt-3 grid grid-cols-3 gap-3">
          <div>
            <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ cachedJobCount }}</dd>
            <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Jobs cached</dt>
          </div>
          <div>
            <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ pendingCount }}</dd>
            <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Waiting to send</dt>
          </div>
          <div>
            <dd
              class="ac-mono text-[20px] leading-[24px]"
              :class="conflictCount > 0 ? 'text-danger-fg' : 'text-ink'"
            >
              {{ conflictCount }}
            </dd>
            <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">In conflict</dt>
          </div>
        </dl>
        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton to="/tech/jobs" variant="secondary" size="sm" class="min-h-11">
            <Wrench class="size-3.5" aria-hidden="true" />
            All my jobs
          </UiButton>
          <UiButton to="/tech/sync" variant="quiet" size="sm" class="min-h-11">
            <RefreshCw class="size-3.5" aria-hidden="true" />
            Sync status
          </UiButton>
        </div>
      </section>
    </template>
  </div>
</template>
