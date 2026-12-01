<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    compact?: boolean
  }>(),
  { compact: false },
)

const line = computed(() => (props.description ? `${props.title} · ${props.description}` : props.title))
</script>

<template>
  <!-- Empty is a sentence, not a panel with an illustration. -->
  <p class="ac-empty-line">
    <span class="font-medium text-ink-2">{{ title }}</span>
    <span v-if="description" class="text-muted">{{ description }}</span>
    <slot name="action" />
  </p>
</template>
