<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'link'
    size?: 'sm' | 'md' | 'lg'
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
    block?: boolean
    to?: string
    iconOnly?: boolean
    ariaLabel?: string
  }>(),
  { variant: 'primary', size: 'md', type: 'button' },
)

const variants: Record<string, string> = {
  primary:
    'border border-transparent bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed',
  secondary:
    'border border-line-control bg-surface text-ink hover:bg-hover hover:border-line-strong active:bg-sunken',
  quiet: 'border border-transparent text-ink-2 hover:bg-hover hover:text-ink active:bg-sunken',
  danger:
    'border border-transparent bg-danger-solid text-danger-on-solid hover:opacity-90 active:opacity-95',
  link: 'border border-transparent text-link underline-offset-4 hover:underline',
}

const sizes: Record<string, string> = {
  sm: 'h-7 px-2.5 text-[13px]',
  md: 'h-9 px-3.5 text-[14px]',
  lg: 'h-11 px-5 text-[15px]',
}

const classes = computed(() => [
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--ac-radius-sm)] font-medium transition-[background-color,border-color,color,opacity] duration-[var(--ac-duration-fast)] disabled:cursor-not-allowed disabled:opacity-55',
  variants[props.variant],
  props.variant === 'link' ? 'h-auto px-0' : sizes[props.size],
  props.iconOnly && props.variant !== 'link' ? 'aspect-square px-0' : '',
  props.block ? 'w-full' : '',
])
</script>

<template>
  <component
    :is="to ? 'NuxtLink' : 'button'"
    :to="to"
    :type="to ? undefined : type"
    :disabled="to ? undefined : disabled || loading"
    :aria-disabled="to && (disabled || loading) ? 'true' : undefined"
    :aria-busy="loading || undefined"
    :aria-label="ariaLabel"
    :class="classes"
  >
    <UiSpinner v-if="loading" :size="14" :label="ariaLabel ?? 'Working'" />
    <slot />
  </component>
</template>
