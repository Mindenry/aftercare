<script setup lang="ts" generic="T extends Record<string, any>">
import { ChevronDown, ChevronUp, ChevronsUpDown } from '@lucide/vue'

export interface TableColumn {
  key: string
  label: string
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  width?: string
  mono?: boolean
}

const props = withDefaults(
  defineProps<{
    columns: TableColumn[]
    rows: T[]
    rowKey: keyof T | ((row: T) => string)
    sort?: string
    order?: 'asc' | 'desc'
    loading?: boolean
    loadingRows?: number
    caption?: string
    density?: 'compact' | 'default'
    emptyTitle?: string
    emptyDescription?: string
  }>(),
  { loadingRows: 8, density: 'default', emptyTitle: 'Nothing here yet' },
)

const emit = defineEmits<{ sort: [payload: { key: string; order: 'asc' | 'desc' }] }>()

const alignClass: Record<string, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

function keyFor(row: T): string {
  return typeof props.rowKey === 'function' ? props.rowKey(row) : String(row[props.rowKey])
}

function valueFor(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key]
}

function sortFor(column: TableColumn): 'ascending' | 'descending' | 'none' {
  if (props.sort !== column.key) return 'none'
  return props.order === 'asc' ? 'ascending' : 'descending'
}

function onSort(column: TableColumn): void {
  if (!column.sortable) return
  const nextOrder = props.sort === column.key && props.order === 'asc' ? 'desc' : 'asc'
  emit('sort', { key: column.key, order: nextOrder })
}
</script>

<template>
  <div
    class="overflow-x-auto rounded-[var(--ac-radius-md)] border border-line-default bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    tabindex="0"
    role="region"
    :aria-label="caption ?? 'Data table'"
  >
    <table class="w-full border-collapse text-[13.5px]">
      <caption class="sr-only">{{ caption ?? 'Data table' }}</caption>

      <thead class="bg-sunken">
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            scope="col"
            :style="column.width ? { width: column.width } : undefined"
            :aria-sort="column.sortable ? sortFor(column) : undefined"
            class="border-b border-line px-3 font-medium text-muted"
            :class="[
              alignClass[column.align ?? 'left'],
              density === 'compact' ? 'h-8' : 'h-9',
            ]"
          >
            <button
              v-if="column.sortable"
              type="button"
              class="inline-flex items-center gap-1 rounded-[var(--ac-radius-xs)] py-1 transition-colors hover:text-ink"
              :class="[alignClass[column.align ?? 'left'], sort === column.key ? 'text-ink' : '']"
              @click="onSort(column)"
            >
              <span>{{ column.label }}</span>
              <ChevronUp v-if="sortFor(column) === 'ascending'" class="size-3.5" aria-hidden="true" />
              <ChevronDown
                v-else-if="sortFor(column) === 'descending'"
                class="size-3.5"
                aria-hidden="true"
              />
              <ChevronsUpDown v-else class="size-3.5 opacity-50" aria-hidden="true" />
            </button>
            <span v-else>{{ column.label }}</span>
          </th>
        </tr>
      </thead>

      <tbody>
        <template v-if="loading">
          <tr v-for="row in loadingRows" :key="`skeleton-${row}`" class="border-b border-line">
            <td
              v-for="column in columns"
              :key="column.key"
              class="px-3"
              :class="density === 'compact' ? 'py-1' : 'py-[7.5px]'"
            >
              <UiSkeleton :width="column.key === columns[0]?.key ? '55%' : '75%'" height="16px" />
            </td>
          </tr>
        </template>

        <template v-else-if="rows.length">
          <tr
            v-for="row in rows"
            :key="keyFor(row)"
            class="border-b border-line transition-colors last:border-b-0 hover:bg-hover"
          >
            <td
              v-for="column in columns"
              :key="column.key"
              class="px-3 text-ink"
              :class="[
                alignClass[column.align ?? 'left'],
                column.mono ? 'ac-mono text-[12.5px]' : '',
                density === 'compact' ? 'py-1' : 'py-[7.5px]',
              ]"
            >
              <slot
                :name="`cell-${column.key}`"
                :row="row"
                :value="valueFor(row, column.key)"
                :column="column"
              >
                {{ valueFor(row, column.key) ?? '—' }}
              </slot>
            </td>
          </tr>
        </template>

        <tr v-else>
          <td :colspan="columns.length">
            <slot name="empty">
              <UiEmptyState :title="emptyTitle" :description="emptyDescription" compact />
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
