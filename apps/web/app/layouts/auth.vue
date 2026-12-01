<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'

const { toggle } = useTheme()

const record = [
  { time: '09:14', title: 'Case raised', detail: 'Cold water, no pressure', tag: 'Warranty' },
  { time: '10:02', title: 'Coverage confirmed', detail: 'Covered to 14 Aug 2027', tag: 'Evidence' },
  { time: '11:30', title: 'Visit assigned', detail: 'Narin S. · 13:00–15:00', tag: 'Dispatch' },
  { time: '—', title: 'Report awaiting sign-off', detail: 'Signed copy goes to the owner', tag: 'Record' },
]
</script>

<template>
  <div class="min-h-dvh bg-canvas lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(430px,520px)]">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <aside
      class="relative hidden min-h-dvh flex-col justify-between overflow-hidden border-r border-line bg-rail px-12 py-10 lg:flex xl:px-16 xl:py-12"
    >
      <div class="flex items-center justify-between">
        <UiLogo to="/login" />
        <span class="ac-eyebrow">Service ledger</span>
      </div>

      <div class="max-w-[520px]">
        <h2 class="ac-display text-[44px] leading-[46px] tracking-[-0.04em] text-ink">
          Every repair<br />leaves a record.
        </h2>
        <p class="mt-5 max-w-[38ch] text-[14px] leading-6 text-ink-2">
          Warranty, dispatch and sign-off run in one thread, so the next person never has to ask
          what happened before.
        </p>

        <div class="relative mt-10 pl-6">
          <span class="absolute left-0 top-2 bottom-2 w-px bg-line-default" aria-hidden="true" />
          <span
            class="absolute left-0 top-2 h-[calc(75%-8px)] w-px origin-top bg-accent ac-draw"
            aria-hidden="true"
          />

          <ol class="ac-stagger space-y-0">
            <li
              v-for="(entry, index) in record"
              :key="entry.title"
              class="ac-rise relative flex items-baseline gap-4 border-b border-line py-3.5 last:border-b-0"
            >
              <span
                class="absolute -left-6 top-[22px] size-[7px] -translate-x-[3px] rounded-full border-2"
                :class="
                  index === record.length - 1
                    ? 'border-line-strong bg-surface'
                    : 'border-accent bg-accent'
                "
                aria-hidden="true"
              />
              <span class="ac-mono w-10 shrink-0 text-[12.5px] tabular-nums text-muted">
                {{ entry.time }}
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-[13.5px] font-medium leading-5 text-ink">{{ entry.title }}</span>
                <span class="block truncate text-[12.5px] leading-5 text-muted">{{ entry.detail }}</span>
              </span>
              <span class="shrink-0 text-[12.5px] text-muted">{{ entry.tag }}</span>
            </li>
          </ol>
        </div>

        <p class="mt-4 text-[12.5px] text-muted">Example record</p>
      </div>

      <p class="max-w-[42ch] text-[12.5px] leading-5 text-rail-muted">
        Built for teams that still answer for the product after the sale.
      </p>
    </aside>

    <div class="flex min-h-dvh flex-col">
      <header class="flex h-16 items-center justify-between px-5 sm:px-10 lg:px-10">
        <UiLogo class="lg:hidden" to="/login" />
        <span class="ac-eyebrow hidden lg:block">Secure access</span>
        <button
          type="button"
          class="grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          aria-label="Toggle colour theme"
          @click="toggle($event)"
        >
          <Sun class="ac-when-dark size-4" :stroke-width="1.7" aria-hidden="true" />
          <Moon class="ac-when-light size-4" :stroke-width="1.7" aria-hidden="true" />
        </button>
      </header>

      <main id="main" tabindex="-1" class="flex flex-1 items-start px-5 py-10 sm:px-10 lg:items-center lg:px-10 lg:py-12">
        <div class="mx-auto w-full max-w-[360px]">
          <slot />
        </div>
      </main>

      <footer
        class="mx-auto flex w-full max-w-[360px] flex-wrap items-center gap-x-4 gap-y-1 px-5 pb-6 text-[12.5px] text-muted sm:px-10 lg:px-0"
      >
        <span>© 2026 AFTERCARE</span>
        <NuxtLink to="/" class="ac-target text-muted transition-colors hover:text-ink">Home</NuxtLink>
        <span>Bangkok · Asia/Bangkok</span>
      </footer>
    </div>
  </div>
</template>
