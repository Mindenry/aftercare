<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { DATA_PAGE_SIZES } from '@aftercare/shared'

const props = withDefaults(
  defineProps<{
    page: number
    pageSize: number
    total: number
    pageSizes?: readonly number[]
    label?: string
  }>(),
  { pageSizes: () => [...DATA_PAGE_SIZES], label: 'Rows' },
)

const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [pageSize: number]
}>()

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / Math.max(1, props.pageSize))))
const from = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1))
const to = computed(() => Math.min(props.total, props.page * props.pageSize))
const canPrev = computed(() => props.page > 1)
const canNext = computed(() => props.page < totalPages.value)

const pages = computed<(number | 'gap')[]>(() => {
  const total = totalPages.value
  const current = props.page
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)

  const result: (number | 'gap')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) result.push('gap')
  for (let page = start; page <= end; page += 1) result.push(page)
  if (end < total - 1) result.push('gap')
  result.push(total)
  return result
})

function go(page: number): void {
  if (page < 1 || page > totalPages.value || page === props.page) return
  emit('update:page', page)
}

function changeSize(event: Event): void {
  const size = Number((event.target as HTMLSelectElement).value)
  if (!Number.isFinite(size) || size <= 0) return
  emit('update:pageSize', size)
  emit('update:page', 1)
}
</script>

<template>
  <nav class="flex flex-wrap items-center justify-between gap-3 py-3" aria-label="Pagination">
    <p class="text-[12.5px] text-muted">
      <span class="ac-mono text-ink-2">{{ from }}–{{ to }}</span>
      of <span class="ac-mono text-ink-2">{{ total }}</span>
    </p>

    <div class="flex items-center gap-1">
      <label class="mr-2 flex items-center gap-1.5 text-[12.5px] text-muted">
        <span>{{ label }}</span>
        <select
          :value="pageSize"
          class="h-7 rounded-[var(--ac-radius-xs)] border border-line-control bg-surface px-1.5 text-[12.5px] text-ink"
          aria-label="Rows per page"
          @change="changeSize"
        >
          <option v-for="size in pageSizes" :key="size" :value="size">{{ size }}</option>
        </select>
      </label>

      <button
        type="button"
        class="grid size-7 place-items-center rounded-[var(--ac-radius-xs)] border border-line-control text-ink-2 transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!canPrev"
        aria-label="Previous page"
        @click="go(page - 1)"
      >
        <ChevronLeft class="size-3.5" aria-hidden="true" />
      </button>

      <template v-for="(item, index) in pages" :key="`${item}-${index}`">
        <span v-if="item === 'gap'" class="px-1 text-[12.5px] text-muted" aria-hidden="true">…</span>
        <button
          v-else
          type="button"
          class="grid h-7 min-w-7 place-items-center rounded-[var(--ac-radius-xs)] border px-1.5 text-[12.5px] transition-colors"
          :class="
            item === page
              ? 'border-ink bg-ink text-inverse'
              : 'border-line-control text-ink-2 hover:bg-hover'
          "
          :aria-current="item === page ? 'page' : undefined"
          :aria-label="`Page ${item}`"
          @click="go(item)"
        >
          {{ item }}
        </button>
      </template>

      <button
        type="button"
        class="grid size-7 place-items-center rounded-[var(--ac-radius-xs)] border border-line-control text-ink-2 transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!canNext"
        aria-label="Next page"
        @click="go(page + 1)"
      >
        <ChevronRight class="size-3.5" aria-hidden="true" />
      </button>
    </div>
  </nav>
</template>
