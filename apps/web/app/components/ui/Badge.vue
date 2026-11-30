<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
    size?: 'sm' | 'md'
  }>(),
  { tone: 'neutral', size: 'sm' },
)

const tones: Record<string, string> = {
  neutral: 'border-neutral-line bg-neutral-bg text-neutral-fg',
  accent: 'border-accent-tint-strong bg-accent-tint text-accent-on-tint',
  success: 'border-success-line bg-success-bg text-success-fg',
  warning: 'border-warning-line bg-warning-bg text-warning-fg',
  danger: 'border-danger-line bg-danger-bg text-danger-fg',
  info: 'border-info-line bg-info-bg text-info-fg',
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--ac-radius-xs)] border font-medium"
    :class="[
      tones[tone],
      size === 'sm' ? 'px-1.5 py-0.5 text-[11px] leading-4' : 'px-2 py-1 text-[12px] leading-4',
    ]"
  >
    <slot />
  </span>
</template>
