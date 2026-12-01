<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, X } from '@lucide/vue'
import type { ToastTone } from '~/composables/useToasts'

const { toasts, dismiss } = useToasts()

const styles: Record<ToastTone, string> = {
  neutral: 'border-line-default bg-raised text-ink',
  success: 'border-success-line bg-success-bg text-success-fg',
  warning: 'border-warning-line bg-warning-bg text-warning-fg',
  danger: 'border-danger-line bg-danger-bg text-danger-fg',
  info: 'border-info-line bg-info-bg text-info-fg',
}

const lists = computed(() => toasts.value.slice(-4))
</script>

<template>
  <ClientOnly>
    <Teleport to="body">
      <div
        class="pointer-events-none fixed bottom-4 right-4 z-[var(--ac-z-toast)] flex w-[min(92vw,380px)] flex-col gap-2"
        role="region"
        aria-label="Notifications"
      >
        <TransitionGroup
          enter-active-class="transition duration-200 ease-[var(--ac-ease-standard)]"
          enter-from-class="translate-y-2 opacity-0"
          leave-active-class="transition duration-150 ease-[var(--ac-ease-exit)]"
          leave-to-class="opacity-0"
        >
          <div
            v-for="toast in lists"
            :key="toast.id"
            class="pointer-events-auto flex items-start gap-2.5 rounded-[var(--ac-radius-md)] border p-3 shadow-md"
            :class="styles[toast.tone]"
            role="status"
          >
            <CircleCheck v-if="toast.tone === 'success'" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <CircleExclamationPoint
              v-else-if="toast.tone === 'danger'"
              class="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <TriangleExclamationPoint
              v-else-if="toast.tone === 'warning'"
              class="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <Info v-else class="mt-0.5 size-4 shrink-0" aria-hidden="true" />

            <div class="min-w-0 flex-1">
              <p class="text-[13.5px] font-semibold leading-5">{{ toast.title }}</p>
              <p v-if="toast.message" class="text-[12.5px] leading-5 opacity-85">{{ toast.message }}</p>
            </div>

            <button
              type="button"
              class="-m-1 rounded p-1 opacity-70 transition-opacity hover:opacity-100"
              aria-label="Dismiss notification"
              @click="dismiss(toast.id)"
            >
              <X class="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </TransitionGroup>
      </div>
    </Teleport>
  </ClientOnly>
</template>
