import { ApiClientError } from '~/composables/useApi'

export interface UploadResult {
  fileId: string
  name: string
}

/** Presign → PUT → complete, using the files contract. No dependency added. */
export function useUpload() {
  const api = useApi()
  const uploading = ref(false)
  const progress = ref(0)

  async function upload(file: File, purpose = 'case-attachment'): Promise<UploadResult> {
    uploading.value = true
    progress.value = 10

    try {
      const intent = await api.post<{
        fileId: string
        uploadUrl: string
        method: string
        headers: Record<string, string>
      }>('/files/presign', {
        purpose,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      })

      progress.value = 40

      const response = await fetch(intent.uploadUrl, {
        method: intent.method,
        headers: intent.headers,
        body: file,
      })

      if (!response.ok) {
        throw new ApiClientError({
          code: 'UPLOAD_FAILED',
          message: `Upload failed with status ${response.status}.`,
          status: response.status,
        })
      }

      progress.value = 80
      await api.post('/files/complete', { fileId: intent.fileId })
      progress.value = 100
      return { fileId: intent.fileId, name: file.name }
    } catch (caught) {
      if (caught instanceof ApiClientError) throw caught
      throw new ApiClientError({
        code: 'UPLOAD_FAILED',
        message: 'The file could not be uploaded. Check the storage service and try again.',
        status: 0,
        network: true,
      })
    } finally {
      uploading.value = false
    }
  }

  return { upload, uploading, progress }
}
