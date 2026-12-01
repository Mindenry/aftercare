export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'aftercare-theme'

/** Theme is resolved before paint by the inline script in nuxt.config.ts. */
export function useTheme() {
  const theme = useState<Theme>('aftercare-theme', () => 'light')

  function hydrate(): void {
    if (!import.meta.client) return
    let saved: string | null = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {
      saved = null
    }
    const current = document.documentElement.dataset.theme
    const next: Theme =
      saved === 'dark' || saved === 'light'
        ? saved
        : current === 'dark' || current === 'light'
          ? current
          : 'light'
    theme.value = next
    document.documentElement.dataset.theme = next
    syncThemeColor(next)
  }

  /** Re-apply the saved preference after hydration so a static html attribute cannot win. */
  function restore(): void {
    hydrate()
  }

  function write(next: Theme): void {
    theme.value = next
    if (!import.meta.client) return
    document.documentElement.dataset.theme = next
    syncThemeColor(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Private mode: the theme still applies for this visit.
    }
  }

  /** The browser chrome colour follows the theme on every page, not only the console. */
  function syncThemeColor(next: Theme): void {
    if (!import.meta.client) return
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', next === 'dark' ? '#0b0e0d' : '#f1f3f2')
  }

  function apply(next: Theme): void {
    if (!import.meta.client) return
    // A circular reveal from the control that changed the theme, where supported.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> }
    }
    if (!reduce && typeof doc.startViewTransition === 'function') {
      try {
        doc.startViewTransition(() => write(next))
        return
      } catch {
        // A transition is already running; apply without one.
      }
    }
    write(next)
  }

  /** `event` sets the centre of the reveal; without it the reveal starts top right. */
  function toggle(event?: MouseEvent): void {
    if (!import.meta.client) return
    // Flip the shared state before the transition so a second click sees the new theme.
    const next: Theme = theme.value === 'dark' ? 'light' : 'dark'
    theme.value = next
    const x = event ? (event.clientX / window.innerWidth) * 100 : 92
    const y = event ? (event.clientY / window.innerHeight) * 100 : 3
    document.documentElement.style.setProperty('--ac-theme-x', `${x}%`)
    document.documentElement.style.setProperty('--ac-theme-y', `${y}%`)
    apply(next)
  }

  return { theme, hydrate, restore, apply, toggle, isDark: computed(() => theme.value === 'dark') }
}
