<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { Package, Search } from '@lucide/vue'
import type { ProductRow } from '~/types/api'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Products' })

const search = ref('')
const debouncedSearch = refDebounced(search, 300)
const page = ref(1)
const pageSize = ref(25)
const auth = useAuthStore()
const runtime = useRuntimeConfig()
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const products = usePagedList<ProductRow>({
  path: () => '/portal/products',
  query: () => ({ page: page.value, pageSize: pageSize.value, ...(debouncedSearch.value ? { search: debouncedSearch.value } : {}) }),
  enabled: () => Boolean(runtime.public.features.portalApi),
})

watch(debouncedSearch, () => {
  page.value = 1
})
watch(pageSize, () => {
  page.value = 1
})
</script>

<template>
  <div>
    <UiPageHeader title="Products" eyebrow="Customer portal" description="Products registered to you, with their current warranty state.">
      <template #meta>
        <span class="ac-mono text-[12.5px] text-muted">{{ products.meta.value.total }} products</span>
      </template>
      <template #actions>
        <UiButton to="/portal/register-product" variant="secondary" size="sm">Register a product</UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 max-w-md">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <UiInput v-model="search" placeholder="Model, SKU or serial" class="pl-9" aria-label="Search products" />
      </div>
    </div>

    <UiApiGap v-if="products.unavailable.value" feature="Your products" endpoint="/portal/products" />
    <UiErrorState v-else-if="products.error.value" title="Could not load products" :request-id="products.error.value.requestId" @retry="products.load" />

    <div v-else-if="products.loading.value" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <UiSkeleton v-for="i in 6" :key="i" height="112px" rounded="md" />
    </div>

    <template v-else-if="products.rows.value.length">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <NuxtLink
          v-for="product in products.rows.value"
          :key="product.id"
          :to="`/portal/products/${product.id}`"
          class="group rounded-[var(--ac-radius-md)] border border-line-default bg-surface p-4 transition-colors hover:border-line-strong"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-[14px] font-semibold text-ink group-hover:text-ink">{{ product.model?.name ?? product.sku }}</p>
              <p class="ac-mono mt-0.5 text-[12.5px] text-muted">{{ product.serialNumber }}</p>
            </div>
            <UiStatusPill :tone="statusTone(product.warrantyStatus)" :dot="false">
              {{ product.warrantyStatus ? statusLabel(product.warrantyStatus) : 'No cover' }}
            </UiStatusPill>
          </div>
          <p v-if="product.registration?.warrantyEndDate" class="mt-3 text-[12.5px] text-muted">
            Covered until <span class="text-ink">{{ formatDate(product.registration.warrantyEndDate, timezone) }}</span>
          </p>
          <p v-else class="mt-3 text-[12.5px] text-muted">No active warranty registration.</p>
        </NuxtLink>
      </div>

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="products.meta.value.total" />
    </template>

    <UiEmptyState
      v-else
      title="No products registered yet"
      description="Register a product with its serial number and purchase date. Warranty eligibility is checked when you submit."
    >
      <template #icon><Package class="size-5" /></template>
      <template #action><UiButton to="/portal/register-product" variant="secondary">Register a product</UiButton></template>
    </UiEmptyState>
  </div>
</template>
