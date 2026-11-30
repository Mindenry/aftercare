<script setup lang="ts">
import { computed } from 'vue'
import { useFieldControl } from '~/composables/useField'

const props = withDefaults(
  defineProps<{
    id?: string
    type?: string
    placeholder?: string
    autocomplete?: string
    inputmode?: 'text' | 'email' | 'numeric' | 'tel' | 'url' | 'search'
    invalid?: boolean
    disabled?: boolean
    required?: boolean
    spellcheck?: boolean
    maxlength?: number
    autofocus?: boolean
  }>(),
  { type: 'text' },
)

const model = defineModel<string | number | undefined>({ default: '' })
const field = useFieldControl()

const controlId = computed(() => props.id ?? field?.id)
const describedBy = computed(() => field?.describedBy.value)
const isInvalid = computed(() => props.invalid ?? field?.invalid.value ?? false)
const isRequired = computed(() => props.required ?? field?.required ?? false)

function onInput(event: Event): void {
  model.value = (event.target as HTMLInputElement).value
}
</script>

<template>
  <input
    :id="controlId"
    :type="type"
    :value="model"
    :placeholder="placeholder"
    :autocomplete="autocomplete"
    :inputmode="inputmode"
    :disabled="disabled"
    :required="isRequired"
    :spellcheck="spellcheck"
    :maxlength="maxlength"
    :autofocus="autofocus"
    :aria-invalid="isInvalid || undefined"
    :aria-describedby="describedBy"
    class="h-9 w-full rounded-[var(--ac-radius-sm)] border border-line-control bg-surface px-3 text-[14px] text-ink transition-colors duration-[var(--ac-duration-fast)] hover:border-line-strong focus:border-ink disabled:cursor-not-allowed disabled:bg-disabled disabled:text-muted aria-[invalid=true]:border-danger-fg"
    @input="onInput"
  />
</template>
