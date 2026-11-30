<script setup lang="ts">
import { CalendarDays, ClipboardList, Clock, Inbox, Package, Wrench } from '@lucide/vue'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Operations dashboard' })

const auth = useAuthStore()
const today = ref('')
const newCaseOpen = ref(false)

const attention = [
  { label: 'SLA at risk', hint: 'Cases nearing their response or resolution target', to: '/app/inbox', icon: Clock },
  { label: 'Unassigned ready jobs', hint: 'Work orders ready for a technician', to: '/app/work-orders', icon: Wrench },
  { label: 'Low stock', hint: 'Parts at or below the reorder point', to: '/app/inventory', icon: Package },
  { label: 'Waiting on customer', hint: 'Cases blocked by a customer reply', to: '/app/inbox', icon: Inbox },
]

const throughput = ['Cases opened', 'Cases closed', 'First-time fix', 'SLA attainment']

onMounted(() => {
  today.value = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())
})
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="ac-eyebrow">{{ today || 'Service desk' }}</p>
        <h1 class="ac-display mt-1 text-[30px] leading-tight text-ink">Operations dashboard</h1>
        <p class="mt-1 text-[12px] text-muted">
          {{ auth.user?.organizationName ?? 'Workspace' }} · signed in as
          {{ auth.user?.roles.join(', ') || '—' }}
        </p>
      </div>

      <UiButton @click="newCaseOpen = true">
        <ClipboardList class="size-4" aria-hidden="true" />
        New case
      </UiButton>
    </header>

    <UiPhaseNote
      body="The shell, navigation, theme and permissions layer are live. Dashboard bands stay empty until the reporting endpoints ship in phase 2; values show a dash, never an invented number."
    />

    <!-- Attention strip: one surface, divided, no cards. -->
    <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="attention-heading">
      <h2 id="attention-heading" class="sr-only">Needs attention</h2>
      <div class="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <NuxtLink
          v-for="item in attention"
          :key="item.label"
          :to="item.to"
          class="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-hover"
        >
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              {{ item.label }}
            </p>
            <p class="ac-mono mt-1 text-[22px] leading-7 text-ink">—</p>
            <p class="mt-0.5 max-w-[30ch] text-[11px] leading-4 text-muted">{{ item.hint }}</p>
          </div>
          <component :is="item.icon" class="mt-0.5 size-4 text-muted group-hover:text-ink" aria-hidden="true" />
        </NuxtLink>
      </div>
      <div class="border-t border-line bg-sunken px-4 py-2">
        <p class="text-[11px] text-muted">Counts populate from <code class="ac-mono">/reports/sla</code>, <code class="ac-mono">/dispatch/board</code> and <code class="ac-mono">/inventory/parts/low-stock</code>.</p>
      </div>
    </section>

    <div class="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <UiCard title="Today's schedule" description="Visits for the current business day.">
        <UiEmptyState
          title="No visits scheduled today"
          description="Dispatch bookings appear here with time, customer, technician and status. The board connects in phase 2."
          compact
        >
          <template #icon><CalendarDays class="size-5" /></template>
          <template #action>
            <UiButton to="/app/dispatch" variant="secondary" size="sm">Open dispatch</UiButton>
          </template>
        </UiEmptyState>
      </UiCard>

      <UiCard title="Oldest unassigned" description="Cases waiting for an owner.">
        <UiEmptyState
          title="Queue is empty"
          description="Unassigned cases surface here, oldest first, with priority and SLA state."
          compact
        >
          <template #icon><Inbox class="size-5" /></template>
        </UiEmptyState>
      </UiCard>
    </div>

    <UiCard title="Throughput" description="Derived from recorded events, for the selected range.">
      <dl class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div v-for="metric in throughput" :key="metric" class="border-l-2 border-line pl-3">
          <dt class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{{ metric }}</dt>
          <dd class="ac-mono mt-1 text-[24px] leading-8 text-ink">—</dd>
          <p class="text-[11px] text-muted">No reported data</p>
        </div>
      </dl>
    </UiCard>
  </div>

  <UiDialog v-model:open="newCaseOpen" title="New case" description="Case creation arrives with the service module in phase 2.">
    <div class="space-y-3 text-[13px] leading-6 text-ink-2">
      <p>
        The dialog, focus handling and keyboard behaviour are part of the shared UI kit. The form
        will be wired to <code class="ac-mono text-[12px]">POST /cases</code> when FORGE publishes
        the service module.
      </p>
      <p class="rounded-[var(--ac-radius-sm)] border border-line bg-sunken px-3 py-2 text-[12px] text-muted">
        Nothing is submitted from this build, so no case number is reserved and no audit row is
        written.
      </p>
    </div>
    <template #footer>
      <UiButton variant="secondary" @click="newCaseOpen = false">Close</UiButton>
    </template>
  </UiDialog>
</template>
