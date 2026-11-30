<script setup lang="ts">
withDefaults(
  defineProps<{
    width?: string
    height?: string
    circle?: boolean
    rounded?: 'xs' | 'sm' | 'md' | 'full'
  }>(),
  { width: '100%', height: '16px', rounded: 'xs' },
)

const radius: Record<string, string> = {
  xs: 'rounded-[var(--ac-radius-xs)]',
  sm: 'rounded-[var(--ac-radius-sm)]',
  md: 'rounded-[var(--ac-radius-md)]',
  full: 'rounded-full',
}
</script>

<template>
  <div
    class="ac-skeleton"
    :class="[circle ? 'rounded-full' : radius[rounded]]"
    :style="{ width, height }"
    aria-hidden="true"
  />
</template>
