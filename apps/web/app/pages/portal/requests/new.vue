<script setup lang="ts">
import { Paperclip, X } from '@lucide/vue'
import { CASE_CATEGORIES } from '@aftercare/shared'
import type { CaseRow, ProductRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'New request' })

const api = useApi()
const toasts = useToasts()
const uploader = useUpload()
const runtime = useRuntimeConfig()
const portalEnabled = () => Boolean(runtime.public.features.portalApi)

const products = usePagedList<ProductRow>({
  path: () => '/portal/products',
  query: () => ({ page: 1, pageSize: 100 }),
  enabled: portalEnabled,
})

const form = reactive({
  productId: '',
  category: 'REPAIR',
  subject: '',
  description: '',
})
const files = ref<Array<{ fileId: string; name: string }>>([])
const uploading = ref(false)
const submitting = ref(false)
const formError = ref('')
const endpointMissing = ref(false)
const fieldErrors = reactive<Record<string, string | undefined>>({})

const categoryOptions = CASE_CATEGORIES.map((value) => ({ value, label: statusLabel(value) }))
const productOptions = computed(() =>
  products.rows.value.map((product) => ({
    value: product.id,
    label: `${product.model?.name ?? product.sku} · ${product.serialNumber}`,
  })),
)

async function onFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  if (!input.files?.length) return
  uploading.value = true
  try {
    for (const file of Array.from(input.files)) {
      if (file.size > 10 * 1024 * 1024) {
        throw new ApiClientError({ code: 'VALIDATION_FAILED', message: `${file.name} is larger than 10 MB.`, status: 400 })
      }
      files.value.push(await uploader.upload(file, 'case-attachment'))
    }
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Attachment failed',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  } finally {
    uploading.value = false
    input.value = ''
  }
}

function removeFile(index: number): void {
  files.value.splice(index, 1)
}

async function submit(): Promise<void> {
  formError.value = ''
  if (!portalEnabled()) {
    endpointMissing.value = true
    formError.value = 'Request submission is being connected. Please try again later.'
    return
  }
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
  if (form.subject.trim().length < 3) fieldErrors.subject = 'Describe the problem in at least 3 characters.'
  if (form.subject.length > 200) fieldErrors.subject = 'Keep the subject under 200 characters.'
  if (!form.description.trim()) fieldErrors.description = 'Add the details the technician needs.'
  if (Object.keys(fieldErrors).length) return

  submitting.value = true
  try {
    await api.post<CaseRow>('/portal/cases', {
      ...(form.productId ? { productId: form.productId } : {}),
      subject: form.subject.trim(),
      description: form.description.trim(),
      category: form.category,
      attachmentFileIds: files.value.map((file) => file.fileId),
    })
    toasts.push({ tone: 'success', title: 'Request submitted' })
    await navigateTo('/portal/cases')
  } catch (caught) {
    if (caught instanceof ApiClientError) {
      if (caught.status === 404) {
        endpointMissing.value = true
        formError.value = 'Request submission is being connected. Please try again later.'
      } else if (caught.code === 'CONFLICT') {
        formError.value = 'An open request already exists for this product and category. Follow that one instead.'
      } else {
        formError.value = caught.message
      }
    } else {
      formError.value = 'The request could not be submitted.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[680px]">
    <UiPageHeader
      title="New request"
      eyebrow="Customer portal"
      description="Tell us what the product is doing. The service desk triages every request before a visit is booked."
      back-to="/portal"
      back-label="Overview"
    />

    <UiApiGap
      v-if="endpointMissing || !portalEnabled()"
      class="mb-4"
      feature="Request submission"
      message="Requests will open here shortly. Nothing was created."
    />

    <UiCard>
      <form class="space-y-5" novalidate @submit.prevent="submit">
        <div v-if="formError" class="rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">
          {{ formError }}
        </div>

        <UiField label="Product" optional hint="Leave blank when the issue is not tied to one unit.">
          <UiSelect v-model="form.productId" :options="productOptions" placeholder="Choose a product" />
          <p v-if="products.unavailable.value" class="mt-1 text-[12.5px] text-warning-fg">
            Your product list will appear here shortly. You can submit the request without choosing a product.
          </p>
        </UiField>

        <UiField label="Category" required>
          <UiSelect v-model="form.category" :options="categoryOptions" placeholder="What kind of request?" />
        </UiField>

        <UiField label="Subject" :error="fieldErrors.subject" required>
          <UiInput v-model="form.subject" placeholder="e.g. Air conditioner is not cooling" :invalid="Boolean(fieldErrors.subject)" />
        </UiField>

        <UiField label="What is happening?" :error="fieldErrors.description" required>
          <UiTextarea v-model="form.description" :rows="5" placeholder="When it started, error codes, noises, anything tried…" :invalid="Boolean(fieldErrors.description)" />
        </UiField>

        <div>
          <p class="text-[14px] font-medium text-ink-2">Attachments</p>
          <p class="text-[12.5px] text-muted">Photos or a short video still, up to 10 MB each.</p>
          <label class="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-[var(--ac-radius-sm)] border border-line-control px-3 py-1.5 text-[12.5px] text-ink-2 hover:bg-hover">
            <Paperclip class="size-3.5" aria-hidden="true" />
            {{ uploading ? 'Uploading…' : 'Add files' }}
            <input type="file" multiple class="sr-only" accept="image/*,application/pdf" :disabled="uploading" @change="onFiles" />
          </label>

          <ul v-if="files.length" class="mt-2 space-y-1">
            <li v-for="(file, index) in files" :key="file.fileId" class="flex items-center justify-between gap-2 rounded border border-line px-2 py-1 text-[12.5px] text-ink-2">
              <span class="truncate">{{ file.name }}</span>
              <button type="button" class="text-muted hover:text-danger-fg" aria-label="Remove attachment" @click="removeFile(index)">
                <X class="size-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>

        <div class="flex items-center justify-end border-t border-line pt-4">
          <UiButton type="submit" :loading="submitting">Submit request</UiButton>
        </div>
      </form>
    </UiCard>
  </div>
</template>
