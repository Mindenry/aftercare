<script setup lang="ts">
import { ArrowRight, CalendarDays, ChevronRight } from '@lucide/vue'
import type { CaseRow, ReorderSuggestionRow, ReportOverview, ReportWorkOrdersResult, SlaReport, WorkOrderRow } from '~/types/api'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Operations dashboard' })

const auth = useAuthStore()
const runtime = useRuntimeConfig()
const reportsEnabled = () => Boolean(runtime.public.features.reportsApi)
const today = ref('')
const rangeDays = ref<1 | 7 | 30>(30)

const range = computed(() => {
  const to = new Date()
  const from = new Date(to.getTime() - (rangeDays.value - 1) * 86_400_000)
  return { from: from.toISOString(), to: to.toISOString() }
})
const rangeLabel = computed(() =>
  rangeDays.value === 1 ? 'Today' : `Last ${rangeDays.value} days`,
)
const rangeOptions: Array<{ days: 1 | 7 | 30; label: string }> = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
]

const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const sla = useDetail<SlaReport>(() => `/reports/sla?from=${range.value.from}&to=${range.value.to}`, { enabled: reportsEnabled })
const overview = useDetail<ReportOverview>(() => `/reports/overview?from=${range.value.from}&to=${range.value.to}`, { enabled: reportsEnabled })
const workOrderReport = useDetail<ReportWorkOrdersResult>(
  () => `/reports/work-orders?from=${range.value.from}&to=${range.value.to}&groupBy=status`,
  { enabled: reportsEnabled },
)

const readyJobs = usePagedList<WorkOrderRow>({
  path: () => '/work-orders',
  query: () => ({ page: 1, pageSize: 5, status: 'READY' }),
})

const waitingCases = usePagedList<CaseRow>({
  path: () => '/cases',
  query: () => ({ page: 1, pageSize: 1, status: 'WAITING_FOR_CUSTOMER' }),
})

const oldestCases = usePagedList<CaseRow>({
  path: () => '/cases',
  query: () => ({ page: 1, pageSize: 5, status: 'NEW', sort: 'createdAt', order: 'asc' }),
})

const schedule = usePagedList<WorkOrderRow>({
  path: () => '/work-orders',
  query: () => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + 86_400_000 - 1)
    return { page: 1, pageSize: 8, from: start.toISOString(), to: end.toISOString() }
  },
})

const reorder = usePagedList<ReorderSuggestionRow>({
  path: () => '/inventory/reorder-suggestions',
  query: () => ({ page: 1, pageSize: 4 }),
  enabled: () => auth.hasPermission('inventory:read'),
})

const lowStock = computed(() => overview.data.value?.inventory?.lowStock)

const kpi = computed(() => {
  const report = overview.data.value
  if (!report) return null
  return {
    opened: report.cases?.total,
    closed: report.cases?.resolved,
    firstTimeFix: workOrderReport.data.value?.firstTimeFixRate,
    slaAttainment: report.sla?.instances ? (report.sla.met / report.sla.instances) * 100 : undefined,
  }
})

function formatKpi(value: unknown, suffix = ''): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'number') {
    return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value)}${suffix}`
  }
  return String(value)
}

function scheduleLabel(row: WorkOrderRow): string {
  return row.scheduledStart ? formatTime(row.scheduledStart, timezone.value) : 'Unscheduled'
}

onMounted(() => {
  today.value = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: timezone.value,
  }).format(new Date())
})
</script>

<template>
  <div class="space-y-6">
    <UiPageHeader
      title="Operations"
      :eyebrow="today || 'Service desk'"
      :description="`${auth.user?.organizationName ?? 'Workspace'} · ${rangeLabel}`"
    >
      <template #actions>
        <div class="inline-flex overflow-hidden rounded-[var(--ac-radius-sm)] border border-line-control" role="group" aria-label="Date range">
          <button
            v-for="option in rangeOptions"
            :key="option.days"
            type="button"
            class="h-9 px-3 text-[12px] transition-colors"
            :class="rangeDays === option.days ? 'bg-ink text-inverse' : 'bg-surface text-ink-2 hover:bg-hover'"
            :aria-pressed="rangeDays === option.days"
            @click="rangeDays = option.days"
          >
            {{ option.label }}
          </button>
        </div>
        <UiButton to="/app/inbox?new=1">New case</UiButton>
      </template>
    </UiPageHeader>

    <UiApiGap
      v-if="!reportsEnabled() || overview.notFound.value || sla.notFound.value"
      feature="Reporting"
    />

    <!-- Attention strip -->
    <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="attention-heading">
      <h2 id="attention-heading" class="sr-only">Needs attention</h2>
      <div class="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <NuxtLink to="/app/inbox" class="flex h-16 flex-col justify-center px-4 transition-colors hover:bg-hover">
          <p class="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted">SLA at risk</p>
          <p class="ac-mono text-[20px] font-semibold leading-7 tabular-nums" :class="sla.data.value?.atRisk ? 'text-warning-fg' : 'text-ink'">
            {{ !reportsEnabled() ? '—' : formatKpi(sla.data.value?.atRisk ?? 0) }}
          </p>
        </NuxtLink>

        <NuxtLink to="/app/work-orders?status=READY" class="flex h-16 flex-col justify-center px-4 transition-colors hover:bg-hover">
          <p class="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted">Ready jobs</p>
          <p class="ac-mono text-[20px] font-semibold leading-7 tabular-nums text-ink">{{ readyJobs.meta.value.total }}</p>
        </NuxtLink>

        <NuxtLink to="/app/inventory" class="flex h-16 flex-col justify-center px-4 transition-colors hover:bg-hover">
          <p class="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted">Low stock</p>
          <p class="ac-mono text-[20px] font-semibold leading-7 tabular-nums text-ink">{{ formatKpi(lowStock) }}</p>
        </NuxtLink>

        <NuxtLink to="/app/inbox?status=WAITING_FOR_CUSTOMER" class="flex h-16 flex-col justify-center px-4 transition-colors hover:bg-hover">
          <p class="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted">Waiting on customer</p>
          <p class="ac-mono text-[20px] font-semibold leading-7 tabular-nums text-ink">{{ waitingCases.meta.value.total }}</p>
        </NuxtLink>
      </div>
    </section>

    <div class="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
      <div class="min-w-0 space-y-4">
        <UiCard title="Today's schedule" description="Work orders with a start time inside today.">
          <template #actions>
            <NuxtLink to="/app/dispatch" class="ac-target flex items-center gap-1 text-[12px] text-link hover:underline">
              Dispatch <ChevronRight class="size-3.5" aria-hidden="true" />
            </NuxtLink>
          </template>

        <UiErrorState v-if="schedule.error.value" compact title="Schedule unavailable" :request-id="schedule.error.value.requestId" @retry="schedule.load" />
        <div v-else-if="schedule.loading.value" class="space-y-2">
          <UiSkeleton v-for="i in 5" :key="i" height="32px" />
        </div>
        <ol v-else-if="schedule.rows.value.length" class="divide-y divide-line">
          <li v-for="row in schedule.rows.value" :key="row.id">
            <NuxtLink :to="`/app/work-orders/${row.id}`" class="flex min-w-0 items-center gap-3 py-2.5 transition-colors hover:bg-hover">
              <span class="ac-mono w-12 shrink-0 text-[12px] text-muted">{{ scheduleLabel(row) }}</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] text-ink">{{ row.title }}</span>
                <span class="block truncate text-[10px] text-muted">{{ row.woNumber }} · {{ row.serviceAddress || 'No address' }}</span>
              </span>
              <UiStatusPill :tone="statusTone(row.status)">{{ statusLabel(row.status) }}</UiStatusPill>
            </NuxtLink>
          </li>
        </ol>
        <UiEmptyState v-else title="No visits scheduled today" description="Bookings with a scheduled start appear here." compact>
          <template #icon><CalendarDays class="size-5" /></template>
        </UiEmptyState>
      </UiCard>

        <UiCard title="Common tasks" description="The three routes this desk uses most.">
          <div class="divide-y divide-line">
            <NuxtLink to="/app/inbox" class="group flex items-center gap-3 py-3 transition-colors hover:bg-hover">
              <span class="min-w-0 flex-1">
                <span class="block text-[13px] font-medium text-ink">Triage the inbox</span>
                <span class="block text-[11px] text-muted">Read, prioritise and assign new cases.</span>
              </span>
              <ArrowRight class="size-4 text-muted group-hover:text-ink" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/app/dispatch" class="group flex items-center gap-3 py-3 transition-colors hover:bg-hover">
              <span class="min-w-0 flex-1">
                <span class="block text-[13px] font-medium text-ink">Plan today’s visits</span>
                <span class="block text-[11px] text-muted">See technician lanes and unassigned jobs.</span>
              </span>
              <ArrowRight class="size-4 text-muted group-hover:text-ink" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/app/reports" class="group flex items-center gap-3 py-3 transition-colors hover:bg-hover">
              <span class="min-w-0 flex-1">
                <span class="block text-[13px] font-medium text-ink">Review service performance</span>
                <span class="block text-[11px] text-muted">SLA, first-time fix and warranty outcomes.</span>
              </span>
              <ArrowRight class="size-4 text-muted group-hover:text-ink" aria-hidden="true" />
            </NuxtLink>
          </div>
        </UiCard>
      </div>

      <div class="min-w-0 space-y-4">
        <UiCard title="Oldest new cases" description="Unworked cases, oldest first.">
          <UiErrorState v-if="oldestCases.error.value" compact title="Cases unavailable" :request-id="oldestCases.error.value.requestId" @retry="oldestCases.load" />
          <div v-else-if="oldestCases.loading.value" class="space-y-2">
            <UiSkeleton v-for="i in 4" :key="i" height="32px" />
          </div>
          <ol v-else-if="oldestCases.rows.value.length" class="divide-y divide-line">
            <li v-for="row in oldestCases.rows.value" :key="row.id">
              <NuxtLink :to="`/app/cases/${row.id}`" class="block py-2.5 transition-colors hover:bg-hover">
                <span class="block truncate text-[13px] text-ink">{{ row.subject }}</span>
                <span class="mt-0.5 flex items-center gap-2">
                  <span class="ac-mono text-[11px] text-muted">{{ row.caseNumber }}</span>
                  <DomainPriorityMark :value="row.priority" />
                  <span class="ml-auto text-[10px] text-muted">{{ relativeTime(row.createdAt) }}</span>
                </span>
              </NuxtLink>
            </li>
          </ol>
          <UiEmptyState v-else title="No new cases" description="New cases appear here until someone triages them." compact />
        </UiCard>

        <UiCard v-if="auth.hasPermission('inventory:read')" title="Restock soon" description="Parts at or below their reorder point.">
          <template #actions>
            <NuxtLink to="/app/inventory" class="ac-target text-[12px] text-link hover:underline">Inventory</NuxtLink>
          </template>
          <div v-if="reorder.loading.value" class="space-y-2">
            <UiSkeleton v-for="i in 3" :key="i" height="28px" />
          </div>
          <ul v-else-if="reorder.rows.value.length" class="divide-y divide-line">
            <li v-for="row in reorder.rows.value.slice(0, 4)" :key="`${row.part.id}-${row.warehouse.id}`" class="flex items-center justify-between gap-3 py-2">
              <div class="min-w-0">
                <p class="truncate text-[12px] text-ink">{{ row.part.name }}</p>
                <p class="ac-mono text-[10px] text-muted">{{ row.part.sku }} · {{ row.warehouse.name }}</p>
              </div>
              <span class="ac-mono shrink-0 text-[12px] text-warning-fg">+{{ row.suggestedQuantity }}</span>
            </li>
          </ul>
          <UiEmptyState v-else title="Stock is covered" description="No part is below its reorder point." compact />
        </UiCard>
      </div>
    </div>

    <UiCard title="Throughput" description="Service performance for the last 30 days.">
      <dl class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div class="border-l-2 border-line pl-3">
          <dt class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Cases opened</dt>
          <dd class="ac-mono mt-1 text-[24px] leading-8 text-ink">{{ formatKpi(kpi?.opened) }}</dd>
        </div>
        <div class="border-l-2 border-line pl-3">
          <dt class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Cases closed</dt>
          <dd class="ac-mono mt-1 text-[24px] leading-8 text-ink">{{ formatKpi(kpi?.closed) }}</dd>
        </div>
        <div class="border-l-2 border-line pl-3">
          <dt class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">First-time fix</dt>
          <dd class="ac-mono mt-1 text-[24px] leading-8 text-ink">{{ formatKpi(kpi?.firstTimeFix, '%') }}</dd>
          <div class="mt-2 h-1 overflow-hidden rounded-full bg-sunken">
            <div class="h-full rounded-full bg-accent" :style="{ width: `${Math.min(100, Number(kpi?.firstTimeFix ?? 0))}%` }" />
          </div>
        </div>
        <div class="border-l-2 border-line pl-3">
          <dt class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">SLA attainment</dt>
          <dd class="ac-mono mt-1 text-[24px] leading-8 text-ink">{{ formatKpi(kpi?.slaAttainment, '%') }}</dd>
          <div class="mt-2 h-1 overflow-hidden rounded-full bg-sunken">
            <div class="h-full rounded-full bg-success-fg" :style="{ width: `${Math.min(100, Number(kpi?.slaAttainment ?? 0))}%` }" />
          </div>
        </div>
      </dl>
      <p class="mt-3 text-[11px] text-muted">Figures appear once reporting is connected. No local total is presented as a report.</p>
    </UiCard>
  </div>
</template>
