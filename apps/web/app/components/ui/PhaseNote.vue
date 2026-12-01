<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    body?: string
  }>(),
  {
    title: 'Shell preview',
    body: 'Layout, navigation, theme and authentication are live. Data screens connect in phase 2, so this build shows honest empty states instead of placeholder numbers.',
  },
)
</script>

<template>
  <div
    class="flex flex-col gap-1 rounded-[var(--ac-radius-md)] border border-info-line bg-info-bg px-4 py-3 text-info-fg sm:flex-row sm:items-center sm:gap-3"
    role="note"
  >
    <p class="shrink-0 text-[12.5px] font-semibold uppercase tracking-[0.06em]">{{ title }}</p>
    <p class="text-[12.5px] leading-5">{{ body }}</p>
  </div>
</template>
