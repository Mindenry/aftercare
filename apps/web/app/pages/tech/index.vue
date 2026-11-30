<script setup lang="ts">
import { CalendarDays, CircleCheck, MapPin, RefreshCw, WifiOff } from '@lucide/vue'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })
useHead({ title: 'Today' })

const auth = useAuthStore()
const api = useApi()

const today = ref('')
const probe = ref<{ ok: boolean; latencyMs: number; at: string } | null>(null)
const checking = ref(false)

async function checkConnection(): Promise<void> {
  checking.value = true
  const result = await api.probe()
  probe.value = {
    ok: result.ok,
    latencyMs: result.latencyMs,
    at: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
  }
  checking.value = false
}

onMounted(() => {
  today.value = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())
  void checkConnection()
})
</script>

<template>
  <div class="mx-auto max-w-[640px] space-y-5">
    <header class="flex items-start justify-between gap-3">
      <div>
        <p class="ac-eyebrow">{{ today || 'Field schedule' }}</p>
        <h1 class="ac-display mt-1 text-[28px] leading-tight text-ink">Today</h1>
        <p class="mt-1 text-[12px] text-muted">
          {{ auth.displayName || 'Technician' }} · no jobs scheduled
        </p>
      </div>

      <div class="flex items-center gap-1.5 rounded-full border border-line px-2 py-1 text-[11px]">
        <span
          class="size-1.5 rounded-full"
          :class="probe?.ok ? 'bg-success-fg' : probe ? 'bg-danger-fg' : 'bg-muted'"
          aria-hidden="true"
        />
        <span class="text-ink-2">
          <template v-if="probe?.ok">Synced {{ probe.at }}</template>
          <template v-else-if="probe">Offline</template>
          <template v-else>Checking</template>
        </span>
      </div>
    </header>

    <UiPhaseNote
      body="The technician shell is live and responsive. Today’s route, checklist, parts and signature screens connect in phase 2; this page shows no invented visits."
    />

    <!-- Next job -->
    <section
      class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4"
      aria-labelledby="next-job-heading"
    >
      <div class="flex items-center justify-between gap-3">
        <p id="next-job-heading" class="ac-eyebrow">Next up</p>
        <UiButton variant="quiet" size="sm" disabled title="Available when jobs load from the API">
          Start job
        </UiButton>
      </div>

      <div class="mt-4 flex flex-col items-start gap-3">
        <div class="grid size-11 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken text-muted">
          <CalendarDays class="size-5" aria-hidden="true" />
        </div>
        <div>
          <p class="text-[15px] font-semibold text-ink">No job assigned</p>
          <p class="mt-0.5 max-w-[42ch] text-[13px] leading-6 text-ink-2">
            Dispatch will place the next visit here with the address, warranty state and reserved
            parts.
          </p>
        </div>
      </div>
    </section>

    <!-- Later -->
    <section class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-surface" aria-labelledby="later-heading">
      <h2 id="later-heading" class="border-b border-line px-4 py-2.5 text-[12px] font-semibold text-ink">
        Later today
      </h2>
      <UiEmptyState
        title="Nothing later"
        description="Additional visits appear as 64px rows with time, job type, customer and status."
        compact
      />
    </section>

    <!-- Connection -->
    <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="connection-heading">
      <h2 id="connection-heading" class="text-[13px] font-semibold text-ink">Connection</h2>
      <p class="mt-0.5 text-[12px] leading-5 text-muted">
        Offline queueing and replay arrive with the sync module. This check talks to the live API.
      </p>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-[13px]">
          <CircleCheck v-if="probe?.ok" class="size-4 text-success-fg" aria-hidden="true" />
          <WifiOff v-if="probe && !probe.ok" class="size-4 text-danger-fg" aria-hidden="true" />
          <span v-if="probe?.ok" class="text-success-fg">API reachable</span>
          <span v-else-if="probe" class="text-danger-fg">API unreachable</span>
          <span v-else class="text-muted">Checking the API…</span>
          <span v-if="probe?.ok" class="ac-mono text-[11px] text-muted">{{ probe.latencyMs }} ms</span>
        </div>

        <UiButton variant="secondary" size="sm" :loading="checking" @click="checkConnection">
          <RefreshCw class="size-3.5" aria-hidden="true" />
          Check now
        </UiButton>
      </div>

      <div class="mt-3 flex items-start gap-2 rounded-[var(--ac-radius-sm)] border border-line bg-sunken px-3 py-2">
        <MapPin class="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
        <p class="text-[11px] leading-5 text-muted">
          Navigation and call buttons activate on a real job, using the service address and
          technician phone from the API.
        </p>
      </div>
    </section>
  </div>
</template>
