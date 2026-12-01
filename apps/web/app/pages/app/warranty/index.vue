<script setup lang="ts">
import { Plus } from '@lucide/vue'
import type { WarrantyClaimDetail, WarrantyPolicyRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Warranty' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const tab = ref('policies')
const search = ref('')
const status = ref('')
const page = ref(1)
const pageSize = ref(25)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const policies = usePagedList<WarrantyPolicyRow>({
  path: () => '/warranty/policies',
  query: () => ({ page: page.value, pageSize: pageSize.value, ...(search.value ? { search: search.value } : {}) }),
})
const claims = usePagedList<WarrantyClaimDetail>({
  path: () => '/warranty/claims',
  query: () => ({ page: page.value, pageSize: pageSize.value, ...(status.value ? { status: status.value } : {}) }),
})

watch([search, status, pageSize], () => {
  page.value = 1
})
watch(tab, () => {
  page.value = 1
})

const claimStatusOptions = ['PENDING', 'APPROVED', 'REJECTED', 'PARTIAL'].map((value) => ({ value, label: statusLabel(value) }))
const startOptions = ['PURCHASE_DATE', 'MANUFACTURE_DATE', 'REGISTRATION_DATE'].map((value) => ({ value, label: statusLabel(value) }))

// ---- create policy ---------------------------------------------------------
const policyOpen = ref(false)
const policySaving = ref(false)
const policyError = ref('')
const policyForm = reactive({
  name: '',
  code: '',
  durationMonths: '12',
  startFrom: 'PURCHASE_DATE',
  terms: '',
  exclusions: '',
  coversParts: true,
  coversLabor: true,
  maxClaims: '',
  isActive: true,
})

function openPolicy(): void {
  Object.assign(policyForm, {
    name: '', code: '', durationMonths: '12', startFrom: 'PURCHASE_DATE', terms: '', exclusions: '',
    coversParts: true, coversLabor: true, maxClaims: '', isActive: true,
  })
  policyError.value = ''
  policyOpen.value = true
}

async function submitPolicy(): Promise<void> {
  policyError.value = ''
  const durationMonths = Number(policyForm.durationMonths)
  if (policyForm.name.trim().length < 2 || policyForm.code.trim().length < 2) {
    policyError.value = 'Name and code are required.'
    return
  }
  if (!Number.isInteger(durationMonths) || durationMonths < 1) {
    policyError.value = 'Duration must be a positive number of months.'
    return
  }
  policySaving.value = true
  try {
    await api.post('/warranty/policies', {
      name: policyForm.name.trim(),
      code: policyForm.code.trim(),
      durationMonths,
      startFrom: policyForm.startFrom,
      terms: policyForm.terms.trim() || undefined,
      exclusions: policyForm.exclusions.split(',').map((item) => item.trim()).filter(Boolean),
      coversParts: policyForm.coversParts,
      coversLabor: policyForm.coversLabor,
      maxClaims: policyForm.maxClaims ? Number(policyForm.maxClaims) : undefined,
      isActive: policyForm.isActive,
    })
    toasts.push({ tone: 'success', title: 'Policy created' })
    policyOpen.value = false
    await policies.load()
  } catch (caught) {
    policyError.value = caught instanceof ApiClientError ? caught.message : 'The policy was not created.'
  } finally {
    policySaving.value = false
  }
}

// ---- claim decision --------------------------------------------------------
const claimOpen = ref(false)
const claimTarget = ref<WarrantyClaimDetail | null>(null)
const claimLoading = ref(false)
const claimError = ref('')
const decision = reactive({ outcome: 'APPROVED', amountApproved: '', reasonCodes: '', notes: '' })
const deciding = ref(false)

async function openClaim(claim: WarrantyClaimDetail): Promise<void> {
  claimTarget.value = claim
  claimLoading.value = true
  claimError.value = ''
  decision.outcome = 'APPROVED'
  decision.amountApproved = claim.amountApproved ?? ''
  decision.reasonCodes = ''
  decision.notes = ''
  claimOpen.value = true
  try {
    const detail = await api.get<WarrantyClaimDetail>(`/warranty/claims/${claim.id}/decisions`)
    claimTarget.value = { ...claim, decisions: Array.isArray(detail) ? detail : (detail as unknown as { data?: [] }).data ?? [] }
  } catch {
    // Keep the claim row; decisions may not be readable for this role.
  } finally {
    claimLoading.value = false
  }
}

async function submitDecision(): Promise<void> {
  if (!claimTarget.value) return
  claimError.value = ''
  const reasonCodes = decision.reasonCodes.split(',').map((item) => item.trim()).filter(Boolean)
  if (decision.outcome === 'REJECTED' && !reasonCodes.length) {
    claimError.value = 'A rejection needs at least one reason code.'
    return
  }
  if (decision.outcome === 'PARTIAL' && !(Number(decision.amountApproved) > 0)) {
    claimError.value = 'A partial approval needs an approved amount above zero.'
    return
  }
  deciding.value = true
  try {
    await api.post(`/warranty/claims/${claimTarget.value.id}/decide`, {
      outcome: decision.outcome,
      ...(decision.amountApproved ? { amountApproved: decision.amountApproved } : {}),
      reasonCodes,
      ...(decision.notes ? { notes: decision.notes } : {}),
    })
    toasts.push({ tone: 'success', title: `Claim ${statusLabel(decision.outcome).toLowerCase()}` })
    claimOpen.value = false
    await claims.load()
  } catch (caught) {
    claimError.value = caught instanceof ApiClientError ? caught.message : 'The decision was not recorded.'
  } finally {
    deciding.value = false
  }
}
</script>

<template>
  <div>
    <UiPageHeader
      title="Warranty"
      eyebrow="Resources"
      description="Coverage policies and claims, with the deterministic decision recorded once."
    >
      <template #actions>
        <UiButton v-if="tab === 'policies' && auth.hasPermission('warranty:write')" @click="openPolicy">
          <Plus class="size-4" aria-hidden="true" /> New policy
        </UiButton>
      </template>
    </UiPageHeader>

    <UiTabs v-model="tab" :tabs="[{ key: 'policies', label: 'Policies' }, { key: 'claims', label: 'Claims' }]" />

    <div class="pt-4">
      <template v-if="tab === 'policies'">
        <div class="mb-4 max-w-md">
          <UiInput v-model="search" placeholder="Search policy name or code" aria-label="Search policies" />
        </div>
        <UiErrorState v-if="policies.error.value" title="Could not load policies" :request-id="policies.error.value.requestId" @retry="policies.load" />
        <template v-else>
          <UiTable
            :columns="[
              { key: 'name', label: 'Policy' },
              { key: 'durationMonths', label: 'Cover', align: 'right', width: '110px' },
              { key: 'startFrom', label: 'Starts from', width: '160px' },
              { key: 'covers', label: 'Covers', width: '150px' },
              { key: 'maxClaims', label: 'Max claims', align: 'right', width: '100px' },
              { key: 'isActive', label: 'Status', width: '110px' },
            ]"
            :rows="policies.rows.value"
            :row-key="(row: WarrantyPolicyRow) => row.id"
            :loading="policies.loading.value"
            caption="Warranty policies"
            empty-title="No warranty policies"
          >
            <template #cell-name="{ row }">
              <span class="text-[13.5px] font-medium text-ink">{{ row.name }}</span>
              <span class="ac-mono block text-[12.5px] text-muted">{{ row.code }}</span>
            </template>
            <template #cell-durationMonths="{ value }"><span class="ac-mono">{{ value }} mo</span></template>
            <template #cell-startFrom="{ value }"><span class="text-[12.5px] text-ink-2">{{ statusLabel(String(value)) }}</span></template>
            <template #cell-covers="{ row }">
              <span class="text-[12.5px] text-ink-2">{{ row.coversParts ? 'Parts' : '' }}{{ row.coversParts && row.coversLabor ? ' + ' : '' }}{{ row.coversLabor ? 'Labour' : '' }}</span>
            </template>
            <template #cell-maxClaims="{ value }"><span class="ac-mono">{{ value ?? '—' }}</span></template>
            <template #cell-isActive="{ value }"><UiStatusPill :tone="value ? 'success' : 'neutral'">{{ value ? 'Active' : 'Inactive' }}</UiStatusPill></template>
          </UiTable>
          <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="policies.meta.value.total" />
        </template>
      </template>

      <template v-else>
        <div class="mb-4 max-w-xs">
          <UiSelect v-model="status" :options="claimStatusOptions" placeholder="All claim statuses" aria-label="Filter claims by status" />
        </div>
        <UiErrorState v-if="claims.error.value" title="Could not load claims" :request-id="claims.error.value.requestId" @retry="claims.load" />
        <template v-else>
          <UiTable
            :columns="[
              { key: 'claimedAt', label: 'Claimed', width: '150px' },
              { key: 'caseId', label: 'Case', width: '180px' },
              { key: 'productId', label: 'Product', width: '180px' },
              { key: 'status', label: 'Status', width: '130px' },
              { key: 'amountApproved', label: 'Approved', align: 'right', width: '130px' },
              { key: 'actions', label: '', width: '110px' },
            ]"
            :rows="claims.rows.value"
            :row-key="(row: WarrantyClaimDetail) => row.id"
            :loading="claims.loading.value"
            caption="Warranty claims"
            empty-title="No warranty claims"
          >
            <template #cell-claimedAt="{ value }"><span class="text-[12.5px] text-muted">{{ formatDateTime(String(value), timezone) }}</span></template>
            <template #cell-caseId="{ value }"><NuxtLink :to="`/app/cases/${value}`" class="ac-mono text-[12.5px] text-link hover:underline">{{ String(value).slice(0, 8) }}…</NuxtLink></template>
            <template #cell-productId="{ value }"><span class="ac-mono text-[12.5px] text-ink-2">{{ String(value).slice(0, 8) }}…</span></template>
            <template #cell-status="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
            <template #cell-amountApproved="{ value }"><span class="ac-mono">{{ value ? formatMoney(String(value)) : '—' }}</span></template>
            <template #cell-actions="{ row }">
              <UiButton variant="secondary" size="sm" @click="openClaim(row)">View</UiButton>
              <UiButton v-if="row.status === 'PENDING' && auth.hasPermission('warranty:decide')" size="sm" @click="openClaim(row)">Decide</UiButton>
            </template>
          </UiTable>
          <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="claims.meta.value.total" />
        </template>
      </template>
    </div>

    <UiDialog v-model:open="policyOpen" title="New warranty policy" description="Eligibility is evaluated from the policy, dates and exclusions; this form only stores the rules.">
      <div v-if="policyError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ policyError }}</div>
      <div class="space-y-3">
        <div class="grid gap-3 sm:grid-cols-2">
          <UiField label="Name" required><UiInput v-model="policyForm.name" /></UiField>
          <UiField label="Code" required><UiInput v-model="policyForm.code" /></UiField>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <UiField label="Duration (months)" required><UiInput v-model="policyForm.durationMonths" inputmode="numeric" /></UiField>
          <UiField label="Starts from" required><UiSelect v-model="policyForm.startFrom" :options="startOptions" /></UiField>
        </div>
        <UiField label="Terms" optional><UiTextarea v-model="policyForm.terms" :rows="2" /></UiField>
        <UiField label="Exclusions" optional hint="Comma-separated"><UiInput v-model="policyForm.exclusions" /></UiField>
        <div class="flex flex-wrap items-center gap-4 text-[13.5px] text-ink-2">
          <label class="flex items-center gap-2"><input v-model="policyForm.coversParts" type="checkbox" class="size-4 accent-[var(--ac-accent)]" /> Covers parts</label>
          <label class="flex items-center gap-2"><input v-model="policyForm.coversLabor" type="checkbox" class="size-4 accent-[var(--ac-accent)]" /> Covers labour</label>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <UiField label="Max claims" optional><UiInput v-model="policyForm.maxClaims" inputmode="numeric" /></UiField>
          <label class="flex items-center gap-2 pt-6 text-[13.5px] text-ink-2"><input v-model="policyForm.isActive" type="checkbox" class="size-4 accent-[var(--ac-accent)]" /> Active</label>
        </div>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="policyOpen = false">Cancel</UiButton>
        <UiButton :loading="policySaving" @click="submitPolicy">Create policy</UiButton>
      </template>
    </UiDialog>

    <UiDialog v-model:open="claimOpen" :title="claimTarget ? `Claim ${claimTarget.id.slice(0, 8)}…` : 'Warranty claim'" description="A claim can be decided once; the decision and rule trace are immutable.">
      <div v-if="claimError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ claimError }}</div>
      <div v-if="claimLoading" class="py-4"><UiSkeleton height="80px" /></div>
      <div v-else-if="claimTarget" class="space-y-3">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
          <div><dt class="text-muted">Status</dt><dd><UiStatusPill :tone="statusTone(claimTarget.status)">{{ statusLabel(claimTarget.status) }}</UiStatusPill></dd></div>
          <div><dt class="text-muted">Approved amount</dt><dd class="ac-mono">{{ claimTarget.amountApproved ? formatMoney(claimTarget.amountApproved, claimTarget.currency) : '—' }}</dd></div>
        </dl>
        <div v-if="claimTarget.decisions?.length" class="rounded-[var(--ac-radius-sm)] border border-line bg-sunken p-3 text-[12.5px]">
          <p class="font-medium text-ink">Recorded decision</p>
          <pre class="ac-mono mt-1 max-h-40 overflow-auto text-[12.5px] text-ink-2">{{ JSON.stringify(claimTarget.decisions, null, 2) }}</pre>
        </div>
        <div v-if="claimTarget.status === 'PENDING' && auth.hasPermission('warranty:decide')" class="space-y-3 border-t border-line pt-3">
          <UiField label="Outcome" required>
            <UiSelect v-model="decision.outcome" :options="claimStatusOptions.filter((option) => option.value !== 'PENDING')" />
          </UiField>
          <UiField label="Approved amount" optional><UiInput v-model="decision.amountApproved" placeholder="0.00" /></UiField>
          <UiField label="Reason codes" optional hint="Comma-separated; required for a rejection"><UiInput v-model="decision.reasonCodes" /></UiField>
          <UiField label="Notes" optional><UiTextarea v-model="decision.notes" :rows="2" /></UiField>
        </div>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="claimOpen = false">Close</UiButton>
        <UiButton v-if="claimTarget?.status === 'PENDING' && auth.hasPermission('warranty:decide')" :loading="deciding" @click="submitDecision">Record decision</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
