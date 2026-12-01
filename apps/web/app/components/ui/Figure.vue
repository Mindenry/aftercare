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

function target(): number | null {
  return typeof props.value === 'number' && Number.isFinite(props.value) ? props.value : null
}

// Start from the value the server rendered; animate only changes that happen after hydration.
const display = ref<number | null>(target())
const ready = ref(false)
let frame = 0

function run(from: number): void {
  cancelAnimationFrame(frame)
  const to = target()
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

onMounted(() => {
  ready.value = true
  if (display.value === null && target() !== null) run(0)
})

watch(
  () => props.value,
  (next) => {
    const numeric = typeof next === 'number' && Number.isFinite(next) ? next : null
    if (!ready.value) {
      display.value = numeric
      return
    }
    if (numeric === null) {
      display.value = null
      return
    }
    const current = display.value
    if (current === null) run(0)
    else if (Math.abs(current - numeric) > 0.001) run(current)
  },
)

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
