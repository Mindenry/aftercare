export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'aftercare-theme'

/** Theme is resolved before paint by the inline script in nuxt.config.ts. */
export function useTheme() {
  const theme = useState<Theme>('aftercare-theme', () => 'light')

  function hydrate(): void {
    if (!import.meta.client) return
    const current = document.documentElement.dataset.theme
    theme.value = current === 'dark' ? 'dark' : 'light'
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

  return { theme, hydrate, apply, toggle, isDark: computed(() => theme.value === 'dark') }
}
