<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ status: string }>()

const stages = ['Reported', 'Triaged', 'Visit', 'Repair', 'Report'] as const

const position = computed(() => {
  switch (props.status) {
    case 'NEW':
    case 'REOPENED':
      return 0
    case 'TRIAGED':
    case 'APPROVED':
    case 'REJECTED':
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
    case 'CANCELLED':
      return 1
    default:
      return 0
  }
})

const cancelled = computed(() => props.status === 'CANCELLED' || props.status === 'REJECTED')
</script>

<template>
  <div class="mb-6">
    <ol class="flex items-start" aria-label="Case progress">
      <li
        v-for="(stage, index) in stages"
        :key="stage"
        class="relative flex flex-1 flex-col gap-2"
        :aria-current="index === position ? 'step' : undefined"
      >
        <span class="relative flex h-3 items-center" aria-hidden="true">
          <span
            class="h-px flex-1 transition-colors duration-[var(--ac-duration-base)]"
            :class="index === 0 ? 'bg-transparent' : index <= position ? 'bg-ink' : 'bg-line-default'"
          />
          <span
            class="size-[7px] shrink-0 rounded-full transition-colors duration-[var(--ac-duration-base)]"
            :class="[
              index < position ? 'bg-ink' : '',
              index === position
                ? cancelled
                  ? 'bg-danger-fg'
                  : 'bg-accent ring-4 ring-accent-tint'
                : '',
              index > position ? 'bg-line-default' : '',
            ]"
          />
          <span
            class="h-px flex-1 transition-colors duration-[var(--ac-duration-base)]"
            :class="index === stages.length - 1 ? 'bg-transparent' : index < position ? 'bg-ink' : 'bg-line-default'"
          />
        </span>
        <span class="flex items-baseline gap-1.5 pr-2">
          <span class="ac-index hidden sm:inline">{{ String(index + 1).padStart(2, '0') }}</span>
          <span
            class="text-[11px] leading-4 transition-colors"
            :class="index === position ? 'font-medium text-ink' : index < position ? 'text-ink-2' : 'text-muted'"
          >
            {{ stage }}
          </span>
        </span>
      </li>
    </ol>
  </div>
</template>
