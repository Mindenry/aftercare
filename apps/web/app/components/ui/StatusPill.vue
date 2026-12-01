<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
    dot?: boolean
  }>(),
  { tone: 'neutral', dot: true },
)

const tones: Record<string, { pill: string; dot: string }> = {
  neutral: { pill: 'border-neutral-line bg-transparent text-neutral-fg', dot: 'bg-neutral-fg' },
  accent: { pill: 'border-accent-tint-strong bg-accent-tint text-accent-on-tint', dot: 'bg-accent' },
  success: { pill: 'border-success-line bg-transparent text-success-fg', dot: 'bg-success-fg' },
  warning: { pill: 'border-warning-line bg-transparent text-warning-fg', dot: 'bg-warning-fg' },
  danger: { pill: 'border-danger-line bg-transparent text-danger-fg', dot: 'bg-danger-fg' },
  info: { pill: 'border-info-line bg-transparent text-info-fg', dot: 'bg-info-fg' },
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[3px] text-[12.5px] font-medium leading-3"
    :class="tones[tone].pill"
  >
    <span v-if="dot" class="size-1.5 shrink-0 rounded-full" :class="tones[tone].dot" aria-hidden="true" />
    <slot />
  </span>
</template>
