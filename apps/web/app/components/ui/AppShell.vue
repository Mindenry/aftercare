<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { Bell, ChevronDown, LogOut, Menu, Moon, Sun, UserRound } from '@lucide/vue'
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

const profileRoute = computed(() => (props.surface === 'portal' ? '/portal/profile' : '/app/settings'))

const containerClass = computed(() =>
  props.surface === 'portal' ? 'mx-auto w-full max-w-[1120px] px-4 sm:px-6' : 'ac-container',
)

const topNavItems = computed(() => props.nav.flatMap((group) => group.items))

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

async function signOut(): Promise<void> {
  userMenuOpen.value = false
  await auth.logout()
  await navigateTo('/login')
}
</script>

<template>
  <div class="min-h-dvh bg-canvas">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <!-- Primary rail: operations and technician surfaces -->
    <aside
      v-if="hasRail"
      class="fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-rail-line bg-rail lg:flex lg:w-16 xl:w-[var(--ac-layout-rail)]"
      aria-label="Primary navigation"
    >
      <div class="flex h-14 items-center px-4 xl:px-5">
        <UiLogo tone="rail" :compact="true" class="xl:hidden" :to="homeRoute" />
        <UiLogo tone="rail" class="hidden xl:inline-flex" :to="homeRoute" />
      </div>

      <nav class="flex-1 overflow-y-auto px-2 pb-4 pt-2 xl:px-3" aria-label="Workspace">
        <div v-for="(group, index) in nav" :key="group.label ?? index" class="mb-4">
          <p
            v-if="group.label"
            class="mb-1 hidden px-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-rail-muted xl:block"
          >
            {{ group.label }}
          </p>
          <ul class="space-y-0.5">
            <li v-for="item in group.items" :key="item.to">
              <NuxtLink
                :to="item.to"
                class="group relative flex h-9 items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 text-[13px] transition-colors"
                :class="
                  isActive(item.to)
                    ? 'bg-rail-active text-on-rail'
                    : 'text-rail-muted hover:bg-rail-hover hover:text-on-rail'
                "
                :title="item.label"
                :aria-current="isActive(item.to) ? 'page' : undefined"
              >
                <span
                  v-if="isActive(item.to)"
                  class="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <component :is="item.icon" class="size-5 shrink-0" aria-hidden="true" />
                <span class="hidden truncate xl:inline">{{ item.label }}</span>
                <span
                  v-if="item.badge !== undefined"
                  class="ml-auto hidden rounded-full bg-rail-hover px-1.5 text-[11px] text-on-rail xl:inline"
                >
                  {{ item.badge }}
                </span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>

      <div class="border-t border-rail-line p-2 xl:p-3">
        <button
          type="button"
          class="flex w-full items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 py-2 text-left text-rail-muted transition-colors hover:bg-rail-hover hover:text-on-rail"
          @click="signOut"
        >
          <LogOut class="size-4 shrink-0" aria-hidden="true" />
          <span class="hidden text-[13px] xl:inline">Sign out</span>
        </button>
      </div>
    </aside>

    <div :class="hasRail ? 'lg:pl-16 xl:pl-[var(--ac-layout-rail)]' : ''">
      <header
        class="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur"
        style="height: var(--ac-layout-topbar)"
      >
        <div class="flex h-full items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            class="-ml-1 grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover lg:hidden"
            aria-label="Open navigation"
            @click="drawerOpen = true"
          >
            <Menu class="size-5" aria-hidden="true" />
          </button>

          <UiLogo v-if="surface === 'portal'" class="mr-2" />

          <div class="min-w-0 flex-1">
            <p v-if="section" class="truncate text-[12px] font-medium text-muted">{{ section }}</p>
            <p v-else class="truncate text-[13px] font-medium text-ink-2">AFTERCARE</p>
          </div>

          <!-- Portal destinations live in the top bar, per the screen spec. -->
          <nav
            v-if="surface === 'portal'"
            class="hidden items-center gap-1 lg:flex"
            aria-label="Portal"
          >
            <NuxtLink
              v-for="item in topNavItems"
              :key="item.to"
              :to="item.to"
              class="relative flex h-14 items-center px-3 text-[13px] transition-colors"
              :class="isActive(item.to) ? 'text-ink' : 'text-muted hover:text-ink'"
              :aria-current="isActive(item.to) ? 'page' : undefined"
            >
              {{ item.label }}
              <span
                v-if="isActive(item.to)"
                class="absolute inset-x-3 bottom-0 h-0.5 bg-accent"
                aria-hidden="true"
              />
            </NuxtLink>
          </nav>

          <button
            type="button"
            class="grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            aria-label="Toggle colour theme"
            @click="toggle"
          >
            <Sun class="ac-when-dark size-4" aria-hidden="true" />
            <Moon class="ac-when-light size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            class="relative grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            aria-label="Notifications"
            disabled
            title="Notifications arrive with phase 2"
          >
            <Bell class="size-4" aria-hidden="true" />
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
                class="grid size-7 place-items-center rounded-full bg-accent-tint text-[11px] font-semibold text-accent-on-tint"
                aria-hidden="true"
              >
                {{ auth.initials || 'A' }}
              </span>
              <span class="hidden max-w-32 truncate text-[13px] font-medium text-ink sm:inline">
                {{ auth.displayName }}
              </span>
              <ChevronDown class="hidden size-3.5 text-muted sm:inline" aria-hidden="true" />
            </button>

            <div
              v-if="userMenuOpen"
              class="absolute right-0 top-[calc(100%+6px)] w-56 overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-raised py-1 shadow-lg"
              role="menu"
            >
              <div class="border-b border-line px-3 py-2">
                <p class="truncate text-[13px] font-medium text-ink">{{ auth.displayName }}</p>
                <p class="truncate text-[11px] text-muted">{{ auth.user.email }}</p>
                <p class="mt-0.5 truncate text-[11px] text-muted">{{ auth.user.organizationName }}</p>
              </div>
              <NuxtLink
                :to="profileRoute"
                class="flex items-center gap-2 px-3 py-2 text-[13px] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                role="menuitem"
              >
                <UserRound class="size-4" aria-hidden="true" />
                Profile
              </NuxtLink>
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                role="menuitem"
                @click="signOut"
              >
                <LogOut class="size-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main
        id="main"
        class="pb-24 pt-6 sm:pt-8"
        :class="surface === 'tech' ? 'pb-28 lg:pb-10' : ''"
      >
        <div :class="containerClass">
          <slot />
        </div>
      </main>

      <footer
        v-if="surface !== 'tech'"
        class="border-t border-line py-4 text-[11px] text-muted"
      >
        <div :class="containerClass">
          <p>AFTERCARE · service, on the record.</p>
        </div>
      </footer>
    </div>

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
            <component :is="item.icon" class="size-5" aria-hidden="true" />
            {{ item.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <!-- Small-screen drawer for rail surfaces -->
    <UiDrawer v-model:open="drawerOpen" title="Navigation" size="sm">
      <nav aria-label="Mobile navigation">
        <div v-for="(group, index) in nav" :key="group.label ?? index" class="mb-4">
          <p
            v-if="group.label"
            class="mb-1 px-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted"
          >
            {{ group.label }}
          </p>
          <ul class="space-y-0.5">
            <li v-for="item in group.items" :key="item.to">
              <NuxtLink
                :to="item.to"
                class="flex h-10 items-center gap-2.5 rounded-[var(--ac-radius-sm)] px-2 text-[14px]"
                :class="isActive(item.to) ? 'bg-selected text-ink' : 'text-ink-2 hover:bg-hover'"
                :aria-current="isActive(item.to) ? 'page' : undefined"
              >
                <component :is="item.icon" class="size-5" aria-hidden="true" />
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
    </UiDrawer>
  </div>
</template>
