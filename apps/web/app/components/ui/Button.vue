<script setup lang="ts">
import { computed, resolveComponent } from 'vue'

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

// One solid ink button per screen. Colour lives in the tick, not the chrome.
const variants: Record<string, string> = {
  primary:
    'border border-transparent bg-ink text-inverse hover:bg-[var(--ac-accent-pressed)] active:bg-[#000] disabled:border-transparent disabled:bg-disabled disabled:text-muted',
  secondary:
    'border border-line-control bg-surface text-ink hover:border-ink hover:bg-surface active:bg-sunken disabled:border-line disabled:bg-disabled disabled:text-muted',
  quiet:
    'border border-transparent text-ink-2 hover:bg-hover hover:text-ink active:bg-sunken disabled:text-muted',
  danger:
    'border border-transparent bg-danger-solid text-danger-on-solid hover:opacity-90 active:opacity-95 disabled:border-transparent disabled:bg-disabled disabled:text-muted',
  link: 'min-h-6 border border-transparent py-0.5 text-link underline-offset-4 hover:underline disabled:text-muted',
}

const sizes: Record<string, string> = {
  sm: 'h-8 px-3 text-[12px]',
  md: 'h-9 px-3.5 text-[13px]',
  lg: 'h-11 px-4 text-[14px]',
}

const linkComponent = resolveComponent('NuxtLink')

const classes = computed(() => [
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--ac-radius-sm)] font-medium tracking-[-0.005em] transition-[background-color,border-color,color,opacity,transform] duration-[var(--ac-duration-fast)] ease-[var(--ac-ease-standard)] active:translate-y-px disabled:cursor-not-allowed',
  variants[props.variant],
  props.variant === 'link' ? '' : sizes[props.size],
  props.iconOnly && props.variant !== 'link' ? 'aspect-square px-0' : '',
  props.block ? 'w-full' : '',
])
</script>

<template>
  <component
    :is="to ? linkComponent : 'button'"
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
