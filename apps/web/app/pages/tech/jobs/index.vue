<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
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
  <div class="mx-auto max-w-[680px] space-y-6">
    <UiPageHeader
      title="Jobs"
      :eyebrow="connection.online ? 'Assigned to you' : 'Saved on this device'"
      :description="filter === 'open' ? 'Work still open on your schedule' : 'Every job assigned to you'"
    >
      <template #actions>
        <UiButton
          variant="secondary"
          size="md"
          class="min-h-11"
          :loading="refreshing"
          aria-label="Refresh jobs"
          @click="refresh"
        >
          <RefreshCw class="size-4" aria-hidden="true" />
          Refresh
        </UiButton>
      </template>
    </UiPageHeader>

    <div
      class="inline-flex overflow-hidden rounded-[var(--ac-radius-sm)] border border-line-default bg-surface p-0.5"
      role="group"
      aria-label="Job filter"
    >
      <button
        v-for="option in (['open', 'all'] as const)"
        :key="option"
        type="button"
        class="h-8 min-w-[88px] rounded-[3px] px-3 text-[12.5px] transition-[background-color,color] duration-[var(--ac-duration-fast)]"
        :class="filter === option ? 'bg-ink font-medium text-inverse' : 'text-ink-2 hover:bg-hover'"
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

    <div v-else-if="!errorBlocked && jobs.length === 0" class="ac-panel">
      <UiEmptyState
        title="No jobs assigned"
        description="Dispatch assigns work here. Pull to refresh after they add a job."
      />
    </div>

    <section v-else-if="!errorBlocked" class="ac-panel overflow-hidden" aria-label="Job list">
      <ul class="divide-y divide-line">
        <li v-for="job in jobs" :key="job.id">
          <NuxtLink
            :to="`/tech/jobs/${job.id}`"
            class="block min-h-[84px] px-4 py-3 transition-colors hover:bg-hover"
          >
            <div class="flex items-start justify-between gap-3">
              <span class="ac-mono text-[12.5px] leading-[18px] text-muted">{{ job.woNumber }}</span>
              <UiStatusPill :tone="statusTone(job.status)">{{ statusLabel(job.status) }}</UiStatusPill>
            </div>
            <p class="mt-1 truncate text-[15px] font-semibold leading-[22px] text-ink">{{ job.title }}</p>
            <p class="mt-0.5 truncate text-[14.5px] leading-[21px] text-ink-2">
              {{ monthDay(job.scheduledStart) }} · {{ formatTime(job.scheduledStart) }}–{{ formatTime(job.scheduledEnd) }}
            </p>
            <p class="mt-0.5 truncate text-[12.5px] leading-[18px] text-muted">{{ job.serviceAddress }}</p>
          </NuxtLink>
        </li>
      </ul>
    </section>
  </div>
</template>
