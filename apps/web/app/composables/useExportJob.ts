import { ApiClientError } from '~/composables/useApi'
import type { ExportJobResult } from '~/types/api'

/**
 * Creates a real export job and polls until the API returns a short-lived URL.
 * Both /reports/export and /audit-logs/export share the `{ jobId }` response.
 */
export function useExportJob() {
  const api = useApi()
  const running = ref(false)
  const error = ref('')

  async function wait(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms))
  }

  async function run(createPath: string, pollPath: string, body: Record<string, unknown>): Promise<string> {
    running.value = true
    error.value = ''
    try {
      const created = await api.post<{ jobId: string }>(createPath, body)
      if (!created?.jobId) throw new Error('missing job id')

      for (let attempt = 0; attempt < 30; attempt += 1) {
        await wait(attempt === 0 ? 400 : 900)
        const job = await api.get<ExportJobResult>(`${pollPath}/${created.jobId}`)
        if (job.url) return job.url
        if (job.status === 'FAILED') throw new Error('export failed')
      }
      throw new Error('export timed out')
    } catch (caught) {
      error.value =
        caught instanceof ApiClientError
          ? caught.message
          : 'The export could not be prepared. Try again in a moment.'
      throw caught
    } finally {
      running.value = false
    }
  }

  return { run, running, error }
}
