<script setup lang="ts">
import {
  ArrowLeft,
  Camera,
  Check,
  CircleAlert,
  CloudOff,
  CloudUpload,
  ListChecks,
  MapPin,
  Package,
  PenLine,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wrench,
} from '@lucide/vue'
import type {
  CachedPhoto,
  CachedSignature,
  RepairDiagnosis,
  WorkOrderDetail,
  WorkOrderPart,
  WorkOrderTask,
} from '~/composables/useOfflineCore'
import { TECH_NEXT_STATUS } from '~/composables/useOfflineCore'
import { deletePhoto } from '~/composables/useOfflineDb'
import { describeJobError, type TechErrorCopy } from '~/composables/useOfflineErrors'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })

const route = useRoute()
const auth = useAuthStore()
const offline = useOfflineStore()
const connection = useConnection()
const api = useApi()
const { push } = useToasts()

const workOrderId = computed(() => String(route.params.id ?? ''))
const job = ref<WorkOrderDetail | null>(null)
const loading = ref(true)
const error = ref<TechErrorCopy | null>(null)
const notFound = ref(false)
const busy = ref<string | null>(null)

const diagnosis = reactive({
  symptoms: '',
  findings: '',
  diagnosis: '',
  recommendedAction: '',
})
const diagnosisError = ref<string | null>(null)
const diagnosisOpen = ref(false)

const photos = ref<CachedPhoto[]>([])
const photoUrls = ref<Record<string, string>>({})
const signatures = ref<CachedSignature[]>([])
const photoCaption = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

const canvas = ref<HTMLCanvasElement | null>(null)
const drawing = ref(false)
const hasStroke = ref(false)
const signatureError = ref<string | null>(null)

const queuedForJob = computed(() =>
  offline.queue.filter(
    (op) => op.workOrderId === workOrderId.value && ['queued', 'syncing'].includes(op.status),
  ),
)
const conflictsForJob = computed(() =>
  offline.queue.filter((op) => op.workOrderId === workOrderId.value && op.status === 'conflict'),
)
const failedForJob = computed(() =>
  offline.queue.filter((op) => op.workOrderId === workOrderId.value && op.status === 'failed'),
)
const allTasksDone = computed(() => (job.value?.tasks ?? []).every((task) => task.isDone))
const nextActions = computed(() => (job.value ? TECH_NEXT_STATUS[job.value.status] ?? [] : []))
const primaryAction = computed(() => nextActions.value[0] ?? null)
const blockedReason = computed(() => {
  if (!job.value) return null
  if (job.value.status === 'PENDING_INSPECTION') return 'Waiting for the office inspection.'
  if (job.value.status === 'COMPLETED') return 'This job is closed.'
  if (['CANCELLED', 'FAILED_INSPECTION'].includes(job.value.status)) return 'No technician action is open on this job.'
  if (job.value.status === 'IN_PROGRESS' && !allTasksDone.value) {
    return 'Complete every checklist item before marking the work complete.'
  }
  return null
})
const canExecute = computed(() => auth.hasPermission('work_order:execute'))

useHead({ title: computed(() => job.value?.woNumber ?? 'Job') })

function taskQueued(taskId: string): boolean {
  return queuedForJob.value.some((op) => op.path.includes(`/tasks/${taskId}/complete`))
}

async function loadJob(force = false): Promise<void> {
  loading.value = true
  error.value = null
  notFound.value = false
  try {
    const detail = await offline.getJob(workOrderId.value, force)
    if (!detail) {
      if (!navigator.onLine) {
        error.value = {
          title: 'Job not saved',
          message: 'This job is not saved on this device. Open it once while online.',
          requestId: null,
        }
      } else {
        notFound.value = true
      }
      return
    }
    job.value = detail
    await loadLocalFiles()
  } catch (err) {
    const status = (err as { status?: number }).status
    if (status === 404) notFound.value = true
    else error.value = describeJobError(err)
  } finally {
    loading.value = false
  }
}

async function refreshFromServer(): Promise<void> {
  if (!navigator.onLine) return
  await offline.sync()
  const fresh = await offline.getJob(workOrderId.value, true).catch(() => null)
  if (fresh) job.value = fresh
  await loadLocalFiles()
}

async function toggleTask(task: WorkOrderTask): Promise<void> {
  if (!job.value || busy.value) return
  busy.value = task.id
  const next = !task.isDone
  try {
    await offline.setTaskDone(workOrderId.value, task.id, task.title, next, job.value.version)
    push({
      title: next ? 'Checklist item done' : 'Checklist item reopened',
      message: navigator.onLine ? 'Sending now.' : 'Saved on device. It will send when you reconnect.',
      tone: 'success',
    })
  } catch (err) {
    console.error('checklist save failed', err)
    push({
      title: 'Checklist change not saved',
      message: err instanceof Error ? err.message : 'The device store rejected the change.',
      tone: 'danger',
    })
  } finally {
    busy.value = null
  }
  if (navigator.onLine) await refreshFromServer()
}

async function submitDiagnosis(): Promise<void> {
  diagnosisError.value = null
  if (!job.value) return
  if (!diagnosis.symptoms.trim() || !diagnosis.findings.trim() || !diagnosis.diagnosis.trim() || !diagnosis.recommendedAction.trim()) {
    diagnosisError.value = 'All four fields are required by the work-order record.'
    return
  }
  busy.value = 'diagnosis'
  const payload = { ...diagnosis }
  await offline.addDiagnosis(workOrderId.value, payload, job.value.version)
  diagnosis.symptoms = ''
  diagnosis.findings = ''
  diagnosis.diagnosis = ''
  diagnosis.recommendedAction = ''
  diagnosisOpen.value = false
  push({
    title: 'Diagnosis saved',
    message: navigator.onLine ? 'Sending now.' : 'Saved on device. It will send when you reconnect.',
    tone: 'success',
  })
  busy.value = null
  if (navigator.onLine) await refreshFromServer()
  else if (job.value) {
    job.value.diagnoses = [
      ...(job.value.diagnoses ?? []),
      {
        id: `local-${Date.now()}`,
        workOrderId: workOrderId.value,
        ...payload,
        createdAt: new Date().toISOString(),
      } as RepairDiagnosis,
    ]
  }
}

async function consume(part: WorkOrderPart): Promise<void> {
  if (!job.value || busy.value) return
  busy.value = part.id
  await offline.consumePart(workOrderId.value, part.id, part.quantity, job.value.version)
  push({
    title: 'Part use queued',
    message: navigator.onLine ? 'Sending now.' : 'Saved on device. Stock reconciles on sync.',
    tone: 'success',
  })
  busy.value = null
  if (navigator.onLine) await refreshFromServer()
}

async function takePhoto(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  busy.value = 'photo'
  for (const file of files) {
    await offline.addPhoto(workOrderId.value, file, photoCaption.value.trim() || 'Job photo')
  }
  photoCaption.value = ''
  input.value = ''
  await loadLocalFiles()
  push({
    title: `${files.length === 1 ? 'Photo' : 'Photos'} saved on device`,
    message: navigator.onLine ? 'Uploading now.' : 'Will upload when you reconnect.',
    tone: 'success',
  })
  busy.value = null
  if (navigator.onLine) await refreshFromServer()
}

async function removePhoto(photo: CachedPhoto): Promise<void> {
  if (photo.uploadedFileId) return
  await deletePhoto(photo.id)
  const url = photoUrls.value[photo.id]
  if (url) URL.revokeObjectURL(url)
  await loadLocalFiles()
}

async function loadLocalFiles(): Promise<void> {
  photos.value = await offline.listPhotos(workOrderId.value)
  signatures.value = await offline.listSignatures(workOrderId.value)

  const nextUrls: Record<string, string> = {}
  for (const photo of photos.value) {
    nextUrls[photo.id] = photoUrls.value[photo.id] ?? URL.createObjectURL(photo.blob)
  }
  for (const [id, url] of Object.entries(photoUrls.value)) {
    if (!nextUrls[id]) URL.revokeObjectURL(url)
  }
  photoUrls.value = nextUrls
}

function setupCanvas(): void {
  const element = canvas.value
  if (!element) return
  const rect = element.getBoundingClientRect()
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  element.width = Math.max(1, Math.round(rect.width * ratio))
  element.height = Math.round(190 * ratio)
  const context = element.getContext('2d')
  if (!context) return
  context.scale(ratio, ratio)
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ac-text-primary').trim() || '#131516'
}

function point(event: PointerEvent): { x: number; y: number } {
  const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function startStroke(event: PointerEvent): void {
  const context = canvas.value?.getContext('2d')
  if (!context) return
  drawing.value = true
  hasStroke.value = true
  signatureError.value = null
  const { x, y } = point(event)
  context.beginPath()
  context.moveTo(x, y)
  ;(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId)
}

function moveStroke(event: PointerEvent): void {
  if (!drawing.value) return
  const context = canvas.value?.getContext('2d')
  if (!context) return
  const { x, y } = point(event)
  context.lineTo(x, y)
  context.stroke()
}

function endStroke(event: PointerEvent): void {
  if (!drawing.value) return
  drawing.value = false
  const context = canvas.value?.getContext('2d')
  if (context) context.closePath()
  ;(event.currentTarget as HTMLCanvasElement).releasePointerCapture?.(event.pointerId)
}

function clearSignature(): void {
  const element = canvas.value
  const context = element?.getContext('2d')
  if (!element || !context) return
  context.clearRect(0, 0, element.width, element.height)
  hasStroke.value = false
  signatureError.value = null
}

async function saveSignature(): Promise<void> {
  if (!canvas.value || !hasStroke.value) {
    signatureError.value = 'Draw a signature before saving.'
    return
  }
  busy.value = 'signature'
  const dataUrl = canvas.value.toDataURL('image/png')
  await offline.addSignature(workOrderId.value, dataUrl)
  await loadLocalFiles()
  clearSignature()
  push({
    title: 'Signature saved on device',
    message: navigator.onLine
      ? 'Uploading now. The office attaches it to the report.'
      : 'Will upload when you reconnect.',
    tone: 'success',
  })
  busy.value = null
  if (navigator.onLine) await refreshFromServer()
}

async function advance(): Promise<void> {
  if (!job.value || !primaryAction.value || busy.value) return
  if (job.value.status === 'IN_PROGRESS' && !allTasksDone.value) return
  busy.value = 'status'
  await offline.transition(workOrderId.value, primaryAction.value.to, primaryAction.value.label, job.value.version)
  push({
    title: 'Status change saved on device',
    message: navigator.onLine ? 'Sending now.' : 'It will send when you reconnect.',
    tone: 'success',
  })
  busy.value = null
  if (navigator.onLine) await refreshFromServer()
}

async function settle(opId: string, action: 'server' | 'local'): Promise<void> {
  await offline.settleConflict(opId, action)
  if (navigator.onLine) await refreshFromServer()
}

function mapsHref(): string {
  if (job.value?.serviceLat && job.value.serviceLng) {
    return `https://www.google.com/maps/dir/?api=1&destination=${job.value.serviceLat},${job.value.serviceLng}`
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.value?.serviceAddress ?? '')}`
}

function statusQueuedLabel(): string {
  if (offline.syncing) return 'Sending'
  return 'Queued'
}

onMounted(async () => {
  connection.start()
  await offline.hydrate()
  await loadJob()
  await nextTick()
  setupCanvas()
  window.addEventListener('resize', () => {
    if (!hasStroke.value) setupCanvas()
  })
})

onBeforeUnmount(() => {
  for (const url of Object.values(photoUrls.value)) URL.revokeObjectURL(url)
})
</script>

<template>
  <div class="mx-auto max-w-[640px] space-y-4 pb-4">
    <div class="flex items-center justify-between gap-3">
      <NuxtLink
        to="/tech"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--ac-radius-sm)] px-1 text-[14px] text-ink-2 hover:text-ink"
      >
        <ArrowLeft class="size-4" aria-hidden="true" />
        Today
      </NuxtLink>
      <NuxtLink to="/tech/sync" class="inline-flex min-h-11 items-center gap-1.5 text-[12.5px] text-muted">
        <span
          class="size-1.5 rounded-full"
          :class="
            !connection.online
              ? 'bg-warning-fg'
              : conflictsForJob.length
                ? 'bg-danger-fg'
                : queuedForJob.length
                  ? 'bg-info-fg'
                  : 'bg-success-fg'
          "
          aria-hidden="true"
        />
        {{ connection.online ? (queuedForJob.length ? `${queuedForJob.length} ${statusQueuedLabel()}` : 'Online') : 'Offline' }}
      </NuxtLink>
    </div>

    <UiSkeleton v-if="loading && !job" width="35%" height="10px" />
    <UiSkeleton v-if="loading && !job" width="80%" height="26px" class="mt-2" />
    <UiSkeleton v-if="loading && !job" height="96px" class="mt-3" />

    <UiErrorState
      v-else-if="error"
      :title="error.title"
      :message="error.message"
      :request-id="error.requestId"
      @retry="loadJob(true)"
    />

    <UiEmptyState
      v-else-if="notFound"
      title="This job is not assigned to you"
      description="Check Today, or ask dispatch to assign the work order to your account."
    >
      <template #action>
        <UiButton to="/tech" variant="secondary" size="sm">Back to Today</UiButton>
      </template>
    </UiEmptyState>

    <template v-else-if="job">
      <header class="space-y-2">
        <div class="flex items-center gap-2">
          <span class="ac-mono text-[12.5px] text-muted">{{ job.woNumber }}</span>
          <UiStatusPill :tone="statusTone(job.status)">{{ statusLabel(job.status) }}</UiStatusPill>
          <UiBadge v-if="job.priority === 'URGENT'" tone="danger">Urgent</UiBadge>
          <UiBadge v-else-if="job.priority === 'HIGH'" tone="warning">High</UiBadge>
        </div>
        <h1 class="ac-display text-[27px] leading-tight text-ink">{{ job.title }}</h1>
        <p class="text-[12.5px] text-muted">
          {{ monthDay(job.scheduledStart) }} · {{ formatTime(job.scheduledStart) }}–{{ formatTime(job.scheduledEnd) }}
          <template v-if="job.caseId"> · Case {{ job.caseId.slice(0, 8) }}</template>
        </p>
      </header>

      <div
        v-if="!connection.online"
        class="flex items-start gap-2.5 rounded-[var(--ac-radius-md)] border border-warning-line bg-warning-bg px-3 py-2.5 text-warning-fg"
        role="status"
      >
        <CloudOff class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p class="text-[12.5px] leading-5">
          Working offline. This job and your changes stay on the device until the connection
          returns.
        </p>
      </div>

      <!-- Saved actions -->
      <section
        v-if="queuedForJob.length"
        class="rounded-[var(--ac-radius-md)] border border-info-line bg-info-bg p-3 text-info-fg"
        aria-labelledby="saved-heading"
      >
        <h2 id="saved-heading" class="flex items-center gap-1.5 text-[12.5px] font-semibold">
          <CloudUpload class="size-3.5" aria-hidden="true" />
          Saved on device · {{ queuedForJob.length }}
        </h2>
        <ul class="mt-1.5 space-y-0.5">
          <li v-for="op in queuedForJob" :key="op.id" class="text-[12.5px] leading-5 opacity-90">
            {{ op.label }} · {{ op.status === 'syncing' ? 'sending' : 'waiting' }}
          </li>
        </ul>
      </section>

      <!-- Site -->
      <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="site-heading">
        <h2 id="site-heading" class="ac-eyebrow">Site</h2>
        <p class="mt-2 flex items-start gap-2 text-[14px] leading-5 text-ink">
          <MapPin class="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          <span>
            {{ job.serviceAddress }}<template v-if="job.serviceCity">, {{ job.serviceCity }}</template>
            <template v-if="job.servicePostalCode"> {{ job.servicePostalCode }}</template>
          </span>
        </p>
        <div class="mt-3">
          <UiButton :to="mapsHref()" variant="secondary" size="md" class="min-h-11 w-full">
            <MapPin class="size-4" aria-hidden="true" />
            Navigate to site
          </UiButton>
        </div>
        <p v-if="job.description" class="mt-3 whitespace-pre-line text-[14px] leading-5 text-ink-2">
          {{ job.description }}
        </p>
      </section>

      <!-- Conflicts -->
      <section
        v-for="conflict in conflictsForJob"
        :key="conflict.id"
        class="rounded-[var(--ac-radius-md)] border border-danger-line bg-danger-bg p-4 text-danger-fg"
        aria-labelledby="conflict-heading"
      >
        <div class="flex items-start gap-2">
          <CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <h2 id="conflict-heading" class="text-[14px] font-semibold leading-5">
              This job changed while you were offline
            </h2>
            <p class="mt-0.5 text-[12.5px] leading-5 opacity-90">{{ conflict.conflict?.message }}</p>
            <dl class="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
              <div class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-surface/60 p-2">
                <dt class="text-[12.5px] tracking-wide opacity-80">Your action</dt>
                <dd class="mt-0.5 font-medium">
                  {{ conflict.conflict?.localStatus ? statusLabel(conflict.conflict.localStatus) : 'Queued change' }}
                  <span v-if="conflict.conflict?.localVersion != null" class="ac-mono block text-[12.5px] opacity-80">
                    v{{ conflict.conflict.localVersion }}
                  </span>
                </dd>
              </div>
              <div class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-surface/60 p-2">
                <dt class="text-[12.5px] tracking-wide opacity-80">Server now</dt>
                <dd class="mt-0.5 font-medium">
                  {{ conflict.conflict?.serverStatus ? statusLabel(conflict.conflict.serverStatus) : 'Not readable' }}
                  <span v-if="conflict.conflict?.serverVersion != null" class="ac-mono block text-[12.5px] opacity-80">
                    v{{ conflict.conflict.serverVersion }} · {{ formatDateTime(conflict.conflict.serverUpdatedAt) }}
                  </span>
                </dd>
              </div>
            </dl>
            <div class="mt-3 flex flex-wrap gap-2">
              <UiButton variant="secondary" size="sm" @click="settle(conflict.id, 'server')">Keep server version</UiButton>
              <UiButton variant="danger" size="sm" @click="settle(conflict.id, 'local')">Use my version</UiButton>
            </div>
            <p class="mt-2 text-[12.5px] leading-4 opacity-80">
              Keeping the server version discards only this queued action. Nothing is overwritten
              silently.
            </p>
          </div>
        </div>
      </section>

      <!-- Checklist -->
      <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="checklist-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="checklist-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <ListChecks class="size-4" aria-hidden="true" />
            Checklist
          </h2>
          <span class="text-[12.5px] text-muted">
            {{ (job.tasks ?? []).filter((task) => task.isDone).length }} of {{ (job.tasks ?? []).length }} done
          </span>
        </div>
        <p v-if="!(job.tasks ?? []).length" class="px-4 py-4 text-[12.5px] leading-5 text-muted">
          No checklist for this job. The office adds items before dispatch.
        </p>
        <ul v-else class="divide-y divide-line">
          <li v-for="task in job.tasks" :key="task.id">
            <label class="flex min-h-14 cursor-pointer items-start gap-3 px-4 py-3">
              <input
                type="checkbox"
                class="mt-0.5 size-5 shrink-0 accent-[var(--ac-accent)]"
                :checked="task.isDone"
                :disabled="!canExecute || busy === task.id"
                @change="toggleTask(task)"
              />
              <span class="min-w-0 flex-1">
                <span class="block text-[14px] leading-5" :class="task.isDone ? 'text-muted line-through' : 'text-ink'">
                  {{ task.title }}
                </span>
                <span v-if="task.description" class="mt-0.5 block text-[12.5px] leading-5 text-muted">{{ task.description }}</span>
                <span
                  v-if="taskQueued(task.id)"
                  class="mt-1 inline-flex items-center gap-1 text-[12.5px] text-info-fg"
                >
                  <CloudUpload class="size-3" aria-hidden="true" />
                  {{ connection.online ? 'Sending' : 'Saved on device' }}
                </span>
                <span v-else-if="task.isDone && task.doneAt" class="mt-1 block text-[12.5px] text-muted">
                  Done {{ formatDateTime(task.doneAt) }}
                </span>
              </span>
            </label>
          </li>
        </ul>
      </section>

      <!-- Diagnosis -->
      <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="diagnosis-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="diagnosis-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <Wrench class="size-4" aria-hidden="true" />
            Diagnosis
          </h2>
          <UiButton v-if="canExecute" variant="quiet" size="sm" @click="diagnosisOpen = !diagnosisOpen">
            {{ diagnosisOpen ? 'Close' : 'Add note' }}
          </UiButton>
        </div>

        <ul v-if="(job.diagnoses ?? []).length" class="divide-y divide-line">
          <li v-for="note in job.diagnoses" :key="note.id" class="px-4 py-3">
            <p class="text-[14px] font-medium text-ink">{{ note.diagnosis }}</p>
            <p class="mt-0.5 text-[12.5px] leading-5 text-ink-2">{{ note.findings }}</p>
            <p class="mt-1 text-[12.5px] text-muted">
              {{ formatDateTime(note.createdAt) }} · Action: {{ note.recommendedAction }}
            </p>
          </li>
        </ul>
        <p v-else class="px-4 py-3 text-[12.5px] leading-5 text-muted">No diagnosis recorded yet.</p>

        <form v-if="diagnosisOpen" class="space-y-3 border-t border-line px-4 py-3" @submit.prevent="submitDiagnosis">
          <UiField label="Symptoms" required>
            <UiTextarea v-model="diagnosis.symptoms" :rows="2" placeholder="What the customer reported" />
          </UiField>
          <UiField label="Findings" required>
            <UiTextarea v-model="diagnosis.findings" :rows="2" placeholder="What you measured or saw" />
          </UiField>
          <UiField label="Diagnosis" required>
            <UiInput v-model="diagnosis.diagnosis" placeholder="Confirmed fault" />
          </UiField>
          <UiField label="Recommended action" required>
            <UiInput v-model="diagnosis.recommendedAction" placeholder="Repair, replace, monitor" />
          </UiField>
          <p v-if="diagnosisError" class="text-[12.5px] text-danger-fg">{{ diagnosisError }}</p>
          <UiButton type="submit" block class="min-h-11" :loading="busy === 'diagnosis'">Save diagnosis</UiButton>
        </form>
      </section>

      <!-- Parts -->
      <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="parts-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="parts-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <Package class="size-4" aria-hidden="true" />
            Parts
          </h2>
          <span class="text-[12.5px] text-muted">{{ (job.parts ?? []).length }} reserved</span>
        </div>
        <p v-if="!(job.parts ?? []).length" class="px-4 py-3 text-[12.5px] leading-5 text-muted">
          No parts reserved for this job. Ask dispatch to reserve stock.
        </p>
        <ul v-else class="divide-y divide-line">
          <li v-for="part in job.parts" :key="part.id" class="px-4 py-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-[14px] font-medium text-ink">Part {{ part.partId.slice(0, 8) }}</p>
                <p class="mt-0.5 text-[12.5px] text-muted">
                  {{ part.quantity }} reserved · {{ statusLabel(part.status) }}
                </p>
              </div>
              <UiButton
                v-if="canExecute && !['CONSUMED', 'RETURNED'].includes(part.status)"
                variant="secondary"
                size="sm"
                class="min-h-11"
                :loading="busy === part.id"
                @click="consume(part)"
              >
                Mark used
              </UiButton>
            </div>
            <p class="mt-1 ac-mono text-[12.5px] text-muted">ID {{ part.partId }}</p>
          </li>
        </ul>
        <p class="border-t border-line px-4 py-2 text-[12.5px] leading-4 text-muted">
          Part names are not exposed by the current API; the reference and quantity are the record.
        </p>
      </section>

      <!-- Photos -->
      <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="photos-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="photos-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <Camera class="size-4" aria-hidden="true" />
            Photos
          </h2>
          <span class="text-[12.5px] text-muted">{{ photos.length }} on device</span>
        </div>

        <div class="space-y-3 p-4">
          <div v-if="photos.length" class="grid grid-cols-3 gap-2 max-[360px]:grid-cols-2">
            <figure v-for="photo in photos" :key="photo.id" class="min-w-0">
              <img
                :src="photoUrls[photo.id]"
                :alt="photo.caption || 'Job photo'"
                class="aspect-square w-full rounded-[var(--ac-radius-sm)] border border-line object-cover"
              />
              <figcaption class="mt-1 flex items-center justify-between gap-1 text-[12.5px] text-muted">
                <span class="truncate">{{ photo.caption }}</span>
                <span v-if="photo.uploadedFileId" class="inline-flex items-center gap-0.5 text-success-fg">
                  <Check class="size-3" aria-hidden="true" /> Up
                </span>
                <span v-else class="inline-flex shrink-0 items-center gap-0.5 text-info-fg">
                  <CloudUpload class="size-3" aria-hidden="true" /> Saved
                </span>
              </figcaption>
              <button
                v-if="!photo.uploadedFileId"
                type="button"
                class="mt-1 inline-flex min-h-8 items-center gap-1 text-[12.5px] text-danger-fg"
                @click="removePhoto(photo)"
              >
                <Trash2 class="size-3" aria-hidden="true" /> Remove
              </button>
            </figure>
          </div>
          <p v-else class="text-[12.5px] leading-5 text-muted">
            Photograph the unit before and after the repair. Photos stay on this device until they
            upload.
          </p>

          <UiField label="Caption" optional>
            <UiInput v-model="photoCaption" placeholder="Nameplate, before, damage" :maxlength="80" />
          </UiField>
          <input
            ref="fileInput"
            type="file"
            accept="image/*"
            capture="environment"
            class="sr-only"
            tabindex="-1"
            aria-hidden="true"
            @change="takePhoto"
          />
          <UiButton
            variant="secondary"
            block
            class="min-h-11"
            :loading="busy === 'photo'"
            @click="fileInput?.click()"
          >
            <Camera class="size-4" aria-hidden="true" />
            Add photo
          </UiButton>
        </div>
      </section>

      <!-- Signature -->
      <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="signature-heading">
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <h2 id="signature-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <PenLine class="size-4" aria-hidden="true" />
            Customer signature
          </h2>
          <span v-if="signatures.length" class="text-[12.5px] text-success-fg">Saved</span>
        </div>

        <div class="space-y-3 p-4">
          <figure v-if="signatures.length" class="rounded-[var(--ac-radius-sm)] border border-line bg-sunken p-2">
            <img
              :src="signatures[signatures.length - 1]?.dataUrl"
              alt="Captured customer signature"
              class="h-[110px] w-full object-contain"
            />
            <figcaption class="mt-1 flex items-center justify-between text-[12.5px] text-muted">
              <span>{{ formatDateTime(signatures[signatures.length - 1]?.createdAt) }}</span>
              <span v-if="signatures[signatures.length - 1]?.uploadedFileId" class="text-success-fg">Uploaded</span>
              <span v-else class="text-info-fg">Saved on device</span>
            </figcaption>
          </figure>

          <p class="text-[12.5px] leading-5 text-ink-2">
            "I confirm the work described was completed and the unit was left in working order."
          </p>
          <div class="rounded-[var(--ac-radius-sm)] border border-line-control bg-surface">
            <canvas
              ref="canvas"
              class="block w-full touch-none rounded-[var(--ac-radius-sm)]"
              style="height: 190px"
              aria-label="Signature canvas"
              @pointerdown.prevent="startStroke"
              @pointermove.prevent="moveStroke"
              @pointerup="endStroke"
              @pointercancel="endStroke"
            />
            <div class="border-t border-dashed border-line px-3 py-1 text-[12.5px] text-muted">
              Sign with a finger or stylus
            </div>
          </div>
          <p v-if="signatureError" class="text-[12.5px] text-danger-fg">{{ signatureError }}</p>
          <div class="grid grid-cols-2 gap-2">
            <UiButton variant="secondary" class="min-h-11" @click="clearSignature">
              <RotateCcw class="size-4" aria-hidden="true" />
              Clear
            </UiButton>
            <UiButton
              class="min-h-11"
              :disabled="!hasStroke"
              :loading="busy === 'signature'"
              @click="saveSignature"
            >
              <Check class="size-4" aria-hidden="true" />
              Save signature
            </UiButton>
          </div>
        </div>
      </section>

      <!-- Status action -->
      <section class="sticky bottom-16 z-20 rounded-[var(--ac-radius-md)] border border-line-default bg-raised p-3 shadow-md lg:bottom-0">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[12.5px] text-muted">Next step</p>
            <p class="truncate text-[14px] font-medium text-ink">
              {{ blockedReason ?? primaryAction?.label ?? 'No action for your role' }}
            </p>
          </div>
          <UiButton
            v-if="primaryAction && canExecute && !blockedReason"
            size="lg"
            class="min-h-11 shrink-0"
            :loading="busy === 'status'"
            @click="advance"
          >
            {{ primaryAction.label }}
          </UiButton>
          <UiButton
            v-else-if="job.status === 'PENDING_INSPECTION'"
            variant="secondary"
            size="sm"
            disabled
            class="min-h-11 shrink-0"
          >
            <ShieldCheck class="size-4" aria-hidden="true" />
            Inspection
          </UiButton>
        </div>
        <p v-if="failedForJob.length" class="mt-2 text-[12.5px] text-danger-fg">
          {{ failedForJob.length }} queued action failed. Open Sync for the reason.
        </p>
      </section>

      <!-- History -->
      <section v-if="(job.history ?? []).length" class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="history-heading">
        <h2 id="history-heading" class="ac-eyebrow">Recent history</h2>
        <ul class="mt-2 space-y-2">
          <li v-for="event in (job.history ?? []).slice(-3).reverse()" :key="String(event.id)" class="text-[12.5px] leading-5 text-ink-2">
            <span class="font-medium text-ink">{{ statusLabel(String(event.toStatus ?? '')) }}</span>
            <span class="text-muted"> · {{ formatDateTime(String(event.createdAt ?? '')) }}</span>
            <span v-if="event.reason" class="block text-[12.5px] text-muted">{{ event.reason }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
