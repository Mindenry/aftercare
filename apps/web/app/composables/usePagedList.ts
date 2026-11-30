import type { Ref } from 'vue'
import type { PageMeta } from '@aftercare/shared'
import { ApiClientError } from '~/composables/useApi'

export interface PagedListOptions {
  path: () => string
  query?: () => Record<string, unknown>
  /** Feature gate for endpoints that are not deployed yet. */
  enabled?: () => boolean
}

/**
 * Server-paginated list bound to a contract endpoint.
 * A 404 from a list route means the endpoint is not deployed yet, which is surfaced as
 * `unavailable` (an explicit gap) rather than "no records".
 */
export function usePagedList<T>(options: PagedListOptions) {
  const api = useApi()

  const rows = ref([]) as Ref<T[]>
  const meta = ref<PageMeta>({
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 0,
    hasNext: false,
    hasPrev: false,
  })
  const loading = ref(true)
  const error = ref<ApiClientError | null>(null)
  const unavailable = ref(false)
  const loadedOnce = ref(false)

  let sequence = 0

  async function load(): Promise<void> {
    if (options.enabled && !options.enabled()) {
      sequence++
      loading.value = false
      unavailable.value = true
      rows.value = []
      return
    }
    const mine = ++sequence
    loading.value = true
    error.value = null
    unavailable.value = false

    try {
      const result = await api.page<T>(options.path(), { query: options.query?.() })
      if (mine !== sequence) return
      rows.value = result.data
      meta.value = result.meta
      loadedOnce.value = true
    } catch (caught) {
      if (mine !== sequence) return
      if (caught instanceof ApiClientError && caught.status === 404) {
        unavailable.value = true
      } else {
        error.value = caught instanceof ApiClientError ? caught : null
      }
      rows.value = []
    } finally {
      if (mine === sequence) loading.value = false
    }
  }

  const key = computed(() => `${options.path()}|${JSON.stringify(options.query?.() ?? {})}`)

  watch(key, () => {
    void load()
  })

  onMounted(() => {
    void load()
  })

  return { rows, meta, loading, error, unavailable, loadedOnce, load }
}
