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
  <header class="mb-6">
    <NuxtLink
      v-if="backTo"
      :to="backTo"
      class="ac-target mb-3 inline-flex items-center gap-1.5 text-[12.5px] text-muted transition-colors hover:text-ink"
    >
      <span aria-hidden="true">&#8592;</span> {{ backLabel }}
    </NuxtLink>

    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div class="min-w-0">
        <p v-if="eyebrow" class="ac-eyebrow">{{ eyebrow }}</p>
        <h1
          class="text-[30px] font-semibold leading-[36px] tracking-[-0.03em] text-ink sm:text-[34px] sm:leading-[40px]"
          :class="eyebrow ? 'mt-2' : ''"
        >
          {{ title }}
        </h1>
        <p v-if="description" class="mt-2 max-w-[68ch] text-[13.5px] leading-5 text-muted">
          {{ description }}
        </p>
        <div v-if="$slots.meta" class="mt-2.5 flex flex-wrap items-center gap-2">
          <slot name="meta" />
        </div>
      </div>

      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>
