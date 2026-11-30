<script setup lang="ts">
import { ArrowRight, CalendarDays, FileText, FolderOpen, Package } from '@lucide/vue'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Your products and service' })

const auth = useAuthStore()
const api = useApi()

const greeting = computed(() =>
  auth.user ? `Welcome back, ${auth.user.firstName}` : 'Welcome back',
)

const probe = ref<{ ok: boolean; latencyMs: number } | null>(null)
const probing = ref(false)

async function checkApi(): Promise<void> {
  probing.value = true
  const result = await api.probe()
  probe.value = { ok: result.ok, latencyMs: result.latencyMs }
  probing.value = false
}

onMounted(checkApi)
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="ac-eyebrow">Customer portal</p>
        <h1 class="ac-display mt-1 text-[30px] leading-tight text-ink">
          {{ greeting }}
        </h1>
        <p class="mt-1 text-[12px] text-muted">
          <span v-if="auth.user">{{ auth.user.organizationName }} · {{ auth.user.timezone }}</span>
          <span v-else>Loading your session…</span>
        </p>
      </div>

      <UiButton to="/portal/requests/new" variant="secondary">
        New request
        <ArrowRight class="size-4" aria-hidden="true" />
      </UiButton>
    </header>

    <UiPhaseNote />

    <UiCard title="Next visit" description="The earliest scheduled appointment, once bookings exist.">
      <UiEmptyState
        title="No visits scheduled"
        description="When a technician is booked, the date, time window and address appear here with a confirmation status."
        compact
      >
        <template #icon><CalendarDays class="size-5" /></template>
      </UiEmptyState>
    </UiCard>

    <div class="grid gap-4 lg:grid-cols-2">
      <UiCard title="Your products" description="Registration, serial number and warranty coverage.">
        <UiEmptyState
          title="No products registered yet"
          description="Products appear here after registration, with coverage dates and the model they belong to."
          compact
        >
          <template #icon><Package class="size-5" /></template>
        </UiEmptyState>
      </UiCard>

      <UiCard title="Open requests" description="Service cases you can follow without calling.">
        <UiEmptyState
          title="No open requests"
          description="Open a request when a product needs attention. You will see status changes and the assigned technician."
          compact
        >
          <template #icon><FolderOpen class="size-5" /></template>
        </UiEmptyState>
      </UiCard>
    </div>

    <UiCard title="Reports" description="Published service reports and repair summaries.">
      <UiEmptyState
        title="No reports yet"
        description="After a visit is inspected and signed off, the published report is listed here."
        compact
      >
        <template #icon><FileText class="size-5" /></template>
      </UiEmptyState>
    </UiCard>

    <UiCard title="Workspace" description="Live session facts, not sample data.">
      <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
        <div class="flex justify-between gap-4 border-b border-line pb-2 sm:block sm:border-0 sm:pb-0">
          <dt class="text-muted">Signed in as</dt>
          <dd class="text-right text-ink sm:mt-0.5 sm:text-left">{{ auth.user?.email ?? '—' }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-b border-line pb-2 sm:block sm:border-0 sm:pb-0">
          <dt class="text-muted">Organisation</dt>
          <dd class="text-right text-ink sm:mt-0.5 sm:text-left">{{ auth.user?.organizationName ?? '—' }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-b border-line pb-2 sm:block sm:border-0 sm:pb-0">
          <dt class="text-muted">Roles</dt>
          <dd class="text-right text-ink sm:mt-0.5 sm:text-left">
            {{ auth.user?.roles.join(', ') || '—' }}
          </dd>
        </div>
        <div class="flex items-center justify-between gap-4">
          <dt class="text-muted">API</dt>
          <dd class="flex items-center gap-2">
            <UiStatusPill v-if="probe?.ok" tone="success">Online</UiStatusPill>
            <UiStatusPill v-else-if="probe" tone="danger">Unreachable</UiStatusPill>
            <UiStatusPill v-else tone="neutral">Checking</UiStatusPill>
            <span v-if="probe?.ok" class="ac-mono text-[11px] text-muted">{{ probe.latencyMs }} ms</span>
            <button
              type="button"
              class="text-[11px] text-link underline-offset-4 hover:underline"
              :disabled="probing"
              @click="checkApi"
            >
              Check
            </button>
          </dd>
        </div>
      </dl>
    </UiCard>
  </div>
</template>
