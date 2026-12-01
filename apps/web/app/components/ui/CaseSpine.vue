<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  CASE_STAGES,
  caseStage,
  isTerminalCase,
  terminalCaseStage,
} from '~/utils/case-progress'

interface HistoryRow {
  fromStatus?: string | null
  toStatus: string
}

const props = withDefaults(
  defineProps<{
    status: string
    history?: HistoryRow[]
  }>(),
  { history: () => [] },
)

const stages = CASE_STAGES

const terminal = computed(() => isTerminalCase(props.status))
const position = computed(() => caseStage(props.status))

/**
 * A terminal case can stop after any stage, so the stage comes from the last real
 * transition in the history. Without history, the component says nothing about a stage.
 */
const reached = computed(() =>
  terminal.value
    ? (terminalCaseStage(props.history) ?? 0)
    : position.value,
)

const percent = computed(() => (reached.value / (stages.length - 1)) * 100)

const terminalLabel = computed(() => (props.status === 'CANCELLED' ? 'Cancelled' : 'Rejected'))

const terminalStage = computed(() => terminalCaseStage(props.history))

const terminalNote = computed(() =>
  terminalStage.value === null
    ? 'This case ended before it reached a service stage.'
    : `Ended after ${stages[terminalStage.value]}.`,
)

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
      <span class="text-[14.5px] font-medium text-ink">{{ terminalLabel }}</span>
      <span class="text-[12.5px] text-muted">{{ terminalNote }}</span>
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
