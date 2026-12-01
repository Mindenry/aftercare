<script setup lang="ts">
import { HardDrive, LogOut, ShieldCheck, Smartphone } from '@lucide/vue'
import { PWA_VERSION } from '~/composables/useOfflineCore'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })
useHead({ title: 'Account' })

const auth = useAuthStore()
const offline = useOfflineStore()
const connection = useConnection()
const api = useApi()
const { supported: swSupported } = useOfflineServiceWorker()

const technician = ref<Record<string, unknown> | null>(null)
const loading = ref(true)
const signingOut = ref(false)
const storageLabel = ref('')
const standalone = ref(false)

const profile = computed(() => technician.value ?? (offline.today?.technician as Record<string, unknown> | undefined) ?? null)

const storageText = computed(() => {
  const info = offline.storage
  if (!info) return 'Usage is not available in this browser'
  const used = info.usage > 1024 * 1024 ? `${(info.usage / 1024 / 1024).toFixed(1)} MB` : `${Math.round(info.usage / 1024)} KB`
  return `${used} used by cached jobs, photos and signatures`
})

async function load(): Promise<void> {
  loading.value = true
  await offline.hydrate()
  await offline.refreshStorage()
  if (navigator.onLine) {
    try {
      technician.value = await api.get<Record<string, unknown>>('/technicians/me', {
        suppressAuthRedirect: true,
      })
    } catch {
      technician.value = null
    }
  }
  storageLabel.value = storageText.value
  standalone.value = window.matchMedia('(display-mode: standalone)').matches
  loading.value = false
}

async function signOut(): Promise<void> {
  signingOut.value = true
  await offline.clearAll()
  await auth.logout()
  await navigateTo('/login')
}

onMounted(() => {
  connection.start()
  void load()
})
</script>

<template>
  <div class="mx-auto max-w-[680px] space-y-6">
    <UiPageHeader
      :title="auth.displayName || 'Technician'"
      eyebrow="Account"
      :description="auth.user?.email"
    >
      <template #actions>
        <span
          class="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-sunken text-[14.5px] font-semibold text-ink"
          aria-hidden="true"
        >
          {{ auth.initials || 'A' }}
        </span>
      </template>
    </UiPageHeader>

    <section class="ac-panel overflow-hidden" aria-labelledby="profile-heading">
      <h2 id="profile-heading" class="border-b border-line px-4 py-2.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        Technician record
      </h2>
      <UiSkeleton v-if="loading" height="52px" class="m-4" />
      <dl v-else-if="profile" class="ac-divide">
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Employee code</dt>
          <dd class="ac-mono text-right text-[14.5px] leading-[21px] text-ink">{{ profile.employeeCode ?? '—' }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Level</dt>
          <dd class="text-right text-[14.5px] leading-[21px] text-ink">{{ statusLabel(String(profile.level ?? '')) }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Status</dt>
          <dd class="text-right text-[14.5px] leading-[21px] text-ink">{{ statusLabel(String(profile.status ?? '')) }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Phone</dt>
          <dd class="text-right text-[14.5px] leading-[21px] text-ink">{{ profile.phone ?? 'Not set' }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Organisation</dt>
          <dd class="text-right text-[14.5px] leading-[21px] text-ink">{{ auth.user?.organizationName }}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-4 py-2.5">
          <dt class="text-[12.5px] leading-[18px] text-muted">Roles</dt>
          <dd class="text-right text-[14.5px] leading-[21px] text-ink">{{ (auth.user?.roles ?? []).map(statusLabel).join(', ') || '—' }}</dd>
        </div>
      </dl>
      <p v-else class="px-4 py-4 text-[14.5px] leading-[21px] text-ink-2">
        Your account is not linked to a technician record. Ask an administrator to assign the
        TECHNICIAN role and a technician profile.
      </p>
    </section>

    <section class="ac-panel px-4 py-3.5" aria-labelledby="device-heading">
      <h2 id="device-heading" class="flex items-center gap-1.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        <HardDrive class="size-4 text-muted" aria-hidden="true" />
        This device
      </h2>
      <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div>
          <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ offline.jobs.length }}</dd>
          <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Cached jobs</dt>
        </div>
        <div>
          <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ offline.pending }}</dd>
          <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Waiting to send</dt>
        </div>
        <div>
          <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ offline.counts.conflict }}</dd>
          <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Conflicts</dt>
        </div>
        <div>
          <dd class="ac-mono text-[20px] leading-[24px] text-ink">{{ offline.counts.failed }}</dd>
          <dt class="mt-0.5 text-[12.5px] leading-[18px] text-muted">Failed</dt>
        </div>
      </dl>
      <p class="mt-3 text-[14.5px] leading-[21px] text-ink-2">{{ storageLabel || storageText }}</p>
      <p class="mt-0.5 ac-mono text-[12.5px] leading-[18px] text-muted">
        Last sync: {{ offline.lastSyncAt ? formatDateTime(offline.lastSyncAt) : 'not yet' }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <UiButton to="/tech/sync" variant="secondary" size="sm" class="min-h-11">Open sync</UiButton>
      </div>
    </section>

    <section class="ac-panel px-4 py-3.5" aria-labelledby="pwa-heading">
      <h2 id="pwa-heading" class="flex items-center gap-1.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        <Smartphone class="size-4 text-muted" aria-hidden="true" />
        Installed app
      </h2>
      <p class="mt-2 text-[14.5px] leading-[21px] text-ink-2">
        {{ standalone ? 'Running as an installed app.' : 'Open the browser menu and choose “Add to Home Screen” or “Install app”.' }}
        Service worker: {{ swSupported ? 'supported' : 'not supported' }}. PWA shell {{ PWA_VERSION }}.
      </p>
      <p class="mt-2 text-[12.5px] leading-[18px] text-muted">
        iOS Safari has no background sync and no push in a web app. Queued work waits until you open
        the app. Android Chrome can wake the app after connectivity returns.
      </p>
    </section>

    <section class="ac-panel px-4 py-3.5" aria-labelledby="security-heading">
      <h2 id="security-heading" class="flex items-center gap-1.5 text-[14.5px] font-semibold leading-[21px] text-ink">
        <ShieldCheck class="size-4 text-muted" aria-hidden="true" />
        Privacy on device
      </h2>
      <p class="mt-2 text-[14.5px] leading-[21px] text-ink-2">
        Cached jobs and photos are readable by anyone who unlocks this phone and opens the app.
        Signing out clears them. Device encryption and a screen lock are required by the field
        policy.
      </p>
    </section>

    <div class="flex flex-col gap-2">
      <UiButton
        variant="secondary"
        block
        class="min-h-11"
        :loading="signingOut"
        @click="signOut"
      >
        <LogOut class="size-4" aria-hidden="true" />
        Sign out and clear this device
      </UiButton>
      <p class="text-center text-[12.5px] leading-[18px] text-muted">
        {{ connection.online ? 'Online' : 'Offline' }} · {{ auth.user?.organizationName }}
      </p>
    </div>
  </div>
</template>
