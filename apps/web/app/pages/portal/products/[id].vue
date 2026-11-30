<script setup lang="ts">
import { Copy, QrCode } from '@lucide/vue'
import type { ProductDocumentRow, ProductRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()
const runtime = useRuntimeConfig()
const portalEnabled = () => Boolean(runtime.public.features.portalApi)

const productId = computed(() => String(route.params.id ?? ''))
const product = useDetail<ProductRow>(
  () => (productId.value ? `/portal/products/${productId.value}` : null),
  { enabled: portalEnabled },
)
const documents = usePagedList<ProductDocumentRow>({
  path: () => (productId.value ? `/portal/products/${productId.value}/documents` : '/portal/products'),
  query: () => ({ page: 1, pageSize: 25 }),
  enabled: portalEnabled,
})

useHead({ title: computed(() => product.data.value?.model?.name ?? 'Product') })
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

async function copyToken(): Promise<void> {
  const token = product.data.value?.qrToken
  if (!token) return
  try {
    await navigator.clipboard.writeText(token)
    toasts.push({ tone: 'success', title: 'QR token copied' })
  } catch {
    toasts.push({ tone: 'danger', title: 'Could not copy', message: token })
  }
}

async function download(document: ProductDocumentRow): Promise<void> {
  if (!document.file?.id) return
  try {
    const result = await api.get<{ url: string }>(`/files/${document.file.id}/download-url`)
    window.open(result.url, '_blank', 'noopener')
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Could not open document',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  }
}
</script>

<template>
  <div>
    <UiErrorState v-if="product.error.value" title="Could not load this product" :request-id="product.error.value.requestId" @retry="product.load" />

    <UiApiGap
      v-else-if="product.unavailable.value"
      feature="Product detail"
      endpoint="/portal/products/:id"
    />

    <div v-else-if="product.notFound.value" class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
      <UiEmptyState title="Product not available" description="It may not belong to your account, or this product is no longer available.">
        <template #action><UiButton to="/portal/products" variant="secondary">Back to products</UiButton></template>
      </UiEmptyState>
    </div>

    <div v-else-if="product.loading.value" class="space-y-3">
      <UiSkeleton width="180px" height="12px" />
      <UiSkeleton width="55%" height="30px" />
      <UiSkeleton width="100%" height="180px" />
    </div>

    <template v-else-if="product.data.value">
      <UiPageHeader
        :title="product.data.value.model?.name ?? product.data.value.sku"
        eyebrow="Product"
        back-to="/portal/products"
        back-label="Products"
      >
        <template #meta>
          <span class="ac-mono text-[12px] text-ink-2">{{ product.data.value.serialNumber }}</span>
          <UiStatusPill :tone="statusTone(product.data.value.warrantyStatus)" :dot="false">
            {{ product.data.value.warrantyStatus ? statusLabel(product.data.value.warrantyStatus) : 'No warranty' }}
          </UiStatusPill>
        </template>
      </UiPageHeader>

      <div class="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <UiCard title="Registration and warranty">
          <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="text-muted">SKU</dt><dd class="ac-mono text-ink">{{ product.data.value.sku }}</dd></div>
            <div><dt class="text-muted">Unit status</dt><dd class="text-ink">{{ statusLabel(product.data.value.status) }}</dd></div>
            <div><dt class="text-muted">Warranty start</dt><dd class="text-ink">{{ formatDate(product.data.value.registration?.warrantyStartDate, timezone) }}</dd></div>
            <div><dt class="text-muted">Warranty end</dt><dd class="text-ink">{{ formatDate(product.data.value.registration?.warrantyEndDate, timezone) }}</dd></div>
            <div><dt class="text-muted">Purchased</dt><dd class="text-ink">{{ formatDate(product.data.value.registration?.purchaseDate, timezone) }}</dd></div>
            <div><dt class="text-muted">Dealer</dt><dd class="text-ink">{{ product.data.value.registration?.dealerName ?? '—' }}</dd></div>
          </dl>

          <div class="mt-4 border-t border-line pt-3">
            <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Documents</p>
            <div v-if="documents.unavailable.value" class="mt-2 text-[12px] text-muted">
              Documents will appear here shortly.
            </div>
            <div v-else-if="documents.rows.value.length" class="mt-2 space-y-1">
              <button
                v-for="doc in documents.rows.value"
                :key="doc.id"
                type="button"
                class="block text-[12px] text-link hover:underline"
                @click="download(doc)"
              >
                {{ doc.title }} <span class="text-muted">· {{ statusLabel(doc.kind ?? 'file') }}</span>
              </button>
            </div>
            <p v-else class="mt-2 text-[12px] text-muted">No public documents for this model.</p>
          </div>
        </UiCard>

        <UiCard title="Unit QR">
          <div class="flex flex-col items-center gap-3 py-4 text-center">
            <div class="grid size-32 place-items-center rounded-[var(--ac-radius-md)] border border-dashed border-line-control bg-sunken">
              <QrCode class="size-10 text-muted" aria-hidden="true" />
            </div>
            <p class="text-[12px] leading-5 text-muted">
              QR image rendering needs a QR encoder package, which is not installed. The scannable
              token is shown below so it can be printed by the label workflow.
            </p>
            <code class="ac-mono max-w-full break-all rounded bg-sunken px-2 py-1 text-[11px] text-ink-2">
              {{ product.data.value.qrToken ?? 'No QR token assigned' }}
            </code>
            <UiButton v-if="product.data.value.qrToken" variant="secondary" size="sm" @click="copyToken">
              <Copy class="size-3.5" aria-hidden="true" />
              Copy token
            </UiButton>
          </div>
        </UiCard>
      </div>
    </template>
  </div>
</template>
