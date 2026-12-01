<script setup lang="ts">
import { CASE_TRANSITIONS, type CaseStatus } from '@aftercare/shared'
import { Ellipsis, Paperclip } from '@lucide/vue'
import { onClickOutside } from '@vueuse/core'
import type { CaseRow, ProductRow, UserRow, WarrantyClaimRow, WorkOrderRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const caseId = computed(() => String(route.params.id ?? ''))
const detail = useDetail<CaseRow>(() => (caseId.value ? `/cases/${caseId.value}?include=comments,attachments,history,workOrders,sla` : null))

const activeTab = ref('overview')
const customer = ref<UserRow | null>(null)
const product = ref<ProductRow | null>(null)
const staff = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({ page: 1, pageSize: 100, status: 'ACTIVE', sort: 'firstName', order: 'asc' }),
})
const claims = usePagedList<WarrantyClaimRow>({
  path: () => `/warranty/claims`,
  query: () => ({ caseId: caseId.value, page: 1, pageSize: 25 }),
})

const caseRow = computed(() => detail.data.value)

useHead({ title: computed(() => caseRow.value?.caseNumber ?? 'Case') })

const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const staffMap = computed(() => {
  const map = new Map<string, UserRow>()
  for (const user of staff.rows.value) map.set(user.id, user)
  return map
})

const workOrders = computed<WorkOrderRow[]>(() => {
  const raw = caseRow.value?.workOrders as unknown
  if (!raw) return []
  if (Array.isArray(raw) && Array.isArray(raw[0])) return raw[0] as WorkOrderRow[]
  return Array.isArray(raw) ? (raw as WorkOrderRow[]) : []
})

const history = computed(() =>
  [...(caseRow.value?.history ?? [])].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  ),
)

const comments = computed(() =>
  [...(caseRow.value?.comments ?? [])].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  ),
)

const attachments = computed(() => caseRow.value?.attachments ?? [])

/** Legal transitions for this role and permission set. The API still re-checks. */
const transitions = computed(() => {
  const current = caseRow.value?.status as CaseStatus | undefined
  if (!current || !auth.user) return []
  const edges = CASE_TRANSITIONS[current] ?? {}
  return Object.entries(edges)
    .filter(([to, roles]) => {
      if (!roles?.some((role) => auth.user?.roles.includes(role))) return false
      if (to === 'CLOSED') return auth.hasPermission('case:close')
      if (to === 'ESCALATED') return auth.hasPermission('case:escalate')
      return true
    })
    .map(([to]) => to)
})

/** Destructive endings stay behind an overflow menu; the record gets one clear next step. */
const DESTRUCTIVE_TRANSITIONS = new Set(['REJECTED', 'CANCELLED'])
const forwardTransitions = computed(() => transitions.value.filter((to) => !DESTRUCTIVE_TRANSITIONS.has(to)))
const destructiveTransitions = computed(() => transitions.value.filter((to) => DESTRUCTIVE_TRANSITIONS.has(to)))
const primaryTransition = computed(() => forwardTransitions.value[0])
const secondaryTransitions = computed(() => forwardTransitions.value.slice(1))
const overflowOpen = ref(false)
const overflowMenu = ref<HTMLElement | null>(null)
onClickOutside(overflowMenu, () => {
  overflowOpen.value = false
})

function chooseTransition(to: string): void {
  overflowOpen.value = false
  openTransition(to)
}

const staffOptions = computed(() =>
  staff.rows.value.map((user) => ({
    value: user.id,
    label: `${user.firstName} ${user.lastName}`.trim() || user.email,
  })),
)

watch(
  () => caseRow.value?.customerUserId,
  async (id) => {
    if (!id) return
    if (caseRow.value?.customer) {
      customer.value = caseRow.value.customer
      return
    }
    try {
      customer.value = await api.get<UserRow>(`/users/${id}`)
    } catch {
      customer.value = null
    }
  },
  { immediate: true },
)

watch(
  () => caseRow.value?.productId,
  async (id) => {
    if (!id) {
      product.value = null
      return
    }
    if (caseRow.value?.product) {
      product.value = caseRow.value.product
      return
    }
    try {
      product.value = await api.get<ProductRow>(`/products/${id}`)
    } catch {
      product.value = null
    }
  },
  { immediate: true },
)

// ---- transition ------------------------------------------------------------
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
  if (!caseRow.value || !transitionTo.value) return
  transitioning.value = true
  transitionError.value = ''
  try {
    await api.post<CaseRow>(
      `/cases/${caseRow.value.id}/transition`,
      { to: transitionTo.value, reason: transitionReason.value || undefined },
      { headers: { 'If-Match': String(caseRow.value.version) } },
    )
    toasts.push({ tone: 'success', title: `Case moved to ${statusLabel(transitionTo.value)}` })
    transitionOpen.value = false
    await detail.load()
  } catch (caught) {
    transitionError.value =
      caught instanceof ApiClientError ? caught.message : 'The transition could not be applied.'
  } finally {
    transitioning.value = false
  }
}

// ---- assign ----------------------------------------------------------------
const assignOpen = ref(false)
const assigneeId = ref('')
const assigning = ref(false)
const assignError = ref('')

function openAssign(): void {
  assigneeId.value = caseRow.value?.assignedTo ?? ''
  assignError.value = ''
  assignOpen.value = true
}

async function submitAssign(): Promise<void> {
  if (!caseRow.value || !assigneeId.value) return
  assigning.value = true
  assignError.value = ''
  try {
    await api.post<CaseRow>(
      `/cases/${caseRow.value.id}/assign`,
      { assigneeUserId: assigneeId.value },
      { headers: { 'If-Match': String(caseRow.value.version) } },
    )
    toasts.push({ tone: 'success', title: 'Case assigned' })
    assignOpen.value = false
    await detail.load()
  } catch (caught) {
    assignError.value = caught instanceof ApiClientError ? caught.message : 'Assignment failed.'
  } finally {
    assigning.value = false
  }
}

// ---- comments --------------------------------------------------------------
const commentBody = ref('')
const commentVisibility = ref('INTERNAL')
const postingComment = ref(false)
const commentError = ref('')

async function submitComment(): Promise<void> {
  if (!caseRow.value) return
  commentError.value = ''
  if (!commentBody.value.trim()) {
    commentError.value = 'Write a comment first.'
    return
  }
  postingComment.value = true
  try {
    await api.post(`/cases/${caseRow.value.id}/comments`, {
      body: commentBody.value.trim(),
      visibility: commentVisibility.value,
    })
    commentBody.value = ''
    toasts.push({ tone: 'success', title: 'Comment added' })
    await detail.load()
  } catch (caught) {
    commentError.value = caught instanceof ApiClientError ? caught.message : 'The comment was not saved.'
  } finally {
    postingComment.value = false
  }
}

function reloadAll(): void {
  void detail.load()
  void claims.load()
}
</script>

<template>
  <div>
    <UiErrorState
      v-if="detail.error.value"
      title="Could not load this case"
      :request-id="detail.error.value.requestId"
      @retry="reloadAll"
    />

    <div v-else-if="detail.notFound.value" class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
      <UiEmptyState title="Case not found" description="It may belong to another organisation, or the link is wrong.">
        <template #action><UiButton to="/app/inbox" variant="secondary">Back to inbox</UiButton></template>
      </UiEmptyState>
    </div>

    <div v-else-if="detail.loading.value && !caseRow" class="space-y-3">
      <UiSkeleton width="220px" height="12px" />
      <UiSkeleton width="60%" height="30px" />
      <UiSkeleton width="100%" height="64px" />
      <UiSkeleton width="100%" height="240px" />
    </div>

    <template v-else-if="caseRow">
      <UiPageHeader
        :title="caseRow.subject"
        :eyebrow="caseRow.caseNumber"
        back-to="/app/inbox"
        back-label="Inbox"
      >
        <template #meta>
          <UiStatusPill :tone="statusTone(caseRow.status)">{{ statusLabel(caseRow.status) }}</UiStatusPill>
          <UiStatusPill :tone="priorityTone(caseRow.priority)">{{ statusLabel(caseRow.priority) }}</UiStatusPill>
          <UiStatusPill v-if="caseRow.sla" :tone="statusTone(caseRow.sla.status)" :dot="false">
            SLA {{ statusLabel(caseRow.sla.status) }}
          </UiStatusPill>
          <span v-if="caseRow.sla?.resolutionDueAt" class="text-[12.5px] text-muted">
            due {{ formatDateTime(caseRow.sla.resolutionDueAt, timezone) }}
          </span>
        </template>
        <template #actions>
          <UiButton
            v-if="auth.hasPermission('case:assign')"
            :variant="primaryTransition ? 'secondary' : 'primary'"
            size="sm"
            @click="openAssign"
          >
            Assign
          </UiButton>
          <UiButton
            v-if="primaryTransition"
            size="sm"
            @click="openTransition(primaryTransition)"
          >
            {{ statusLabel(primaryTransition) }}
          </UiButton>
          <UiButton
            v-for="to in secondaryTransitions"
            :key="to"
            variant="secondary"
            size="sm"
            @click="openTransition(to)"
          >
            {{ statusLabel(to) }}
          </UiButton>

          <div v-if="destructiveTransitions.length" ref="overflowMenu" class="relative">
            <button
              type="button"
              class="grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              aria-label="More case actions"
              :aria-expanded="overflowOpen"
              aria-haspopup="menu"
              @click="overflowOpen = !overflowOpen"
            >
              <Ellipsis class="size-4" :stroke-width="1.8" aria-hidden="true" />
            </button>
            <Transition name="page">
              <div
                v-if="overflowOpen"
                class="absolute right-0 top-[calc(100%+6px)] z-20 w-44 overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-raised py-1 shadow-lg"
                role="menu"
              >
                <button
                  v-for="to in destructiveTransitions"
                  :key="to"
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center px-3 py-2 text-left text-[14.5px] text-danger-fg transition-colors hover:bg-danger-bg"
                  @click="chooseTransition(to)"
                >
                  {{ statusLabel(to) }}
                </button>
              </div>
            </Transition>
          </div>
        </template>
      </UiPageHeader>

      <!-- The spine is the record's headline, not a footnote under the title. -->
      <div class="mb-5 rounded-[var(--ac-radius-md)] border border-line-default bg-surface px-5 pb-1 pt-5">
        <UiCaseSpine :status="caseRow.status" :history="history" />
      </div>

      <dl class="mb-5 grid gap-x-6 gap-y-2 border-y border-line py-3 text-[12.5px] sm:grid-cols-2 lg:grid-cols-4">
        <div><dt class="text-muted">Customer</dt><dd class="text-ink">{{ customer ? fullName(customer) : caseRow.customerUserId.slice(0, 8) + '…' }}</dd></div>
        <div><dt class="text-muted">Product</dt><dd class="text-ink">{{ product ? `${product.model?.name ?? product.sku} · ${product.serialNumber}` : (caseRow.productId ? caseRow.productId.slice(0, 8) + '…' : '—') }}</dd></div>
        <div><dt class="text-muted">Assignee</dt><dd class="text-ink">{{ caseRow.assignedTo ? fullName(staffMap.get(caseRow.assignedTo)) : 'Unassigned' }}</dd></div>
        <div><dt class="text-muted">Opened</dt><dd class="text-ink">{{ formatDateTime(caseRow.createdAt, timezone) }}</dd></div>
      </dl>

      <UiTabs
        v-model="activeTab"
        :tabs="[
          { key: 'overview', label: 'Overview' },
          { key: 'comments', label: 'Comments', count: comments.length },
          { key: 'work-orders', label: 'Work orders', count: workOrders.length },
          { key: 'warranty', label: 'Warranty' },
          { key: 'sla', label: 'SLA' },
        ]"
      />

      <div class="pt-4">
        <section v-if="activeTab === 'overview'" class="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <UiCard title="Description">
            <p class="whitespace-pre-line text-[14.5px] leading-6 text-ink-2">
              {{ caseRow.description || 'No description was recorded.' }}
            </p>

            <div v-if="attachments.length" class="mt-4 space-y-1.5 border-t border-line pt-3">
              <p class="text-[12px] font-medium text-muted">Attachments</p>
              <a
                v-for="file in attachments"
                :key="file.id"
                :href="`/api/v1/files/${file.fileId}/download-url`"
                target="_blank"
                rel="noopener"
                class="flex items-center gap-2 text-[12.5px] text-link hover:underline"
              >
                <Paperclip class="size-3.5" aria-hidden="true" />
                {{ file.file?.originalName ?? file.fileId }}
              </a>
            </div>
          </UiCard>

          <UiCard title="History" description="Status changes from the append-only history table.">
            <ol v-if="history.length" class="space-y-3">
              <li v-for="event in history" :key="event.id" class="flex gap-3">
                <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <div>
                  <p class="text-[12.5px] text-ink">
                    {{ event.fromStatus ? `${statusLabel(event.fromStatus)} → ` : '' }}{{ statusLabel(event.toStatus) }}
                  </p>
                  <p class="text-[12.5px] text-muted">
                    {{ formatDateTime(event.createdAt, timezone) }}
                    <template v-if="event.reason"> · {{ event.reason }}</template>
                  </p>
                </div>
              </li>
            </ol>
            <p v-else class="ac-empty-line">
              <span class="font-medium text-ink-2">No status changes recorded</span>
              <span>Every transition writes a row here.</span>
            </p>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'comments'" class="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <UiCard title="Conversation" :description="`${comments.length} comments visible with your role.`">
            <ol v-if="comments.length" class="space-y-4">
              <li v-for="comment in comments" :key="comment.id" class="border-b border-line pb-3 last:border-0 last:pb-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-[12.5px] font-medium text-ink">
                    {{ comment.author ? fullName(comment.author) : (staffMap.get(comment.authorUserId) ? fullName(staffMap.get(comment.authorUserId)) : 'Team member') }}
                  </span>
                  <UiBadge :tone="comment.visibility === 'INTERNAL' ? 'warning' : 'info'">
                    {{ statusLabel(comment.visibility) }}
                  </UiBadge>
                  <span class="text-[12.5px] text-muted">{{ formatDateTime(comment.createdAt, timezone) }}</span>
                </div>
                <p class="mt-1 whitespace-pre-line text-[14.5px] leading-6 text-ink-2">{{ comment.body }}</p>
              </li>
            </ol>
            <UiEmptyState v-else title="No comments" description="Internal and customer-visible comments appear here." compact />
          </UiCard>

          <UiCard v-if="auth.hasPermission('case:write')" title="Add comment">
            <form class="space-y-3" @submit.prevent="submitComment">
              <div v-if="commentError" class="text-[12.5px] text-danger-fg" role="alert">{{ commentError }}</div>
              <UiField label="Visibility">
                <UiSelect v-model="commentVisibility" :options="[{ value: 'INTERNAL', label: 'Internal only' }, { value: 'CUSTOMER', label: 'Visible to customer' }]" />
              </UiField>
              <UiField label="Comment">
                <UiTextarea v-model="commentBody" :rows="4" placeholder="What should the record show?" />
              </UiField>
              <UiButton type="submit" :loading="postingComment">Add comment</UiButton>
            </form>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'work-orders'">
          <UiCard title="Work orders" description="Mounted from the case relation.">
            <div v-if="workOrders.length" class="divide-y divide-line">
              <NuxtLink
                v-for="order in workOrders"
                :key="order.id"
                :to="`/app/work-orders/${order.id}`"
                class="flex flex-wrap items-center justify-between gap-2 py-3 transition-colors hover:bg-hover"
              >
                <div>
                  <p class="text-[14.5px] font-medium text-ink">{{ order.title }}</p>
                  <p class="ac-mono text-[12.5px] text-muted">{{ order.woNumber }} · {{ statusLabel(order.type) }}</p>
                </div>
                <UiStatusPill :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</UiStatusPill>
              </NuxtLink>
            </div>
            <UiEmptyState v-else title="No work orders" description="Create one from the work-order board when the job is approved." compact>
              <template #action><UiButton to="/app/work-orders" variant="secondary" size="sm">Work-order board</UiButton></template>
            </UiEmptyState>
          </UiCard>
        </section>

        <section v-else-if="activeTab === 'warranty'" class="space-y-4">
          <UiApiGap v-if="claims.unavailable.value" feature="Warranty claims" endpoint="/warranty/claims?caseId=" />
          <UiErrorState v-else-if="claims.error.value" title="Could not load claims" :request-id="claims.error.value.requestId" @retry="claims.load" />
          <template v-else>
            <UiCard v-for="claim in claims.rows.value" :key="claim.id" title="Warranty claim">
              <dl class="grid gap-3 text-[14.5px] sm:grid-cols-3">
                <div><dt class="text-muted">Status</dt><dd><UiStatusPill :tone="statusTone(claim.status)">{{ statusLabel(claim.status) }}</UiStatusPill></dd></div>
                <div><dt class="text-muted">Claimed</dt><dd>{{ formatDateTime(claim.claimedAt, timezone) }}</dd></div>
                <div><dt class="text-muted">Approved</dt><dd>{{ claim.amountApproved ? formatMoney(claim.amountApproved, claim.currency) : '—' }}</dd></div>
              </dl>
              <div v-if="claim.latestDecision" class="mt-4 rounded-[var(--ac-radius-sm)] border border-line bg-sunken p-3">
                <p class="text-[12.5px] font-medium text-ink">
                  Decision: {{ claim.latestDecision.eligible ? 'Eligible' : 'Not eligible' }}
                </p>
                <pre class="ac-mono mt-2 max-h-48 overflow-auto text-[12.5px] leading-5 text-ink-2">{{ JSON.stringify(claim.latestDecision.reasons ?? claim.latestDecision.ruleTrace ?? {}, null, 2) }}</pre>
              </div>
            </UiCard>

            <UiEmptyState
              v-if="!claims.rows.value.length"
              title="No warranty claim for this case"
              description="The warranty officer records a claim, then the deterministic engine returns a decision with its rule trace."
              compact
            />
          </template>
        </section>

        <section v-else-if="activeTab === 'sla'" class="grid gap-4 lg:grid-cols-2">
          <UiCard title="SLA instance">
            <dl v-if="caseRow.sla" class="space-y-2 text-[14.5px]">
              <div class="flex justify-between gap-4"><dt class="text-muted">Status</dt><dd><UiStatusPill :tone="statusTone(caseRow.sla.status)">{{ statusLabel(caseRow.sla.status) }}</UiStatusPill></dd></div>
              <div class="flex justify-between gap-4"><dt class="text-muted">Response due</dt><dd>{{ formatDateTime(caseRow.sla.responseDueAt, timezone) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-muted">Resolution due</dt><dd>{{ formatDateTime(caseRow.sla.resolutionDueAt, timezone) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-muted">First response</dt><dd>{{ formatDateTime(caseRow.sla.firstResponseAt, timezone) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-muted">Breached at</dt><dd>{{ formatDateTime(caseRow.sla.breachedAt, timezone) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-muted">Paused minutes</dt><dd class="ac-mono">{{ caseRow.sla.pausedMinutes ?? 0 }}</dd></div>
            </dl>
            <UiEmptyState v-else title="No SLA policy applied" description="Priority and category determine whether an SLA instance is created." compact />
          </UiCard>
          <UiCard title="How the clock runs" description="Business calendar and organisation timezone, not wall clock.">
            <p class="text-[14.5px] leading-6 text-ink-2">
              Resolution targets pause while the case waits on the customer or parts. AFTERCARE owns
              the calculation; this screen only displays the stored instance.
            </p>
          </UiCard>
        </section>
      </div>
    </template>

    <UiDialog v-model:open="transitionOpen" :title="`Move case to ${statusLabel(transitionTo)}`" description="AFTERCARE re-checks the transition, your role and the record version."> 
      <div v-if="transitionError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ transitionError }}</div>
      <UiField label="Reason" optional hint="Stored on the status-history row.">
        <UiTextarea v-model="transitionReason" :rows="3" />
      </UiField>
      <template #footer>
        <UiButton variant="secondary" @click="transitionOpen = false">Cancel</UiButton>
        <UiButton :loading="transitioning" @click="submitTransition">Apply transition</UiButton>
      </template>
    </UiDialog>

    <UiDialog v-model:open="assignOpen" title="Assign case" description="Only active staff with case:read can be assigned.">
      <div v-if="assignError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ assignError }}</div>
      <UiField label="Assignee" required>
        <UiSelect v-model="assigneeId" :options="staffOptions" placeholder="Choose a team member" />
      </UiField>
      <template #footer>
        <UiButton variant="secondary" @click="assignOpen = false">Cancel</UiButton>
        <UiButton :loading="assigning" :disabled="!assigneeId" @click="submitAssign">Assign</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
