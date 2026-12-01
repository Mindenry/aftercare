<script setup lang="ts">
import type { Component } from 'vue'
import { CornerDownLeft, Search } from '@lucide/vue'
import type { NavGroup } from '~/utils/navigation'

const props = defineProps<{
  open: boolean
  nav: NavGroup[]
  surface: 'console' | 'portal' | 'tech'
}>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

interface CommandItem {
  label: string
  to: string
  group: string
  icon: Component
}

const query = ref('')
const activeIndex = ref(0)
const searchInput = ref<HTMLInputElement | null>(null)
const panel = ref<HTMLElement | null>(null)
let restoreFocus: HTMLElement | null = null

const actions = computed<CommandItem[]>(() => {
  if (props.surface === 'portal') {
    return [{ label: 'New request', to: '/portal/requests/new', group: 'Action', icon: CornerDownLeft }]
  }
  if (props.surface === 'tech') return []
  return [
    { label: 'New case', to: '/app/inbox?new=1', group: 'Action', icon: CornerDownLeft },
    { label: 'Today’s dispatch', to: '/app/dispatch', group: 'Action', icon: CornerDownLeft },
    { label: 'Report an export', to: '/app/reports', group: 'Action', icon: CornerDownLeft },
  ]
})

const items = computed<CommandItem[]>(() => {
  const navItems = props.nav.flatMap((group) =>
    group.items.map((item) => ({
      label: item.label,
      to: item.to,
      group: group.label ?? 'Workspace',
      icon: item.icon,
    })),
  )
  return [...navItems, ...actions.value]
})

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return items.value
  return items.value.filter((item) => `${item.group} ${item.label}`.toLowerCase().includes(term))
})

/** Group label appears once, above its rows. */
const grouped = computed(() => {
  const groups: Array<{ label: string; rows: Array<{ item: CommandItem; index: number }> }> = []
  filtered.value.forEach((item, index) => {
    let group = groups.find((entry) => entry.label === item.group)
    if (!group) {
      group = { label: item.group, rows: [] }
      groups.push(group)
    }
    group.rows.push({ item, index })
  })
  return groups
})

watch(
  () => props.open,
  async (open) => {
    if (!import.meta.client) return
    if (open) {
      restoreFocus = document.activeElement as HTMLElement | null
      query.value = ''
      activeIndex.value = 0
      await nextTick()
      searchInput.value?.focus()
    } else {
      restoreFocus?.focus()
    }
  },
)

watch(filtered, () => {
  activeIndex.value = 0
})

function close(): void {
  emit('update:open', false)
}

function move(direction: 1 | -1): void {
  if (!filtered.value.length) return
  activeIndex.value = (activeIndex.value + direction + filtered.value.length) % filtered.value.length
}

function select(item: CommandItem | undefined): void {
  if (!item) return
  close()
  void navigateTo(item.to)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    select(filtered.value[activeIndex.value])
    return
  }
  if (event.key === 'Tab' && panel.value) {
    const focusables = [...panel.value.querySelectorAll<HTMLElement>('input, button')]
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}
</script>

<template>
  <ClientOnly>
    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        leave-active-class="transition duration-100 ease-in"
        leave-to-class="opacity-0"
      >
        <div v-if="open" class="fixed inset-0 z-[var(--ac-z-dialog)] px-4 pt-[10vh]">
          <div class="absolute inset-0 bg-[var(--ac-bg-scrim)]" aria-hidden="true" @click="close" />
          <div
            ref="panel"
            class="relative mx-auto w-full max-w-[560px] overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-raised shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="command-title"
            @keydown="onKeydown"
          >
            <h2 id="command-title" class="sr-only">Search AFTERCARE</h2>
            <div class="flex items-center gap-3 border-b border-line px-4">
              <Search class="size-4 shrink-0 text-muted" aria-hidden="true" />
              <input
                ref="searchInput"
                v-model="query"
                class="h-12 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted"
                placeholder="Search pages and actions"
                aria-label="Search pages and actions"
                aria-controls="command-results"
                :aria-activedescendant="filtered[activeIndex] ? `command-${activeIndex}` : undefined"
              />
              <kbd class="rounded border border-line px-1.5 py-0.5 text-[12.5px] text-muted">Esc</kbd>
            </div>

            <div v-if="filtered.length" id="command-results" class="max-h-[52vh] overflow-y-auto py-1.5" role="listbox">
              <div v-for="group in grouped" :key="group.label">
                <p class="px-4 pb-1 pt-2 text-[12px] leading-4 text-muted">{{ group.label }}</p>
                <button
                  v-for="row in group.rows"
                  :id="`command-${row.index}`"
                  :key="`${row.item.group}-${row.item.to}`"
                  type="button"
                  role="option"
                  :aria-selected="row.index === activeIndex"
                  class="relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  :class="row.index === activeIndex ? 'bg-selected text-ink' : 'text-ink-2 hover:bg-hover'"
                  @mouseenter="activeIndex = row.index"
                  @click="select(row.item)"
                >
                  <span
                    v-if="row.index === activeIndex"
                    class="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  <component :is="row.item.icon" class="size-4 shrink-0" :stroke-width="1.7" aria-hidden="true" />
                  <span class="min-w-0 flex-1 truncate text-[13.5px]">{{ row.item.label }}</span>
                </button>
              </div>
            </div>
            <p v-else class="px-4 py-8 text-center text-[12.5px] text-muted">No page matches “{{ query }}”.</p>

            <div class="flex items-center gap-4 border-t border-line bg-sunken px-4 py-2 text-[12.5px] text-muted">
              <span>↑ ↓ move</span>
              <span>Enter open</span>
              <span class="ml-auto">Ctrl / ⌘ K</span>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </ClientOnly>
</template>
