<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })

const route = useRoute()

const title = computed(() => {
  const raw = Array.isArray(route.params.slug) ? route.params.slug.join(' / ') : String(route.params.slug ?? '')
  const last = raw.split('/').filter(Boolean).pop() ?? 'Screen'
  return last.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase())
})

useHead({ title: computed(() => title.value) })
</script>

<template>
  <div class="max-w-[640px] py-4">
    <p class="ac-eyebrow">{{ title }}</p>
    <h1 class="mt-2 text-[30px] font-semibold leading-9 tracking-[-0.03em] text-ink">
      This screen is not part of the workspace
    </h1>
    <p class="mt-2 text-[13.5px] leading-5 text-muted">
      The link may be out of date. The record you are looking for is usually reachable from the
      inbox or a work order.
    </p>
    <p class="ac-mono mt-3 text-[12px] text-muted">{{ route.path }}</p>

    <div class="mt-6 flex flex-wrap gap-2">
      <UiButton to="/app/inbox" size="sm">Open the inbox</UiButton>
      <UiButton to="/app" variant="secondary" size="sm">
        <ArrowLeft class="size-3.5" :stroke-width="1.8" aria-hidden="true" />
        Operations
      </UiButton>
    </div>
  </div>
</template>
