<script setup lang="ts">
import { computed, provide, useId } from 'vue'
import { CircleExclamationPoint } from '@lucide/vue'
import { FIELD_KEY } from '~/composables/useField'

const props = defineProps<{
  label: string
  hint?: string
  error?: string
  required?: boolean
  optional?: boolean
}>()

const id = useId()
const describedBy = computed(() => {
  const ids: string[] = []
  if (props.hint) ids.push(`${id}-hint`)
  if (props.error) ids.push(`${id}-error`)
  return ids.length ? ids.join(' ') : undefined
})

provide(FIELD_KEY, {
  id,
  describedBy,
  invalid: computed(() => Boolean(props.error)),
  required: Boolean(props.required),
})
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" class="flex items-baseline gap-1.5 text-[12.5px] font-medium text-ink-2">
      <span>{{ label }}</span>
      <span v-if="required" class="text-[12.5px] font-normal text-muted">required</span>
      <span v-else-if="optional" class="text-[12.5px] font-normal text-muted">optional</span>
    </label>

    <slot />

    <p v-if="hint && !error" :id="`${id}-hint`" class="text-[12.5px] leading-4 text-muted">
      {{ hint }}
    </p>
    <p
      v-if="error"
      :id="`${id}-error`"
      class="flex items-start gap-1.5 text-[12.5px] leading-4 text-danger-fg"
    >
      <CircleExclamationPoint class="mt-px size-3 shrink-0" :stroke-width="1.8" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
  </div>
</template>
