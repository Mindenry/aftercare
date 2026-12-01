<script setup lang="ts">
import { Search } from '@lucide/vue'
import type { ProductRow, RegistrationRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Register a product' })

const api = useApi()
const toasts = useToasts()
const runtime = useRuntimeConfig()
const portalEnabled = () => Boolean(runtime.public.features.portalApi)

const serial = ref('')
const lookingUp = ref(false)
const product = ref<ProductRow | null>(null)
const lookupError = ref('')
const form = reactive({ purchaseDate: '', dealerName: '', invoiceNumber: '' })
const submitting = ref(false)
const formError = ref('')
const fieldErrors = reactive<Record<string, string | undefined>>({})
const endpointMissing = ref(false)

async function lookup(): Promise<void> {
  lookupError.value = ''
  product.value = null
  if (!serial.value.trim()) {
    lookupError.value = 'Enter the serial number from the unit label.'
    return
  }
  lookingUp.value = true
  try {
    product.value = await api.get<ProductRow>('/products/lookup', { query: { serial: serial.value.trim() } })
  } catch (caught) {
    if (caught instanceof ApiClientError && caught.status === 404) {
      lookupError.value = 'No unit matches that serial number.'
    } else if (caught instanceof ApiClientError) {
      lookupError.value = caught.message
    }
  } finally {
    lookingUp.value = false
  }
}

async function submit(): Promise<void> {
  formError.value = ''
  if (!portalEnabled()) {
    endpointMissing.value = true
    formError.value = 'Product registration is being connected. Please try again later.'
    return
  }
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
  if (!product.value) fieldErrors.product = 'Look up the unit by serial first.'
  if (!form.purchaseDate) fieldErrors.purchaseDate = 'Enter the purchase date.'
  if (form.purchaseDate && new Date(form.purchaseDate) > new Date()) fieldErrors.purchaseDate = 'The purchase date cannot be in the future.'
  if (Object.keys(fieldErrors).length) return

  submitting.value = true
  try {
    await api.post<RegistrationRow>('/portal/registrations', {
      productId: product.value?.id,
      purchaseDate: form.purchaseDate,
      dealerName: form.dealerName.trim() || undefined,
      invoiceNumber: form.invoiceNumber.trim() || undefined,
    })
    toasts.push({ tone: 'success', title: 'Registration submitted', message: 'Warranty verification is pending.' })
    await navigateTo('/portal/products')
  } catch (caught) {
    if (caught instanceof ApiClientError) {
      if (caught.status === 404) {
        endpointMissing.value = true
        formError.value = 'Product registration is being connected. Please try again later.'
      } else if (caught.code === 'CONFLICT') {
        formError.value = 'This unit is already registered.'
      } else {
        formError.value = caught.message
      }
    } else {
      formError.value = 'The registration could not be submitted.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[640px]">
    <UiPageHeader
      title="Register a product"
      eyebrow="Customer portal"
      description="Attach an owned unit to your account. Warranty eligibility is checked when you submit."
      back-to="/portal/products"
      back-label="Products"
    />

    <UiApiGap
      v-if="endpointMissing || !portalEnabled()"
      class="mb-4"
      feature="Product registration"
      message="Registration will open here shortly. Nothing has been written by this form."
    />

    <UiCard>
      <form class="space-y-5" novalidate @submit.prevent="submit">
        <div v-if="formError" class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">
          {{ formError }}
        </div>

        <UiField label="Serial number" :error="fieldErrors.product || lookupError" required hint="Printed on the unit label or the installation record.">
          <div class="flex gap-2">
            <UiInput v-model="serial" placeholder="e.g. FTKM25-2025-0001" :invalid="Boolean(lookupError)" />
            <UiButton variant="secondary" :loading="lookingUp" @click="lookup">
              <Search class="size-3.5" aria-hidden="true" />
              Find
            </UiButton>
          </div>
        </UiField>

        <div v-if="product" class="rounded-[var(--ac-radius-md)] border border-success-line bg-success-bg p-3 text-[12.5px] text-success-fg">
          <p class="font-semibold">{{ product.model?.name ?? product.sku }}</p>
          <p class="ac-mono mt-0.5">{{ product.serialNumber }} · {{ statusLabel(product.status) }}</p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UiField label="Purchase date" :error="fieldErrors.purchaseDate" required>
            <UiInput v-model="form.purchaseDate" type="date" :invalid="Boolean(fieldErrors.purchaseDate)" />
          </UiField>
          <UiField label="Dealer" optional>
            <UiInput v-model="form.dealerName" placeholder="Where it was bought" />
          </UiField>
        </div>

        <UiField label="Invoice number" optional>
          <UiInput v-model="form.invoiceNumber" placeholder="From the receipt" />
        </UiField>

        <div class="flex items-center justify-between gap-3 border-t border-line pt-4">
          <p class="max-w-[38ch] text-[12.5px] leading-5 text-muted">
            Submitting creates a PENDING registration. Approval attaches the policy and dates.
          </p>
          <UiButton type="submit" :loading="submitting" :disabled="!product">Submit registration</UiButton>
        </div>
      </form>
    </UiCard>
  </div>
</template>
