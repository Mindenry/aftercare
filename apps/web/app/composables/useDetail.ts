import type { Ref } from 'vue'
import { ApiClientError } from '~/composables/useApi'

/**
 * Single-record fetch. `notFound` and `forbidden` stay separate so a detail page can say
 * "this record is not yours" instead of pretending the API is broken.
 */
export function useDetail<T>(path: () => string | null, options: { immediate?: boolean; enabled?: () => boolean } = {}) {
  const api = useApi()
  const data = ref(null) as Ref<T | null>
  const loading = ref(false)
  const error = ref<ApiClientError | null>(null)
  const notFound = ref(false)
  const forbidden = ref(false)
  const unavailable = ref(false)

  let sequence = 0

  async function load(): Promise<void> {
    if (options.enabled && !options.enabled()) {
      sequence++
      data.value = null
      loading.value = false
      unavailable.value = true
      return
    }
    unavailable.value = false
    const target = path()
    if (!target) {
      data.value = null
      loading.value = false
      return
    }

    const mine = ++sequence
    loading.value = true
    error.value = null
    notFound.value = false
    forbidden.value = false

    try {
      const result = await api.get<T>(target)
      if (mine !== sequence) return
      data.value = result
    } catch (caught) {
      if (mine !== sequence) return
      data.value = null
      if (caught instanceof ApiClientError) {
        if (caught.status === 404) notFound.value = true
        else if (caught.status === 403) forbidden.value = true
        else error.value = caught
      }
    } finally {
      if (mine === sequence) loading.value = false
    }
  }

  watch(
    () => path(),
    () => {
      if (options.immediate !== false) void load()
    },
  )

  onMounted(() => {
    if (options.immediate !== false) void load()
  })

  return { data, loading, error, notFound, forbidden, unavailable, load }
}
