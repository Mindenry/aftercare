<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { Search } from '@lucide/vue'
import { PRIORITIES, WORK_ORDER_STATUSES } from '@aftercare/shared'
import type { WorkOrderRow } from '~/types/api'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Work orders' })

const search = ref('')
const debouncedSearch = refDebounced(search, 300)
const status = ref('')
const type = ref('')
const priority = ref('')
const page = ref(1)
const pageSize = ref(25)

interface TechnicianRow {
  id: string
  userId?: string
  employeeCode?: string
  user?: { firstName: string; lastName: string } | null
}

const orders = usePagedList<WorkOrderRow>({
  path: () => '/work-orders',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(debouncedSearch.value ? { search: debouncedSearch.value } : {}),
    ...(status.value ? { status: status.value } : {}),
    ...(type.value ? { type: type.value } : {}),
    ...(priority.value ? { priority: priority.value } : {}),
  }),
})

const technicians = usePagedList<TechnicianRow>({
  path: () => '/technicians',
  query: () => ({ page: 1, pageSize: 100 }),
})

const techMap = computed(() => {
  const map = new Map<string, TechnicianRow>()
  for (const row of technicians.rows.value) map.set(row.id, row)
  return map
})

const users = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({ page: 1, pageSize: 100, sort: 'firstName', order: 'asc' }),
})

const userMap = computed(() => {
  const map = new Map<string, UserRow>()
  for (const user of users.rows.value) map.set(user.id, user)
  return map
})

const statusOptions = WORK_ORDER_STATUSES.map((value) => ({ value, label: statusLabel(value) }))
const priorityOptions = PRIORITIES.map((value) => ({ value, label: statusLabel(value) }))
const typeOptions = ['REPAIR', 'INSTALL', 'MAINTENANCE', 'INSPECTION'].map((value) => ({
  value,
  label: statusLabel(value),
}))

const columns = [
  { key: 'woNumber', label: 'Work order', mono: true, width: '160px' },
  { key: 'title', label: 'Job' },
  { key: 'technicianId', label: 'Technician', width: '170px' },
  { key: 'priority', label: 'Priority', width: '110px' },
  { key: 'status', label: 'Status', width: '150px' },
  { key: 'scheduledStart', label: 'Scheduled', width: '160px' },
]

watch([debouncedSearch, status, type, priority], () => {
  page.value = 1
})
watch(pageSize, () => {
  page.value = 1
})

function techName(id: string | null | undefined): string {
  if (!id) return 'Unassigned'
  const tech = techMap.value.get(id)
  if (tech?.user) return `${tech.user.firstName} ${tech.user.lastName}`.trim()
  if (tech?.userId) {
    const user = userMap.value.get(tech.userId)
    if (user) return fullName(user)
  }
  return technicIdShort(id)
}

function technicIdShort(id: string): string {
  return `${id.slice(0, 8)}â€¦`
}
</script>

<template>
  <div>
    <UiPageHeader
      title="Work orders"
      eyebrow="Service"
      description="The dispatch board. Filter by state, then open a job to work its checklist."
    >
      <template #meta>
        <span class="ac-mono text-[12.5px] text-muted">{{ orders.meta.value.total }} work orders</span>
      </template>
      <template #actions>
        <UiButton to="/app/dispatch" variant="secondary" size="sm">Dispatch calendar</UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_180px_170px_150px]">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <UiInput v-model="search" placeholder="Search title or WO number" class="pl-9" aria-label="Search work orders" />
      </div>
      <UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" aria-label="Filter by status" />
      <UiSelect v-model="type" :options="typeOptions" placeholder="All types" aria-label="Filter by type" />
      <UiSelect v-model="priority" :options="priorityOptions" placeholder="All priorities" aria-label="Filter by priority" />
    </div>

    <UiApiGap v-if="orders.unavailable.value" feature="Work orders" endpoint="/work-orders" />
    <UiErrorState v-else-if="orders.error.value" title="Could not load work orders" :request-id="orders.error.value.requestId" @retry="orders.load" />

    <template v-else>
      <UiTable
        :columns="columns"
        :rows="orders.rows.value"
        :row-key="(row: WorkOrderRow) => row.id"
        :loading="orders.loading.value"
        caption="Work orders"
        empty-title="No work orders match these filters"
      >
        <template #cell-woNumber="{ row }">
          <NuxtLink :to="`/app/work-orders/${row.id}`" class="ac-mono text-[12.5px] text-link hover:underline">
            {{ row.woNumber }}
          </NuxtLink>
        </template>
        <template #cell-title="{ row }">
          <NuxtLink :to="`/app/work-orders/${row.id}`" class="block">
            <p class="font-medium text-ink hover:text-ink">{{ row.title }}</p>
            <p class="text-[12.5px] text-muted">{{ statusLabel(row.type) }}<template v-if="row.case"> Â· {{ row.case.caseNumber }}</template></p>
          </NuxtLink>
        </template>
        <template #cell-technicianId="{ value }">
          <span class="text-[12.5px] text-ink-2">{{ techName(value as string | null) }}</span>
        </template>
        <template #cell-priority="{ value }">
          <DomainPriorityMark :value="String(value)" />
        </template>
        <template #cell-status="{ value }">
          <UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill>
        </template>
        <template #cell-scheduledStart="{ value }">
          <span class="text-[12.5px] text-muted">{{ value ? formatDateTime(String(value)) : 'Not scheduled' }}</span>
        </template>
      </UiTable>

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="orders.meta.value.total" />
    </template>
  </div>
</template>
