<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    description?: string
    padding?: 'none' | 'sm' | 'md' | 'lg'
    tone?: 'surface' | 'sunken'
  }>(),
  { padding: 'md', tone: 'surface' },
)

const paddingClass: Record<string, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-6',
}
</script>

<template>
  <section
    class="overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default"
    :class="tone === 'surface' ? 'bg-surface' : 'bg-sunken'"
  >
    <header
      v-if="title || description || $slots.header || $slots.actions"
      class="flex items-start justify-between gap-4 border-b border-line px-4 py-3 sm:px-5"
    >
      <div class="min-w-0">
        <slot name="header">
          <h2 class="text-[13.5px] font-semibold leading-5 tracking-[-0.01em] text-ink">{{ title }}</h2>
          <p v-if="description" class="mt-0.5 text-[12.5px] leading-4 text-muted">{{ description }}</p>
        </slot>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2">
        <slot name="actions" />
      </div>
    </header>

    <div :class="paddingClass[padding]">
      <slot />
    </div>

    <footer v-if="$slots.footer" class="border-t border-line px-4 py-3 sm:px-5">
      <slot name="footer" />
    </footer>
  </section>
</template>
