<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'auth', guestOnly: true, surface: 'auth' })
useHead({ title: 'Sign in' })

const auth = useAuthStore()
const api = useApi()
const route = useRoute()

const form = reactive({ email: '', password: '' })
const organizationSlug = ref('')
const showOrganization = ref(false)
const showPassword = ref(false)
const submitting = ref(false)
const formError = ref('')
const isDev = import.meta.dev
const fieldErrors = reactive<{ email?: string; password?: string; organizationSlug?: string }>({})

const apiState = ref<'checking' | 'ready' | 'down'>('checking')
const apiLatency = ref<number | null>(null)
const retryIn = ref(0)
let retryTimer: number | undefined

const disabled = computed(() => submitting.value || retryIn.value > 0)

async function probeApi(): Promise<void> {
  apiState.value = 'checking'
  const probe = await api.probe()
  apiState.value = probe.ok ? 'ready' : 'down'
  apiLatency.value = probe.ok ? probe.latencyMs : null
}

function validate(): boolean {
  fieldErrors.email = undefined
  fieldErrors.password = undefined
  fieldErrors.organizationSlug = undefined

  if (!form.email.trim()) fieldErrors.email = 'Enter your email address.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    fieldErrors.email = 'Enter a valid email address.'
  }
  if (!form.password) fieldErrors.password = 'Enter your password.'
  if (showOrganization.value && organizationSlug.value && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(organizationSlug.value)) {
    fieldErrors.organizationSlug = 'Use lowercase letters, numbers and single hyphens.'
  }

  return !fieldErrors.email && !fieldErrors.password && !fieldErrors.organizationSlug
}

function startRetryCountdown(seconds = 30): void {
  retryIn.value = seconds
  window.clearInterval(retryTimer)
  retryTimer = window.setInterval(() => {
    retryIn.value -= 1
    if (retryIn.value <= 0) window.clearInterval(retryTimer)
  }, 1000)
}

function revealOrganization(message: string): void {
  showOrganization.value = true
  fieldErrors.organizationSlug = message
}

async function submit(): Promise<void> {
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    await auth.login({
      email: form.email.trim(),
      password: form.password,
      organizationSlug: showOrganization.value && organizationSlug.value ? organizationSlug.value : undefined,
    })

    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const target = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : auth.defaultRoute
    await navigateTo(target)
  } catch (error) {
    if (!(error instanceof ApiClientError)) {
      formError.value = 'The sign-in request failed. Try again.'
      return
    }

    if (error.network) {
      apiState.value = 'down'
      formError.value = "We can't reach AFTERCARE right now. Check your connection and try again."
      return
    }

    if (error.status === 429 || error.code === 'RATE_LIMITED') {
      startRetryCountdown(30)
      formError.value = 'Too many attempts. Try again shortly.'
      return
    }

    if (error.code === 'VALIDATION_FAILED') {
      const message = String(error.message ?? '')
      if (/organi[sz]ation/i.test(message)) {
        revealOrganization('This email belongs to more than one organisation.')
      } else {
        formError.value = message || 'Check the details and try again.'
      }
      return
    }

    if (error.code === 'INVALID_CREDENTIALS') {
      formError.value = 'Email or password is incorrect.'
      return
    }

    formError.value = error.message
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await probeApi()
  if (apiState.value === 'ready') {
    try {
      await api.ensureCsrf()
    } catch {
      // The login endpoint is CSRF-exempt; a missing token only matters after sign-in.
    }
  }
})

onBeforeUnmount(() => {
  window.clearInterval(retryTimer)
})
</script>

<template>
  <div>
    <h1 class="ac-display ac-text-display-sm text-ink">Sign in</h1>
    <p class="mt-2 max-w-[34ch] text-[13px] leading-6 text-ink-2">
      Use the work email your organisation has on file. One sign-in opens the console,
      customer portal or field workspace your role allows.
    </p>

    <div
      v-if="apiState === 'down'"
      class="mt-5 rounded-[var(--ac-radius-sm)] border border-warning-line bg-warning-bg p-3 text-[12px] leading-5 text-warning-fg"
      role="status"
    >
      <p class="font-semibold">AFTERCARE can't be reached right now.</p>
      <p class="mt-0.5">
        Check your connection and try again. Nothing was submitted and no session was created.
      </p>
      <UiButton variant="secondary" size="sm" class="mt-2" @click="probeApi">
        Retry connection
      </UiButton>
    </div>

    <p v-else-if="apiState === 'ready' && isDev" class="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
      <span class="size-1.5 rounded-full bg-success-fg" aria-hidden="true" />
      API online<span v-if="apiLatency !== null" class="ac-mono"> · {{ apiLatency }} ms</span>
    </p>

    <form class="ac-auth-form mt-7 space-y-4" novalidate @submit.prevent="submit">
      <div
        v-if="formError"
        class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12px] leading-5 text-danger-fg"
        role="alert"
      >
        {{ formError }}
        <span v-if="retryIn > 0" class="ac-mono"> ({{ retryIn }}s)</span>
      </div>

      <UiField label="Email" :error="fieldErrors.email" required>
        <UiInput
          v-model="form.email"
          type="email"
          autocomplete="username"
          placeholder="you@company.com"
          :invalid="Boolean(fieldErrors.email)"
          :disabled="submitting"
          size="lg"
        />
      </UiField>

      <UiField label="Password" :error="fieldErrors.password" required>
        <div class="relative">
          <UiInput
            v-model="form.password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="Your password"
            class="pr-10"
            :invalid="Boolean(fieldErrors.password)"
            :disabled="submitting"
            size="lg"
          />
          <button
            type="button"
            class="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-muted transition-colors hover:text-ink"
            :aria-label="showPassword ? 'Hide password' : 'Show password'"
            :aria-pressed="showPassword"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="size-4" aria-hidden="true" />
            <Eye v-else class="size-4" aria-hidden="true" />
          </button>
        </div>
      </UiField>

      <div v-if="showOrganization">
        <UiField
          label="Organisation address"
          hint="The slug from your workspace URL, for example meridian-home-services."
          :error="fieldErrors.organizationSlug"
          required
        >
          <UiInput
            v-model="organizationSlug"
            autocomplete="organization"
            placeholder="meridian-home-services"
            :invalid="Boolean(fieldErrors.organizationSlug)"
            :disabled="submitting"
            size="lg"
          />
        </UiField>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          class="ac-target rounded text-[12px] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
          @click="showOrganization = !showOrganization"
        >
          Use a different organisation
        </button>
        <NuxtLink to="/forgot-password" class="ac-target text-[12px] text-link underline-offset-4 hover:underline">
          Forgot password?
        </NuxtLink>
      </div>

      <UiButton type="submit" size="lg" block :loading="submitting" :disabled="disabled">
        Sign in
      </UiButton>
    </form>

    <p class="mt-5 text-[12px] leading-5 text-ink-2">
      New to AFTERCARE?
      <NuxtLink to="/register" class="ac-target text-link underline-offset-4 hover:underline">Create an organisation</NuxtLink>
    </p>

    <p class="mt-8 border-t border-line pt-4 text-[11px] leading-5 text-muted">
      Access is managed by your organisation. If your account is suspended, contact your service
      manager.
    </p>
  </div>
</template>
