<script setup lang="ts">
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'auth', surface: 'auth' })
useHead({ title: 'Reset your password' })

const api = useApi()

const email = ref('')
const organizationSlug = ref('')
const showOrganization = ref(false)
const submitting = ref(false)
const fieldError = ref('')
const formError = ref('')
const accepted = ref(false)
const apiDown = ref(false)

async function submit(): Promise<void> {
  fieldError.value = ''
  formError.value = ''
  apiDown.value = false

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    fieldError.value = 'Enter a valid email address.'
    return
  }

  submitting.value = true
  try {
    await api.post('/auth/forgot-password', {
      email: email.value.trim(),
      organizationSlug: showOrganization.value && organizationSlug.value ? organizationSlug.value : undefined,
    })
    accepted.value = true
  } catch (error) {
    if (error instanceof ApiClientError && error.network) {
      apiDown.value = true
      formError.value = "We can't reach AFTERCARE right now. Check your connection and try again."
    } else if (error instanceof ApiClientError) {
      formError.value = error.message
    } else {
      formError.value = 'The request failed. Try again.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="ac-display ac-text-display-sm text-ink">Reset your password</h1>

    <div v-if="accepted" class="mt-4 space-y-4">
      <div
        class="rounded-[var(--ac-radius-md)] border border-success-line bg-success-bg p-3 text-[12.5px] leading-5 text-success-fg"
        role="status"
      >
        If that address belongs to an account, a reset link is on its way. The link expires after
        one hour.
      </div>
      <UiButton to="/login" variant="secondary" block>Back to sign in</UiButton>
    </div>

    <template v-else>
      <p class="mt-2 text-[13.5px] leading-6 text-ink-2">
        Enter the email on your account. The response is the same whether or not the address is
        registered.
      </p>

      <form class="mt-6 space-y-4 ac-auth-form" novalidate @submit.prevent="submit">
        <div
          v-if="formError"
          class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] leading-5 text-danger-fg"
          role="alert"
        >
          {{ formError }}
        </div>

        <UiField label="Email" :error="fieldError" required>
          <UiInput
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="you@company.com"
            :invalid="Boolean(fieldError)"
            :disabled="submitting"
          />
        </UiField>

        <UiField
          v-if="showOrganization"
          label="Organisation address"
          optional
          hint="Only needed when the same email exists in more than one workspace."
        >
          <UiInput v-model="organizationSlug" autocomplete="organization" :disabled="submitting" />
        </UiField>

        <button
          type="button"
          class="ac-target rounded text-[12.5px] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
          @click="showOrganization = !showOrganization"
        >
          I belong to more than one organisation
        </button>

        <UiButton type="submit" size="lg" block :loading="submitting" :disabled="submitting">
          Send reset link
        </UiButton>
      </form>

      <p class="mt-4 text-[12.5px] text-ink-2">
        <NuxtLink to="/login" class="text-link underline-offset-4 hover:underline">Back to sign in</NuxtLink>
      </p>
    </template>
  </div>
</template>
