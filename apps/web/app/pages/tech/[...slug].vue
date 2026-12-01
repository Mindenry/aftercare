<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })

const route = useRoute()

useHead({ title: 'Not found' })
</script>

<template>
  <div class="mx-auto max-w-[680px]">
    <p class="ac-eyebrow">Technician workspace</p>
    <h1 class="mt-2 text-[30px] font-semibold leading-[36px] tracking-[-0.03em] text-ink sm:text-[34px] sm:leading-[40px]">
      This screen is not part of the workspace
    </h1>
    <p class="mt-2 max-w-[60ch] text-[14.5px] leading-[21px] text-ink-2">
      The job record holds the checklist, parts, photos, signature and sync state. The address you
      opened has nothing behind it.
    </p>
    <p class="mt-1 ac-mono text-[12.5px] leading-[18px] text-muted">{{ route.path }}</p>

    <div class="mt-5">
      <UiButton to="/tech" variant="secondary" class="min-h-11">
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to Today
      </UiButton>
    </div>
  </div>
</template>
