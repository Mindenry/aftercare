<script setup lang="ts">
import { Paperclip } from '@lucide/vue'
import type { CaseRow, WorkOrderRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()
const runtime = useRuntimeConfig()
const portalEnabled = () => Boolean(runtime.public.features.portalApi)

const caseId = computed(() => String(route.params.id ?? ''))
const detail = useDetail<CaseRow>(
  () => (caseId.value ? `/portal/cases/${caseId.value}?include=comments,attachments,workOrders` : null),
  { enabled: portalEnabled },
)
const caseRow = computed(() => detail.data.value)
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

useHead({ title: computed(() => caseRow.value?.caseNumber ?? 'Request') })

const comments = computed(() =>
  [...(caseRow.value?.comments ?? [])].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
)

const workOrders = computed<WorkOrderRow[]>(() => {
  const raw = caseRow.value?.workOrders as unknown
  if (!raw) return []
  if (Array.isArray(raw) && Array.isArray(raw[0])) return raw[0] as WorkOrderRow[]
  return Array.isArray(raw) ? (raw as WorkOrderRow[]) : []
})

const commentBody = ref('')
const posting = ref(false)
const commentError = ref('')
const endpointMissing = ref(false)

async function addComment(): Promise<void> {
  if (!caseRow.value) return
  commentError.value = ''
  if (!commentBody.value.trim()) {
    commentError.value = 'Write a message first.'
    return
  }
  posting.value = true
  try {
    await api.post(`/portal/cases/${caseRow.value.id}/comments`, { body: commentBody.value.trim() })
    commentBody.value = ''
    await detail.load()
  } catch (caught) {
    if (caught instanceof ApiClientError && caught.status === 404) {
      endpointMissing.value = true
      commentError.value = 'Messages are being connected. Please try again later.'
    } else {
      commentError.value = caught instanceof ApiClientError ? caught.message : 'The comment was not saved.'
    }
  } finally {
    posting.value = false
  }
}

// ---- confirmation and feedback --------------------------------------------
const confirmOpen = ref(false)
const confirmTarget = ref<WorkOrderRow | null>(null)
const confirming = ref(false)
const actionError = ref('')
const feedbackOpen = ref(false)
const feedbackTarget = ref<WorkOrderRow | null>(null)
const rating = ref(5)
const feedbackComment = ref('')
const sendingFeedback = ref(false)

function openConfirm(order: WorkOrderRow): void {
  confirmTarget.value = order
  actionError.value = ''
  confirmOpen.value = true
}

function openFeedback(order: WorkOrderRow): void {
  feedbackTarget.value = order
  rating.value = 5
  feedbackComment.value = ''
  actionError.value = ''
  feedbackOpen.value = true
}

async function confirmWork(order: WorkOrderRow): Promise<void> {
  confirming.value = true
  actionError.value = ''
  try {
    await api.post(`/portal/work-orders/${order.id}/confirmation`, { accepted: true })
    toasts.push({ tone: 'success', title: 'Completion confirmed' })
    confirmOpen.value = false
    await detail.load()
  } catch (caught) {
    actionError.value = caught instanceof ApiClientError ? caught.message : 'Confirmation failed.'
  } finally {
    confirming.value = false
  }
}

async function sendFeedback(order: WorkOrderRow): Promise<void> {
  sendingFeedback.value = true
  actionError.value = ''
  try {
    await api.post(`/portal/work-orders/${order.id}/feedback`, {
      rating: rating.value,
      comment: feedbackComment.value.trim() || undefined,
    })
    toasts.push({ tone: 'success', title: 'Thanks for the feedback' })
    feedbackOpen.value = false
    await detail.load()
  } catch (caught) {
    actionError.value = caught instanceof ApiClientError ? caught.message : 'Feedback failed.'
  } finally {
    sendingFeedback.value = false
  }
}
</script>

<template>
  <div>
    <UiErrorState v-if="detail.error.value" title="Could not load this request" :request-id="detail.error.value.requestId" @retry="detail.load" />
    <UiApiGap
      v-else-if="detail.unavailable.value"
      feature="Request detail"
      endpoint="/portal/cases/:id"
    />
    <div v-else-if="detail.notFound.value" class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
      <UiEmptyState title="Request not available" description="It may not belong to your account, or this request is no longer available.">
        <template #action><UiButton to="/portal/cases" variant="secondary">Back to requests</UiButton></template>
      </UiEmptyState>
    </div>

    <div v-else-if="detail.loading.value && !caseRow" class="space-y-3">
      <UiSkeleton width="180px" height="12px" />
      <UiSkeleton width="55%" height="30px" />
      <UiSkeleton width="100%" height="180px" />
    </div>

    <template v-else-if="caseRow">
      <UiPageHeader :title="caseRow.subject" :eyebrow="caseRow.caseNumber" back-to="/portal/cases" back-label="Requests">
        <template #meta>
          <UiStatusPill :tone="statusTone(caseRow.status)">{{ statusLabel(caseRow.status) }}</UiStatusPill>
          <span class="text-[11px] text-muted">Updated {{ relativeTime(caseRow.updatedAt) }}</span>
        </template>
      </UiPageHeader>

      <UiApiGap
        v-if="endpointMissing"
        class="mb-4"
        feature="Portal conversation"
        endpoint="/portal/cases/:id/comments"
        method="POST"
      />

      <div class="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div class="space-y-4">
          <UiCard title="What you reported">
            <p class="whitespace-pre-line text-[13px] leading-6 text-ink-2">{{ caseRow.description || 'No description recorded.' }}</p>
            <div v-if="caseRow.attachments?.length" class="mt-3 border-t border-line pt-3">
              <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Attachments</p>
              <p v-for="file in caseRow.attachments" :key="file.id" class="mt-1 flex items-center gap-1.5 text-[12px] text-ink-2">
                <Paperclip class="size-3.5 text-muted" aria-hidden="true" />
                {{ file.file?.originalName ?? 'Attachment' }}
              </p>
            </div>
          </UiCard>

          <UiCard title="Visits">
            <div v-if="workOrders.length" class="space-y-3">
              <div v-for="order in workOrders" :key="order.id" class="rounded-[var(--ac-radius-sm)] border border-line p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="text-[13px] font-medium text-ink">{{ order.title }}</p>
                    <p class="ac-mono text-[11px] text-muted">{{ order.woNumber }}</p>
                  </div>
                  <UiStatusPill :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</UiStatusPill>
                </div>
                <p class="mt-1 text-[12px] text-muted">
                  {{ order.scheduledStart ? `${formatDate(order.scheduledStart, timezone)} · ${formatTime(order.scheduledStart, timezone)}` : 'Not scheduled' }}
                </p>

                <div class="mt-2 flex flex-wrap gap-2">
                  <UiButton
                    v-if="['PENDING_INSPECTION', 'COMPLETED'].includes(order.status) && !order.customerConfirmedAt"
                    size="sm"
                    variant="secondary"
                    @click="openConfirm(order)"
                  >
                    Confirm completion
                  </UiButton>
                  <UiButton
                    v-if="order.status === 'COMPLETED'"
                    size="sm"
                    variant="quiet"
                    @click="openFeedback(order)"
                  >
                    Leave feedback
                  </UiButton>
                  <UiStatusPill v-if="order.customerConfirmedAt" tone="success" :dot="false">You confirmed this visit</UiStatusPill>
                </div>
              </div>
            </div>
            <UiEmptyState v-else title="No visit booked yet" description="The service desk will schedule a visit after triage." compact />
          </UiCard>
        </div>

        <div class="space-y-4">
          <UiCard title="Conversation">
            <ol v-if="comments.length" class="space-y-3">
              <li v-for="comment in comments" :key="comment.id" class="border-b border-line pb-3 last:border-0 last:pb-0">
                <p class="text-[11px] text-muted">{{ formatDateTime(comment.createdAt, timezone) }}</p>
                <p class="mt-1 whitespace-pre-line text-[13px] leading-6 text-ink-2">{{ comment.body }}</p>
              </li>
            </ol>
            <UiEmptyState v-else title="No messages yet" description="Updates from the service desk appear here." compact />
          </UiCard>

          <UiCard title="Add a message">
            <form class="space-y-3" @submit.prevent="addComment">
              <div v-if="commentError" class="text-[12px] text-danger-fg" role="alert">{{ commentError }}</div>
              <UiField label="Message"><UiTextarea v-model="commentBody" :rows="3" /></UiField>
              <UiButton type="submit" :loading="posting">Send message</UiButton>
            </form>
          </UiCard>
        </div>
      </div>

      <UiDialog v-model:open="confirmOpen" title="Confirm the work is complete" description="This records your acceptance on the work order.">
        <p class="text-[13px] leading-6 text-ink-2">Confirm only after the visit finished and the repair matches what was agreed.</p>
        <p v-if="actionError" class="mt-2 text-[12px] text-danger-fg" role="alert">{{ actionError }}</p>
        <template #footer>
          <UiButton variant="secondary" @click="confirmOpen = false">Not yet</UiButton>
          <UiButton :loading="confirming" :disabled="!confirmTarget" @click="confirmTarget && confirmWork(confirmTarget)">Confirm completion</UiButton>
        </template>
      </UiDialog>

      <UiDialog v-model:open="feedbackOpen" title="How did the visit go?" description="Feedback is attached to the completed work order.">
        <div class="space-y-3">
          <UiField label="Rating" required>
            <div class="flex gap-1">
              <button
                v-for="value in 5"
                :key="value"
                type="button"
                class="grid size-9 place-items-center rounded border text-[13px]"
                :class="value <= rating ? 'border-accent bg-accent-tint text-accent-on-tint' : 'border-line-control text-muted'"
                :aria-pressed="value === rating"
                @click="rating = value"
              >
                {{ value }}
              </button>
            </div>
          </UiField>
          <UiField label="Comment" optional><UiTextarea v-model="feedbackComment" :rows="3" /></UiField>
        </div>
        <template #footer>
          <UiButton variant="secondary" @click="feedbackOpen = false">Cancel</UiButton>
          <UiButton :loading="sendingFeedback" :disabled="!feedbackTarget" @click="feedbackTarget && sendFeedback(feedbackTarget)">Send feedback</UiButton>
        </template>
      </UiDialog>
    </template>
  </div>
</template>
