<script setup lang="ts">
import { CASE_STATUSES } from '@aftercare/shared'
import type { CaseRow } from '~/types/api'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Requests' })

const auth = useAuthStore()
const runtime = useRuntimeConfig()
const status = ref('')
const page = ref(1)
const pageSize = ref(25)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const cases = usePagedList<CaseRow>({
  path: () => '/portal/cases',
  query: () => ({ page: page.value, pageSize: pageSize.value, ...(status.value ? { status: status.value } : {}) }),
  enabled: () => Boolean(runtime.public.features.portalApi),
})

const statusOptions = CASE_STATUSES.map((value) => ({ value, label: statusLabel(value) }))
const columns = [
  { key: 'caseNumber', label: 'Request', mono: true, width: '170px' },
  { key: 'subject', label: 'Subject' },
  { key: 'status', label: 'Status', width: '170px' },
  { key: 'updatedAt', label: 'Updated', width: '150px' },
]

watch([status, pageSize], () => {
  page.value = 1
})
</script>

<template>
  <div>
    <UiPageHeader title="Requests" eyebrow="Customer portal" description="Service requests you have opened, newest first." back-to="/portal" back-label="Overview">
      <template #actions>
        <UiButton to="/portal/requests/new" size="sm">New request</UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 max-w-xs">
      <UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" aria-label="Filter by status" />
    </div>

    <UiApiGap v-if="cases.unavailable.value" feature="Your requests" endpoint="/portal/cases" />
    <UiErrorState v-else-if="cases.error.value" title="Could not load requests" :request-id="cases.error.value.requestId" @retry="cases.load" />

    <template v-else>
      <UiTable
        :columns="columns"
        :rows="cases.rows.value"
        :row-key="(row: CaseRow) => row.id"
        :loading="cases.loading.value"
        caption="Your service requests"
        empty-title="No requests yet"
      >
        <template #cell-caseNumber="{ row }">
          <NuxtLink :to="`/portal/cases/${row.id}`" class="ac-mono text-[12px] text-link hover:underline">{{ row.caseNumber }}</NuxtLink>
        </template>
        <template #cell-subject="{ row }">
          <NuxtLink :to="`/portal/cases/${row.id}`" class="block text-ink hover:text-accent-text">
            <span class="block truncate">{{ row.subject }}</span>
            <span class="text-[11px] text-muted">{{ statusLabel(row.category) }}</span>
          </NuxtLink>
        </template>
        <template #cell-status="{ value }">
          <UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill>
        </template>
        <template #cell-updatedAt="{ value }">
          <span class="text-[12px] text-muted">{{ relativeTime(String(value)) }}</span>
        </template>
        <template #empty>
          <UiEmptyState title="No requests yet" description="Open a request when something needs attention." compact>
            <template #action><UiButton to="/portal/requests/new" variant="secondary" size="sm">New request</UiButton></template>
          </UiEmptyState>
        </template>
      </UiTable>

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="cases.meta.value.total" />
    </template>
  </div>
</template>
