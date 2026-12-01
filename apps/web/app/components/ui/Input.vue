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
    size?: 'md' | 'lg'
  }>(),
  { type: 'text', size: 'md' },
)

const model = defineModel<string | number | undefined>({ default: '' })
const field = useFieldControl()

const controlId = computed(() => props.id ?? field?.id)
const describedBy = computed(() => field?.describedBy.value)
const isInvalid = computed(() => props.invalid === true || (field?.invalid.value ?? false))
const isRequired = computed(() => props.required === true || (field?.required ?? false))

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
    class="w-full rounded-[var(--ac-radius-sm)] border border-line-control bg-surface px-3 text-[14px] text-ink shadow-[var(--ac-shadow-xs)] transition-[border-color,box-shadow] duration-[var(--ac-duration-fast)] placeholder:text-muted hover:border-line-strong focus:border-ink focus:outline-none focus:ring-[3px] focus:ring-accent-tint-strong disabled:cursor-not-allowed disabled:bg-disabled disabled:text-muted aria-[invalid=true]:border-danger-fg aria-[invalid=true]:ring-danger-bg"
    :class="size === 'lg' ? 'h-11' : 'h-9'"
    @input="onInput"
  />
</template>
