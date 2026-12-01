<script setup lang="ts">
import { ArrowLeft, Clock } from '@lucide/vue'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })

const route = useRoute()

const title = computed(() => {
  const raw = Array.isArray(route.params.slug) ? route.params.slug.join(' / ') : String(route.params.slug ?? '')
  const last = raw.split('/').filter(Boolean).pop() ?? 'Screen'
  return last.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase())
})

useHead({ title: computed(() => title.value) })
</script>

<template>
  <div class="mx-auto max-w-[720px] py-6">
    <p class="ac-eyebrow">Customer portal</p>
    <h1 class="mt-1 font-sans text-[20px] font-semibold leading-[28px] tracking-[-0.015em] text-ink">{{ title }}</h1>
    <p class="ac-mono mt-1 text-[12.5px] text-muted">{{ route.path }}</p>

    <UiCard class="mt-6" title="Scheduled for phase 2" description="The route and portal shell exist. The working screen does not yet.">
      <div class="flex items-start gap-3">
        <div class="grid size-9 shrink-0 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken text-muted">
          <Clock class="size-4" aria-hidden="true" />
        </div>
        <div class="space-y-2 text-[14px] leading-6 text-ink-2">
          <p>
            Product registration and request tracking are being prepared. This page will show
            the full record when it is available.
          </p>
          <p class="text-[12.5px] text-muted">
            No sample products or visits are shown, so nothing here can be mistaken for your data.
          </p>
        </div>
      </div>

      <template #footer>
        <UiButton to="/portal" variant="secondary" size="sm">
          <ArrowLeft class="size-3.5" aria-hidden="true" />
          Back to overview
        </UiButton>
      </template>
    </UiCard>
  </div>
</template>
