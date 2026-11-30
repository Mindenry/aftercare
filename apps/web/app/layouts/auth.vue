<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'

const { toggle } = useTheme()
</script>

<template>
  <div class="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,480px)_1fr]">
    <div class="flex min-h-dvh flex-col px-5 py-5 sm:px-10">
      <div class="flex items-center justify-between">
        <UiLogo />
        <button
          type="button"
          class="grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          aria-label="Toggle colour theme"
          @click="toggle"
        >
          <Sun class="ac-when-dark size-4" aria-hidden="true" />
          <Moon class="ac-when-light size-4" aria-hidden="true" />
        </button>
      </div>

      <main id="main" class="flex flex-1 items-center py-10">
        <div class="w-full sm:max-w-[400px]">
          <slot />
        </div>
      </main>

      <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        <span>© 2026 AFTERCARE</span>
        <NuxtLink to="/" class="hover:text-ink">Home</NuxtLink>
        <span>Service, on the record.</span>
      </p>
    </div>

    <aside
      class="relative hidden flex-col justify-between overflow-hidden border-l border-rail-line bg-rail p-12 lg:flex"
      aria-hidden="true"
    >
      <div class="ac-ledger-rule absolute inset-0 opacity-25" />

      <div class="relative flex items-center justify-between">
        <UiLogo tone="rail" to="/login" />
        <span class="text-[11px] uppercase tracking-[0.14em] text-rail-muted">Service ledger</span>
      </div>

      <div class="relative max-w-[440px]">
        <p class="ac-display text-[44px] leading-[1.05] text-on-rail">
          Service, on the record.
        </p>
        <p class="mt-5 max-w-[38ch] text-[14px] leading-6 text-rail-muted">
          Warranty, dispatch and repair history in one accountable ledger — readable by the
          customer, usable by the technician, auditable by the manager.
        </p>

        <ol class="mt-10 space-y-3">
          <li
            v-for="(step, index) in ['Product registered', 'Warranty verified', 'Visit scheduled', 'Repair recorded', 'Customer signs off']"
            :key="step"
            class="flex items-center gap-3 border-b border-rail-line pb-3"
          >
            <span class="ac-mono w-6 text-[11px] text-rail-muted">0{{ index + 1 }}</span>
            <span class="text-[13px] text-on-rail">{{ step }}</span>
          </li>
        </ol>
      </div>

      <div class="relative flex items-center gap-2 text-[11px] text-rail-muted">
        <span class="size-1.5 rounded-full bg-accent" />
        <span>One record from sale to sign-off.</span>
      </div>
    </aside>
  </div>
</template>
