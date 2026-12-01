<script setup lang="ts">
import { ArrowLeft, Clock } from '@lucide/vue'

definePageMeta({ layout: 'tech', requiresAuth: true, surface: 'tech' })

const route = useRoute()

const title = computed(() => {
  const raw = Array.isArray(route.params.slug) ? route.params.slug.join(' / ') : String(route.params.slug ?? '')
  const last = raw.split('/').filter(Boolean).pop() ?? 'Screen'
  return last.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase())
})

useHead({ title: computed(() => title.value) })
</script>

<template>
  <div class="mx-auto max-w-[640px] py-4">
    <p class="ac-eyebrow">Technician workspace</p>
    <h1 class="ac-display mt-1 text-[28px] leading-tight text-ink">{{ title }}</h1>
    <p class="ac-mono mt-1 text-[12.5px] text-muted">{{ route.path }}</p>

    <UiCard class="mt-5" title="Scheduled for phase 2" description="The route and technician shell exist. The working screen does not yet.">
      <div class="flex items-start gap-3">
        <div class="grid size-9 shrink-0 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken text-muted">
          <Clock class="size-4" aria-hidden="true" />
        </div>
        <div class="space-y-2 text-[14px] leading-6 text-ink-2">
          <p>
            Job detail, checklist, parts, photos, signature and offline sync are specified in
            <code class="ac-mono text-[12.5px]">docs/design/SCREENS.md</code>. They connect to the work
            order endpoints in the follow-up assignment.
          </p>
          <p class="text-[12.5px] text-muted">No sample jobs are shown here.</p>
        </div>
      </div>

      <template #footer>
        <UiButton to="/tech" variant="secondary" size="sm">
          <ArrowLeft class="size-3.5" aria-hidden="true" />
          Back to today
        </UiButton>
      </template>
    </UiCard>
  </div>
</template>
