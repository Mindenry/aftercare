<script setup lang="ts">
import { Download } from '@lucide/vue'
import type {
  ReportCasesResult,
  ReportInventoryResult,
  ReportOverview,
  ReportWarrantyResult,
  ReportWorkOrdersResult,
  SlaReport,
} from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Reports' })

const auth = useAuthStore()
const toasts = useToasts()
const exporter = useExportJob()

const rangeDays = ref<7 | 30 | 90>(30)
const rangeOptions: Array<{ days: 7 | 30 | 90; label: string }> = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
]
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const range = computed(() => {
  const to = new Date()
  const from = new Date(to.getTime() - (rangeDays.value - 1) * 86_400_000)
  return { from: from.toISOString(), to: to.toISOString() }
})

const overview = useDetail<ReportOverview>(() => `/reports/overview?from=${range.value.from}&to=${range.value.to}`)
const cases = useDetail<ReportCasesResult>(() => `/reports/cases?from=${range.value.from}&to=${range.value.to}&groupBy=status`)
const orders = useDetail<ReportWorkOrdersResult>(() => `/reports/work-orders?from=${range.value.from}&to=${range.value.to}&groupBy=status`)
const sla = useDetail<SlaReport>(() => `/reports/sla?from=${range.value.from}&to=${range.value.to}`)
const warranty = useDetail<ReportWarrantyResult>(() => `/reports/warranty?from=${range.value.from}&to=${range.value.to}`)
const inventory = useDetail<ReportInventoryResult>(() => `/reports/inventory?from=${range.value.from}&to=${range.value.to}`)

const exportType = ref('cases')
const exportOptions = [
  { value: 'cases', label: 'Cases' },
  { value: 'work-orders', label: 'Work orders' },
  { value: 'sla', label: 'SLA' },
  { value: 'warranty', label: 'Warranty' },
  { value: 'inventory', label: 'Inventory' },
]

async function exportCsv(): Promise<void> {
  try {
    const url = await exporter.run('/reports/export', '/reports/exports', {
      type: exportType.value,
      format: 'csv',
      filters: { from: range.value.from, to: range.value.to },
    })
    window.open(url, '_blank', 'noopener')
    toasts.push({ tone: 'success', title: 'CSV ready' })
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Export failed',
      message: caught instanceof ApiClientError ? caught.message : exporter.error.value,
    })
  }
}

function percent(value: number | undefined): string {
  if (value === undefined || value === null) return '—'
  const normalized = value > 1 ? value : value * 100
  return `${Math.round(normalized * 10) / 10}%`
}

function seriesMax(series: Array<{ count: number }> | undefined): number {
  return Math.max(1, ...(series ?? []).map((row) => row.count))
}

function refresh(): void {
  void overview.load()
  void cases.load()
  void orders.load()
  void sla.load()
  void warranty.load()
  void inventory.load()
}

watch(rangeDays, refresh)
</script>

<template>
  <div class="space-y-5">
    <UiPageHeader
      title="Reports"
      eyebrow="Business"
      description="Operational totals from recorded events. Ranges use the organisation timezone."
    >
      <template #actions>
        <div class="inline-flex overflow-hidden rounded-[var(--ac-radius-sm)] border border-line-control" role="group" aria-label="Report range">
          <button
            v-for="option in rangeOptions"
            :key="option.days"
            type="button"
            class="h-9 px-3 text-[12.5px] transition-colors"
            :class="rangeDays === option.days ? 'bg-ink text-inverse' : 'bg-surface text-ink-2 hover:bg-hover'"
            :aria-pressed="rangeDays === option.days"
            @click="rangeDays = option.days"
          >
            {{ option.label }}
          </button>
        </div>
      </template>
    </UiPageHeader>

    <UiApiGap v-if="overview.notFound.value" feature="Reporting" />

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <UiCard title="Cases" padding="sm">
        <p class="ac-mono text-[26px] font-semibold leading-8 text-ink">{{ overview.data.value?.cases?.total ?? '—' }}</p>
        <p class="text-[12.5px] text-muted">{{ overview.data.value?.cases?.open ?? '—' }} open · {{ overview.data.value?.cases?.resolved ?? '—' }} resolved</p>
      </UiCard>
      <UiCard title="Work orders" padding="sm">
        <p class="ac-mono text-[26px] font-semibold leading-8 text-ink">{{ overview.data.value?.workOrders?.total ?? '—' }}</p>
        <p class="text-[12.5px] text-muted">{{ overview.data.value?.workOrders?.completed ?? '—' }} completed · avg {{ overview.data.value?.workOrders?.averageMinutes ?? '—' }} min</p>
      </UiCard>
      <UiCard title="SLA breach rate" padding="sm">
        <p class="ac-mono text-[26px] font-semibold leading-8" :class="(sla.data.value?.breachRate ?? 0) > 20 ? 'text-danger-fg' : 'text-ink'">{{ percent(sla.data.value?.breachRate) }}</p>
        <p class="text-[12.5px] text-muted">{{ sla.data.value?.breached ?? '—' }} breached · {{ sla.data.value?.met ?? '—' }} met</p>
      </UiCard>
      <UiCard title="Inventory value" padding="sm">
        <p class="ac-mono text-[26px] font-semibold leading-8 text-ink">{{ inventory.data.value?.onHandValue ? formatMoney(inventory.data.value.onHandValue) : '—' }}</p>
        <p class="text-[12.5px] text-muted">{{ inventory.data.value?.lowStock ?? '—' }} low stock</p>
      </UiCard>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <UiCard title="Cases by status" description="Live grouping for the selected range.">
        <UiErrorState v-if="cases.error.value" compact title="Cases report unavailable" :request-id="cases.error.value.requestId" @retry="cases.load" />
        <div v-else-if="cases.loading.value" class="space-y-2"><UiSkeleton v-for="i in 4" :key="i" height="28px" /></div>
        <div v-else-if="cases.data.value?.series.length" class="space-y-2">
          <div v-for="row in cases.data.value.series" :key="row.key" class="grid grid-cols-[130px_1fr_40px] items-center gap-2">
            <span class="truncate text-[12.5px] text-ink-2">{{ statusLabel(row.key) }}</span>
            <span class="h-2 overflow-hidden rounded-full bg-sunken">
              <span class="block h-full rounded-full bg-ink" :style="{ width: `${Math.max(4, (row.count / seriesMax(cases.data.value.series)) * 100)}%` }" />
            </span>
            <span class="ac-mono text-right text-[12.5px] text-ink">{{ row.count }}</span>
          </div>
        </div>
        <UiEmptyState v-else title="No case data" description="No cases were applied to this range." compact />
      </UiCard>

      <UiCard title="Work orders by status" description="Completion and average duration.">
        <UiErrorState v-if="orders.error.value" compact title="Work-order report unavailable" :request-id="orders.error.value.requestId" @retry="orders.load" />
        <div v-else-if="orders.loading.value" class="space-y-2"><UiSkeleton v-for="i in 4" :key="i" height="28px" /></div>
        <div v-else-if="orders.data.value?.series.length" class="space-y-2">
          <div v-for="row in orders.data.value.series" :key="row.key" class="grid grid-cols-[130px_1fr_40px] items-center gap-2">
            <span class="truncate text-[12.5px] text-ink-2">{{ statusLabel(row.key) }}</span>
            <span class="h-2 overflow-hidden rounded-full bg-sunken">
              <span class="block h-full rounded-full bg-info-fg" :style="{ width: `${Math.max(4, (row.count / seriesMax(orders.data.value.series)) * 100)}%` }" />
            </span>
            <span class="ac-mono text-right text-[12.5px] text-ink">{{ row.count }}</span>
          </div>
          <p class="pt-1 text-[12.5px] text-muted">First-time fix {{ percent(orders.data.value.firstTimeFixRate) }}</p>
        </div>
        <UiEmptyState v-else title="No work-order data" description="No work orders were applied to this range." compact />
      </UiCard>

      <UiCard title="Warranty" description="Claims and approved value.">
        <UiErrorState v-if="warranty.error.value" compact title="Warranty report unavailable" :request-id="warranty.error.value.requestId" @retry="warranty.load" />
        <dl v-else class="grid grid-cols-2 gap-3 text-[13.5px]">
          <div><dt class="text-muted">Claims</dt><dd class="ac-mono text-ink">{{ warranty.data.value?.claims ?? '—' }}</dd></div>
          <div><dt class="text-muted">Approved</dt><dd class="ac-mono text-success-fg">{{ warranty.data.value?.approved ?? '—' }}</dd></div>
          <div><dt class="text-muted">Rejected</dt><dd class="ac-mono text-danger-fg">{{ warranty.data.value?.rejected ?? '—' }}</dd></div>
          <div><dt class="text-muted">Approved value</dt><dd class="ac-mono text-ink">{{ warranty.data.value?.approvedAmount ? formatMoney(warranty.data.value.approvedAmount) : '—' }}</dd></div>
        </dl>
      </UiCard>

      <UiCard title="SLA" description="Response and resolution attainment.">
        <UiErrorState v-if="sla.error.value" compact title="SLA report unavailable" :request-id="sla.error.value.requestId" @retry="sla.load" />
        <dl v-else class="grid grid-cols-2 gap-3 text-[13.5px]">
          <div><dt class="text-muted">Instances</dt><dd class="ac-mono text-ink">{{ sla.data.value?.instances ?? '—' }}</dd></div>
          <div><dt class="text-muted">At risk</dt><dd class="ac-mono text-warning-fg">{{ sla.data.value?.atRisk ?? '—' }}</dd></div>
          <div><dt class="text-muted">Average response</dt><dd class="ac-mono text-ink">{{ sla.data.value?.averageResponseMinutes ?? '—' }} min</dd></div>
          <div><dt class="text-muted">Breach rate</dt><dd class="ac-mono text-ink">{{ percent(sla.data.value?.breachRate) }}</dd></div>
        </dl>
      </UiCard>
    </div>

    <UiCard title="Export" description="CSV is generated by the API as a background job, then downloaded from a short-lived URL.">
      <div class="flex flex-wrap items-end gap-3">
        <div class="w-full max-w-xs">
          <UiSelect v-model="exportType" :options="exportOptions" aria-label="Export type" />
        </div>
        <UiButton variant="secondary" :loading="exporter.running.value" @click="exportCsv">
          <Download class="size-4" aria-hidden="true" />
          Export CSV
        </UiButton>
      </div>
      <p v-if="exporter.error.value" class="mt-2 text-[12.5px] text-danger-fg" role="alert">{{ exporter.error.value }}</p>
      <p class="mt-2 text-[12.5px] text-muted">Range {{ formatDate(range.from, timezone) }} – {{ formatDate(range.to, timezone) }}.</p>
    </UiCard>
  </div>
</template>
