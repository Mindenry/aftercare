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
    body: 'Today’s route, job checklist, parts and signature capture, built to keep working when the signal drops.',
  },
]
</script>

<template>
  <div class="min-h-dvh bg-canvas">
    <header class="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
      <div class="ac-container flex h-16 items-center gap-6">
        <UiLogo />

        <nav class="hidden items-center gap-1 md:flex" aria-label="Marketing">
          <a href="#product" class="rounded px-3 py-2 text-[13px] text-ink-2 hover:text-ink">Product</a>
          <a href="#lifecycle" class="rounded px-3 py-2 text-[13px] text-ink-2 hover:text-ink">Lifecycle</a>
          <a href="#surfaces" class="rounded px-3 py-2 text-[13px] text-ink-2 hover:text-ink">Surfaces</a>
        </nav>

        <div class="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            class="grid size-8 place-items-center rounded-[var(--ac-radius-sm)] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            aria-label="Toggle colour theme"
            @click="toggle"
          >
            <Sun class="ac-when-dark size-4" aria-hidden="true" />
            <Moon class="ac-when-light size-4" aria-hidden="true" />
          </button>
          <UiButton to="/login" variant="quiet" size="sm">Sign in</UiButton>
          <UiButton to="/register" size="sm">Create account</UiButton>
        </div>
      </div>
    </header>

    <main id="main">
      <!-- Hero -->
      <section class="relative overflow-hidden border-b border-line">
        <div class="ac-container grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-28">
          <div>
            <p class="ac-eyebrow">Warranty and field service operations</p>
            <h1 class="ac-display mt-5 max-w-[16ch] text-[clamp(2.6rem,6vw,4.25rem)] text-ink">
              The service record your warranty can trust.
            </h1>
            <p class="mt-6 max-w-[52ch] text-[16px] leading-7 text-ink-2">
              One system for registration, warranty decisions, service cases, dispatch and repair
              history. Built for organisations that still answer for the product after the sale.
            </p>

            <div class="mt-8 flex flex-wrap items-center gap-3">
              <UiButton to="/register" size="lg">
                Create an organisation
                <ArrowRight class="size-4" aria-hidden="true" />
              </UiButton>
              <UiButton to="/login" variant="secondary" size="lg">Sign in</UiButton>
            </div>

            <p class="mt-5 text-[12px] text-muted">
              Cookie sessions, CSRF protection and tenant-scoped records by default.
            </p>
          </div>

          <!-- Lifecycle ledger illustration -->
          <div class="relative">
            <div class="absolute -inset-6 -z-10 hidden ac-hairline-grid opacity-40 lg:block" aria-hidden="true" />
            <div class="rounded-[var(--ac-radius-md)] border border-line-default bg-surface shadow-sm">
              <div class="flex items-center justify-between border-b border-line px-4 py-3">
                <p class="ac-eyebrow">Service record</p>
                <UiStatusPill tone="success">Covered</UiStatusPill>
              </div>

              <ol class="divide-y divide-line">
                <li
                  v-for="(entry, index) in lifecycle"
                  :key="entry.step"
                  class="flex items-start gap-3 px-4 py-3.5"
                >
                  <span class="ac-mono mt-0.5 text-[11px] text-muted">0{{ index + 1 }}</span>
                  <span class="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  <div>
                    <p class="text-[13px] font-medium text-ink">{{ entry.step }}</p>
                    <p class="text-[12px] leading-5 text-muted">{{ entry.detail }}</p>
                  </div>
                </li>
              </ol>

              <div class="border-t border-line bg-sunken px-4 py-3">
                <p class="text-[11px] leading-4 text-muted">
                  Every row is a recorded event with an actor, a timestamp and a reason.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Product -->
      <section id="product" class="border-b border-line py-16 sm:py-20">
        <div class="ac-container">
          <div class="max-w-[62ch]">
            <p class="ac-eyebrow">Why teams switch</p>
            <h2 class="ac-display mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] text-ink">
              Field service software usually knows the job. AFTERCARE also knows the promise.
            </h2>
            <p class="mt-4 text-[15px] leading-7 text-ink-2">
              Most tools start at the work order and leave warranty, ownership and the customer
              record to spreadsheets. AFTERCARE starts at the product and carries the same record
              through every handoff.
            </p>
          </div>

          <div class="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            <article v-for="capability in capabilities" :key="capability.title" class="border-t border-line pt-4">
              <component :is="capability.icon" class="size-5 text-accent-text" aria-hidden="true" />
              <h3 class="mt-3 text-[15px] font-semibold text-ink">{{ capability.title }}</h3>
              <p class="mt-1.5 text-[13px] leading-6 text-ink-2">{{ capability.body }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- Lifecycle -->
      <section id="lifecycle" class="border-b border-line bg-sunken py-16 sm:py-20">
        <div class="ac-container">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="max-w-[46ch]">
              <p class="ac-eyebrow">One path</p>
              <h2 class="ac-display mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] text-ink">
                From serial number to signed report.
              </h2>
            </div>
            <p class="max-w-[40ch] text-[13px] leading-6 text-ink-2">
              Four stages, one identifier. Nothing is re-keyed between the counter, the dispatcher
              and the van.
            </p>
          </div>

          <ol class="mt-10 grid gap-px overflow-hidden rounded-[var(--ac-radius-md)] border border-line-default bg-line sm:grid-cols-2 lg:grid-cols-4">
            <li v-for="(entry, index) in lifecycle" :key="entry.step" class="bg-surface p-5">
              <p class="ac-mono text-[12px] text-accent-text">0{{ index + 1 }}</p>
              <h3 class="mt-3 text-[16px] font-semibold text-ink">{{ entry.step }}</h3>
              <p class="mt-1.5 text-[13px] leading-6 text-ink-2">{{ entry.detail }}</p>
            </li>
          </ol>
        </div>
      </section>

      <!-- Surfaces -->
      <section id="surfaces" class="border-b border-line py-16 sm:py-20">
        <div class="ac-container grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p class="ac-eyebrow">Three surfaces</p>
            <h2 class="ac-display mt-3 text-[clamp(1.9rem,3.4vw,2.6rem)] text-ink">
              Each person sees the part of the record they act on.
            </h2>
            <p class="mt-4 max-w-[42ch] text-[14px] leading-7 text-ink-2">
              Permissions are enforced by the API, not hidden buttons. The interface stays quiet
              about actions a role cannot take.
            </p>
          </div>

          <div class="divide-y divide-line border-y border-line">
            <div
              v-for="surface in surfaces"
              :key="surface.route"
              class="grid gap-2 py-5 sm:grid-cols-[180px_1fr] sm:gap-6"
            >
              <div>
                <p class="text-[14px] font-semibold text-ink">{{ surface.name }}</p>
                <p class="ac-mono mt-1 text-[11px] text-muted">{{ surface.route }}</p>
              </div>
              <p class="text-[13px] leading-6 text-ink-2">{{ surface.body }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- CTA -->
      <section class="bg-rail py-16 text-on-rail">
        <div class="ac-container flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-rail-muted">
              Start with one organisation
            </p>
            <p class="ac-display mt-3 max-w-[24ch] text-[clamp(2rem,4vw,3rem)]">
              Put the next repair on the record.
            </p>
            <p class="mt-3 max-w-[52ch] text-[13px] leading-6 text-rail-muted">
              Create the organisation, invite the service desk and register the first product.
              Demo data stays out of production.
            </p>
          </div>

          <div class="flex flex-wrap gap-3">
            <UiButton to="/register" size="lg">Create account</UiButton>
            <UiButton to="/login" variant="secondary" size="lg">Sign in</UiButton>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-line py-8">
      <div class="ac-container flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <UiLogo />
        <p class="text-[11px] text-muted">
          AFTERCARE · service, on the record. Built in Bangkok for teams working across timezones.
        </p>
      </div>
    </footer>
  </div>
</template>
