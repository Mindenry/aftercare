<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

const props = defineProps<{ status: string }>()

const stages = ['Reported', 'Triaged', 'Visit', 'Repair', 'Report'] as const

const TERMINAL: Record<string, { label: string; reached: number }> = {
  REJECTED: { label: 'Rejected', reached: 1 },
  CANCELLED: { label: 'Cancelled', reached: 1 },
}

const terminal = computed(() => TERMINAL[props.status] ?? null)

const position = computed(() => {
  switch (props.status) {
    case 'NEW':
    case 'REOPENED':
      return 0
    case 'TRIAGED':
    case 'APPROVED':
      return 1
    case 'IN_PROGRESS':
    case 'WAITING_FOR_CUSTOMER':
    case 'WAITING_FOR_PARTS':
    case 'ESCALATED':
      return 2
    case 'RESOLVED':
      return 3
    case 'CLOSED':
      return 4
    default:
      return 0
  }
})

const reached = computed(() => terminal.value?.reached ?? position.value)
const percent = computed(() => (reached.value / (stages.length - 1)) * 100)

// Draw to the current stage once on arrival; later status changes slide the fill.
const drawn = ref(false)
onMounted(() => {
  requestAnimationFrame(() => {
    drawn.value = true
  })
})
</script>

<template>
  <div class="mb-7">
    <div v-if="terminal" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-line py-3">
      <span class="size-2 rounded-full bg-danger-fg" aria-hidden="true" />
      <span class="text-[14px] font-medium text-ink">{{ terminal.label }}</span>
      <span class="text-[12.5px] text-muted">
        The case stopped at {{ stages[terminal.reached] }} and will not move further.
      </span>
    </div>

    <template v-else>
      <div class="relative h-3" role="img" :aria-label="`Case progress: ${stages[position]}`">
        <span class="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-default" aria-hidden="true" />
        <span
          class="ac-spine-fill absolute left-0 top-1/2 h-px -translate-y-1/2 bg-ink"
          :style="{ width: drawn ? `${percent}%` : '0%' }"
          aria-hidden="true"
        />
        <span
          v-for="(stage, index) in stages"
          :key="stage"
          class="absolute top-1/2 size-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface transition-colors duration-[var(--ac-duration-base)]"
          :class="
            index < position
              ? 'border-ink bg-ink'
              : index === position
                ? 'border-accent'
                : 'border-line-default'
          "
          :style="{ left: `${(index / (stages.length - 1)) * 100}%` }"
          aria-hidden="true"
        />
      </div>

      <div class="mt-2.5 grid grid-cols-5">
        <div
          v-for="(stage, index) in stages"
          :key="stage"
          :class="[
            index === 0 ? 'text-left' : index === stages.length - 1 ? 'text-right' : 'text-center',
          ]"
        >
          <p
            class="text-[12.5px] leading-4 transition-colors"
            :class="
              index === position
                ? 'font-medium text-ink'
                : index < position
                  ? 'text-ink-2'
                  : 'text-muted'
            "
            :aria-current="index === position ? 'step' : undefined"
          >
            {{ stage }}
          </p>
          <p v-if="index === position" class="mt-0.5 text-[12px] text-muted">Current</p>
        </div>
      </div>
    </template>
  </div>
</template>
