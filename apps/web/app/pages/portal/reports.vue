<script setup lang="ts">
import { Download } from '@lucide/vue'
import type { ServiceReportRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'portal', requiresAuth: true, surface: 'portal' })
useHead({ title: 'Reports' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()
const runtime = useRuntimeConfig()
const timezone = computed(() => auth.user?.timezone ?? 'Asia/Bangkok')

const page = ref(1)
const pageSize = ref(25)
const reports = usePagedList<ServiceReportRow>({
  path: () => '/portal/reports',
  query: () => ({ page: page.value, pageSize: pageSize.value }),
  enabled: () => Boolean(runtime.public.features.portalApi),
})

const downloading = ref<string | null>(null)

async function download(report: ServiceReportRow): Promise<void> {
  downloading.value = report.id
  try {
    const result = await api.get<{ url: string; expiresAt?: string }>(`/portal/reports/${report.id}/pdf-url`)
    window.open(result.url, '_blank', 'noopener')
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Report unavailable',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  } finally {
    downloading.value = null
  }
}
</script>

<template>
  <div>
    <UiPageHeader title="Reports" eyebrow="Customer portal" description="Published service reports. Drafts stay internal until sign-off." back-to="/portal" back-label="Overview" />

    <UiApiGap v-if="reports.unavailable.value" feature="Your reports" endpoint="/portal/reports" />
    <UiErrorState v-else-if="reports.error.value" title="Could not load reports" :request-id="reports.error.value.requestId" @retry="reports.load" />

    <template v-else>
      <div v-if="reports.loading.value" class="space-y-2">
        <UiSkeleton v-for="i in 4" :key="i" height="44px" />
      </div>

      <UiCard v-else-if="reports.rows.value.length" title="Published reports">
        <ul class="divide-y divide-line">
          <li v-for="report in reports.rows.value" :key="report.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p class="text-[14px] font-medium text-ink">{{ report.summary || report.reportNumber || 'Service report' }}</p>
              <p class="mt-0.5 text-[12.5px] text-muted">
                {{ report.reportNumber ?? 'Report' }} · {{ formatDate(report.publishedAt ?? report.createdAt, timezone) }}
              </p>
            </div>
            <UiButton variant="secondary" size="sm" :loading="downloading === report.id" @click="download(report)">
              <Download class="size-3.5" aria-hidden="true" />
              PDF
            </UiButton>
          </li>
        </ul>
      </UiCard>

      <UiEmptyState v-else title="No reports yet" description="After a visit is inspected and signed off, the published report appears here." />

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="reports.meta.value.total" />
    </template>
  </div>
</template>
