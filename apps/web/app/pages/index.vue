<script setup lang="ts">
import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  Moon,
  ScrollText,
  ShieldCheck,
  Sun,
  Users,
  Wrench,
} from '@lucide/vue'

definePageMeta({ surface: 'public' })

useHead({
  title: 'Warranty and field service, on the record',
  meta: [
    {
      name: 'description',
      content:
        'AFTERCARE unifies warranty eligibility, service cases, dispatch and repair records for teams that service physical products.',
    },
  ],
})

const { toggle } = useTheme()

const capabilities = [
  {
    icon: ShieldCheck,
    title: 'Warranty decisions with a rule trace',
    body: 'Start date, exclusions, claim limits and transfers evaluate the same way every time. Every decision keeps the reasoning that produced it.',
  },
  {
    icon: CalendarDays,
    title: 'Dispatch that respects the working day',
    body: 'SLA clocks run on your business calendar and timezone, not wall clock hours. At-risk work surfaces before it breaches.',
  },
  {
    icon: Wrench,
    title: 'Repair history a technician can trust',
    body: 'Diagnosis, parts consumed, labour and customer sign-off stay attached to the work order, not scattered across chat and paper.',
  },
  {
    icon: ScrollText,
    title: 'A record the customer can read',
    body: 'Product owners see coverage, upcoming visits and published reports without calling the service desk for an update.',
  },
  {
    icon: Users,
    title: 'Roles that match the floor',
    body: 'Agents, dispatchers, technicians, warehouse and warranty officers each get the actions their role actually needs.',
  },
  {
    icon: ChartColumn,
    title: 'Numbers that come from the ledger',
    body: 'Response times, first-time fix and stock levels derive from recorded events, so reports agree with the work.',
  },
]

const lifecycle = [
  { step: 'Register', detail: 'Product, owner and purchase evidence.' },
  { step: 'Verify', detail: 'Deterministic warranty eligibility with reasons.' },
  { step: 'Resolve', detail: 'Case, dispatch, parts and repair in one thread.' },
  { step: 'Sign off', detail: 'Inspection, customer confirmation and a published report.' },
]

const record = [
  { time: '09:14', stage: 'Reported', detail: 'Cold water, no pressure' },
  { time: '10:02', stage: 'Triaged', detail: 'Covered · pump assembly' },
  { time: '11:30', stage: 'Visit', detail: 'Narin S. · 13:00–15:00' },
  { time: '14:05', stage: 'Repair', detail: 'Pressure switch replaced' },
  { time: '15:12', stage: 'Report', detail: 'Signed by the owner' },
]

const surfaces = [
  {
    name: 'Customer portal',
    route: '/portal',
    body: 'Coverage, open requests, upcoming visits and signed reports for the people who own the product.',
  },
  {
    name: 'Operations console',
    route: '/app',
    body: 'The service desk, dispatch board and inventory ledger for managers, agents and warehouse teams.',
  },
  {
    name: 'Technician workspace',
    route: '/tech',
    body: "Today's route, job checklist, parts and signature capture, built to keep working when the signal drops.",
  },
]
</script>

<template>
  <div class="min-h-dvh bg-canvas">
    <a href="#main" class="ac-skip-link">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-[3px]">
      <div class="ac-container flex h-16 items-center gap-8">
        <UiLogo />

        <nav class="hidden items-center gap-6 md:flex" aria-label="Marketing">
          <a href="#product" class="ac-target text-[13.5px] text-ink-2 transition-colors hover:text-ink">Product</a>
          <a href="#lifecycle" class="ac-target text-[13.5px] text-ink-2 transition-colors hover:text-ink">Lifecycle</a>
          <a href="#surfaces" class="ac-target text-[13.5px] text-ink-2 transition-colors hover:text-ink">Surfaces</a>
        </nav>

        <div class="ml-auto flex items-center gap-2">
          <button
            type="button"
            class="grid size-9 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            aria-label="Toggle colour theme"
            @click="toggle($event)"
          >
            <Sun class="ac-when-dark size-4" :stroke-width="1.7" aria-hidden="true" />
            <Moon class="ac-when-light size-4" :stroke-width="1.7" aria-hidden="true" />
          </button>
          <NuxtLink
            to="/login"
            class="ac-target px-2 text-[13.5px] text-ink-2 transition-colors hover:text-ink"
          >
            Sign in
          </NuxtLink>
          <UiButton to="/register" size="sm">Create account</UiButton>
        </div>
      </div>
    </header>

    <main id="main" tabindex="-1">
      <!-- Hero: one statement, one record. -->
      <section class="border-b border-line">
        <div class="ac-container grid items-center gap-14 py-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:py-24">
          <div>
            <p class="ac-eyebrow">Warranty and field service operations</p>
            <h1 class="ac-text-display-lg mt-5 max-w-[15ch] text-ink">
              The service record your warranty can trust.
            </h1>
            <p class="mt-6 max-w-[48ch] text-[16px] leading-7 text-ink-2">
              One system for registration, warranty decisions, service cases, dispatch and repair
              history. Built for organisations that still answer for the product after the sale.
            </p>

            <div class="mt-9 flex flex-wrap items-center gap-3">
              <UiButton to="/register" size="lg">
                Create an organisation
                <ArrowRight class="size-4" :stroke-width="1.8" aria-hidden="true" />
              </UiButton>
              <NuxtLink
                to="/login"
                class="inline-flex h-11 items-center px-2 text-[14px] font-medium text-ink-2 underline decoration-line-control underline-offset-[6px] transition-colors hover:text-ink hover:decoration-ink"
              >
                Sign in to a workspace
              </NuxtLink>
            </div>

            <p class="mt-8 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-muted">
              <span>Cookie sessions and CSRF protection</span>
              <span class="hidden text-line-control sm:inline" aria-hidden="true">·</span>
              <span>Tenant-scoped records by default</span>
            </p>
          </div>

          <!-- The record, drawn once on load. -->
          <div class="relative">
            <div class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface">
              <div class="flex items-center justify-between border-b border-line px-5 py-3">
                <div class="flex items-baseline gap-2.5">
                  <span class="ac-mono text-[12.5px] text-muted">CS-2481</span>
                  <span class="text-[12.5px] text-ink-2">Heat pump · no cold water</span>
                </div>
                <UiStatusPill tone="success">Covered</UiStatusPill>
              </div>

              <ol class="ac-stagger relative px-5 py-4">
                <span class="absolute left-[26px] top-6 bottom-6 w-px bg-line" aria-hidden="true" />
                <span
                  class="absolute left-[26px] top-6 h-[calc(100%-48px)] w-px origin-top bg-accent ac-draw"
                  aria-hidden="true"
                />

                <li
                  v-for="(entry, index) in record"
                  :key="entry.stage"
                  class="ac-rise relative flex items-center gap-4 py-2.5"
                >
                  <span class="flex w-[13px] shrink-0 justify-center">
                    <span
                      class="size-[7px] rounded-full ring-4 ring-surface"
                      :class="index < 4 ? 'bg-accent' : 'bg-ink'"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="ac-mono w-9 shrink-0 text-[12.5px] tabular-nums text-muted">
                    {{ entry.time }}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[13.5px] font-medium leading-5 text-ink">{{ entry.stage }}</span>
                    <span class="block truncate text-[12.5px] leading-4 text-muted">{{ entry.detail }}</span>
                  </span>
                  <span
                    v-if="index === 4"
                    class="rounded-[3px] border border-line px-1.5 py-0.5 text-[12.5px] text-muted"
                  >
                    Signed
                  </span>
                </li>
              </ol>

              <div class="flex items-center justify-between border-t border-line px-5 py-2.5">
                <p class="text-[12.5px] text-muted">Example record</p>
                <p class="ac-mono text-[12.5px] text-muted">5 events · 1 owner</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Product -->
      <section id="product" class="border-b border-line py-16 sm:py-24">
        <div class="ac-container">
          <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
            <h2 class="ac-text-section max-w-[24ch] text-ink">
              Field service software usually knows the job. AFTERCARE also knows the promise.
            </h2>
            <p class="max-w-[48ch] text-[14px] leading-7 text-ink-2 lg:justify-self-end">
              Most tools start at the work order and leave warranty, ownership and the customer
              record to spreadsheets. AFTERCARE starts at the product and carries the same record
              through every handoff.
            </p>
          </div>

          <div class="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            <article
              v-for="(capability, index) in capabilities"
              :key="capability.title"
              class="border-t border-line-default pt-4"
            >
              <div class="flex items-center justify-between">
                <component
                  :is="capability.icon"
                  class="size-[18px] text-ink-2"
                  :stroke-width="1.6"
                  aria-hidden="true"
                />
                <span class="ac-index">{{ String(index + 1).padStart(2, '0') }}</span>
              </div>
              <h3 class="mt-4 text-[15px] font-semibold leading-6 text-ink">{{ capability.title }}</h3>
              <p class="mt-2 text-[13.5px] leading-6 text-ink-2">{{ capability.body }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- Lifecycle -->
      <section id="lifecycle" class="border-b border-line bg-rail py-16 sm:py-20">
        <div class="ac-container">
          <div class="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p class="ac-eyebrow">One path</p>
              <h2 class="ac-text-section mt-3 max-w-[20ch] text-ink">
                From serial number to signed report.
              </h2>
            </div>
            <p class="max-w-[42ch] text-[13.5px] leading-6 text-ink-2">
              Four stages, one identifier. Nothing is re-keyed between the counter, the dispatcher
              and the van.
            </p>
          </div>

          <ol class="mt-12 grid gap-px overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-line sm:grid-cols-2 lg:grid-cols-4">
            <li v-for="(entry, index) in lifecycle" :key="entry.step" class="bg-surface p-5">
              <p class="ac-index text-[12.5px]">{{ String(index + 1).padStart(2, '0') }}</p>
              <h3 class="mt-6 text-[15px] font-semibold leading-6 text-ink">{{ entry.step }}</h3>
              <p class="mt-1.5 text-[13.5px] leading-6 text-ink-2">{{ entry.detail }}</p>
              <span
                class="mt-5 block h-px w-full bg-accent/25"
                :style="{ width: `${(index + 1) * 25}%` }"
                aria-hidden="true"
              />
            </li>
          </ol>
        </div>
      </section>

      <!-- Surfaces -->
      <section id="surfaces" class="border-b border-line py-16 sm:py-24">
        <div class="ac-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p class="ac-eyebrow">Three surfaces</p>
            <h2 class="ac-text-section mt-3 max-w-[18ch] text-ink">
              Each person sees the part of the record they act on.
            </h2>
            <p class="mt-4 max-w-[40ch] text-[13.5px] leading-6 text-ink-2">
              Permissions are enforced by the service, not hidden buttons. The interface stays quiet
              about actions a role cannot take.
            </p>
          </div>

          <div class="divide-y divide-line border-y border-line">
            <NuxtLink
              v-for="surface in surfaces"
              :key="surface.route"
              :to="surface.route"
              class="group grid gap-2 py-5 transition-colors hover:bg-hover sm:grid-cols-[190px_1fr_auto] sm:items-baseline sm:gap-6"
            >
              <p class="text-[14px] font-medium text-ink">{{ surface.name }}</p>
              <p class="text-[13.5px] leading-6 text-ink-2">{{ surface.body }}</p>
              <ArrowRight
                class="hidden size-4 text-line-control transition-[color,transform] duration-[var(--ac-duration-fast)] group-hover:translate-x-0.5 group-hover:text-ink sm:block"
                :stroke-width="1.8"
                aria-hidden="true"
              />
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- CTA -->
      <section class="ac-cta-band border-t border-white/10 py-16 text-[#f7f9f8] sm:py-20">
        <div class="ac-container flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-end">
          <div>
            <p class="ac-mono text-[12.5px] text-white/50">Start with one organisation</p>
            <p class="ac-display mt-4 max-w-[20ch] text-[38px] leading-[40px] text-white">
              Put the next repair on the record.
            </p>
            <p class="mt-4 max-w-[52ch] text-[13.5px] leading-6 text-white/60">
              Create the organisation, invite the service desk and register the first product.
              Demo data stays out of production.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-4">
            <NuxtLink
              to="/register"
              class="inline-flex h-11 items-center gap-2 rounded-[var(--ac-radius-sm)] bg-white px-4 text-[14px] font-medium text-[#0e1211] transition-colors hover:bg-white/90"
            >
              Create account
              <ArrowRight class="size-4" :stroke-width="1.8" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink
              to="/login"
              class="inline-flex h-11 items-center px-2 text-[14px] text-white/70 underline decoration-white/25 underline-offset-[6px] transition-colors hover:text-white"
            >
              Sign in
            </NuxtLink>
          </div>
        </div>
      </section>
    </main>

    <footer class="py-8">
      <div class="ac-container flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <UiLogo />
        <p class="text-[12.5px] text-muted">
          AFTERCARE · service, on the record. Built in Bangkok for teams working across timezones.
        </p>
      </div>
    </footer>
  </div>
</template>
