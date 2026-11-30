<script setup lang="ts">
import { RefreshCw, Wrench } from '@lucide/vue'
import type { WorkOrderSummary } from '~/composables/useOfflineCore'
import { describeJobsError, type TechErrorCopy } from '~/composables/useOfflineErrors'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })
useHead({ title: 'My jobs' })

const offline = useOfflineStore()
const connection = useConnection()
const api = useApi()
const { push } = useToasts()

const loading = ref(true)
const refreshing = ref(false)
const error = ref<TechErrorCopy | null>(null)
const filter = ref<'open' | 'all'>('open')

const jobs = computed(() => {
  const rows = [...offline.jobs]
  const filtered =
    filter.value === 'open'
      ? rows.filter((job) => !['COMPLETED', 'CANCELLED'].includes(job.status))
      : rows
  return filtered.sort((a, b) => (b.scheduledStart ?? '').localeCompare(a.scheduledStart ?? ''))
})

const errorBlocked = computed(() => Boolean(error.value) && offline.jobs.length === 0)

async function refresh(): Promise<void> {
  refreshing.value = true
  error.value = null
  if (!navigator.onLine) {
    await offline.hydrate()
    refreshing.value = false
    loading.value = false
    if (offline.jobs.length === 0) {
      error.value = {
        title: 'You are offline',
        message: 'No jobs are saved on this device. Reconnect and try again.',
        requestId: null,
      }
    }
    return
  }
  try {
    const page = await api.page<WorkOrderSummary>('/work-orders', {
      query: { mine: 'true', pageSize: 50 },
    })
    await offline.cacheJobs(page.data)
  } catch (err) {
    if (offline.jobs.length === 0) error.value = describeJobsError(err)
    else push({ title: 'Showing saved jobs', message: 'The list could not be refreshed. Saved jobs stay available.', tone: 'warning' })
  } finally {
    refreshing.value = false
    loading.value = false
  }
}

onMounted(async () => {
  connection.start()
  await offline.hydrate()
  await refresh()
})
</script>

<template>
  <div class="mx-auto max-w-[640px] space-y-4">
    <header class="flex items-start justify-between gap-3">
      <div>
        <p class="ac-eyebrow">{{ connection.online ? 'Assigned to you' : 'Saved on this device' }}</p>
        <h1 class="ac-display mt-1 text-[28px] leading-tight text-ink">Jobs</h1>
      </div>
      <UiButton
        variant="secondary"
        size="sm"
        class="min-h-11"
        :loading="refreshing"
        aria-label="Refresh jobs"
        @click="refresh"
      >
        <RefreshCw class="size-4" aria-hidden="true" />
      </UiButton>
    </header>

    <div class="flex gap-1" role="group" aria-label="Job filter">
      <button
        v-for="option in (['open', 'all'] as const)"
        :key="option"
        type="button"
        class="min-h-11 flex-1 rounded-[var(--ac-radius-sm)] border px-3 text-[13px] font-medium capitalize"
        :class="
          filter === option
            ? 'border-line-strong bg-selected text-ink'
            : 'border-line bg-surface text-muted'
        "
        :aria-pressed="filter === option"
        @click="filter = option"
      >
        {{ option === 'open' ? 'Open' : 'All' }}
      </button>
    </div>

    <UiErrorState
      v-if="error"
      :title="error.title"
      :message="error.message"
      :request-id="error.requestId"
      @retry="refresh"
    />

    <template v-if="loading && !error">
      <UiSkeleton v-for="n in 4" :key="n" height="76px" />
    </template>

    <div
      v-else-if="!errorBlocked && jobs.length === 0"
      class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface"
    >
      <UiEmptyState
        title="No jobs assigned"
        description="Dispatch assigns work here. Pull to refresh after they add a job."
      >
        <template #icon>
          <Wrench class="size-5" aria-hidden="true" />
        </template>
      </UiEmptyState>
    </div>

    <ul v-else-if="!errorBlocked" class="space-y-2">
      <li v-for="job in jobs" :key="job.id">
        <NuxtLink
          :to="`/tech/jobs/${job.id}`"
          class="block min-h-[76px] rounded-[var(--ac-radius-md)] border border-line-default bg-surface px-4 py-3 transition-colors hover:bg-hover"
        >
          <div class="flex items-start justify-between gap-3">
            <span class="ac-mono text-[11px] text-muted">{{ job.woNumber }}</span>
            <UiStatusPill :tone="statusTone(job.status)">{{ statusLabel(job.status) }}</UiStatusPill>
          </div>
          <p class="mt-1 truncate text-[14px] font-semibold text-ink">{{ job.title }}</p>
          <p class="mt-0.5 truncate text-[12px] text-muted">
            {{ monthDay(job.scheduledStart) }} · {{ formatTime(job.scheduledStart) }}–{{ formatTime(job.scheduledEnd) }}
          </p>
          <p class="mt-0.5 truncate text-[12px] text-muted">{{ job.serviceAddress }}</p>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
