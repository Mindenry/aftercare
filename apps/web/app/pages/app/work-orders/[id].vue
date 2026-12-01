<script setup lang="ts">
import { WORK_ORDER_TRANSITIONS, type WorkOrderStatus } from '@aftercare/shared'
import { Check, MapPin } from '@lucide/vue'
import type { RepairResultRow, WorkOrderRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const orderId = computed(() => String(route.params.id ?? ''))
const detail = useDetail<WorkOrderRow>(() =>
  orderId.value
    ? `/work-orders/${orderId.value}?include=tasks,parts,diagnoses,result,appointments,report,history`
    : null,
)

const order = computed(() => detail.data.value)
useHead({ title: computed(() => order.value?.woNumber ?? 'Work order') })
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const activeTab = ref('checklist')

const tasks = computed(() =>
  [...(order.value?.tasks ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
)
const doneCount = computed(() => tasks.value.filter((task) => task.isDone).length)

const transitions = computed(() => {
  const current = order.value?.status as WorkOrderStatus | undefined
  if (!current || !auth.user) return []
  const edges = WORK_ORDER_TRANSITIONS[current] ?? {}
  return Object.entries(edges)
    .filter(([, roles]) => roles?.some((role) => auth.user?.roles.includes(role)))
    .map(([to]) => to)
})

const canWork = computed(
  () => auth.hasPermission('work_order:execute') && !['COMPLETED', 'CANCELLED'].includes(order.value?.status ?? ''),
)

// ---- transitions -----------------------------------------------------------
const transitionOpen = ref(false)
const transitionTo = ref('')
const transitionReason = ref('')
const transitioning = ref(false)
const transitionError = ref('')

function openTransition(to: string): void {
  transitionTo.value = to
  transitionReason.value = ''
  transitionError.value = ''
  transitionOpen.value = true
}

async function submitTransition(): Promise<void> {
  if (!order.value) return
  transitioning.value = true
  transitionError.value = ''
  try {
    await api.post<WorkOrderRow>(
      `/work-orders/${order.value.id}/transition`,
      { to: transitionTo.value, reason: transitionReason.value || undefined },
      { headers: { 'If-Match': String(order.value.version) } },
    )
    toasts.push({ tone: 'success', title: `Work order ${statusLabel(transitionTo.value)}` })
    transitionOpen.value = false
    await detail.load()
  } catch (caught) {
    transitionError.value = caught instanceof ApiClientError ? caught.message : 'The transition failed.'
  } finally {
    transitioning.value = false
  }
}

async function toggleTask(taskId: string, isDone: boolean): Promise<void> {
  if (!order.value) return
  try {
    await api.post(`/work-orders/${order.value.id}/tasks/${taskId}/complete`, { isDone })
    await detail.load()
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Checklist update failed',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  }
}

// ---- diagnosis -------------------------------------------------------------
const diagnosis = reactive({ symptoms: '', findings: '', diagnosis: '', recommendedAction: '' })
const savingDiagnosis = ref(false)
const diagnosisError = ref('')

async function submitDiagnosis(): Promise<void> {
  if (!order.value) return
  diagnosisError.value = ''
  if (!diagnosis.symptoms.trim() || !diagnosis.findings.trim() || !diagnosis.diagnosis.trim()) {
    diagnosisError.value = 'Symptoms, findings and diagnosis are required.'
    return
  }
  savingDiagnosis.value = true
  try {
    await api.post(`/work-orders/${order.value.id}/diagnoses`, {
      symptoms: diagnosis.symptoms.trim(),
      findings: diagnosis.findings.trim(),
      diagnosis: diagnosis.diagnosis.trim(),
      recommendedAction: diagnosis.recommendedAction.trim() || undefined,
    })
    diagnosis.symptoms = ''
    diagnosis.findings = ''
    diagnosis.diagnosis = ''
    diagnosis.recommendedAction = ''
    toasts.push({ tone: 'success', title: 'Diagnosis recorded' })
    await detail.load()
  } catch (caught) {
    diagnosisError.value = caught instanceof ApiClientError ? caught.message : 'The diagnosis was not saved.'
  } finally {
    savingDiagnosis.value = false
  }
}

const partsTotal = computed(() =>
  (order.value?.parts ?? []).reduce((sum, part) => {
    const cost = Number(part.unitCost ?? 0)
    return sum + (Number.isFinite(cost) ? cost * part.quantity : 0)
  }, 0),
)

const repairResult = computed<RepairResultRow | null>(() => {
  if (order.value?.result) return order.value.result
  return order.value?.results?.[0] ?? null
})

const technician = ref<{ id: string; userId?: string; user?: { firstName: string; lastName: string } | null } | null>(null)
const technicianUser = ref<UserRow | null>(null)
const relatedCase = ref<{ id: string; caseNumber: string; subject: string } | null>(null)

watch(
  () => order.value?.technicianId,
  async (id) => {
    if (!id) {
      technician.value = null
      technicianUser.value = null
      return
    }
    if (order.value?.technician) {
      technician.value = order.value.technician
      technicianUser.value = (order.value.technician.user as UserRow | undefined) ?? null
      return
    }
    try {
      const row = await api.get<{ id: string; userId?: string; user?: UserRow | null }>(`/technicians/${id}`)
      technician.value = row
      if (row.user) technicianUser.value = row.user
      else if (row.userId) technicianUser.value = await api.get<UserRow>(`/users/${row.userId}`)
    } catch {
      technician.value = null
      technicianUser.value = null
    }
  },
  { immediate: true },
)

watch(
  () => order.value?.caseId,
  async (id) => {
    if (!id) {
      relatedCase.value = null
      return
    }
    if (order.value?.case) {
      relatedCase.value = order.value.case
      return
    }
    try {
      relatedCase.value = await api.get(`/cases/${id}`)
    } catch {
      relatedCase.value = null
    }
  },
  { immediate: true },
)

function openMap(): void {
  if (!order.value?.serviceAddress) return
  const query = [order.value.serviceAddress, order.value.serviceCity, order.value.servicePostalCode]
    .filter(Boolean)
    .join(', ')
  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, '_blank', 'noopener')
}
</script>

<template>
  <div>
    <UiErrorState v-if="detail.error.value" title="Could not load this work order" :request-id="detail.error.value.requestId" @retry="detail.load" />
    <div v-else-if="detail.notFound.value" class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
      <UiEmptyState title="Work order not found" description="It may belong to another organisation, or the link is wrong.">
        <template #action><UiButton to="/app/work-orders" variant="secondary">Back to work orders</UiButton></template>
      </UiEmptyState>
    </div>

    <div v-else-if="detail.loading.value && !order" class="space-y-3">
      <UiSkeleton width="220px" height="12px" />
      <UiSkeleton width="55%" height="30px" />
      <UiSkeleton width="100%" height="64px" />
      <UiSkeleton width="100%" height="260px" />
    </div>

    <template v-else-if="order">
      <UiPageHeader :title="order.title" :eyebrow="order.woNumber" back-to="/app/work-orders" back-label="Work orders">
        <template #meta>
          <UiStatusPill :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</UiStatusPill>
          <UiStatusPill :tone="priorityTone(order.priority)">{{ statusLabel(order.priority) }}</UiStatusPill>
          <span class="text-[12.5px] text-muted">{{ statusLabel(order.type) }}</span>
        </template>
        <template #actions>
          <UiButton
            v-for="to in transitions"
            :key="to"
            size="sm"
            :variant="to === 'CANCELLED' ? 'secondary' : 'primary'"
            @click="openTransition(to)"
          >
            {{ statusLabel(to) }}
          </UiButton>
        </template>
      </UiPageHeader>

      <dl class="mb-5 grid gap-x-6 gap-y-2 border-y border-line py-3 text-[12.5px] sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt class="text-muted">Schedule</dt>
          <dd class="text-ink">{{ order.scheduledStart ? `${formatDateTime(order.scheduledStart, timezone)} – ${formatTime(order.scheduledEnd, timezone)}` : 'Not scheduled' }}</dd>
        </div>
        <div><dt class="text-muted">Technician</dt><dd class="text-ink">{{ technicianUser ? fullName(technicianUser) : order.technicianId ? `${order.technicianId.slice(0, 8)}…` : 'Unassigned' }}</dd></div>
        <div><dt class="text-muted">Case</dt><dd class="text-ink"><NuxtLink v-if="order.caseId" :to="`/app/cases/${order.caseId}`" class="text-link hover:underline">{{ relatedCase?.caseNumber ?? order.caseId.slice(0, 8) + '…' }}</NuxtLink><span v-else>Standalone</span></dd></div>
        <div><dt class="text-muted">Estimate</dt><dd class="text-ink">{{ order.estimatedMinutes ? `${order.estimatedMinutes} min` : '—' }}</dd></div>
      </dl>

      <div class="mb-5 rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-2">
            <MapPin class="mt-0.5 size-4 text-muted" aria-hidden="true" />
            <p class="text-[13.5px] leading-5 text-ink">{{ order.serviceAddress || 'No service address recorded' }}<span v-if="order.serviceCity">, {{ order.serviceCity }}</span></p>
          </div>
          <div class="flex gap-2">
            <UiButton variant="secondary" size="sm" :disabled="!order.serviceAddress" @click="openMap">Navigate</UiButton>
          </div>
        </div>
        <p v-if="order.description" class="mt-3 whitespace-pre-line border-t border-line pt-3 text-[13.5px] leading-6 text-ink-2">{{ order.description }}</p>
      </div>

      <UiTabs
        v-model="activeTab"
        :tabs="[
          { key: 'checklist', label: 'Checklist', count: tasks.length },
          { key: 'diagnosis', label: 'Diagnosis', count: order.diagnoses?.length ?? 0 },
          { key: 'parts', label: 'Parts', count: order.parts?.length ?? 0 },
          { key: 'result', label: 'Result' },
          { key: 'history', label: 'History' },
        ]"
      />

      <div class="pt-4">
        <section v-if="activeTab === 'checklist'" class="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <UiCard title="Checklist" :description="`${doneCount} of ${tasks.length} complete`">
            <ol v-if="tasks.length" class="divide-y divide-line">
              <li v-for="task in tasks" :key="task.id" class="flex items-start gap-3 py-3">
                <input
                  :id="`task-${task.id}`"
                  type="checkbox"
                  :checked="task.isDone"
                  :disabled="!canWork"
                  class="mt-0.5 size-4 rounded border-line-control accent-[var(--ac-accent)]"
                  @change="toggleTask(task.id, ($event.target as HTMLInputElement).checked)"
                />
                <label :for="`task-${task.id}`" class="flex-1 cursor-pointer">
                  <span class="block text-[13.5px] text-ink" :class="task.isDone ? 'line-through text-muted' : ''">{{ task.title }}</span>
                  <span v-if="task.description" class="block text-[12.5px] text-muted">{{ task.description }}</span>
                  <span v-if="task.doneAt" class="block text-[12.5px] text-muted">{{ formatDateTime(task.doneAt, timezone) }}</span>
                </label>
                <Check v-if="task.isDone" class="size-4 text-success-fg" aria-hidden="true" />
              </li>
            </ol>
            <UiEmptyState v-else title="No checklist items" description="Tasks added to this work order appear here." compact />
          </UiCard>

          <UiCard title="Job notes" description="Internal working notes stay on the ops console.">
            <ul class="space-y-2 text-[13.5px] text-ink-2">
              <li class="flex justify-between gap-3"><span class="text-muted">Status</span><span>{{ statusLabel(order.status) }}</span></li>
              <li class="flex justify-between gap-3"><span class="text-muted">Version</span><span class="ac-mono">{{ order.version }}</span></li>
              <li class="flex justify-between gap-3"><span class="text-muted">Customer confirmed</span><span>{{ order.customerConfirmedAt ? formatDateTime(order.customerConfirmedAt, timezone) : 'Not yet' }}</span></li>
              <li class="flex justify-between gap-3"><span class="text-muted">Completed</span><span>{{ order.completedAt ? formatDateTime(order.completedAt, timezone) : '—' }}</span></li>
            </ul>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'diagnosis'" class="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <UiCard title="Recorded diagnoses">
            <ol v-if="order.diagnoses?.length" class="space-y-4">
              <li v-for="item in order.diagnoses" :key="item.id" class="border-b border-line pb-3 last:border-0 last:pb-0">
                <p class="text-[13.5px] font-medium text-ink">{{ item.diagnosis }}</p>
                <p class="mt-1 text-[12.5px] leading-5 text-ink-2"><span class="text-muted">Symptoms:</span> {{ item.symptoms }}</p>
                <p class="text-[12.5px] leading-5 text-ink-2"><span class="text-muted">Findings:</span> {{ item.findings }}</p>
                <p v-if="item.recommendedAction" class="text-[12.5px] leading-5 text-ink-2"><span class="text-muted">Action:</span> {{ item.recommendedAction }}</p>
              </li>
            </ol>
            <UiEmptyState v-else title="No diagnosis recorded" description="The technician records symptoms, findings and the recommended action." compact />
          </UiCard>

          <UiCard v-if="canWork && auth.hasPermission('work_order:execute')" title="Add diagnosis">
            <form class="space-y-3" @submit.prevent="submitDiagnosis">
              <div v-if="diagnosisError" class="text-[12.5px] text-danger-fg" role="alert">{{ diagnosisError }}</div>
              <UiField label="Symptoms" required><UiTextarea v-model="diagnosis.symptoms" :rows="2" /></UiField>
              <UiField label="Findings" required><UiTextarea v-model="diagnosis.findings" :rows="2" /></UiField>
              <UiField label="Diagnosis" required><UiTextarea v-model="diagnosis.diagnosis" :rows="2" /></UiField>
              <UiField label="Recommended action" optional><UiInput v-model="diagnosis.recommendedAction" /></UiField>
              <UiButton type="submit" :loading="savingDiagnosis">Save diagnosis</UiButton>
            </form>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'parts'">
          <UiCard title="Parts" :description="`${order.parts?.length ?? 0} lines`">
            <UiTable
              v-if="order.parts?.length"
              :columns="[
                { key: 'part', label: 'Part' },
                { key: 'quantity', label: 'Qty', align: 'right', width: '80px' },
                { key: 'status', label: 'Status', width: '140px' },
                { key: 'unitCost', label: 'Unit cost', align: 'right', width: '120px' },
              ]"
              :rows="order.parts"
              :row-key="(row) => row.id"
              caption="Parts on this work order"
            >
              <template #cell-part="{ row }">
                <span class="text-ink">{{ row.part?.name ?? row.partId.slice(0, 8) + '…' }}</span>
                <span class="ac-mono block text-[12.5px] text-muted">{{ row.part?.sku }}</span>
              </template>
              <template #cell-status="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
              <template #cell-unitCost="{ value }">{{ formatMoney(value as string) }}</template>
            </UiTable>
            <UiEmptyState v-else title="No parts reserved" description="Parts are reserved from the inventory module; this phase shows what the work order holds." compact />

            <p v-if="order.parts?.length" class="mt-3 border-t border-line pt-3 text-right text-[12.5px] text-muted">
              Parts value <span class="ac-mono text-ink">{{ formatMoney(partsTotal) }}</span>
            </p>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'result'" class="grid gap-4 lg:grid-cols-2">
          <UiCard title="Repair result">
            <dl v-if="repairResult" class="space-y-2 text-[13.5px]">
              <div><dt class="text-muted">Work performed</dt><dd class="mt-0.5 text-ink">{{ repairResult.workPerformed }}</dd></div>
              <div><dt class="text-muted">Root cause</dt><dd class="mt-0.5 text-ink">{{ repairResult.rootCause || '—' }}</dd></div>
              <div><dt class="text-muted">Resolution</dt><dd class="mt-0.5 text-ink">{{ repairResult.resolution || '—' }}</dd></div>
              <div class="flex justify-between"><dt class="text-muted">Labour</dt><dd>{{ repairResult.laborMinutes ?? '—' }} min</dd></div>
              <div class="flex justify-between"><dt class="text-muted">Parts cost</dt><dd>{{ formatMoney(repairResult.partsCost) }}</dd></div>
            </dl>
            <UiEmptyState v-else title="No repair result yet" description="The technician records the repair result before inspection." compact />
          </UiCard>

          <UiCard title="Report">
            <div v-if="order.report" class="space-y-2 text-[13.5px]">
              <p class="font-medium text-ink">{{ order.report.reportNumber ?? 'Service report' }}</p>
              <p class="text-ink-2">{{ order.report.summary }}</p>
              <UiStatusPill :tone="order.report.publishedAt ? 'success' : 'warning'" :dot="false">
                {{ order.report.publishedAt ? 'Published' : 'Draft' }}
              </UiStatusPill>
            </div>
            <UiEmptyState v-else title="No report" description="A report is drafted after the repair result, then published after inspection." compact />
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'history'">
          <UiCard title="Status history">
            <ol v-if="order.history?.length" class="space-y-3">
              <li v-for="event in order.history" :key="event.id" class="flex gap-3">
                <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <div>
                  <p class="text-[12.5px] text-ink">{{ event.fromStatus ? `${statusLabel(event.fromStatus)} → ` : '' }}{{ statusLabel(event.toStatus) }}</p>
                  <p class="text-[12.5px] text-muted">{{ formatDateTime(event.createdAt, timezone) }}<template v-if="event.reason"> · {{ event.reason }}</template></p>
                </div>
              </li>
            </ol>
            <UiEmptyState v-else title="No history" description="Status changes appear here." compact />
          </UiCard>
        </section>
      </div>
    </template>

    <UiDialog v-model:open="transitionOpen" :title="`Move work order to ${statusLabel(transitionTo)}`" description="AFTERCARE re-checks the transition, your role and the record version.">
      <div v-if="transitionError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ transitionError }}</div>
      <UiField label="Reason" optional><UiTextarea v-model="transitionReason" :rows="3" /></UiField>
      <template #footer>
        <UiButton variant="secondary" @click="transitionOpen = false">Cancel</UiButton>
        <UiButton :loading="transitioning" @click="submitTransition">Apply transition</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
