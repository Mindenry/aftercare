<script setup lang="ts">
import { computed, resolveComponent } from 'vue'

const props = withDefaults(
  defineProps<{
    compact?: boolean
    tone?: 'ink' | 'rail'
    to?: string
  }>(),
  { tone: 'ink', to: '/' },
)

const route = useRoute()
const linkComponent = resolveComponent('NuxtLink')

// On its own page the brand is not a navigation target, and NuxtLink would add a
// second aria-current next to the rail item.
const isCurrent = computed(() => route.path === props.to)
</script>

<template>
  <component
    :is="isCurrent ? 'span' : linkComponent"
    :to="isCurrent ? undefined : props.to"
    class="inline-flex items-center gap-2 rounded-[var(--ac-radius-xs)]"
    aria-label="AFTERCARE home"
  >
    <svg viewBox="0 0 28 28" class="h-6 w-6 shrink-0" aria-hidden="true">
      <rect
        x="3.25"
        y="4.25"
        width="16.5"
        height="19.5"
        rx="2"
        fill="none"
        :stroke="tone === 'rail' ? 'var(--ac-text-on-rail)' : 'var(--ac-text-primary)'"
        stroke-width="1.6"
      />
      <path
        d="M7.5 10.25h8M7.5 14h8M7.5 17.75h4.5"
        :stroke="tone === 'rail' ? 'var(--ac-text-rail-muted)' : 'var(--ac-text-muted)'"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <rect x="20.5" y="4.25" width="3" height="19.5" rx="1.5" fill="var(--ac-accent)" />
    </svg>
    <span
      v-if="!compact"
      class="text-[17px] font-semibold leading-none tracking-[-0.04em] lowercase"
      :class="tone === 'rail' ? 'text-on-rail' : 'text-ink'"
    >
      aftercare
    </span>
  </component>
</template>
