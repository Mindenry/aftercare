<script setup lang="ts">
import { Plus } from '@lucide/vue'
import type { KnowledgeArticleRow, KnowledgeCategoryRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Knowledge base' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const search = ref('')
const status = ref('')
const categoryId = ref('')
const page = ref(1)
const pageSize = ref(25)

const categories = usePagedList<KnowledgeCategoryRow>({
  path: () => '/knowledge/categories',
  query: () => ({ page: 1, pageSize: 100 }),
})
const articles = usePagedList<KnowledgeArticleRow>({
  path: () => '/knowledge/articles',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    sort: 'updatedAt',
    order: 'desc',
    ...(search.value ? { search: search.value } : {}),
    ...(status.value ? { status: status.value } : {}),
    ...(categoryId.value ? { categoryId: categoryId.value } : {}),
  }),
})

const categoryMap = computed(() => new Map(categories.rows.value.map((row) => [row.id, row])))
const categoryOptions = computed(() => categories.rows.value.map((row) => ({ value: row.id, label: row.name })))
const statusOptions = ['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((value) => ({ value, label: statusLabel(value) }))
const visibilityOptions = ['INTERNAL', 'PUBLIC'].map((value) => ({ value, label: statusLabel(value) }))

watch([search, status, categoryId, pageSize], () => {
  page.value = 1
})

// ---- editor ----------------------------------------------------------------
const editorOpen = ref(false)
const editingId = ref('')
const saving = ref(false)
const editorError = ref('')
const form = reactive({ title: '', summary: '', bodyMarkdown: '', visibility: 'INTERNAL', categoryId: '' })

function openCreate(): void {
  editingId.value = ''
  Object.assign(form, { title: '', summary: '', bodyMarkdown: '', visibility: 'INTERNAL', categoryId: '' })
  editorError.value = ''
  editorOpen.value = true
}

async function openEdit(article: KnowledgeArticleRow): Promise<void> {
  editingId.value = article.id
  editorError.value = ''
  editorOpen.value = true
  try {
    const detail = await api.get<KnowledgeArticleRow>(`/knowledge/articles/${article.id}`)
    Object.assign(form, {
      title: detail.title,
      summary: detail.summary ?? '',
      bodyMarkdown: detail.bodyMarkdown ?? '',
      visibility: detail.visibility,
      categoryId: detail.categoryId ?? '',
    })
  } catch (caught) {
    editorError.value = caught instanceof ApiClientError ? caught.message : 'Could not load the article.'
  }
}

async function saveArticle(): Promise<void> {
  editorError.value = ''
  if (form.title.trim().length < 2 || form.bodyMarkdown.trim().length < 1) {
    editorError.value = 'Title and body are required.'
    return
  }
  saving.value = true
  try {
    const payload = {
      title: form.title.trim(),
      summary: form.summary.trim() || undefined,
      bodyMarkdown: form.bodyMarkdown,
      visibility: form.visibility,
      categoryId: form.categoryId || undefined,
    }
    if (editingId.value) await api.patch(`/knowledge/articles/${editingId.value}`, payload)
    else await api.post('/knowledge/articles', payload)
    toasts.push({ tone: 'success', title: editingId.value ? 'Article updated' : 'Draft created' })
    editorOpen.value = false
    await articles.load()
  } catch (caught) {
    editorError.value = caught instanceof ApiClientError ? caught.message : 'The article was not saved.'
  } finally {
    saving.value = false
  }
}

// ---- viewer ----------------------------------------------------------------
const viewerOpen = ref(false)
const viewer = ref<KnowledgeArticleRow | null>(null)
const viewerLoading = ref(false)
const viewerError = ref('')

async function openViewer(article: KnowledgeArticleRow): Promise<void> {
  viewerOpen.value = true
  viewerLoading.value = true
  viewerError.value = ''
  try {
    viewer.value = await api.get<KnowledgeArticleRow>(`/knowledge/articles/${article.id}`)
  } catch (caught) {
    viewerError.value = caught instanceof ApiClientError ? caught.message : 'Could not load the article.'
  } finally {
    viewerLoading.value = false
  }
}

async function publish(article: KnowledgeArticleRow): Promise<void> {
  try {
    await api.post(`/knowledge/articles/${article.id}/publish`)
    toasts.push({ tone: 'success', title: 'Article published' })
    viewerOpen.value = false
    await articles.load()
  } catch (caught) {
    toasts.push({ tone: 'danger', title: 'Publish failed', message: caught instanceof ApiClientError ? caught.message : undefined })
  }
}

async function archive(article: KnowledgeArticleRow): Promise<void> {
  try {
    await api.post(`/knowledge/articles/${article.id}/archive`, { reason: 'Archived from the console' })
    toasts.push({ tone: 'success', title: 'Article archived' })
    viewerOpen.value = false
    await articles.load()
  } catch (caught) {
    toasts.push({ tone: 'danger', title: 'Archive failed', message: caught instanceof ApiClientError ? caught.message : undefined })
  }
}
</script>

<template>
  <div>
    <UiPageHeader
      title="Knowledge base"
      eyebrow="Knowledge"
      description="Internal and public articles for the service desk and customers."
    >
      <template #actions>
        <UiButton v-if="auth.hasPermission('knowledge:write')" @click="openCreate">
          <Plus class="size-4" aria-hidden="true" /> New article
        </UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_170px_220px]">
      <UiInput v-model="search" placeholder="Search title or summary" aria-label="Search articles" />
      <UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" aria-label="Filter by status" />
      <UiSelect v-model="categoryId" :options="categoryOptions" placeholder="All categories" aria-label="Filter by category" />
    </div>

    <UiApiGap v-if="articles.unavailable.value" feature="Knowledge articles" />
    <UiErrorState v-else-if="articles.error.value" title="Could not load articles" :request-id="articles.error.value.requestId" @retry="articles.load" />

    <template v-else>
      <UiTable
        :columns="[
          { key: 'title', label: 'Article' },
          { key: 'categoryId', label: 'Category', width: '180px' },
          { key: 'visibility', label: 'Visibility', width: '110px' },
          { key: 'status', label: 'Status', width: '120px' },
          { key: 'version', label: 'Ver.', align: 'right', width: '70px' },
          { key: 'updatedAt', label: 'Updated', width: '150px' },
        ]"
        :rows="articles.rows.value"
        :row-key="(row: KnowledgeArticleRow) => row.id"
        :loading="articles.loading.value"
        caption="Knowledge articles"
        empty-title="No articles match these filters"
      >
        <template #cell-title="{ row }">
          <button type="button" class="block w-full text-left" @click="openViewer(row)">
            <span class="block truncate font-medium text-ink hover:text-ink">{{ row.title }}</span>
            <span class="block truncate text-[12.5px] text-muted">{{ row.summary }}</span>
          </button>
        </template>
        <template #cell-categoryId="{ value }"><span class="text-[12.5px] text-ink-2">{{ value ? categoryMap.get(String(value))?.name ?? 'â€”' : 'Uncategorised' }}</span></template>
        <template #cell-visibility="{ value }"><UiStatusPill :tone="value === 'PUBLIC' ? 'info' : 'neutral'">{{ statusLabel(String(value)) }}</UiStatusPill></template>
        <template #cell-status="{ value }"><UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill></template>
        <template #cell-version="{ value }"><span class="ac-mono">{{ value }}</span></template>
        <template #cell-updatedAt="{ value }"><span class="text-[12.5px] text-muted">{{ relativeTime(String(value)) }}</span></template>
      </UiTable>
      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="articles.meta.value.total" />
    </template>

    <UiDialog v-model:open="editorOpen" :title="editingId ? 'Edit article' : 'New article'" description="Drafts stay internal until published.">
      <div v-if="editorError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ editorError }}</div>
      <div class="space-y-3">
        <UiField label="Title" required><UiInput v-model="form.title" /></UiField>
        <div class="grid gap-3 sm:grid-cols-2">
          <UiField label="Category" optional><UiSelect v-model="form.categoryId" :options="categoryOptions" placeholder="Uncategorised" /></UiField>
          <UiField label="Visibility" required><UiSelect v-model="form.visibility" :options="visibilityOptions" /></UiField>
        </div>
        <UiField label="Summary" optional><UiInput v-model="form.summary" /></UiField>
        <UiField label="Body (Markdown)" required><UiTextarea v-model="form.bodyMarkdown" :rows="10" /></UiField>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="editorOpen = false">Cancel</UiButton>
        <UiButton :loading="saving" @click="saveArticle">Save</UiButton>
      </template>
    </UiDialog>

    <UiDrawer v-model:open="viewerOpen" :title="viewer?.title ?? 'Article'" size="lg">
      <div v-if="viewerLoading"><UiSkeleton height="200px" /></div>
      <UiErrorState v-else-if="viewerError" title="Could not load the article" message="The article could not be opened. Try again." />
      <div v-else-if="viewer" class="space-y-3">
        <div class="flex flex-wrap items-center gap-2">
          <UiStatusPill :tone="statusTone(viewer.status)">{{ statusLabel(viewer.status) }}</UiStatusPill>
          <UiStatusPill :tone="viewer.visibility === 'PUBLIC' ? 'info' : 'neutral'">{{ statusLabel(viewer.visibility) }}</UiStatusPill>
          <span class="ac-mono text-[12.5px] text-muted">v{{ viewer.version }}</span>
        </div>
        <p class="text-[12.5px] text-muted">{{ viewer.summary }}</p>
        <pre class="whitespace-pre-wrap border-t border-line pt-3 font-sans text-[13.5px] leading-6 text-ink-2">{{ viewer.bodyMarkdown }}</pre>
      </div>
      <template #footer>
        <UiButton v-if="viewer && auth.hasPermission('knowledge:write')" variant="secondary" @click="openEdit(viewer)">Edit</UiButton>
        <UiButton v-if="viewer?.status === 'DRAFT' && auth.hasPermission('knowledge:write')" @click="publish(viewer)">Publish</UiButton>
        <UiButton v-if="viewer?.status === 'PUBLISHED' && auth.hasPermission('knowledge:write')" variant="secondary" @click="archive(viewer)">Archive</UiButton>
      </template>
    </UiDrawer>
  </div>
</template>
