<script setup lang="ts">
import { Plus } from '@lucide/vue'

definePageMeta({ surface: 'public' })
useHead({
  title: 'UI kit preview',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

const toasts = useToasts()
const dialogOpen = ref(false)
const drawerOpen = ref(false)
const selectValue = ref('')
const textValue = ref('')
const emailValue = ref('not-an-email')
const showError = ref(true)

interface ExampleRow extends Record<string, unknown> {
  wo: string
  customer: string
  status: string
  minutes: number
}

// Explicitly labelled sample rows. Never rendered in a customer or staff surface.
const rows: ExampleRow[] = [
  { wo: 'WO-1001', customer: 'Example customer A', status: 'READY', minutes: 90 },
  { wo: 'WO-1002', customer: 'Example customer B', status: 'ASSIGNED', minutes: 45 },
  { wo: 'WO-1003', customer: 'Example customer C', status: 'IN_PROGRESS', minutes: 120 },
  { wo: 'WO-1004', customer: 'Example customer D', status: 'COMPLETED', minutes: 60 },
  { wo: 'WO-1005', customer: 'Example customer E', status: 'CANCELLED', minutes: 30 },
]

const sortKey = ref('wo')
const sortOrder = ref<'asc' | 'desc'>('asc')

const sortedRows = computed(() => {
  const key = sortKey.value as keyof ExampleRow
  return [...rows].sort((left, right) => {
    const a = left[key]
    const b = right[key]
    if (typeof a === 'number' && typeof b === 'number') {
      return sortOrder.value === 'asc' ? a - b : b - a
    }
    return sortOrder.value === 'asc'
      ? String(a).localeCompare(String(b))
      : String(b).localeCompare(String(a))
  })
})

const toneFor = (status: string): 'success' | 'neutral' | 'info' | 'warning' | 'accent' =>
  status === 'COMPLETED'
    ? 'success'
    : status === 'CANCELLED'
      ? 'neutral'
      : status === 'IN_PROGRESS'
        ? 'info'
        : status === 'READY'
          ? 'warning'
          : 'accent'

function onSort(payload: { key: string; order: 'asc' | 'desc' }): void {
  sortKey.value = payload.key
  sortOrder.value = payload.order
}

function keyOf(row: ExampleRow): string {
  return row.wo
}

const columns = [
  { key: 'wo', label: 'Work order', sortable: true, mono: true, width: '140px' },
  { key: 'customer', label: 'Customer', sortable: true },
  { key: 'status', label: 'Status', sortable: true, width: '140px' },
  { key: 'minutes', label: 'Minutes', sortable: true, align: 'right' as const, width: '100px' },
]

const page = ref(1)
const pageSize = ref(10)

function notify(tone: 'success' | 'danger' | 'info'): void {
  toasts.push({
    tone,
    title: tone === 'success' ? 'Saved' : tone === 'danger' ? 'Could not save' : 'Queued',
    message: 'This is a preview toast, not a real operation.',
  })
}
</script>

<template>
  <div class="min-h-dvh bg-canvas">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <header class="border-b border-line">
      <div class="ac-container flex h-16 items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <UiLogo />
          <span class="ac-eyebrow hidden sm:inline">UI kit preview</span>
        </div>
        <div class="flex items-center gap-2">
          <UiButton to="/" variant="quiet" size="sm">Back to site</UiButton>
        </div>
      </div>
    </header>

    <main id="main" tabindex="-1" class="ac-container space-y-10 py-10">
      <div>
        <h1 class="ac-display ac-text-display-sm text-ink">Shared UI kit</h1>
        <p class="mt-2 max-w-[62ch] text-[13px] leading-6 text-ink-2">
          Preview route for PIXEL review. Every table row and toast below is labelled example data.
          No live data is read from this page.
        </p>
      </div>

      <section class="space-y-3">
        <h2 class="text-[16px] font-semibold leading-6 text-ink">Buttons</h2>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton>Primary</UiButton>
          <UiButton variant="secondary">Secondary</UiButton>
          <UiButton variant="quiet">Quiet</UiButton>
          <UiButton variant="danger">Destructive</UiButton>
          <UiButton variant="link">Text link</UiButton>
          <UiButton loading>Working</UiButton>
          <UiButton disabled>Disabled</UiButton>
          <UiButton icon-only aria-label="Add"><Plus class="size-4" aria-hidden="true" /></UiButton>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton size="sm" variant="secondary">Small</UiButton>
          <UiButton size="md" variant="secondary">Medium</UiButton>
          <UiButton size="lg" variant="secondary">Large</UiButton>
        </div>
      </section>

      <section class="grid gap-5 lg:grid-cols-2">
        <h2 class="text-[16px] font-semibold leading-6 text-ink">Form controls</h2>
        <div class="space-y-4 rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4">
          <UiField label="Email" hint="Helper text sits under the control." :error="showError ? 'Enter a valid email address.' : undefined" required>
            <UiInput v-model="emailValue" type="email" :invalid="showError" />
          </UiField>
          <UiField label="Select" optional>
            <UiSelect
              v-model="selectValue"
              :options="[
                { value: 'repair', label: 'Repair' },
                { value: 'install', label: 'Installation' },
                { value: 'maintenance', label: 'Maintenance' },
              ]"
              placeholder="Choose a job type"
            />
          </UiField>
          <UiField label="Notes">
            <UiTextarea v-model="textValue" placeholder="What did the technician find?" />
          </UiField>
          <UiButton variant="secondary" size="sm" @click="showError = !showError">
            {{ showError ? 'Clear' : 'Show' }} error state
          </UiButton>
        </div>

        <div class="space-y-4 rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4">
          <div>
            <h2 class="text-[16px] font-semibold leading-6 text-ink">Badges and status pills</h2>
            <div class="mt-3 flex flex-wrap gap-2">
              <UiBadge>Neutral</UiBadge>
              <UiBadge tone="accent">Accent</UiBadge>
              <UiBadge tone="success">Success</UiBadge>
              <UiBadge tone="warning">Warning</UiBadge>
              <UiBadge tone="danger">Danger</UiBadge>
              <UiBadge tone="info">Info</UiBadge>
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <UiStatusPill>Idle</UiStatusPill>
              <UiStatusPill tone="success">On track</UiStatusPill>
              <UiStatusPill tone="warning">At risk</UiStatusPill>
              <UiStatusPill tone="danger">Breached</UiStatusPill>
              <UiStatusPill tone="info">In progress</UiStatusPill>
            </div>
          </div>

          <div>
            <h2 class="text-[16px] font-semibold leading-6 text-ink">Overlays</h2>
            <div class="mt-3 flex flex-wrap gap-2">
              <UiButton variant="secondary" @click="dialogOpen = true">Open dialog</UiButton>
              <UiButton variant="secondary" @click="drawerOpen = true">Open drawer</UiButton>
              <UiButton variant="secondary" @click="notify('success')">Success toast</UiButton>
              <UiButton variant="secondary" @click="notify('danger')">Error toast</UiButton>
            </div>
          </div>

          <div>
            <h2 class="text-[16px] font-semibold leading-6 text-ink">Loading</h2>
            <div class="mt-3 space-y-2">
              <UiSkeleton width="60%" height="14px" />
              <UiSkeleton width="90%" height="14px" />
              <UiSkeleton width="40%" height="14px" />
            </div>
          </div>
        </div>
      </section>

      <section class="space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="text-[16px] font-semibold leading-6 text-ink">Table, sorting and pagination</h2>
            <p class="text-[12px] text-muted">Example data only. Sort by clicking a column header.</p>
          </div>
          <UiBadge tone="warning">Example data</UiBadge>
        </div>

        <UiTable
          :columns="columns"
          :rows="sortedRows"
          :row-key="keyOf"
          :sort="sortKey"
          :order="sortOrder"
          caption="Example work orders"
          @sort="onSort"
        >
          <template #cell-status="{ value }">
            <UiStatusPill :tone="toneFor(String(value))">{{ value }}</UiStatusPill>
          </template>
        </UiTable>

        <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="rows.length" />
      </section>

      <section class="grid gap-5 lg:grid-cols-2">
        <UiCard title="Empty state">
          <UiEmptyState title="No parts reserved" description="Reserve a part from the work order before the visit." compact />
        </UiCard>
        <UiCard title="Error state">
          <UiErrorState title="Could not load parts" message="The request timed out. Retry to try again." compact @retry="notify('info')" />
        </UiCard>
      </section>
    </main>

    <UiDialog v-model:open="dialogOpen" title="Example dialog" description="Focus moves into the panel; Escape closes it.">
      <p class="text-[13px] leading-6 text-ink-2">
        Dialog content. Buttons in the footer are real focus targets, and the page behind is inert
        to scrolling while this is open.
      </p>
      <template #footer>
        <UiButton variant="secondary" @click="dialogOpen = false">Cancel</UiButton>
        <UiButton @click="dialogOpen = false">Confirm</UiButton>
      </template>
    </UiDialog>

    <UiDrawer v-model:open="drawerOpen" title="Example drawer" description="Slides from the right on every viewport.">
      <p class="text-[13px] leading-6 text-ink-2">
        Drawers use the same focus handling as dialogs and can carry a footer of actions.
      </p>
      <template #footer>
        <UiButton variant="secondary" @click="drawerOpen = false">Close</UiButton>
      </template>
    </UiDrawer>
  </div>
</template>
