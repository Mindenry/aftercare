<script setup lang="ts">
import { APPOINTMENT_STATUSES } from '@aftercare/shared'
import type { AppointmentRow } from '~/types/api'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Appointments' })

const auth = useAuthStore()
const runtime = useRuntimeConfig()
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const from = ref(new Date().toISOString().slice(0, 10))
const to = ref('')
const status = ref('')
const page = ref(1)
const pageSize = ref(25)

const appointments = usePagedList<AppointmentRow>({
  path: () => '/portal/appointments',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(from.value ? { from: from.value } : {}),
    ...(to.value ? { to: to.value } : {}),
    ...(status.value ? { status: status.value } : {}),
  }),
  enabled: () => Boolean(runtime.public.features.portalApi),
})

const statusOptions = APPOINTMENT_STATUSES.map((value) => ({ value, label: statusLabel(value) }))
const columns = [
  { key: 'startAt', label: 'When', width: '190px' },
  { key: 'visit', label: 'Visit' },
  { key: 'technician', label: 'Technician', width: '170px' },
  { key: 'status', label: 'Status', width: '140px' },
]

watch([from, to, status, pageSize], () => {
  page.value = 1
})
</script>

<template>
  <div>
    <UiPageHeader title="Appointments" eyebrow="Customer portal" description="Booked visits, from the earliest upcoming date." back-to="/portal" back-label="Overview" />

    <div class="mb-4 grid gap-2 sm:grid-cols-3 lg:max-w-2xl">
      <UiField label="From"><UiInput v-model="from" type="date" /></UiField>
      <UiField label="To" optional><UiInput v-model="to" type="date" /></UiField>
      <UiField label="Status"><UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" /></UiField>
    </div>

    <UiApiGap v-if="appointments.unavailable.value" feature="Your appointments" endpoint="/portal/appointments" />
    <UiErrorState v-else-if="appointments.error.value" title="Could not load appointments" :request-id="appointments.error.value.requestId" @retry="appointments.load" />

    <template v-else>
      <UiTable
        :columns="columns"
        :rows="appointments.rows.value"
        :row-key="(row: AppointmentRow) => row.id"
        :loading="appointments.loading.value"
        caption="Appointments"
        empty-title="No appointments in this range"
      >
        <template #cell-startAt="{ value }">
          <p class="text-[14px] text-ink">{{ formatDate(String(value), timezone) }}</p>
          <p class="ac-mono text-[12.5px] text-muted">{{ formatTime(String(value), timezone) }}</p>
        </template>
        <template #cell-visit="{ row }">
          <p class="text-[14px] text-ink">{{ row.workOrder?.title ?? 'Service visit' }}</p>
          <p class="ac-mono text-[12.5px] text-muted">{{ row.workOrder?.woNumber ?? row.workOrderId.slice(0, 8) + '…' }}</p>
        </template>
        <template #cell-technician="{ row }">
          <span class="text-[12.5px] text-ink-2">{{ row.technician?.user ? fullName(row.technician.user) : 'To be confirmed' }}</span>
        </template>
        <template #cell-status="{ value }">
          <UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill>
        </template>
        <template #empty>
          <UiEmptyState title="No appointments in this range" description="Try a later date range. Dispatch adds visits once a work order is scheduled." compact />
        </template>
      </UiTable>

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="appointments.meta.value.total" />
    </template>
  </div>
</template>
