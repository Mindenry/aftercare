<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { useFieldControl } from '~/composables/useField'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    id?: string
    options: SelectOption[]
    placeholder?: string
    disabled?: boolean
    required?: boolean
    invalid?: boolean
    ariaLabel?: string
    size?: 'md' | 'lg'
  }>(),
  { placeholder: 'Select an option', size: 'md' },
)

const model = defineModel<string | undefined>({ default: '' })
const field = useFieldControl()

const controlId = computed(() => props.id ?? field?.id)
const isInvalid = computed(() => props.invalid === true || (field?.invalid.value ?? false))
const isRequired = computed(() => props.required === true || (field?.required ?? false))

function onChange(event: Event): void {
  model.value = (event.target as HTMLSelectElement).value
}
</script>

<template>
  <div class="relative">
    <select
      :id="controlId"
      :value="model"
      :disabled="disabled"
      :required="isRequired"
      :aria-label="ariaLabel"
      :aria-invalid="isInvalid || undefined"
      :aria-describedby="field?.describedBy.value"
      class="w-full appearance-none rounded-[var(--ac-radius-sm)] border border-line-control bg-surface py-0 pl-3 pr-9 text-[14px] text-ink transition-colors duration-[var(--ac-duration-fast)] hover:border-line-strong focus:border-ink disabled:cursor-not-allowed disabled:bg-disabled disabled:text-muted aria-[invalid=true]:border-danger-fg"
      :class="size === 'lg' ? 'h-11' : 'h-9'"
      @change="onChange"
    >
      <option value="" disabled>{{ placeholder }}</option>
      <option
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        :disabled="option.disabled"
      >
        {{ option.label }}
      </option>
    </select>
    <ChevronDown
      class="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
      aria-hidden="true"
    />
  </div>
</template>
