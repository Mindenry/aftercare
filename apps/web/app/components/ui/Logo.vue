<script setup lang="ts">
withDefaults(
  defineProps<{
    compact?: boolean
    tone?: 'ink' | 'rail'
    to?: string
  }>(),
  { tone: 'ink', to: '/' },
)
</script>

<template>
  <NuxtLink
    :to="to"
    class="inline-flex items-center gap-2 rounded-[var(--ac-radius-xs)]"
    aria-label="AFTERCARE home"
  >
    <svg viewBox="0 0 34 34" class="h-7 w-7 shrink-0" aria-hidden="true">
      <g
        fill="none"
        stroke="var(--ac-accent)"
        stroke-width="2.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M5 27 L16 6 L27 27" />
        <path d="M8.9 19.5 L31.5 19.5" />
      </g>
    </svg>
    <span
      v-if="!compact"
      class="text-[19px] font-semibold leading-none tracking-[-0.03em]"
      :class="tone === 'rail' ? 'text-on-rail' : 'text-ink'"
    >
      aftercare
    </span>
  </NuxtLink>
</template>
