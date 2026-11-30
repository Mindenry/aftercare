<script setup lang="ts">
const props = defineProps<{ value: string | null | undefined }>()

const level = computed(() => {
  switch (props.value) {
    case 'URGENT':
      return 3
    case 'HIGH':
      return 3
    case 'MEDIUM':
      return 2
    default:
      return 1
  }
})

const label = computed(() => statusLabel(props.value ?? 'LOW'))
const tone = computed(() =>
  props.value === 'URGENT' || props.value === 'HIGH' ? 'text-warning-fg' : 'text-ink-2',
)

const barHeights = [4, 7, 10]
</script>

<template>
  <span class="inline-flex items-center gap-1.5 text-[12px] font-medium leading-4" :class="tone">
    <span class="flex h-[11px] items-end gap-0.5" aria-hidden="true">
      <span
        v-for="(height, index) in barHeights"
        :key="height"
        class="w-0.5 rounded-[1px] bg-current"
        :class="index < level ? 'opacity-100' : 'opacity-25'"
        :style="{ height: `${height}px` }"
      />
    </span>
    <span v-if="value === 'URGENT'" class="text-[9px] leading-none" aria-hidden="true">▲</span>
    <span>{{ label }}</span>
  </span>
</template>
