<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Business-facing name of the area, never an endpoint. */
    feature: string
    /** Kept for developer reference; never rendered. */
    endpoint?: string
    method?: string
    message?: string
  }>(),
  {
    method: 'GET',
    message: 'This information will appear here once the connection is complete. Nothing is missing from your account.',
  },
)
</script>

<template>
  <div
    class="rounded-[var(--ac-radius-md)] border border-warning-line bg-warning-bg px-4 py-3 text-warning-fg"
    role="status"
  >
    <p class="text-[12.5px] font-semibold">{{ feature }} is being connected</p>
    <p class="mt-1 max-w-[80ch] text-[12.5px] leading-5 opacity-90">{{ message }}</p>
    <slot />
  </div>
</template>
