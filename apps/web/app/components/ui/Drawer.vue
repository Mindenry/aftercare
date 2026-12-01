<script setup lang="ts">
import { X } from '@lucide/vue'
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description?: string
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const panel = ref<HTMLElement | null>(null)
const titleId = useId()
const sizeClass: Record<string, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-xl',
}

let previouslyFocused: HTMLElement | null = null
let previousOverflow = ''

function close(): void {
  emit('update:open', false)
}

watch(
  () => props.open,
  async (open) => {
    if (!import.meta.client) return
    if (open) {
      previouslyFocused = document.activeElement as HTMLElement | null
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      await nextTick()
      panel.value?.focus()
    } else {
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  },
)

onBeforeUnmount(() => {
  if (import.meta.client) document.body.style.overflow = previousOverflow
})

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab' || !panel.value) return

  const focusables = Array.from(
    panel.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => element.offsetParent !== null)

  if (focusables.length === 0) {
    event.preventDefault()
    panel.value.focus()
    return
  }

  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (!first || !last) return

  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <ClientOnly>
    <Teleport to="body">
      <Transition name="ac-drawer">
        <div
          v-if="open"
          class="fixed inset-0 z-[var(--ac-z-drawer)] flex justify-end"
          @keydown="onKeydown"
        >
          <div class="fixed inset-0 bg-[var(--ac-bg-scrim)]" aria-hidden="true" @click="close" />

          <div
            ref="panel"
            role="dialog"
            aria-modal="true"
            :aria-labelledby="titleId"
            tabindex="-1"
            class="relative flex h-full w-full flex-col border-l border-line-default bg-raised shadow-lg outline-none"
            :class="sizeClass[size]"
          >
            <header class="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div class="space-y-1">
                <h2 :id="titleId" class="text-[16px] font-semibold leading-6 text-ink">{{ title }}</h2>
                <p v-if="description" class="text-[13.5px] leading-5 text-muted">{{ description }}</p>
              </div>
              <button
                type="button"
                class="-m-1.5 rounded-[var(--ac-radius-sm)] p-1.5 text-muted transition-colors hover:bg-hover hover:text-ink"
                aria-label="Close panel"
                @click="close"
              >
                <X class="size-4" aria-hidden="true" />
              </button>
            </header>

            <div class="flex-1 overflow-y-auto px-5 py-4">
              <slot />
            </div>

            <footer
              v-if="$slots.footer"
              class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3"
            >
              <slot name="footer" />
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>
  </ClientOnly>
</template>

<style scoped>
.ac-drawer-enter-active,
.ac-drawer-leave-active {
  transition: opacity var(--ac-duration-panel) var(--ac-ease-standard);
}
.ac-drawer-enter-active > div:last-child,
.ac-drawer-leave-active > div:last-child {
  transition: transform var(--ac-duration-panel) var(--ac-ease-standard);
}
.ac-drawer-enter-from,
.ac-drawer-leave-to {
  opacity: 0;
}
.ac-drawer-enter-from > div:last-child,
.ac-drawer-leave-to > div:last-child {
  transform: translateX(24px);
}
</style>
