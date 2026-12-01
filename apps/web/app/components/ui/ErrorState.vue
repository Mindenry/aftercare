<script setup lang="ts">
import { OctagonX, RotateCcw } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    title?: string
    /** Friendly copy only. Raw provider messages are never rendered. */
    message?: string
    retryLabel?: string
    compact?: boolean
    requestId?: string | null
  }>(),
  {
    title: 'Something went wrong',
    retryLabel: 'Try again',
    compact: false,
  },
)

const emit = defineEmits<{ retry: [] }>()

const friendlyCopy = computed(
  () =>
    props.message ||
    'This information could not be loaded. Nothing was changed. Try again in a moment.',
)
</script>

<template>
  <div
    class="flex flex-col items-start gap-3 rounded-[var(--ac-radius-md)] border border-danger-line bg-danger-bg text-danger-fg"
    :class="compact ? 'p-3' : 'p-4'"
    role="alert"
  >
    <div class="flex items-start gap-2.5">
      <OctagonX class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div class="space-y-1">
        <p class="text-[13.5px] font-semibold leading-5">{{ title }}</p>
        <p class="text-[12.5px] leading-5 opacity-90">{{ friendlyCopy }}</p>
        <p v-if="requestId" class="ac-mono text-[12.5px] leading-5 opacity-80">
          Reference: {{ requestId }}
        </p>
      </div>
    </div>
    <UiButton variant="secondary" size="sm" @click="emit('retry')">
      <RotateCcw class="size-3.5" aria-hidden="true" />
      {{ retryLabel }}
    </UiButton>
  </div>
</template>
