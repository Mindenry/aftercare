<script setup lang="ts">
import { CalendarDays, MapPin, UserPlus } from '@lucide/vue'
import type { DispatchBoard, UserRow, WorkOrderRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Dispatch board' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const today = new Date().toISOString().slice(0, 10)
const date = ref(today)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const board = useDetail<DispatchBoard>(() => `/dispatch/board?date=${date.value}`)
const users = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({ page: 1, pageSize: 100, status: 'ACTIVE', sort: 'firstName', order: 'asc' }),
})

const userMap = computed(() => {
  const map = new Map<string, UserRow>()
  for (const user of users.rows.value) map.set(user.id, user)
  return map
})

function techName(technician: DispatchBoard['technicians'][number]['technician']): string {
  const user = userMap.value.get(technician.userId)
  return user ? `${user.firstName} ${user.lastName}`.trim() : technician.employeeCode
}

const boardData = computed(() => board.data.value)
const totalJobs = computed(
  () => boardData.value?.technicians.reduce((sum, lane) => sum + lane.workOrders.length, 0) ?? 0,
)

// ---- assignment ------------------------------------------------------------
const assignOpen = ref(false)
const assignTarget = ref<WorkOrderRow | null>(null)
const assignee = ref('')
const assigning = ref(false)
const assignError = ref('')

function openAssign(order: WorkOrderRow): void {
  assignTarget.value = order
  assignee.value = ''
  assignError.value = ''
  assignOpen.value = true
}

async function submitAssign(): Promise<void> {
  if (!assignTarget.value || !assignee.value) return
  assigning.value = true
  assignError.value = ''
  try {
    await api.post(
      `/work-orders/${assignTarget.value.id}/assignments`,
      { technicianId: assignee.value, method: 'MANUAL' },
      { headers: { 'If-Match': String(assignTarget.value.version) } },
    )
    toasts.push({ tone: 'success', title: 'Job assigned' })
    assignOpen.value = false
    await board.load()
  } catch (caught) {
    assignError.value = caught instanceof ApiClientError ? caught.message : 'The assignment failed.'
  } finally {
    assigning.value = false
  }
}

const technicianOptions = computed(() =>
  (boardData.value?.technicians ?? []).map((lane) => ({
    value: lane.technician.id,
    label: `${techName(lane.technician)} Â· ${lane.technician.employeeCode}`,
  })),
)
</script>

<template>
  <div>
    <UiPageHeader
      title="Dispatch board"
      eyebrow="Service"
      description="Today's technicians, their visits, and jobs still waiting for an owner."
    >
      <template #meta>
        <span class="ac-mono text-[12.5px] text-muted">{{ totalJobs }} scheduled Â· {{ boardData?.unassigned.length ?? 0 }} unassigned</span>
      </template>
      <template #actions>
        <UiField label="Board date">
          <UiInput v-model="date" type="date" />
        </UiField>
        <UiButton to="/app/work-orders" variant="secondary" size="md">Work orders</UiButton>
      </template>
    </UiPageHeader>

    <UiErrorState v-if="board.error.value" title="Could not load the dispatch board" :request-id="board.error.value.requestId" @retry="board.load" />

    <div v-else-if="board.loading.value && !boardData" class="grid gap-4 lg:grid-cols-3">
      <UiSkeleton v-for="i in 3" :key="i" height="220px" rounded="md" />
    </div>

    <template v-else-if="boardData">
      <div class="grid gap-4 xl:grid-cols-[1fr_360px]">
        <section class="space-y-4" aria-labelledby="lanes-heading">
          <h2 id="lanes-heading" class="sr-only">Technician lanes</h2>
          <div class="grid gap-4 lg:grid-cols-2">
            <UiCard
              v-for="lane in boardData.technicians"
              :key="lane.technician.id"
              :title="techName(lane.technician)"
              :description="`${lane.technician.employeeCode} Â· ${lane.workOrders.length} jobs Â· ${Math.round(lane.utilization)}% booked`"
            >
              <div class="space-y-3">
                <div v-if="lane.appointments.length" class="space-y-2">
                  <p class="ac-eyebrow">Visits</p>
                  <div
                    v-for="appointment in lane.appointments"
                    :key="appointment.id"
                    class="rounded-[var(--ac-radius-sm)] border border-line bg-sunken px-3 py-2"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <p class="ac-mono text-[12.5px] text-ink">{{ formatTime(appointment.startAt, timezone) }}â€“{{ formatTime(appointment.endAt, timezone) }}</p>
                      <UiStatusPill :tone="statusTone(appointment.status)">{{ statusLabel(appointment.status) }}</UiStatusPill>
                    </div>
                    <NuxtLink :to="`/app/work-orders/${appointment.workOrderId}`" class="mt-1 flex min-h-6 items-center text-[12.5px] text-ink hover:text-ink">
                      {{ lane.workOrders.find((order) => order.id === appointment.workOrderId)?.title ?? 'Service visit' }}
                    </NuxtLink>
                  </div>
                </div>

                <div v-if="lane.workOrders.length" class="space-y-1 border-t border-line pt-3">
                  <p class="ac-eyebrow">Jobs</p>
                  <NuxtLink
                    v-for="order in lane.workOrders"
                    :key="order.id"
                    :to="`/app/work-orders/${order.id}`"
                    class="flex items-center justify-between gap-2 py-1.5 text-[12.5px] hover:bg-hover"
                  >
                    <span class="min-w-0">
                      <span class="block text-ink">{{ order.title }}</span>
                      <span class="ac-mono text-[12.5px] text-muted">{{ order.woNumber }}</span>
                    </span>
                    <UiStatusPill :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</UiStatusPill>
                  </NuxtLink>
                </div>

                <UiEmptyState v-if="!lane.appointments.length && !lane.workOrders.length" title="No work today" description="Dispatch has not booked this technician." compact />
              </div>
            </UiCard>
          </div>
        </section>

        <UiCard title="Unassigned" :description="`${boardData.unassigned.length} jobs need a technician`">
          <div v-if="boardData.unassigned.length" class="space-y-2">
            <div v-for="order in boardData.unassigned" :key="order.id" class="rounded-[var(--ac-radius-sm)] border border-line px-3 py-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <NuxtLink :to="`/app/work-orders/${order.id}`" class="flex min-h-6 items-center truncate text-[12.5px] font-medium text-ink hover:text-ink">{{ order.title }}</NuxtLink>
                  <p class="ac-mono text-[12.5px] text-muted">{{ order.woNumber }} Â· {{ statusLabel(order.priority) }}</p>
                </div>
                <UiButton v-if="auth.hasPermission('work_order:assign')" size="sm" variant="secondary" @click="openAssign(order)">
                  <UserPlus class="size-3.5" aria-hidden="true" />
                  Assign
                </UiButton>
              </div>
              <p class="mt-1 flex items-center gap-1 text-[12.5px] text-muted">
                <MapPin class="size-3" aria-hidden="true" />
                {{ order.serviceAddress || 'No address' }}
              </p>
            </div>
          </div>
          <UiEmptyState v-else title="Nothing unassigned" description="Every work order for this date has a technician." compact />
        </UiCard>
      </div>
    </template>

    <UiDialog v-model:open="assignOpen" title="Assign job" :description="assignTarget ? `${assignTarget.woNumber} Â· ${assignTarget.title}` : ''">
      <div v-if="assignError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ assignError }}</div>
      <UiField label="Technician" required>
        <UiSelect v-model="assignee" :options="technicianOptions" placeholder="Choose a technician" />
      </UiField>
      <p class="mt-2 text-[12.5px] text-muted">The API checks overlap, availability and the work-order version.</p>
      <template #footer>
        <UiButton variant="secondary" @click="assignOpen = false">Cancel</UiButton>
        <UiButton :loading="assigning" :disabled="!assignee" @click="submitAssign">Assign job</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
