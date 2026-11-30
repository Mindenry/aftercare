export type ToastTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export interface Toast {
  id: number
  title: string
  message?: string
  tone: ToastTone
}

let nextId = 1

/** App-wide toast queue. Mount <UiToastHost /> once in app.vue. */
export function useToasts() {
  const toasts = useState<Toast[]>('aftercare-toasts', () => [])

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function push(input: { title: string; message?: string; tone?: ToastTone; timeout?: number }): number {
    const id = nextId++
    const toast: Toast = {
      id,
      title: input.title,
      message: input.message,
      tone: input.tone ?? 'neutral',
    }
    toasts.value = [...toasts.value, toast]

    const timeout = input.timeout ?? 5000
    if (timeout > 0 && import.meta.client) {
      window.setTimeout(() => dismiss(id), timeout)
    }
    return id
  }

  return { toasts, push, dismiss }
}
