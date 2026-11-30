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
  }

  /** Re-apply the saved preference after hydration so a static html attribute cannot win. */
  function restore(): void {
    hydrate()
  }

  function apply(next: Theme): void {
    theme.value = next
    if (!import.meta.client) return
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Private mode: the theme still applies for this visit.
    }
  }

  function toggle(): void {
    apply(theme.value === 'dark' ? 'light' : 'dark')
  }

  return { theme, hydrate, restore, apply, toggle, isDark: computed(() => theme.value === 'dark') }
}
