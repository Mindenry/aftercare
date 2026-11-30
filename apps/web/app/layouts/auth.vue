<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'

const { toggle } = useTheme()

const surfaces = [
  { name: 'Operations', detail: 'Inbox, dispatch, warranty and inventory in one queue.' },
  { name: 'Customer portal', detail: 'Coverage, visits and service reports for product owners.' },
  { name: 'Field work', detail: 'Today’s jobs, checklists and sign-off, online or offline.' },
]
</script>

<template>
  <div class="min-h-dvh bg-canvas lg:grid lg:grid-cols-[minmax(360px,42%)_1fr]">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <aside class="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-rail px-10 py-9 text-on-rail lg:flex xl:px-14 xl:py-12">
      <div class="flex items-center justify-between">
        <UiLogo tone="rail" to="/login" />
        <span class="text-[10px] font-semibold uppercase tracking-[0.16em] text-rail-muted">Service ledger</span>
      </div>

      <div class="max-w-[470px]">
        <p class="ac-display text-[52px] leading-[0.98] tracking-[-0.035em] text-on-rail">
          Service,<br />on the record.
        </p>
        <p class="mt-6 max-w-[40ch] text-[14px] leading-6 text-rail-muted">
          The same record follows the product from registration through warranty, dispatch and the
          signed repair report.
        </p>

        <div class="mt-10 border-t border-rail-line">
          <div v-for="surface in surfaces" :key="surface.name" class="grid grid-cols-[132px_1fr] gap-4 border-b border-rail-line py-3.5">
            <p class="text-[12px] font-medium text-on-rail">{{ surface.name }}</p>
            <p class="text-[12px] leading-5 text-rail-muted">{{ surface.detail }}</p>
          </div>
        </div>
      </div>

      <p class="max-w-[42ch] text-[11px] leading-5 text-rail-muted">
        Built for teams that still answer for the product after the sale.
      </p>
    </aside>

    <div class="flex min-h-dvh flex-col">
      <header class="flex h-16 items-center justify-between px-5 sm:px-10 lg:px-[7vw]">
        <UiLogo class="lg:hidden" />
        <p class="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-muted lg:block">
          Secure access
        </p>
        <button
          type="button"
          class="grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          aria-label="Toggle colour theme"
          @click="toggle"
        >
          <Sun class="ac-when-dark size-4" aria-hidden="true" />
          <Moon class="ac-when-light size-4" aria-hidden="true" />
        </button>
      </header>

      <main id="main" tabindex="-1" class="flex flex-1 items-center px-5 py-10 sm:px-10 lg:px-8 lg:py-14">
        <div class="mx-auto w-full max-w-[400px]">
          <slot />
        </div>
      </main>

      <footer class="mx-auto flex w-full max-w-[400px] flex-wrap items-center gap-x-4 gap-y-1 px-5 pb-6 text-[11px] text-muted sm:px-10 lg:px-0">
        <span>© 2026 AFTERCARE</span>
        <NuxtLink to="/" class="ac-target text-muted hover:text-ink">Home</NuxtLink>
        <span>Bangkok · Asia/Bangkok</span>
      </footer>
    </div>
  </div>
</template>
