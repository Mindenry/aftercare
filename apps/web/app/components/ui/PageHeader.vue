<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    description?: string
    eyebrow?: string
    backTo?: string
    backLabel?: string
  }>(),
  { backLabel: 'Back' },
)
</script>

<template>
  <header class="mb-5">
    <NuxtLink
      v-if="backTo"
      :to="backTo"
      class="mb-2 inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-ink"
    >
      <span aria-hidden="true">←</span> {{ backLabel }}
    </NuxtLink>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <p v-if="eyebrow" class="ac-eyebrow">{{ eyebrow }}</p>
        <h1 class="mt-1 font-sans text-[20px] font-semibold leading-[28px] tracking-[-0.015em] text-ink">{{ title }}</h1>
        <p v-if="description" class="mt-1 max-w-[70ch] text-[12px] leading-5 text-muted">
          {{ description }}
        </p>
        <div v-if="$slots.meta" class="mt-2 flex flex-wrap items-center gap-2">
          <slot name="meta" />
        </div>
      </div>

      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>
