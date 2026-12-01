<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    value: number | null | undefined
    suffix?: string
    decimals?: number
    duration?: number
  }>(),
  { suffix: '', decimals: 0, duration: 700 },
)

const display = ref<number | null>(null)
let frame = 0

function target(): number | null {
  const raw = typeof props.value === 'number' && Number.isFinite(props.value) ? props.value : null
  return raw === null ? null : raw
}

function run(): void {
  if (typeof window === 'undefined') {
    display.value = target()
    return
  }
  cancelAnimationFrame(frame)
  const to = target()
  const from = display.value ?? 0
  if (to === null) {
    display.value = null
    return
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    display.value = to
    return
  }
  const start = performance.now()
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / props.duration)
    const eased = 1 - Math.pow(1 - t, 3)
    display.value = from + (to - from) * eased
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

watch(() => props.value, run, { immediate: true })
onMounted(run)
onBeforeUnmount(() => cancelAnimationFrame(frame))

const text = computed(() => {
  if (display.value === null) return '—'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: props.decimals,
    maximumFractionDigits: props.decimals,
  }).format(display.value)
})
</script>

<template>
  <span class="ac-mono tabular-nums">{{ text }}{{ suffix }}</span>
</template>
