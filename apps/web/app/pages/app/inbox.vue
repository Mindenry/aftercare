<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { Search, X } from '@lucide/vue'
import { CASE_CATEGORIES, CASE_STATUSES, PRIORITIES } from '@aftercare/shared'
import type { CaseRow, ProductRow, UserRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Case inbox' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()
const route = useRoute()

const search = ref('')
const debouncedSearch = refDebounced(search, 300)
const status = ref('')
const priority = ref('')
const assignee = ref('')
const page = ref(1)
const pageSize = ref(25)

const list = usePagedList<CaseRow>({
  path: () => '/cases',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    ...(debouncedSearch.value ? { search: debouncedSearch.value } : {}),
    ...(status.value ? { status: status.value } : {}),
    ...(priority.value ? { priority: priority.value } : {}),
    ...(assignee.value ? { assignedTo: assignee.value } : {}),
  }),
})

const users = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({ page: 1, pageSize: 100, status: 'ACTIVE', sort: 'firstName', order: 'asc' }),
})

const userMap = computed(() => {
  const map = new Map<string, UserRow>()
  for (const user of users.rows.value) map.set(user.id, user)
  return map
})

const staffOptions = computed(() =>
  users.rows.value.map((user) => ({
    value: user.id,
    label: `${user.firstName} ${user.lastName}`.trim() || user.email,
  })),
)

const statusOptions = CASE_STATUSES.map((value) => ({ value, label: statusLabel(value) }))
const priorityOptions = PRIORITIES.map((value) => ({ value, label: statusLabel(value) }))
const categoryOptions = CASE_CATEGORIES.map((value) => ({ value, label: statusLabel(value) }))

const hasFilters = computed(() => Boolean(search.value || status.value || priority.value || assignee.value))

const columns = [
  { key: 'caseNumber', label: 'Case', mono: true, width: '160px' },
  { key: 'subject', label: 'Subject' },
  { key: 'customerUserId', label: 'Customer', width: '170px' },
  { key: 'priority', label: 'Priority', width: '110px' },
  { key: 'status', label: 'Status', width: '160px' },
  { key: 'sla', label: 'SLA', width: '130px' },
  { key: 'updatedAt', label: 'Updated', width: '150px' },
]

function clearFilters(): void {
  search.value = ''
  status.value = ''
  priority.value = ''
  assignee.value = ''
  page.value = 1
}

watch([debouncedSearch, status, priority, assignee], () => {
  page.value = 1
})

watch(pageSize, () => {
  page.value = 1
})

// ---- New case dialog -------------------------------------------------------
const createOpen = ref(false)
const creating = ref(false)
const createError = ref('')
const fieldErrors = reactive<Record<string, string | undefined>>({})
const form = reactive({
  customerUserId: '',
  serial: '',
  productId: '',
  productLabel: '',
  subject: '',
  description: '',
  category: 'REPAIR',
  priority: 'MEDIUM',
})
const lookingUpProduct = ref(false)

const customerOptions = computed(() =>
  users.rows.value
    .filter((user) => (user.roles ?? []).some((role) => role.key === 'CUSTOMER'))
    .map((user) => ({
      value: user.id,
      label: `${user.firstName} ${user.lastName}`.trim() + ` Â· ${user.email}`,
    })),
)

function openCreate(): void {
  createError.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
  form.customerUserId = ''
  form.serial = ''
  form.productId = ''
  form.productLabel = ''
  form.subject = ''
  form.description = ''
  form.category = 'REPAIR'
  form.priority = 'MEDIUM'
  createOpen.value = true
}

async function lookupProduct(): Promise<void> {
  if (!form.serial.trim()) return
  lookingUpProduct.value = true
  fieldErrors.serial = undefined
  form.productId = ''
  form.productLabel = ''
  try {
    const product = await api.get<ProductRow>('/products/lookup', { query: { serial: form.serial.trim() } })
    form.productId = product.id
    form.productLabel = `${product.model?.name ?? product.sku} Â· ${product.serialNumber}`
  } catch (caught) {
    if (caught instanceof ApiClientError && caught.status === 404) {
      fieldErrors.serial = 'No product matches that serial number.'
    } else if (caught instanceof ApiClientError) {
      fieldErrors.serial = caught.message
    }
  } finally {
    lookingUpProduct.value = false
  }
}

async function submitCreate(): Promise<void> {  createError.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])

  if (!form.customerUserId) fieldErrors.customerUserId = 'Choose the customer for this case.'
  if (form.subject.trim().length < 3) fieldErrors.subject = 'Use at least 3 characters.'
  if (form.subject.length > 200) fieldErrors.subject = 'Use 200 characters or fewer.'
  if (Object.keys(fieldErrors).length) return

  creating.value = true
  try {
    const created = await api.post<CaseRow>('/cases', {
      customerUserId: form.customerUserId,
      ...(form.productId ? { productId: form.productId } : {}),
      subject: form.subject.trim(),
      description: form.description.trim() || undefined,
      category: form.category,
      priority: form.priority,
      source: 'PHONE',
    })
    toasts.push({ tone: 'success', title: `Case ${created.caseNumber} created`, message: 'It is now in the inbox.' })
    createOpen.value = false
    await list.load()
    await navigateTo(`/app/cases/${created.id}`)
  } catch (caught) {
    if (caught instanceof ApiClientError) {
      if (caught.code === 'CONFLICT') {
        createError.value = 'An open case already exists for this product and category in the last 24 hours.'
      } else {
        createError.value = 'The case could not be created. Nothing was saved. Try again.'
      }
    } else {
      createError.value = 'The case could not be created. Nothing was saved. Try again.'
    }
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  if (route.query.new === '1') openCreate()
})
</script>

<template>
  <div>
    <UiPageHeader
      title="Inbox"
      eyebrow="Service"
      description="Every service case in this organisation, newest first. Filters and pagination are server-side."
    >
      <template #meta>
        <span class="ac-mono text-[12.5px] text-muted">{{ list.meta.value.total }} cases</span>
        <span v-if="auth.user" class="text-[12.5px] text-muted">Â· {{ auth.user.organizationName }}</span>
      </template>
      <template #actions>
        <UiButton @click="openCreate">New case</UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_180px_160px_220px_auto]">
      <UiField label="Search" class="sr-only-label">
        <div class="relative">
          <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <UiInput v-model="search" placeholder="Subject or case number" class="pl-9" />
        </div>
      </UiField>
      <UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" aria-label="Filter by status" />
      <UiSelect v-model="priority" :options="priorityOptions" placeholder="All priorities" aria-label="Filter by priority" />
      <UiSelect v-model="assignee" :options="staffOptions" placeholder="Anyone assigned" aria-label="Filter by assignee" />
      <UiButton v-if="hasFilters" variant="quiet" size="sm" @click="clearFilters">
        <X class="size-3.5" aria-hidden="true" /> Clear
      </UiButton>
    </div>

    <UiApiGap
      v-if="list.unavailable.value"
      feature="Case list"
    />

    <UiErrorState
      v-else-if="list.error.value"
      title="Could not load cases"
      :request-id="list.error.value.requestId"
      @retry="list.load"
    />

    <template v-else>
      <UiTable
        :columns="columns"
        :rows="list.rows.value"
        :row-key="(row: CaseRow) => row.id"
        :loading="list.loading.value"
        caption="Service cases"
        empty-title="No cases match these filters"
        empty-description="Clear the filters or create the first case."
      >
        <template #cell-caseNumber="{ row }">
          <NuxtLink :to="`/app/cases/${row.id}`" class="ac-target ac-mono text-[12.5px] text-link hover:underline">{{ row.caseNumber }}</NuxtLink>
        </template>
        <template #cell-subject="{ row }">
          <NuxtLink :to="`/app/cases/${row.id}`" class="ac-target block max-w-full truncate font-medium text-ink hover:text-ink">
            {{ row.subject }}
          </NuxtLink>
        </template>
        <template #cell-customerUserId="{ value }">
          <span class="text-ink-2">
            {{ userMap.get(String(value)) ? fullName(userMap.get(String(value))) : String(value).slice(0, 8) + 'â€¦' }}
          </span>
        </template>
        <template #cell-priority="{ value }">
          <DomainPriorityMark :value="String(value)" />
        </template>
        <template #cell-status="{ value }">
          <UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill>
        </template>
        <template #cell-sla="{ row }">
          <UiStatusPill v-if="row.sla" :tone="statusTone(row.sla.status)" :dot="false">
            {{ statusLabel(row.sla.status) }}
          </UiStatusPill>
          <span v-else class="text-[12.5px] text-muted">No policy</span>
        </template>
        <template #cell-updatedAt="{ value }">
          <span class="text-[12.5px] text-muted" :title="formatDateTime(String(value))">{{ relativeTime(String(value)) }}</span>
        </template>
        <template #empty>
          <UiEmptyState title="No cases match these filters" description="Clear the filters or create the first case." compact>
            <template #action>
              <UiButton v-if="hasFilters" variant="secondary" size="sm" @click="clearFilters">Clear filters</UiButton>
            </template>
          </UiEmptyState>
        </template>
      </UiTable>

      <UiPagination v-if="!list.loading.value" v-model:page="page" v-model:page-size="pageSize" :total="list.meta.value.total" />
    </template>

    <UiDialog v-model:open="createOpen" title="New case" description="The case starts its service clock when a matching policy exists." size="md">
      <form id="new-case-form" class="space-y-4" novalidate @submit.prevent="submitCreate">
        <div v-if="createError" class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">
          {{ createError }}
        </div>

        <UiField label="Customer" :error="fieldErrors.customerUserId" required>
          <UiSelect
            v-model="form.customerUserId"
            :options="customerOptions"
            placeholder="Choose a customer"
            :invalid="Boolean(fieldErrors.customerUserId)"
          />
        </UiField>

        <UiField label="Product serial" optional hint="Find the unit by the serial number on its label." :error="fieldErrors.serial">
          <div class="flex gap-2">
            <UiInput v-model="form.serial" placeholder="e.g. MSXY25-2026-0003" :invalid="Boolean(fieldErrors.serial)" />
            <UiButton variant="secondary" :loading="lookingUpProduct" @click="lookupProduct">Find</UiButton>
          </div>
          <p v-if="form.productLabel" class="mt-1 text-[12.5px] text-success-fg">{{ form.productLabel }}</p>
        </UiField>

        <UiField label="Subject" :error="fieldErrors.subject" required>
          <UiInput v-model="form.subject" placeholder="What did the customer report?" :invalid="Boolean(fieldErrors.subject)" />
        </UiField>

        <div class="grid gap-3 sm:grid-cols-2">
          <UiField label="Category" required>
            <UiSelect v-model="form.category" :options="categoryOptions" placeholder="Category" />
          </UiField>
          <UiField label="Priority" required>
            <UiSelect v-model="form.priority" :options="priorityOptions" placeholder="Priority" />
          </UiField>
        </div>

        <UiField label="Description" optional>
          <UiTextarea v-model="form.description" :rows="3" placeholder="Symptoms, access notes, prior contactâ€¦" />
        </UiField>
      </form>

      <template #footer>
        <UiButton variant="secondary" @click="createOpen = false">Cancel</UiButton>
        <UiButton type="submit" form="new-case-form" :loading="creating">Create case</UiButton>
      </template>
    </UiDialog>
  </div>
</template>

<style scoped>
.sr-only-label :deep(label) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
