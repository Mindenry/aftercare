<script setup lang="ts">
import { ClipboardList } from '@lucide/vue'

withDefaults(
  defineProps<{
    title: string
    description?: string
    compact?: boolean
  }>(),
  { compact: false },
)
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center"
    :class="compact ? 'gap-2 py-6' : 'gap-3 px-6 py-14'"
  >
    <div
      class="grid size-10 place-items-center rounded-[var(--ac-radius-md)] border border-line bg-sunken text-muted"
      aria-hidden="true"
    >
      <slot name="icon">
        <ClipboardList class="size-5" />
      </slot>
    </div>
    <div class="space-y-1">
      <p class="text-[14px] font-semibold text-ink">{{ title }}</p>
      <p v-if="description" class="mx-auto max-w-[46ch] text-[13px] leading-5 text-muted">
        {{ description }}
      </p>
    </div>
    <div v-if="$slots.action" class="pt-1">
      <slot name="action" />
    </div>
  </div>
</template>
