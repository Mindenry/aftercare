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

const gauge = computed(() => {
  const value = kpi.value?.slaAttainment
  return {
    value: typeof value === 'number' ? Math.max(0, Math.min(100, value)) : null,
    atRisk: sla.data.value?.atRisk,
  }
})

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
  <div class="space-y-7">
    <UiPageHeader
      title="Operations"
      :eyebrow="today || 'Service desk'"
      :description="`${auth.user?.organizationName ?? 'Workspace'} · ${rangeLabel}`"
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
            class="h-7 rounded-[3px] px-2.5 text-[12px] transition-[background-color,color] duration-[var(--ac-duration-fast)]"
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

    <!-- One strip for the numbers a shift lead checks first. -->
    <section
      class="grid grid-cols-2 divide-line overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface sm:grid-cols-4 sm:divide-x"
      aria-labelledby="attention-heading"
    >
      <h2 id="attention-heading" class="sr-only">Needs attention</h2>

      <NuxtLink
        to="/app/inbox"
        class="group relative flex flex-col gap-1 border-b border-line px-5 py-4 transition-colors hover:bg-hover sm:border-b-0"
      >
        <span class="text-[12px] text-muted">SLA at risk</span>
        <span
          class="text-[30px] font-semibold leading-9 tracking-[-0.03em]"
          :class="gauge.atRisk ? 'text-warning-fg' : 'text-ink'"
        >
          <UiFigure :value="num(gauge.atRisk)" />
        </span>
        <span class="text-[11px] text-muted">Breach before the working day ends</span>
      </NuxtLink>

      <NuxtLink
        to="/app/work-orders?status=READY"
        class="flex flex-col gap-1 border-b border-line px-5 py-4 transition-colors hover:bg-hover sm:border-b-0"
      >
        <span class="text-[12px] text-muted">Ready to dispatch</span>
        <span class="text-[30px] font-semibold leading-9 tracking-[-0.03em] text-ink">
          <UiFigure :value="readyJobs.meta.value.total" />
        </span>
        <span class="text-[11px] text-muted">Work orders cleared by the desk</span>
      </NuxtLink>

      <NuxtLink
        to="/app/inventory"
        class="flex flex-col gap-1 border-b border-line px-5 py-4 transition-colors hover:bg-hover sm:border-b-0"
      >
        <span class="text-[12px] text-muted">Below reorder point</span>
        <span class="text-[30px] font-semibold leading-9 tracking-[-0.03em] text-ink">
          <UiFigure :value="num(lowStock)" />
        </span>
        <span class="text-[11px] text-muted">Parts that will stop a visit</span>
      </NuxtLink>

      <NuxtLink
        to="/app/inbox?status=WAITING_FOR_CUSTOMER"
        class="flex flex-col gap-1 px-5 py-4 transition-colors hover:bg-hover"
      >
        <span class="text-[12px] text-muted">Waiting on customer</span>
        <span class="text-[30px] font-semibold leading-9 tracking-[-0.03em] text-ink">
          <UiFigure :value="waitingCases.meta.value.total" />
        </span>
        <span class="text-[11px] text-muted">No reply yet, clock still running</span>
      </NuxtLink>
    </section>

    <div class="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <div class="min-w-0 space-y-6">
        <!-- The work queue, not a card grid: each row states the problem and the age. -->
        <UiCard title="Oldest new cases" description="Unworked cases, oldest first" padding="none">
          <template #actions>
            <NuxtLink
              to="/app/inbox"
              class="ac-target flex items-center gap-1 text-[12px] text-link hover:underline"
            >
              Open inbox <ChevronRight class="size-3.5" :stroke-width="1.8" aria-hidden="true" />
            </NuxtLink>
          </template>

          <UiErrorState
            v-if="oldestCases.error.value"
            compact
            title="Cases unavailable"
            :request-id="oldestCases.error.value.requestId"
            @retry="oldestCases.load"
          />
          <div v-else-if="oldestCases.loading.value" class="space-y-2 p-4">
            <UiSkeleton v-for="i in 4" :key="i" height="36px" />
          </div>
          <ol v-else-if="oldestCases.rows.value.length" class="ac-stagger divide-y divide-line">
            <li v-for="(row, index) in oldestCases.rows.value" :key="row.id" class="ac-rise">
              <NuxtLink
                :to="`/app/cases/${row.id}`"
                class="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-hover"
              >
                <span class="ac-index w-5 shrink-0 text-[11px]">
                  {{ String(index + 1).padStart(2, '0') }}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[14px] font-medium leading-5 text-ink">
                    {{ row.subject }}
                  </span>
                  <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span class="ac-mono text-[11px] text-muted">{{ row.caseNumber }}</span>
                    <DomainPriorityMark :value="row.priority" />
                    <span class="text-[11px] text-muted">{{ relativeTime(row.createdAt) }}</span>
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
          <UiEmptyState
            v-else
            title="No new cases"
            description="New cases appear here until someone triages them."
            compact
          />
        </UiCard>

        <UiCard title="Today's schedule" description="Work orders with a start time today" padding="none">
          <template #actions>
            <NuxtLink
              to="/app/dispatch"
              class="ac-target flex items-center gap-1 text-[12px] text-link hover:underline"
            >
              Dispatch <ChevronRight class="size-3.5" :stroke-width="1.8" aria-hidden="true" />
            </NuxtLink>
          </template>

          <UiErrorState
            v-if="schedule.error.value"
            compact
            title="Schedule unavailable"
            :request-id="schedule.error.value.requestId"
            @retry="schedule.load"
          />
          <div v-else-if="schedule.loading.value" class="space-y-2 p-4">
            <UiSkeleton v-for="i in 5" :key="i" height="32px" />
          </div>
          <ol v-else-if="schedule.rows.value.length" class="divide-y divide-line">
            <li v-for="row in schedule.rows.value" :key="row.id">
              <NuxtLink
                :to="`/app/work-orders/${row.id}`"
                class="group flex min-w-0 items-center gap-4 px-5 py-3 transition-colors hover:bg-hover"
              >
                <span class="ac-mono w-11 shrink-0 text-[12px] tabular-nums text-ink-2">
                  {{ scheduleLabel(row) }}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[13px] text-ink">{{ row.title }}</span>
                  <span class="block truncate text-[11px] text-muted">
                    {{ row.woNumber }} · {{ row.serviceAddress || 'No address' }}
                  </span>
                </span>
                <UiStatusPill :tone="statusTone(row.status)">{{ statusLabel(row.status) }}</UiStatusPill>
              </NuxtLink>
            </li>
          </ol>
          <UiEmptyState
            v-else
            title="No visits scheduled today"
            description="Bookings with a scheduled start appear here."
            compact
          >
            <template #icon><CalendarDays class="size-5" /></template>
          </UiEmptyState>
        </UiCard>
      </div>

      <div class="min-w-0 space-y-6">
        <!-- The one figure that matters, drawn rather than printed. -->
        <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
          <div class="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 class="text-[13px] font-semibold text-ink">SLA attainment</h2>
            <span class="text-[11px] text-muted">{{ rangeLabel }}</span>
          </div>
          <div class="px-5 pb-4 pt-5">
            <div class="relative mx-auto w-full max-w-[210px]">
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
                  stroke="var(--ac-accent)"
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
                <p class="mt-1 text-[10px] text-muted">of SLA instances met</p>
              </div>
            </div>

            <dl class="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--ac-radius-sm)] border border-line bg-line">
              <div class="bg-surface px-3 py-2.5">
                <dt class="text-[11px] text-muted">Cases opened</dt>
                <dd class="mt-0.5 text-[15px] font-medium text-ink">
                  <UiFigure :value="num(kpi?.opened)" />
                </dd>
              </div>
              <div class="bg-surface px-3 py-2.5">
                <dt class="text-[11px] text-muted">Cases closed</dt>
                <dd class="mt-0.5 text-[15px] font-medium text-ink">
                  <UiFigure :value="num(kpi?.closed)" />
                </dd>
              </div>
              <div class="bg-surface px-3 py-2.5">
                <dt class="text-[11px] text-muted">First-time fix</dt>
                <dd class="mt-0.5 text-[15px] font-medium text-ink">
                  <UiFigure :value="num(kpi?.firstTimeFix)" suffix="%" />
                </dd>
              </div>
              <div class="bg-surface px-3 py-2.5">
                <dt class="text-[11px] text-muted">Assessable</dt>
                <dd class="mt-0.5 text-[15px] font-medium text-ink">
                  <UiFigure :value="num(sla.data.value?.instances)" />
                </dd>
              </div>
            </dl>

            <p class="mt-2.5 text-[10px] leading-4 text-muted">
              No local total is presented as a report.
            </p>
          </div>
        </section>
      </div>
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <UiCard
        v-if="auth.hasPermission('inventory:read')"
          title="Restock soon"
          description="Parts at or below their reorder point"
          padding="none"
        >
          <template #actions>
            <NuxtLink to="/app/inventory" class="ac-target text-[12px] text-link hover:underline">
              Inventory
            </NuxtLink>
          </template>
          <div v-if="reorder.loading.value" class="space-y-2 p-4">
            <UiSkeleton v-for="i in 3" :key="i" height="28px" />
          </div>
          <ul v-else-if="reorder.rows.value.length" class="divide-y divide-line">
            <li
              v-for="row in reorder.rows.value.slice(0, 4)"
              :key="`${row.part.id}-${row.warehouse.id}`"
              class="flex items-center justify-between gap-3 px-5 py-2.5"
            >
              <div class="min-w-0">
                <p class="truncate text-[12px] text-ink">{{ row.part.name }}</p>
                <p class="ac-mono text-[10px] text-muted">
                  {{ row.part.sku }} · {{ row.warehouse.name }}
                </p>
              </div>
              <span class="ac-mono shrink-0 text-[12px] tabular-nums text-warning-fg">
                +{{ row.suggestedQuantity }}
              </span>
            </li>
          </ul>
          <UiEmptyState
            v-else
            title="Stock is covered"
            description="No part is below its reorder point."
            compact
          />
        </UiCard>

        <UiCard title="Throughput" description="Recorded in the selected range" padding="none">
          <ul class="divide-y divide-line">
            <li class="flex items-center gap-3 px-5 py-3">
              <span class="w-24 shrink-0 text-[12px] text-muted">First-time fix</span>
              <span class="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                <span
                  class="block h-full rounded-full bg-accent transition-[width] duration-[var(--ac-duration-panel)] ease-[var(--ac-ease-standard)]"
                  :style="{ width: `${Math.min(100, Number(kpi?.firstTimeFix ?? 0))}%` }"
                />
              </span>
              <span class="ac-mono w-12 shrink-0 text-right text-[12px] tabular-nums text-ink">
                <UiFigure :value="num(kpi?.firstTimeFix)" suffix="%" />
              </span>
            </li>
            <li class="flex items-center gap-3 px-5 py-3">
              <span class="w-24 shrink-0 text-[12px] text-muted">SLA met</span>
              <span class="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                <span
                  class="block h-full rounded-full bg-success-fg transition-[width] duration-[var(--ac-duration-panel)] ease-[var(--ac-ease-standard)]"
                  :style="{ width: `${gauge.value ?? 0}%` }"
                />
              </span>
              <span class="ac-mono w-12 shrink-0 text-right text-[12px] tabular-nums text-ink">
                <UiFigure :value="gauge.value" suffix="%" />
              </span>
            </li>
          </ul>
        </UiCard>
    </div>
  </div>
</template>
