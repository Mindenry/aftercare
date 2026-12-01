<script setup lang="ts">
import type { UserRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Profile' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const profile = useDetail<UserRow>(() => '/users/me')
const form = reactive({ firstName: '', lastName: '', phone: '', timezone: '' })
const saving = ref(false)
const saveError = ref('')
const saved = ref(false)

watch(
  () => profile.data.value,
  (user) => {
    if (!user) return
    form.firstName = user.firstName ?? ''
    form.lastName = user.lastName ?? ''
    form.phone = user.phone ?? ''
    form.timezone = user.timezone ?? auth.user?.timezone ?? 'Asia/Bangkok'
  },
  { immediate: true },
)

async function save(): Promise<void> {
  saveError.value = ''
  saved.value = false
  if (!form.firstName.trim() || !form.lastName.trim()) {
    saveError.value = 'First and last name are required.'
    return
  }
  if (form.phone && !/^[\d+()\-\s]{6,32}$/.test(form.phone)) {
    saveError.value = 'Use a phone format the service desk can dial.'
    return
  }
  saving.value = true
  try {
    await api.patch('/users/me', {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      phone: form.phone.trim() || undefined,
      timezone: form.timezone,
    })
    toasts.push({ tone: 'success', title: 'Profile updated' })
    saved.value = true
    await auth.ensureSession(true)
    await profile.load()
  } catch (caught) {
    saveError.value = caught instanceof ApiClientError ? caught.message : 'The profile was not saved.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[720px]">
    <UiPageHeader title="Profile" eyebrow="Customer portal" description="Contact details used for visit notifications and service records." back-to="/portal" back-label="Overview" />

    <div v-if="profile.loading.value" class="space-y-3">
      <UiSkeleton width="100%" height="52px" />
      <UiSkeleton width="100%" height="52px" />
      <UiSkeleton width="100%" height="52px" />
    </div>

    <UiErrorState v-else-if="profile.error.value" title="Could not load your profile" :request-id="profile.error.value.requestId" @retry="profile.load" />

    <UiCard v-else title="Contact details">
      <form class="space-y-4" novalidate @submit.prevent="save">
        <div v-if="saveError" class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ saveError }}</div>
        <div v-if="saved" class="rounded-[var(--ac-radius-sm)] border border-success-line bg-success-bg px-3 py-2 text-[12.5px] text-success-fg" role="status">Saved.</div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UiField label="First name" required><UiInput v-model="form.firstName" autocomplete="given-name" /></UiField>
          <UiField label="Last name" required><UiInput v-model="form.lastName" autocomplete="family-name" /></UiField>
        </div>

        <UiField label="Email" hint="Email changes go through an invitation in this phase.">
          <UiInput :model-value="auth.user?.email ?? ''" disabled />
        </UiField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UiField label="Phone" optional><UiInput v-model="form.phone" type="tel" autocomplete="tel" /></UiField>
          <UiField label="Timezone" required hint="Used for visit times and notifications.">
            <UiInput v-model="form.timezone" />
          </UiField>
        </div>

        <div class="flex items-center justify-between border-t border-line pt-4">
          <p class="text-[12.5px] text-muted">Organisation: {{ auth.user?.organizationName }}</p>
          <UiButton type="submit" :loading="saving">Save changes</UiButton>
        </div>
      </form>
    </UiCard>
  </div>
</template>
