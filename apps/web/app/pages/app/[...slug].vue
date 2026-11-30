<script setup lang="ts">
import { ArrowLeft, Clock } from '@lucide/vue'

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
  <div class="mx-auto max-w-[720px] py-6">
    <p class="ac-eyebrow">Operations console</p>
    <h1 class="ac-display mt-1 text-[30px] leading-tight text-ink">{{ title }}</h1>
    <p class="ac-mono mt-1 text-[11px] text-muted">{{ route.path }}</p>

    <UiCard class="mt-6" title="Scheduled for phase 2" description="The route, shell and permissions boundary exist. The working screen does not yet.">
      <div class="flex items-start gap-3">
        <div class="grid size-9 shrink-0 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken text-muted">
          <Clock class="size-4" aria-hidden="true" />
        </div>
        <div class="space-y-2 text-[13px] leading-6 text-ink-2">
          <p>
            This build delivers the application shell, design tokens, shared UI kit, session
            handling and the three surface layouts. This screen is listed in
            <code class="ac-mono text-[12px]">docs/design/SCREENS.md</code> and will be built against
            the API contract in the follow-up assignment.
          </p>
          <p class="text-[12px] text-muted">
            No sample rows, counts or case numbers are shown here, so nothing on this page can be
            mistaken for live data.
          </p>
        </div>
      </div>

      <template #footer>
        <UiButton to="/app" variant="secondary" size="sm">
          <ArrowLeft class="size-3.5" aria-hidden="true" />
          Back to dashboard
        </UiButton>
      </template>
    </UiCard>
  </div>
</template>
