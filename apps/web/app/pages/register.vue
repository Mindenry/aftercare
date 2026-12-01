<script setup lang="ts">
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'auth', guestOnly: true, surface: 'auth' })
useHead({ title: 'Create an organisation' })

const auth = useAuthStore()
const api = useApi()

const form = reactive({
  organizationName: '',
  organizationSlug: '',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  timezone: 'Asia/Bangkok',
  currency: 'THB',
})

const showPassword = ref(false)
const submitting = ref(false)
const formError = ref('')
const fieldErrors = reactive<Record<string, string | undefined>>({})
const apiState = ref<'checking' | 'ready' | 'down'>('checking')
const slugSuggestions = ref<string[]>([])

const passwordChecks = computed(() => [
  { label: 'At least 12 characters', met: form.password.length >= 12 },
  { label: 'At most 128 characters', met: form.password.length <= 128 },
])

const slugPreview = computed(
  () => form.organizationSlug || slugify(form.organizationName) || 'your-organisation',
)

const passwordValid = computed(() => passwordChecks.value.every((check) => check.met))

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

async function probeApi(): Promise<void> {
  apiState.value = 'checking'
  const probe = await api.probe()
  apiState.value = probe.ok ? 'ready' : 'down'
}

function validate(): boolean {
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[key]

  if (form.organizationName.trim().length < 2) {
    fieldErrors.organizationName = 'Enter the organisation name (2 characters or more).'
  }
  if (form.organizationSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.organizationSlug)) {
    fieldErrors.organizationSlug = 'Use lowercase letters, numbers and single hyphens.'
  }
  if (!form.firstName.trim()) fieldErrors.firstName = 'Enter your first name.'
  if (!form.lastName.trim()) fieldErrors.lastName = 'Enter your last name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    fieldErrors.email = 'Enter a valid email address.'
  }
  if (!passwordValid.value) fieldErrors.password = 'Use a password of 12 to 128 characters.'
  if (!/^[A-Z]{3}$/.test(form.currency)) fieldErrors.currency = 'Use a three-letter currency code.'

  return Object.keys(fieldErrors).length === 0
}

async function submit(): Promise<void> {
  formError.value = ''
  slugSuggestions.value = []
  if (!validate()) return

  submitting.value = true
  try {
    await auth.register({
      organizationName: form.organizationName.trim(),
      organizationSlug: form.organizationSlug || undefined,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      password: form.password,
      timezone: form.timezone,
      currency: form.currency,
    })

    useToasts().push({
      tone: 'success',
      title: 'Organisation created',
      message: 'You are signed in as the owner.',
    })
    await navigateTo('/app')
  } catch (error) {
    if (!(error instanceof ApiClientError)) {
      formError.value = 'The account could not be created. Try again.'
      return
    }

    if (error.network) {
      apiState.value = 'down'
      formError.value = "We can't reach AFTERCARE right now. Check your connection and try again."
      return
    }

    if (error.status === 409) {
      const base = slugPreview.value
      fieldErrors.organizationSlug = 'That address is taken.'
      slugSuggestions.value = [`${base}-2`, `${base}-service`]
      return
    }

    if (error.code === 'VALIDATION_FAILED') {
      formError.value = error.message || 'Check the details and try again.'
      return
    }

    formError.value = error.message
  } finally {
    submitting.value = false
  }
}

onMounted(probeApi)
</script>

<template>
  <div>
    <h1 class="ac-display ac-text-display-sm text-ink">Create your organisation</h1>
    <p class="mt-2 text-[13.5px] leading-6 text-ink-2">
      One workspace for warranty, service and field operations. You become the owner.
    </p>

    <div
      v-if="apiState === 'down'"
      class="mt-5 rounded-[var(--ac-radius-md)] border border-warning-line bg-warning-bg p-3 text-[12.5px] leading-5 text-warning-fg"
      role="status"
    >
      <p class="font-semibold">AFTERCARE can't be reached right now.</p>
      <p class="mt-0.5">
        Check your connection and try again. No account is created until the request succeeds.
      </p>
      <UiButton variant="secondary" size="sm" class="mt-2" @click="probeApi">Retry connection</UiButton>
    </div>

    <form class="mt-6 space-y-6 ac-auth-form" novalidate @submit.prevent="submit">
      <div
        v-if="formError"
        class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] leading-5 text-danger-fg"
        role="alert"
      >
        {{ formError }}
      </div>

      <fieldset class="space-y-4">
        <legend class="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">
          Organisation
        </legend>

        <UiField label="Organisation name" :error="fieldErrors.organizationName" required>
          <UiInput
            v-model="form.organizationName"
            autocomplete="organization"
            placeholder="Meridian Home Services"
            :invalid="Boolean(fieldErrors.organizationName)"
            :disabled="submitting"
          />
        </UiField>

        <UiField
          label="Organisation address"
          hint="Leave blank to derive it from the name."
          optional
          :error="fieldErrors.organizationSlug"
        >
          <UiInput
            v-model="form.organizationSlug"
            autocomplete="off"
            placeholder="meridian-home-services"
            :invalid="Boolean(fieldErrors.organizationSlug)"
            :disabled="submitting"
          />
        </UiField>

        <p class="ac-mono -mt-1 text-[12.5px] text-muted">aftercare.app/{{ slugPreview }}</p>

        <div v-if="slugSuggestions.length" class="flex flex-wrap items-center gap-2">
          <span class="text-[12.5px] text-muted">Try:</span>
          <button
            v-for="suggestion in slugSuggestions"
            :key="suggestion"
            type="button"
            class="rounded-[var(--ac-radius-xs)] border border-line-control px-1.5 py-0.5 text-[12.5px] text-ink-2 hover:bg-hover"
            @click="form.organizationSlug = suggestion; slugSuggestions = []"
          >
            {{ suggestion }}
          </button>
        </div>
      </fieldset>

      <fieldset class="space-y-4">
        <legend class="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">
          Your details
        </legend>

        <div class="grid gap-4 sm:grid-cols-2">
          <UiField label="First name" :error="fieldErrors.firstName" required>
            <UiInput
              v-model="form.firstName"
              autocomplete="given-name"
              :invalid="Boolean(fieldErrors.firstName)"
              :disabled="submitting"
            />
          </UiField>
          <UiField label="Last name" :error="fieldErrors.lastName" required>
            <UiInput
              v-model="form.lastName"
              autocomplete="family-name"
              :invalid="Boolean(fieldErrors.lastName)"
              :disabled="submitting"
            />
          </UiField>
        </div>

        <UiField label="Work email" :error="fieldErrors.email" required>
          <UiInput
            v-model="form.email"
            type="email"
            autocomplete="email"
            placeholder="you@company.com"
            :invalid="Boolean(fieldErrors.email)"
            :disabled="submitting"
          />
        </UiField>
      </fieldset>

      <fieldset class="space-y-3">
        <legend class="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">
          Security
        </legend>

        <UiField label="Password" :error="fieldErrors.password" required>
          <div class="relative">
            <UiInput
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              class="pr-10"
              :invalid="Boolean(fieldErrors.password)"
              :disabled="submitting"
            />
            <button
              type="button"
              class="ac-target absolute right-1 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-[12.5px] text-muted hover:text-ink"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? 'Hide' : 'Show' }}
            </button>
          </div>
        </UiField>

        <ul class="space-y-1" aria-live="polite">
          <li
            v-for="check in passwordChecks"
            :key="check.label"
            class="flex items-center gap-1.5 text-[12.5px]"
            :class="check.met ? 'text-success-fg' : 'text-muted'"
          >
            <span
              class="size-1.5 rounded-full"
              :class="check.met ? 'bg-success-fg' : 'bg-[var(--ac-border-control)]'"
              aria-hidden="true"
            />
            {{ check.label }}
          </li>
        </ul>
      </fieldset>

      <fieldset class="space-y-4">
        <legend class="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-muted">
          Locale
        </legend>

        <div class="grid gap-4 sm:grid-cols-2">
          <UiField label="Timezone" hint="SLA clocks use this calendar.">
            <UiInput v-model="form.timezone" autocomplete="off" :disabled="submitting" />
          </UiField>
          <UiField label="Currency" :error="fieldErrors.currency">
            <UiInput v-model="form.currency" :maxlength="3" autocomplete="off" :disabled="submitting" />
          </UiField>
        </div>
      </fieldset>

      <div class="space-y-3">
        <UiButton type="submit" size="lg" block :loading="submitting" :disabled="submitting">
          Create account
        </UiButton>
        <p class="text-[12.5px] leading-5 text-muted">
          By creating an account you accept the service terms and privacy notice. Your role starts
          as organisation owner.
        </p>
      </div>
    </form>

    <p class="mt-5 text-[12.5px] text-ink-2">
      Already have a workspace?
      <NuxtLink to="/login" class="text-link underline-offset-4 hover:underline">Sign in</NuxtLink>
    </p>
  </div>
</template>
