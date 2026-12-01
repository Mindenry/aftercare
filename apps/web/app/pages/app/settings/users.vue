<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { MailPlus, Search } from '@lucide/vue'
import type { InvitationRow, RoleRow, UserRow } from '~/types/api'
import { ApiClientError } from '~/composables/useApi'

definePageMeta({ layout: 'app', requiresAuth: true, surface: 'console' })
useHead({ title: 'Users and roles' })

const api = useApi()
const auth = useAuthStore()
const toasts = useToasts()

const search = ref('')
const debouncedSearch = refDebounced(search, 300)
const status = ref('')
const roleId = ref('')
const page = ref(1)
const pageSize = ref(25)

const users = usePagedList<UserRow>({
  path: () => '/users',
  query: () => ({
    page: page.value,
    pageSize: pageSize.value,
    sort: 'createdAt',
    order: 'desc',
    ...(debouncedSearch.value ? { search: debouncedSearch.value } : {}),
    ...(status.value ? { status: status.value } : {}),
    ...(roleId.value ? { roleId: roleId.value } : {}),
  }),
})

const roles = usePagedList<RoleRow>({
  path: () => '/roles',
  query: () => ({ page: 1, pageSize: 100 }),
})

const invitations = usePagedList<InvitationRow>({
  path: () => '/invitations',
  query: () => ({ page: 1, pageSize: 25, status: 'PENDING' }),
})

const statusOptions = ['ACTIVE', 'INVITED', 'SUSPENDED'].map((value) => ({ value, label: statusLabel(value) }))
const roleOptions = computed(() => roles.rows.value.map((role) => ({ value: role.id, label: role.name })))

const columns = [
  { key: 'name', label: 'Person', sortable: false },
  { key: 'roles', label: 'Roles', width: '260px' },
  { key: 'status', label: 'Status', width: '120px' },
  { key: 'lastLoginAt', label: 'Last sign-in', width: '170px' },
]

watch([debouncedSearch, status, roleId], () => {
  page.value = 1
})
watch(pageSize, () => {
  page.value = 1
})

// ---- invite ----------------------------------------------------------------
const inviteOpen = ref(false)
const inviteEmail = ref('')
const inviteRoleId = ref('')
const inviting = ref(false)
const inviteError = ref('')

function openInvite(): void {
  inviteEmail.value = ''
  inviteRoleId.value = ''
  inviteError.value = ''
  inviteOpen.value = true
}

async function submitInvite(): Promise<void> {
  inviteError.value = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.value.trim())) {
    inviteError.value = 'Enter a valid email address.'
    return
  }
  if (!inviteRoleId.value) {
    inviteError.value = 'Choose a role for the invitation.'
    return
  }
  inviting.value = true
  try {
    await api.post<InvitationRow>('/invitations', {
      email: inviteEmail.value.trim(),
      roleId: inviteRoleId.value,
    })
    toasts.push({ tone: 'success', title: 'Invitation created', message: inviteEmail.value.trim() })
    inviteOpen.value = false
    await invitations.load()
  } catch (caught) {
    inviteError.value = caught instanceof ApiClientError ? caught.message : 'The invitation was not created.'
  } finally {
    inviting.value = false
  }
}

async function resend(invitation: InvitationRow): Promise<void> {
  try {
    await api.post(`/invitations/${invitation.id}/resend`)
    toasts.push({ tone: 'success', title: 'Invitation resent', message: invitation.email })
    await invitations.load()
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Could not resend',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  }
}

async function cancelInvitation(invitation: InvitationRow): Promise<void> {
  try {
    await api.delete(`/invitations/${invitation.id}`)
    toasts.push({ tone: 'info', title: 'Invitation cancelled', message: invitation.email })
    await invitations.load()
  } catch (caught) {
    toasts.push({
      tone: 'danger',
      title: 'Could not cancel',
      message: caught instanceof ApiClientError ? caught.message : undefined,
    })
  }
}

const canInvite = computed(() => auth.hasPermission('user:invite') && auth.hasPermission('role:assign'))
</script>

<template>
  <div>
    <UiPageHeader
      title="Users and roles"
      eyebrow="Settings"
      description="People in this organisation, the roles attached to them, and pending invitations."
    >
      <template #meta>
        <span class="ac-mono text-[12.5px] text-muted">{{ users.meta.value.total }} users</span>
        <span class="ac-mono text-[12.5px] text-muted">· {{ invitations.meta.value.total }} pending invitations</span>
      </template>
      <template #actions>
        <UiButton v-if="canInvite" @click="openInvite">
          <MailPlus class="size-4" aria-hidden="true" />
          Invite user
        </UiButton>
      </template>
    </UiPageHeader>

    <div class="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_180px_220px]">
      <div class="relative">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <UiInput v-model="search" placeholder="Name or email" class="pl-9" aria-label="Search users" />
      </div>
      <UiSelect v-model="status" :options="statusOptions" placeholder="All statuses" aria-label="Filter by status" />
      <UiSelect v-model="roleId" :options="roleOptions" placeholder="All roles" aria-label="Filter by role" />
    </div>

    <UiApiGap v-if="users.unavailable.value" feature="User directory" endpoint="/users" />
    <UiErrorState v-else-if="users.error.value" title="Could not load users" :request-id="users.error.value.requestId" @retry="users.load" />

    <template v-else>
      <UiTable
        :columns="columns"
        :rows="users.rows.value"
        :row-key="(row: UserRow) => row.id"
        :loading="users.loading.value"
        caption="Users"
        empty-title="No users match these filters"
      >
        <template #cell-name="{ row }">
          <p class="font-medium text-ink">{{ fullName(row) }}</p>
          <p class="text-[12.5px] text-muted">{{ row.email }}</p>
        </template>
        <template #cell-roles="{ row }">
          <div class="flex flex-wrap gap-1">
            <UiBadge v-for="role in row.roles ?? []" :key="role.id" tone="neutral">{{ role.name ?? role.key }}</UiBadge>
            <span v-if="!row.roles?.length" class="text-[12.5px] text-muted">No role</span>
          </div>
        </template>
        <template #cell-status="{ value }">
          <UiStatusPill :tone="statusTone(String(value))">{{ statusLabel(String(value)) }}</UiStatusPill>
        </template>
        <template #cell-lastLoginAt="{ value }">
          <span class="text-[12.5px] text-muted">{{ value ? relativeTime(String(value)) : 'Never' }}</span>
        </template>
      </UiTable>

      <UiPagination v-model:page="page" v-model:page-size="pageSize" :total="users.meta.value.total" />
    </template>

    <UiCard class="mt-6" title="Pending invitations" description="Invitations that have not been accepted yet.">
      <div v-if="invitations.unavailable.value">
        <UiApiGap feature="Invitations" endpoint="/invitations" method="GET" />
      </div>
      <UiErrorState v-else-if="invitations.error.value" compact title="Could not load invitations" :request-id="invitations.error.value.requestId" @retry="invitations.load" />
      <div v-else-if="invitations.loading.value" class="space-y-2">
        <UiSkeleton v-for="i in 3" :key="i" height="36px" />
      </div>
      <ul v-else-if="invitations.rows.value.length" class="divide-y divide-line">
        <li v-for="invitation in invitations.rows.value" :key="invitation.id" class="flex flex-wrap items-center justify-between gap-2 py-3">
          <div>
            <p class="text-[13.5px] text-ink">{{ invitation.email }}</p>
            <p class="text-[12.5px] text-muted">
              {{ invitation.role?.name ?? 'Role pending' }} · expires {{ formatDate(invitation.expiresAt) }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <UiButton v-if="canInvite" variant="quiet" size="sm" @click="resend(invitation)">Resend</UiButton>
            <UiButton v-if="canInvite" variant="quiet" size="sm" @click="cancelInvitation(invitation)">Cancel</UiButton>
          </div>
        </li>
      </ul>
      <UiEmptyState v-else title="No pending invitations" description="Invite a teammate to give them a role." compact />
    </UiCard>

    <UiDialog v-model:open="inviteOpen" title="Invite a user" description="An invitation email is created with a secure, expiring link.">
      <div v-if="inviteError" class="mb-3 rounded-[var(--ac-radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[12.5px] text-danger-fg" role="alert">{{ inviteError }}</div>
      <div class="space-y-4">
        <UiField label="Email" required>
          <UiInput v-model="inviteEmail" type="email" placeholder="teammate@company.com" autocomplete="off" />
        </UiField>
        <UiField label="Role" required hint="The role is attached when the invitation is accepted.">
          <UiSelect v-model="inviteRoleId" :options="roleOptions" placeholder="Choose a role" />
        </UiField>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="inviteOpen = false">Cancel</UiButton>
        <UiButton :loading="inviting" @click="submitInvite">Send invitation</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
