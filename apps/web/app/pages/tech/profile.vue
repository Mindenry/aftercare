<script setup lang="ts">
import { HardDrive, LogOut, ShieldCheck, Smartphone, UserRound } from '@lucide/vue'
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
  <div class="mx-auto max-w-[640px] space-y-4">
    <header class="flex items-center gap-3">
      <span class="grid size-12 place-items-center rounded-full bg-accent-tint text-[15px] font-semibold text-accent-on-tint">
        {{ auth.initials || 'A' }}
      </span>
      <div class="min-w-0">
        <p class="ac-eyebrow">Account</p>
        <h1 class="ac-display mt-0.5 truncate text-[26px] leading-tight text-ink">
          {{ auth.displayName || 'Technician' }}
        </h1>
        <p class="truncate text-[12.5px] text-muted">{{ auth.user?.email }}</p>
      </div>
    </header>

    <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="profile-heading">
      <h2 id="profile-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <UserRound class="size-4" aria-hidden="true" />
        Technician record
      </h2>
      <UiSkeleton v-if="loading" height="52px" class="mt-3" />
      <dl v-else-if="profile" class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
        <div>
          <dt class="text-muted">Employee code</dt>
          <dd class="ac-mono mt-0.5 text-ink">{{ profile.employeeCode ?? '—' }}</dd>
        </div>
        <div>
          <dt class="text-muted">Level</dt>
          <dd class="mt-0.5 text-ink">{{ statusLabel(String(profile.level ?? '')) }}</dd>
        </div>
        <div>
          <dt class="text-muted">Status</dt>
          <dd class="mt-0.5 text-ink">{{ statusLabel(String(profile.status ?? '')) }}</dd>
        </div>
        <div>
          <dt class="text-muted">Phone</dt>
          <dd class="mt-0.5 text-ink">{{ profile.phone ?? 'Not set' }}</dd>
        </div>
        <div class="col-span-2">
          <dt class="text-muted">Organisation</dt>
          <dd class="mt-0.5 text-ink">{{ auth.user?.organizationName }}</dd>
        </div>
        <div class="col-span-2">
          <dt class="text-muted">Roles</dt>
          <dd class="mt-0.5 text-ink">{{ (auth.user?.roles ?? []).map(statusLabel).join(', ') || '—' }}</dd>
        </div>
      </dl>
      <p v-else class="mt-2 text-[12.5px] leading-5 text-muted">
        Your account is not linked to a technician record. Ask an administrator to assign the
        TECHNICIAN role and a technician profile.
      </p>
    </section>

    <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="device-heading">
      <h2 id="device-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <HardDrive class="size-4" aria-hidden="true" />
        This device
      </h2>
      <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
        <div>
          <dt class="text-muted">Cached jobs</dt>
          <dd class="mt-0.5 text-ink">{{ offline.jobs.length }}</dd>
        </div>
        <div>
          <dt class="text-muted">Waiting to send</dt>
          <dd class="mt-0.5 text-ink">{{ offline.pending }}</dd>
        </div>
        <div>
          <dt class="text-muted">Conflicts</dt>
          <dd class="mt-0.5 text-ink">{{ offline.counts.conflict }}</dd>
        </div>
        <div>
          <dt class="text-muted">Failed</dt>
          <dd class="mt-0.5 text-ink">{{ offline.counts.failed }}</dd>
        </div>
      </dl>
      <p class="mt-2 text-[12.5px] leading-5 text-muted">{{ storageLabel || storageText }}</p>
      <p class="mt-1 text-[12.5px] leading-5 text-muted">
        Last sync: {{ offline.lastSyncAt ? formatDateTime(offline.lastSyncAt) : 'not yet' }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <UiButton to="/tech/sync" variant="secondary" size="sm">Open sync</UiButton>
      </div>
    </section>

    <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="pwa-heading">
      <h2 id="pwa-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <Smartphone class="size-4" aria-hidden="true" />
        Installed app
      </h2>
      <p class="mt-2 text-[12.5px] leading-5 text-muted">
        {{ standalone ? 'Running as an installed app.' : 'Open the browser menu and choose “Add to Home Screen” or “Install app”.' }}
        Service worker: {{ swSupported ? 'supported' : 'not supported' }}. PWA shell {{ PWA_VERSION }}.
      </p>
      <p class="mt-2 text-[12.5px] leading-5 text-muted">
        iOS Safari has no background sync and no push in a web app. Queued work waits until you open
        the app. Android Chrome can wake the app after connectivity returns.
      </p>
    </section>

    <section class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4" aria-labelledby="security-heading">
      <h2 id="security-heading" class="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
        <ShieldCheck class="size-4" aria-hidden="true" />
        Privacy on device
      </h2>
      <p class="mt-2 text-[12.5px] leading-5 text-muted">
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
      <p class="text-center text-[12.5px] text-muted">
        {{ connection.online ? 'Online' : 'Offline' }} · {{ auth.user?.organizationName }}
      </p>
    </div>
  </div>
</template>
