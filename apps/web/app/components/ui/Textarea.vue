<script setup lang="ts">
import { computed } from 'vue'
import { useFieldControl } from '~/composables/useField'

const props = withDefaults(
  defineProps<{
    id?: string
    placeholder?: string
    rows?: number
    invalid?: boolean
    disabled?: boolean
    required?: boolean
    maxlength?: number
  }>(),
  { rows: 4 },
)

const model = defineModel<string | undefined>({ default: '' })
const field = useFieldControl()

const controlId = computed(() => props.id ?? field?.id)
const isInvalid = computed(() => props.invalid ?? field?.invalid.value ?? false)
const isRequired = computed(() => props.required ?? field?.required ?? false)

function onInput(event: Event): void {
  model.value = (event.target as HTMLTextAreaElement).value
}
</script>

<template>
  <textarea
    :id="controlId"
    :value="model"
    :rows="rows"
    :placeholder="placeholder"
    :disabled="disabled"
    :required="isRequired"
    :maxlength="maxlength"
    :aria-invalid="isInvalid || undefined"
    :aria-describedby="field?.describedBy.value"
    class="w-full resize-y rounded-[var(--ac-radius-sm)] border border-line-control bg-surface px-3 py-2 text-[14px] leading-5 text-ink transition-colors duration-[var(--ac-duration-fast)] hover:border-line-strong focus:border-ink disabled:cursor-not-allowed disabled:bg-disabled disabled:text-muted aria-[invalid=true]:border-danger-fg"
    @input="onInput"
  />
</template>
