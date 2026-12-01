<script setup lang="ts">
import { Download, Eye } from '@lucide/vue'
import type { AuditLogRow, UserRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Audit log' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()
const exporter = useExportJob()

const action = ref('')
const entityType = ref('')
const requestId = ref('')
const from = ref('')
const to = ref('')
const page = ref(1)
const pageSize = ref(25)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const logs = usePagedList<AuditLogRow>({
  path: () => '/audit-logs',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    sort: 'createdAt',
    order: 'desc',
    ...(action.value ? { action: action.value } : {}),
    ...(entityType.value ? { entityType: entityType.value } : {}),
    ...(requestId.value ? { requestId: requestId.value } : {}),
    ...(from.value ? { from: from.value } : {}),
    ...(to.value ? { to: to.value } : {}),
  }),
})

const users = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({ page: 1, pageSize: 100, sort: 'firstName', order: 'asc' }),
})
const userMap = computed(() => new Map(users.rows.value.map((row) => [row.id, row])))

watch([action, entityType, requestId, from, to, pageSize], () => {
  page.value = 1
})

const detailOpen = ref(false)
const detail = ref<AuditLogRow | null>(null)
const detailLoading = ref(false)
const detailError = ref('')

async function openDetail(row: AuditLogRow): Promise<void> {
  detailOpen.value = true
  detailLoading.value = true
  detailError.value = ''
  try {
    detail.value = await api.get<AuditLogRow>(`/audit-logs/${row.id}`)
  } catch (caught) {
    detailError.value = caught instanceof ApiClientError ? caught.message : 'Could not load the audit entry.'
  } finally {
    detailLoading.value = false
  }
}

async function exportCsv(): Promise<void> {
  const toDate = to.value || new Date().toISOString()
  const fromDate = from.value || new Date(Date.now() - 29 * 86_400_000).toISOString()
  try {
    const url = await exporter.run('/audit-logs/export', '/audit-logs/exports', {
      from: fromDate,
      to: toDate,
      filters: { ...(action.value ? { action: action.value } : {}), ...(entityType.value ? { entityType: entityType.value } : {}) },
    })
    window.open(url, '_blank', 'noopener')
    toasts.push({ tone: 'success', title: 'Audit CSV ready' })
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Export failed',
      message: caught instanceof ApiClientError ? caught.message : exporter.error.value,
    })
  }
}

function pretty(value: unknown): string {
  if (value === null || value === undefined) return '—'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}
</script>

<template>
  <div>
    <UiPageHeader
      title="Audit log"
      eyebrow="Business"
      description="Append-only record of who changed what, with the request that produced it."
    >
      <template #actions>
        <UiButton variant="secondary" :loading="exporter.running.value" @click="exportCsv">
          <Download class="size-4" aria-hidden="true" /> Export CSV
        </UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[200px_190px_220px_150px_150px]">
      <UiInput v-model="action" placeholder="Action, e.g. case.updated" aria-label="Filter by action" />
      <UiInput v-model="entityType" placeholder="Entity type" aria-label="Filter by entity type" />
      <UiInput v-model="requestId" placeholder="Request ID" aria-label="Filter by request ID" />
      <UiField label="From" optional><UiInput v-model="from" type="date" /></UiField>
      <UiField label="To" optional><UiInput v-model="to" type="date" /></UiField>
    </div>

    <UiApiGap v-if="logs.unavailable.value" feature="Audit log" />
    <UiErrorState v-else-if="logs.error.value" title="Could not load the audit log" :request-id="logs.error.value.requestId" @retry="logs.load" />

    <template v-else>
      <UiTable
        :columns="[
          { key: 'createdAt', label: 'When', width: '160px' },
          { key: 'actorUserId', label: 'Actor', width: '180px' },
          { key: 'action', label: 'Action', width: '220px' },
          { key: 'entityType', label: 'Entity', width: '150px' },
          { key: 'entityId', label: 'Entity ID', width: '150px' },
          { key: 'requestId', label: 'Request', width: '140px' },
          { key: 'actions', label: '', width: '70px' },
        ]"
        :rows="logs.rows.value"
        :row-key="(row: AuditLogRow) => row.id"
        :loading="logs.loading.value"
        caption="Audit log"
        empty-title="No audit entries match these filters"
      >
        <template #cell-createdAt="{ value }"><span class="text-[12.5px] text-muted">{{ formatDateTime(String(value), timezone) }}</span></template>
        <template #cell-actorUserId="{ value }">
          <span class="text-[12.5px] text-ink">{{ value ? (userMap.get(String(value)) ? fullName(userMap.get(String(value))) : String(value).slice(0, 8) + '…') : 'System' }}</span>
        </template>
        <template #cell-action="{ value }"><span class="ac-mono text-[12.5px] text-ink-2">{{ value }}</span></template>
        <template #cell-entityType="{ value }"><span class="text-[12.5px] text-ink-2">{{ value ?? '—' }}</span></template>
        <template #cell-entityId="{ value }"><span class="ac-mono text-[12.5px] text-muted">{{ value ? String(value).slice(0, 8) + '…' : '—' }}</span></template>
        <template #cell-requestId="{ value }"><span class="ac-mono text-[12.5px] text-muted">{{ value ? String(value).slice(0, 10) + '…' : '—' }}</span></template>
        <template #cell-actions="{ row }">
          <UiButton variant="quiet" size="sm" :aria-label="`View audit entry ${row.id}`" @click="openDetail(row)">
            <Eye class="size-3.5" aria-hidden="true" />
          </UiButton>
        </template>
      </UiTable>
      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="logs.meta.value.total" />
    </template>

    <UiDrawer v-model:open="detailOpen" title="Audit entry" size="lg">
      <div v-if="detailLoading"><UiSkeleton height="200px" /></div>
      <UiErrorState v-else-if="detailError" title="Could not load the entry" message="The audit entry could not be opened. Try again." />
      <div v-else-if="detail" class="space-y-3">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
          <div><dt class="text-muted">When</dt><dd>{{ formatDateTime(detail.createdAt, timezone) }}</dd></div>
          <div><dt class="text-muted">Actor</dt><dd>{{ detail.actorUserId ? (userMap.get(detail.actorUserId) ? fullName(userMap.get(detail.actorUserId)) : detail.actorUserId) : 'System' }}</dd></div>
          <div><dt class="text-muted">Action</dt><dd class="ac-mono">{{ detail.action }}</dd></div>
          <div><dt class="text-muted">Entity</dt><dd class="ac-mono">{{ detail.entityType }} · {{ detail.entityId }}</dd></div>
          <div><dt class="text-muted">Request</dt><dd class="ac-mono">{{ detail.requestId ?? '—' }}</dd></div>
          <div><dt class="text-muted">IP</dt><dd class="ac-mono">{{ detail.ip ?? '—' }}</dd></div>
        </dl>
        <div class="border-t border-line pt-3">
          <p class="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">Before</p>
          <pre class="ac-mono mt-1 max-h-48 overflow-auto rounded bg-sunken p-2 text-[12.5px] text-ink-2">{{ pretty(detail.before) }}</pre>
        </div>
        <div>
          <p class="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">After</p>
          <pre class="ac-mono mt-1 max-h-64 overflow-auto rounded bg-sunken p-2 text-[12.5px] text-ink-2">{{ pretty(detail.after) }}</pre>
        </div>
      </div>
    </UiDrawer>
  </div>
</template>
