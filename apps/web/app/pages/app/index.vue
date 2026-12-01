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
const appliedRange = ref('Last 30 days')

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
  query: () => ({ page: 1, pageSize: 4, status: 'NEW', sort: 'createdAt', order: 'asc' }),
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

const gauge = computed(() => {
  const value = kpi.value?.slaAttainment
  return {
    value: typeof value === 'number' ? Math.max(0, Math.min(100, value)) : null,
    atRisk: sla.data.value?.atRisk,
  }
})

const reportsLoading = computed(() => overview.loading.value || sla.loading.value)
const reportsError = computed(() => overview.error.value ?? sla.error.value ?? workOrderReport.error.value ?? null)

/** Keep the previous range label until the new report has actually arrived. */
watch(
  () => reportsLoading.value,
  (loading) => {
    if (!loading) appliedRange.value = rangeLabel.value
  },
)
const rangeDisplay = computed(() =>
  reportsLoading.value ? `${appliedRange.value} · updating` : appliedRange.value,
)

function reloadReports(): void {
  overview.load()
  sla.load()
  workOrderReport.load()
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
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
  <div class="space-y-8">
    <UiPageHeader
      title="Operations"
      :eyebrow="today || 'Service desk'"
      :description="`${auth.user?.organizationName ?? 'Workspace'} · ${rangeDisplay}`"
    >
      <template #actions>
        <div
          class="inline-flex overflow-hidden rounded-[var(--ac-radius-sm)] border border-line-default bg-surface p-0.5"
          role="group"
          aria-label="Date range"
        >
          <button
            v-for="option in rangeOptions"
            :key="option.days"
            type="button"
            class="h-7 rounded-[3px] px-2.5 text-[12.5px] transition-[background-color,color] duration-[var(--ac-duration-fast)]"
            :class="rangeDays === option.days ? 'bg-ink text-inverse' : 'text-ink-2 hover:bg-hover'"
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

    <UiErrorState
      v-else-if="reportsError"
      title="Reporting is unavailable"
      :request-id="reportsError.requestId"
      @retry="reloadReports"
    />

    <!-- Numbers as one ruled strip, not four cards. -->
    <section aria-labelledby="attention-heading" class="border-y border-line">
      <h2 id="attention-heading" class="sr-only">Needs attention</h2>
      <div class="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        <NuxtLink
          to="/app/inbox"
          class="flex flex-col gap-1 px-1 py-4 transition-colors hover:bg-hover sm:px-5"
        >
          <span class="text-[12.5px] text-muted">SLA at risk</span>
          <span
            class="text-[28px] font-semibold leading-9 tracking-[-0.03em]"
            :class="gauge.atRisk ? 'text-warning-fg' : 'text-ink'"
          >
            <UiFigure :value="num(gauge.atRisk)" />
          </span>
          <span class="text-[12px] leading-4 text-muted">Breach before the working day ends</span>
        </NuxtLink>

        <NuxtLink
          to="/app/work-orders?status=READY"
          class="flex flex-col gap-1 px-1 py-4 transition-colors hover:bg-hover sm:px-5"
        >
          <span class="text-[12.5px] text-muted">Ready to dispatch</span>
          <span class="text-[28px] font-semibold leading-9 tracking-[-0.03em] text-ink">
            <UiFigure :value="readyJobs.meta.value.total" />
          </span>
          <span class="text-[12px] leading-4 text-muted">Work orders cleared by the desk</span>
        </NuxtLink>

        <NuxtLink
          to="/app/inventory"
          class="flex flex-col gap-1 px-1 py-4 transition-colors hover:bg-hover sm:px-5"
        >
          <span class="text-[12.5px] text-muted">Below reorder point</span>
          <span class="text-[28px] font-semibold leading-9 tracking-[-0.03em] text-ink">
            <UiFigure :value="num(lowStock)" />
          </span>
          <span class="text-[12px] leading-4 text-muted">Parts that will stop a visit</span>
        </NuxtLink>

        <NuxtLink
          to="/app/inbox?status=WAITING_FOR_CUSTOMER"
          class="flex flex-col gap-1 px-1 py-4 transition-colors hover:bg-hover sm:px-5"
        >
          <span class="text-[12.5px] text-muted">Waiting on customer</span>
          <span class="text-[28px] font-semibold leading-9 tracking-[-0.03em] text-ink">
            <UiFigure :value="waitingCases.meta.value.total" />
          </span>
          <span class="text-[12px] leading-4 text-muted">No reply yet, clock still running</span>
        </NuxtLink>
      </div>
    </section>

    <!-- One board: the day on the left, the queue that decides it on the right. -->
    <section
      class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface"
      aria-labelledby="now-heading"
    >
      <header class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div>
          <h2 id="now-heading" class="text-[15px] font-semibold leading-6 tracking-[-0.01em] text-ink">Now</h2>
          <p class="text-[12.5px] leading-4 text-muted">What needs a person in the next few hours</p>
        </div>
        <span class="ac-mono text-[12px] text-muted">{{ today }}</span>
      </header>

      <div class="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:divide-x lg:divide-line">
        <div class="min-w-0">
          <div class="flex items-center justify-between px-5 pb-1 pt-4">
            <h3 class="text-[12.5px] font-medium text-ink-2">Today's schedule</h3>
            <NuxtLink to="/app/dispatch" class="text-link text-[12px]">Dispatch</NuxtLink>
          </div>

          <UiErrorState
            v-if="schedule.error.value"
            compact
            title="Schedule unavailable"
            :request-id="schedule.error.value.requestId"
            @retry="schedule.load"
          />
          <div v-else-if="schedule.loading.value" class="space-y-2 px-5 py-3">
            <UiSkeleton v-for="i in 4" :key="i" height="36px" />
          </div>
          <ol v-else-if="schedule.rows.value.length" class="divide-y divide-line">
            <li v-for="row in schedule.rows.value" :key="row.id">
              <NuxtLink
                :to="`/app/work-orders/${row.id}`"
                class="group flex min-w-0 items-start gap-4 px-5 py-3 transition-colors hover:bg-hover"
              >
                <span class="ac-mono w-12 shrink-0 pt-0.5 text-[13px] tabular-nums text-ink">
                  {{ scheduleLabel(row) }}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[14px] leading-5 text-ink">{{ row.title }}</span>
                  <span class="mt-0.5 block text-[12.5px] leading-4 text-muted">
                    {{ row.woNumber }} · {{ row.serviceAddress || 'No address' }}
                  </span>
                </span>
                <UiStatusPill :tone="statusTone(row.status)">{{ statusLabel(row.status) }}</UiStatusPill>
              </NuxtLink>
            </li>
          </ol>
          <p v-else class="ac-empty-line">
            <span class="font-medium text-ink-2">No visits scheduled today</span>
            <span>Bookings with a start time appear here.</span>
          </p>
        </div>

        <div class="min-w-0 border-t border-line lg:border-t-0">
          <div class="flex items-center justify-between px-5 pb-1 pt-4">
            <h3 class="text-[12.5px] font-medium text-ink-2">Oldest unworked</h3>
            <NuxtLink to="/app/inbox" class="text-link text-[12px]">Inbox</NuxtLink>
          </div>

          <UiErrorState
            v-if="oldestCases.error.value"
            compact
            title="Cases unavailable"
            :request-id="oldestCases.error.value.requestId"
            @retry="oldestCases.load"
          />
          <div v-else-if="oldestCases.loading.value" class="space-y-2 px-5 py-3">
            <UiSkeleton v-for="i in 3" :key="i" height="32px" />
          </div>
          <ol v-else-if="oldestCases.rows.value.length" class="divide-y divide-line">
            <li v-for="(row, index) in oldestCases.rows.value" :key="row.id">
              <NuxtLink
                :to="`/app/cases/${row.id}`"
                class="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-hover"
              >
                <span class="ac-index w-4 shrink-0 text-[12px]">
                  {{ String(index + 1).padStart(2, '0') }}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[13.5px] font-medium leading-5 text-ink">{{ row.subject }}</span>
                  <span class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span class="ac-mono text-[12px] text-muted">{{ row.caseNumber }}</span>
                    <DomainPriorityMark :value="row.priority" />
                    <span class="text-[12px] text-muted">{{ relativeTime(row.createdAt) }}</span>
                  </span>
                </span>
                <ArrowRight
                  class="size-4 shrink-0 text-line-control transition-[color,transform] duration-[var(--ac-duration-fast)] group-hover:translate-x-0.5 group-hover:text-ink"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
              </NuxtLink>
            </li>
          </ol>
          <p v-else class="ac-empty-line">
            <span class="font-medium text-ink-2">No unworked cases</span>
            <span>The inbox is clear.</span>
          </p>
        </div>
      </div>
    </section>

    <div class="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <UiCard title="SLA attainment" :description="rangeDisplay" padding="none">
        <div class="px-5 pb-5 pt-5">
          <div class="relative mx-auto w-full max-w-[220px]">
            <svg viewBox="0 0 200 112" class="w-full" role="img" aria-label="SLA attainment gauge">
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="var(--ac-border-subtle)"
                stroke-width="12"
                stroke-linecap="round"
                pathLength="100"
              />
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="var(--ac-text-primary)"
                stroke-width="12"
                stroke-linecap="round"
                pathLength="100"
                :stroke-dasharray="`${gauge.value ?? 0} 100`"
                class="transition-[stroke-dasharray] duration-[var(--ac-duration-panel)] ease-[var(--ac-ease-standard)]"
              />
            </svg>
            <div class="absolute inset-x-0 bottom-0 text-center">
              <p class="text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink">
                <UiFigure :value="gauge.value" :decimals="0" suffix="%" />
              </p>
              <p class="mt-1 text-[12px] text-muted">of SLA instances met</p>
            </div>
          </div>

          <dl class="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--ac-radius-sm)] border border-line bg-line">
            <div class="bg-surface px-3 py-2.5">
              <dt class="text-[12px] text-muted">Cases opened</dt>
              <dd class="mt-0.5 text-[16px] font-medium text-ink"><UiFigure :value="num(kpi?.opened)" /></dd>
            </div>
            <div class="bg-surface px-3 py-2.5">
              <dt class="text-[12px] text-muted">Cases closed</dt>
              <dd class="mt-0.5 text-[16px] font-medium text-ink"><UiFigure :value="num(kpi?.closed)" /></dd>
            </div>
            <div class="bg-surface px-3 py-2.5">
              <dt class="text-[12px] text-muted">First-time fix</dt>
              <dd class="mt-0.5 text-[16px] font-medium text-ink">
                <UiFigure :value="num(kpi?.firstTimeFix)" suffix="%" />
              </dd>
            </div>
            <div class="bg-surface px-3 py-2.5">
              <dt class="text-[12px] text-muted">Assessable</dt>
              <dd class="mt-0.5 text-[16px] font-medium text-ink"><UiFigure :value="num(sla.data.value?.instances)" /></dd>
            </div>
          </dl>
          <p class="mt-3 text-[12px] leading-4 text-muted">No local total is presented as a report.</p>
        </div>
      </UiCard>

      <UiCard title="Stock and throughput" description="Recorded in the selected range" padding="none">
        <div v-if="auth.hasPermission('inventory:read')">
          <div class="flex items-center justify-between px-5 pb-1 pt-3">
            <h3 class="text-[12.5px] font-medium text-ink-2">Restock soon</h3>
            <NuxtLink to="/app/inventory" class="text-link text-[12px]">Inventory</NuxtLink>
          </div>
          <div v-if="reorder.loading.value" class="space-y-2 px-5 py-2">
            <UiSkeleton v-for="i in 3" :key="i" height="28px" />
          </div>
          <ul v-else-if="reorder.rows.value.length" class="divide-y divide-line">
            <li
              v-for="row in reorder.rows.value.slice(0, 4)"
              :key="`${row.part.id}-${row.warehouse.id}`"
              class="flex items-center justify-between gap-3 px-5 py-2.5"
            >
              <div class="min-w-0">
                <p class="truncate text-[13px] text-ink">{{ row.part.name }}</p>
                <p class="ac-mono text-[12px] text-muted">{{ row.part.sku }} · {{ row.warehouse.name }}</p>
              </div>
              <span class="ac-mono shrink-0 text-[13px] tabular-nums text-warning-fg">
                +{{ row.suggestedQuantity }}
              </span>
            </li>
          </ul>
          <p v-else class="ac-empty-line">
            <span class="font-medium text-ink-2">Stock is covered</span>
            <span>No part is below its reorder point.</span>
          </p>
        </div>

        <ul class="divide-y divide-line border-t border-line">
          <li class="flex items-center gap-3 px-5 py-3">
            <span class="w-24 shrink-0 text-[12.5px] text-muted">First-time fix</span>
            <span class="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
              <span
                v-if="num(kpi?.firstTimeFix) !== undefined"
                class="block h-full rounded-full bg-ink transition-[width] duration-[var(--ac-duration-panel)] ease-[var(--ac-ease-standard)]"
                :style="{ width: `${Math.min(100, Number(kpi?.firstTimeFix ?? 0))}%` }"
              />
            </span>
            <span class="ac-mono w-12 shrink-0 text-right text-[12.5px] tabular-nums text-ink">
              <UiFigure :value="num(kpi?.firstTimeFix)" suffix="%" />
            </span>
          </li>
          <li class="flex items-center gap-3 px-5 py-3">
            <span class="w-24 shrink-0 text-[12.5px] text-muted">SLA met</span>
            <span class="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
              <span
                v-if="gauge.value !== null"
                class="block h-full rounded-full bg-success-fg transition-[width] duration-[var(--ac-duration-panel)] ease-[var(--ac-ease-standard)]"
                :style="{ width: `${gauge.value}%` }"
              />
            </span>
            <span class="ac-mono w-12 shrink-0 text-right text-[12.5px] tabular-nums text-ink">
              <UiFigure :value="gauge.value" suffix="%" />
            </span>
          </li>
        </ul>
      </UiCard>
    </div>
  </div>
</template>
