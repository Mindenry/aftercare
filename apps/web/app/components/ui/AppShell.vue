<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { Bell, ChevronDown, LogOut, Menu, Moon, Search, Sun, UserRound } from '@lucide/vue'
import type { NavGroup } from '~/utils/navigation'

const props = defineProps<{
  surface: 'console' | 'portal' | 'tech'
  nav: NavGroup[]
  section?: string
}>()

const route = useRoute()
const auth = useAuthStore()
const { toggle } = useTheme()

const drawerOpen = ref(false)
const userMenuOpen = ref(false)
const commandOpen = ref(false)
const userMenu = ref<HTMLElement | null>(null)

onClickOutside(userMenu, () => {
  userMenuOpen.value = false
})

const hasRail = computed(() => props.surface !== 'portal')

const homeRoute = computed(() => {
  if (props.surface === 'portal') return '/portal'
  if (props.surface === 'tech') return '/tech'
  return '/app'
})

const profileRoute = computed(() =>
  props.surface === 'portal' ? '/portal/profile' : '/app/settings',
)

const containerClass = computed(() =>
  props.surface === 'portal' ? 'mx-auto w-full max-w-[1120px] px-4 sm:px-8' : 'ac-container',
)

const topNavItems = computed(() => props.nav.flatMap((group) => group.items))
const allItems = computed(() => topNavItems.value)

watch(
  () => route.fullPath,
  () => {
    drawerOpen.value = false
    userMenuOpen.value = false
  },
)

function isActive(to: string): boolean {
  const root = homeRoute.value
  if (to === root) return route.path === root
  return route.path === to || route.path.startsWith(`${to}/`)
}

/** Continuous index across groups, so the rail reads like a contents page. */
function indexOf(to: string): string {
  const index = allItems.value.findIndex((item) => item.to === to)
  return String(index + 1).padStart(2, '0')
}

const activeItem = computed(() => topNavItems.value.find((item) => isActive(item.to)))
const crumbLabel = computed(
  () =>
    activeItem.value?.label ??
    (props.surface === 'console' ? 'Dashboard' : (props.section ?? 'Workspace')),
)
const roleLabel = computed(() => {
  const role = auth.user?.roles[0]
  if (!role) return ''
  const labels: Record<string, string> = {
    ORG_OWNER: 'Owner',
    ORG_ADMIN: 'Administrator',
    SERVICE_MANAGER: 'Service manager',
    CS_AGENT: 'Service agent',
    DISPATCHER: 'Dispatcher',
    TECHNICIAN: 'Technician',
    WAREHOUSE_MANAGER: 'Warehouse manager',
    INVENTORY_STAFF: 'Inventory staff',
    WARRANTY_OFFICER: 'Warranty officer',
    CUSTOMER: 'Customer',
    PLATFORM_ADMIN: 'Platform administrator',
  }
  return labels[role] ?? statusLabel(role)
})

function onGlobalKey(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    commandOpen.value = true
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))

async function signOut(): Promise<void> {
  userMenuOpen.value = false
  await auth.logout()
  await navigateTo('/login')
}
</script>

<template>
  <div class="min-h-dvh bg-canvas" :data-surface="surface">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <!-- Rail: a contents page for the workspace, quiet enough to read for hours. -->
    <aside
      v-if="hasRail"
      class="fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-rail lg:flex lg:w-[64px] xl:w-[var(--ac-layout-rail)]"
      aria-label="Primary navigation"
    >
      <div class="flex h-14 items-center px-4 xl:px-5">
        <UiLogo :compact="true" class="xl:hidden" :to="homeRoute" />
        <UiLogo class="hidden xl:inline-flex" :to="homeRoute" />
      </div>

      <div v-if="auth.user" class="mx-3 mb-3 hidden border-b border-rail-line pb-4 pt-1 xl:block">
        <p class="truncate text-[13px] font-medium leading-5 text-on-rail">
          {{ auth.user.organizationName }}
        </p>
        <p class="mt-0.5 truncate text-[11px] leading-4 text-rail-muted">{{ roleLabel }}</p>
      </div>

      <nav class="flex-1 overflow-y-auto px-2 pb-4 pt-1 xl:px-3" aria-label="Workspace">
        <div v-for="(group, index) in nav" :key="group.label ?? index" class="mb-5">
          <p v-if="group.label" class="mb-1 hidden px-2 text-[10px] leading-4 text-rail-muted xl:block">
            {{ group.label }}
          </p>
          <ul class="ac-stagger space-y-px">
            <li v-for="item in group.items" :key="item.to" class="ac-rise">
              <NuxtLink
                :to="item.to"
                class="group relative flex h-9 items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 text-[13px] transition-[background-color,color] duration-[var(--ac-duration-fast)] ease-[var(--ac-ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ac-focus-rail)]"
                :class="
                  isActive(item.to)
                    ? 'bg-rail-active font-medium text-on-rail'
                    : 'text-rail-muted hover:bg-rail-hover hover:text-on-rail'
                "
                :title="item.label"
                :aria-current="isActive(item.to) ? 'page' : undefined"
              >
                <span v-if="isActive(item.to)" class="ac-tick" aria-hidden="true" />
                <span
                  class="ac-index hidden w-4 shrink-0 transition-colors xl:inline"
                  :class="isActive(item.to) ? 'text-accent-text' : ''"
                  aria-hidden="true"
                >
                  {{ indexOf(item.to) }}
                </span>
                <component :is="item.icon" class="size-[18px] shrink-0" :stroke-width="1.6" aria-hidden="true" />
                <span class="hidden truncate xl:inline">{{ item.label }}</span>
                <span
                  v-if="item.badge !== undefined"
                  class="ac-mono ml-auto hidden text-[11px] tabular-nums text-rail-muted xl:inline"
                >
                  {{ item.badge }}
                </span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>

      <div class="border-t border-rail-line p-2 xl:p-3">
        <div v-if="auth.user" class="hidden items-center gap-2.5 px-1 py-1 xl:flex">
          <span
            class="grid size-7 shrink-0 place-items-center rounded-full bg-rail-active text-[10px] font-semibold text-on-rail"
          >
            {{ auth.initials || 'A' }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[12px] font-medium leading-4 text-on-rail">{{ auth.displayName }}</p>
            <p class="truncate text-[10px] leading-4 text-rail-muted">{{ roleLabel }}</p>
          </div>
          <button
            type="button"
            class="grid size-7 shrink-0 place-items-center rounded-[var(--ac-radius-sm)] text-rail-muted transition-colors hover:bg-rail-hover hover:text-on-rail focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ac-focus-rail)]"
            aria-label="Sign out"
            title="Sign out"
            @click="signOut"
          >
            <LogOut class="size-4" :stroke-width="1.6" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          class="flex w-full items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 py-2 text-left text-rail-muted transition-colors hover:bg-rail-hover hover:text-on-rail xl:hidden"
          aria-label="Sign out"
          @click="signOut"
        >
          <LogOut class="size-4 shrink-0" :stroke-width="1.6" aria-hidden="true" />
        </button>
      </div>
    </aside>

    <div :class="hasRail ? 'lg:pl-[64px] xl:pl-[var(--ac-layout-rail)]' : ''">
      <header
        class="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-[2px]"
        :style="{ height: surface === 'portal' ? '64px' : 'var(--ac-layout-topbar)' }"
      >
        <div class="flex h-full items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            class="-ml-1 grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover lg:hidden"
            aria-label="Open navigation"
            @click="drawerOpen = true"
          >
            <Menu class="size-5" :stroke-width="1.6" aria-hidden="true" />
          </button>

          <UiLogo v-if="surface === 'portal'" class="mr-2" />

          <div class="min-w-0 flex-1">
            <template v-if="surface === 'portal'">
              <p v-if="section" class="hidden text-[12px] text-muted sm:block">{{ section }}</p>
              <p v-else class="truncate text-[13px] font-medium text-ink-2">AFTERCARE</p>
            </template>
            <template v-else>
              <p class="flex items-center gap-2 text-[13px] leading-4">
                <span v-if="section" class="hidden text-muted sm:inline">{{ section }}</span>
                <span v-if="section" class="hidden text-line-control sm:inline" aria-hidden="true">/</span>
                <span class="truncate font-medium text-ink">{{ crumbLabel }}</span>
              </p>
            </template>
          </div>

          <button
            type="button"
            class="ml-auto hidden h-8 w-[228px] items-center gap-2 rounded-[var(--ac-radius-sm)] border border-line bg-sunken/60 px-2.5 text-left text-[12px] text-muted transition-colors hover:border-line-control hover:text-ink xl:flex"
            @click="commandOpen = true"
          >
            <Search class="size-3.5 shrink-0" :stroke-width="1.7" aria-hidden="true" />
            <span class="flex-1">Search or jump to</span>
            <span class="ac-key">Ctrl K</span>
          </button>

          <button
            type="button"
            class="ml-auto grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink xl:ml-0 xl:hidden"
            aria-label="Search"
            @click="commandOpen = true"
          >
            <Search class="size-4" :stroke-width="1.7" aria-hidden="true" />
          </button>

          <!-- Portal destinations live in the top bar. -->
          <nav v-if="surface === 'portal'" class="hidden items-center gap-1 lg:flex" aria-label="Portal">
            <NuxtLink
              v-for="item in topNavItems"
              :key="item.to"
              :to="item.to"
              class="group relative flex h-16 items-center px-3 text-[13px] transition-colors"
              :class="isActive(item.to) ? 'font-medium text-ink' : 'text-muted hover:text-ink'"
              :aria-current="isActive(item.to) ? 'page' : undefined"
            >
              {{ item.label }}
              <span
                v-if="isActive(item.to)"
                class="absolute inset-x-3 bottom-0 h-[2px] bg-accent"
                aria-hidden="true"
              />
            </NuxtLink>
          </nav>

          <button
            type="button"
            class="grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            aria-label="Toggle colour theme"
            @click="toggle($event)"
          >
            <Sun class="ac-when-dark size-4" :stroke-width="1.7" aria-hidden="true" />
            <Moon class="ac-when-light size-4" :stroke-width="1.7" aria-hidden="true" />
          </button>

          <button
            type="button"
            class="relative hidden size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink sm:grid"
            aria-label="Notifications"
            disabled
            title="Notifications are not available yet"
          >
            <Bell class="size-4" :stroke-width="1.7" aria-hidden="true" />
          </button>

          <div v-if="auth.user" ref="userMenu" class="relative">
            <button
              type="button"
              class="flex items-center gap-2 rounded-[var(--ac-radius-sm)] py-1 pl-1 pr-1.5 transition-colors hover:bg-hover"
              :aria-expanded="userMenuOpen"
              aria-haspopup="menu"
              @click="userMenuOpen = !userMenuOpen"
            >
              <span
                class="grid size-7 place-items-center rounded-full border border-line bg-surface text-[10px] font-semibold text-ink"
                aria-hidden="true"
              >
                {{ auth.initials || 'A' }}
              </span>
              <span class="hidden max-w-32 truncate text-[13px] font-medium text-ink sm:inline">
                {{ auth.displayName }}
              </span>
              <ChevronDown class="hidden size-3.5 text-muted sm:inline" :stroke-width="1.7" aria-hidden="true" />
            </button>

            <Transition name="menu">
              <div
                v-if="userMenuOpen"
                class="absolute right-0 top-[calc(100%+8px)] w-60 overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-raised py-1 shadow-lg"
                role="menu"
              >
                <div class="px-3 py-2.5">
                  <p class="truncate text-[13px] font-medium text-ink">{{ auth.displayName }}</p>
                  <p class="truncate text-[11px] text-muted">{{ auth.user.email }}</p>
                  <p class="mt-0.5 truncate text-[11px] text-muted">{{ auth.user.organizationName }}</p>
                </div>
                <div class="border-t border-line py-1">
                  <NuxtLink
                    :to="profileRoute"
                    class="flex items-center gap-2 px-3 py-2 text-[13px] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                    role="menuitem"
                  >
                    <UserRound class="size-4" :stroke-width="1.7" aria-hidden="true" />
                    Profile
                  </NuxtLink>
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                    role="menuitem"
                    @click="signOut"
                  >
                    <LogOut class="size-4" :stroke-width="1.7" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              </div>
            </Transition>
          </div>
        </div>
      </header>

      <main
        id="main"
        tabindex="-1"
        class="pb-24 pt-8"
        :class="surface === 'tech' ? 'pb-28 lg:pb-10' : ''"
      >
        <div :class="containerClass">
          <slot />
        </div>
      </main>

      <footer v-if="surface !== 'tech'" class="border-t border-line py-4 text-[11px] text-muted">
        <div :class="containerClass">
          <p>AFTERCARE · service, on the record</p>
        </div>
      </footer>
    </div>

    <!-- Portal bottom tabs on small screens -->
    <nav
      v-if="surface === 'portal'"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label="Customer portal"
    >
      <ul class="flex h-16">
        <li v-for="item in topNavItems.slice(0, 4)" :key="item.to" class="flex-1">
          <NuxtLink
            :to="item.to"
            class="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px]"
            :class="isActive(item.to) ? 'text-accent-text' : 'text-muted'"
            :aria-current="isActive(item.to) ? 'page' : undefined"
          >
            <component :is="item.icon" class="size-5" :stroke-width="1.6" aria-hidden="true" />
            {{ item.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <!-- Technician bottom tabs on small screens -->
    <nav
      v-if="surface === 'tech'"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      aria-label="Technician workspace"
    >
      <ul class="flex">
        <li v-for="item in topNavItems.slice(0, 3)" :key="item.to" class="flex-1">
          <NuxtLink
            :to="item.to"
            class="flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]"
            :class="isActive(item.to) ? 'text-accent-text' : 'text-muted'"
            :aria-current="isActive(item.to) ? 'page' : undefined"
          >
            <component :is="item.icon" class="size-5" :stroke-width="1.6" aria-hidden="true" />
            {{ item.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <!-- Small-screen drawer for rail surfaces -->
    <UiDrawer v-model:open="drawerOpen" title="Navigation" size="sm">
      <nav aria-label="Mobile navigation">
        <div v-for="(group, index) in nav" :key="group.label ?? index" class="mb-5">
          <p v-if="group.label" class="mb-1 px-2 text-[10px] text-muted">{{ group.label }}</p>
          <ul class="space-y-px">
            <li v-for="item in group.items" :key="item.to">
              <NuxtLink
                :to="item.to"
                class="relative flex h-10 items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 text-[14px]"
                :class="isActive(item.to) ? 'bg-selected font-medium text-ink' : 'text-ink-2 hover:bg-hover'"
                :aria-current="isActive(item.to) ? 'page' : undefined"
              >
                <span v-if="isActive(item.to)" class="ac-tick" aria-hidden="true" />
                <component :is="item.icon" class="size-5" :stroke-width="1.6" aria-hidden="true" />
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
    </UiDrawer>

    <UiCommandPalette v-model:open="commandOpen" :nav="nav" :surface="surface" />
  </div>
</template>

<style scoped>
.menu-enter-active,
.menu-leave-active {
  transition:
    opacity var(--ac-duration-fast) var(--ac-ease-standard),
    transform var(--ac-duration-fast) var(--ac-ease-standard);
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
