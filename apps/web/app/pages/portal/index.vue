<script setup lang="ts">
import { ArrowRight, FileText, FolderOpen, Package } from '@lucide/vue'
import type { AppointmentRow, CaseRow, ProductRow, ServiceReportRow } from '~/types/api'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Your products and service' })

const auth = useAuthStore()
const runtime = useRuntimeConfig()
const portalEnabled = () => Boolean(runtime.public.features.portalApi)

const products = usePagedList<ProductRow>({
  path: () => '/portal/products',
  query: () => ({ page: 1, pageSize: 5 }),
  enabled: portalEnabled,
})
const cases = usePagedList<CaseRow>({
  path: () => '/portal/cases',
  query: () => ({ page: 1, pageSize: 5 }),
  enabled: portalEnabled,
})
const appointments = usePagedList<AppointmentRow>({
  path: () => '/portal/appointments',
  query: () => ({ page: 1, pageSize: 3, from: new Date().toISOString() }),
  enabled: portalEnabled,
})
const reports = usePagedList<ServiceReportRow>({
  path: () => '/portal/reports',
  query: () => ({ page: 1, pageSize: 3 }),
  enabled: portalEnabled,
})

const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')
const portalUnavailable = computed(
  () => !portalEnabled() || products.unavailable.value || cases.unavailable.value || appointments.unavailable.value,
)

const nextVisit = computed(() => appointments.rows.value[0] ?? null)
const openCases = computed(() => cases.rows.value.filter((row) => !['CLOSED', 'CANCELLED'].includes(row.status)))

function refreshAll(): void {
  void products.load()
  void cases.load()
  void appointments.load()
  void reports.load()
}
</script>

<template>
  <div class="space-y-6">
    <UiPageHeader
      title="Your products and service"
      eyebrow="Customer portal"
      :description="`${auth.user?.organizationName ?? ''} · ${timezone}`"
    >
      <template #actions>
        <UiButton to="/portal/requests/new">
          New request
          <ArrowRight class="size-4" aria-hidden="true" />
        </UiButton>
      </template>
    </UiPageHeader>

    <UiApiGap
      v-if="portalUnavailable"
      feature="Your product and visit history"
    />

    <template v-else>
      <UiCard v-if="nextVisit" title="Next visit" description="The earliest upcoming appointment.">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-3">
            <div class="grid min-w-16 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken px-2 py-1.5">
              <span class="text-[11px] uppercase tracking-[0.06em] text-muted">{{ formatDate(nextVisit.startAt, timezone).split(' ')[1] }}</span>
              <span class="ac-mono text-[20px] leading-6 text-ink">{{ new Date(nextVisit.startAt).getDate() }}</span>
            </div>
            <div>
              <p class="text-[14px] font-semibold text-ink">{{ nextVisit.workOrder?.title ?? 'Service visit' }}</p>
              <p class="text-[12px] text-muted">{{ formatTime(nextVisit.startAt, timezone) }}–{{ formatTime(nextVisit.endAt, timezone) }} · {{ nextVisit.technician?.user ? fullName(nextVisit.technician.user) : 'Technician to be confirmed' }}</p>
              <UiStatusPill class="mt-1" :tone="statusTone(nextVisit.status)">{{ statusLabel(nextVisit.status) }}</UiStatusPill>
            </div>
          </div>
          <UiButton to="/portal/appointments" variant="secondary" size="sm">View visits</UiButton>
        </div>
      </UiCard>

      <div class="grid gap-4 lg:grid-cols-2">
        <UiCard title="Your products" description="Registration and warranty coverage.">
          <template #actions>
            <NuxtLink to="/portal/products" class="ac-target inline-flex min-h-6 items-center text-[12px] text-link hover:underline">All products</NuxtLink>
          </template>
          <div v-if="products.loading.value" class="space-y-2">
            <UiSkeleton v-for="i in 3" :key="i" height="40px" />
          </div>
          <ul v-else-if="products.rows.value.length" class="divide-y divide-line">
            <li v-for="product in products.rows.value" :key="product.id">
              <NuxtLink :to="`/portal/products/${product.id}`" class="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-hover">
                <div>
                  <p class="text-[13px] font-medium text-ink">{{ product.model?.name ?? product.sku }}</p>
                  <p class="ac-mono text-[11px] text-muted">{{ product.serialNumber }}</p>
                </div>
                <UiStatusPill :tone="statusTone(product.warrantyStatus)" :dot="false">
                  {{ product.warrantyStatus ? statusLabel(product.warrantyStatus) : 'No cover' }}
                </UiStatusPill>
              </NuxtLink>
            </li>
          </ul>
          <UiEmptyState v-else title="No products registered yet" description="Register a product to attach its warranty and service history." compact>
            <template #icon><Package class="size-5" /></template>
            <template #action><UiButton to="/portal/register-product" variant="secondary" size="sm">Register a product</UiButton></template>
          </UiEmptyState>
        </UiCard>

        <UiCard title="Open requests" description="Cases you can follow without calling.">
          <template #actions>
            <NuxtLink to="/portal/cases" class="ac-target inline-flex min-h-6 items-center text-[12px] text-link hover:underline">All requests</NuxtLink>
          </template>
          <div v-if="cases.loading.value" class="space-y-2">
            <UiSkeleton v-for="i in 3" :key="i" height="40px" />
          </div>
          <ul v-else-if="openCases.length" class="divide-y divide-line">
            <li v-for="item in openCases" :key="item.id">
              <NuxtLink :to="`/portal/cases/${item.id}`" class="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-hover">
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-ink">{{ item.subject }}</p>
                  <p class="ac-mono text-[11px] text-muted">{{ item.caseNumber }} · {{ relativeTime(item.updatedAt) }}</p>
                </div>
                <UiStatusPill :tone="statusTone(item.status)">{{ statusLabel(item.status) }}</UiStatusPill>
              </NuxtLink>
            </li>
          </ul>
          <UiEmptyState v-else title="No open requests" description="Open a request when a product needs attention." compact>
            <template #icon><FolderOpen class="size-5" /></template>
            <template #action><UiButton to="/portal/requests/new" variant="secondary" size="sm">New request</UiButton></template>
          </UiEmptyState>
        </UiCard>
      </div>

      <UiCard title="Reports" description="Published service reports.">
        <div v-if="reports.loading.value" class="space-y-2">
          <UiSkeleton v-for="i in 2" :key="i" height="32px" />
        </div>
        <ul v-else-if="reports.rows.value.length" class="divide-y divide-line">
          <li v-for="report in reports.rows.value" :key="report.id">
            <NuxtLink to="/portal/reports" class="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-hover">
              <div>
                <p class="text-[13px] text-ink">{{ report.reportNumber ?? 'Service report' }}</p>
                <p class="text-[11px] text-muted">{{ formatDate(report.publishedAt ?? report.createdAt, timezone) }}</p>
              </div>
              <FileText class="size-4 text-muted" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
        <UiEmptyState v-else title="No reports yet" description="After a visit is inspected and signed off, the published report appears here." compact>
          <template #icon><FileText class="size-5" /></template>
        </UiEmptyState>
      </UiCard>
    </template>
  </div>
</template>
