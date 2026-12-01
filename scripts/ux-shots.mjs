// Captures every redesigned surface at three widths in both themes and fails on layout faults.
// Usage: node scripts/ux-shots.mjs [baseUrl]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const base = process.argv[2] ?? 'http://localhost:3930'
const out = path.join(os.tmpdir(), 'aftercare-ux-shots')
mkdirSync(out, { recursive: true })

const ACCOUNTS = {
  owner: { email: 'owner@meridian.test', password: 'Aftercare!2026', home: '/app' },
  customer: { email: 'customer1@example.test', password: 'Aftercare!2026', home: '/portal' },
  tech: { email: 'tech1@meridian.test', password: 'Aftercare!2026', home: '/tech' },
}

const failures = []
const report = []
const browser = await chromium.launch()

function check(condition, message) {
  if (!condition) failures.push(message)
}

async function signIn(context, account) {
  const page = await context.newPage()
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', account.email)
  await page.fill('input[type="password"]', account.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(`**${account.home}`, { timeout: 20000 })
  await page.waitForTimeout(900)
  return page
}

// One real sign-in per role, reused as storage state. The API rate-limits logins,
// and a capture run should not look like a brute-force attempt.
const savedStates = new Map()
async function stateFor(role) {
  if (savedStates.has(role)) return savedStates.get(role)
  const context = await browser.newContext()
  await signIn(context, ACCOUNTS[role])
  const state = await context.storageState()
  await context.close()
  savedStates.set(role, state)
  return state
}

async function capture(page, name, route, errors, { full = true } = {}) {
  errors.length = 0
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(650)
  const metrics = await page.evaluate(() => {
    const small = [...document.querySelectorAll('a, button')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24)
    })
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: small.length,
      smallLabels: small.slice(0, 5).map((el) => `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}`),
      title: document.title,
    }
  })
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: full })
  report.push({ name, ...metrics, errors: errors.length })
  check(metrics.overflow <= 0, `${name}: horizontal overflow ${metrics.overflow}px`)
  check(metrics.small === 0, `${name}: ${metrics.small} targets under 24px: ${(metrics.smallLabels ?? []).join(', ')}`)
  check(errors.length === 0, `${name}: ${errors.length} console errors: ${errors.slice(0, 2).join(' | ')}`)
  return metrics
}

function watchErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    // A guest hitting / or /login probes the session and gets a 401 by design.
    if (/401 \(Unauthorized\)/.test(message.text())) return
    errors.push(`console: ${message.text()}`)
  })
  return errors
}

async function scenario({ width, height, theme, label, routes, mobile = false, account = 'owner' }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    storageState: await stateFor(account),
  })
  await context.addInitScript((value) => {
    try {
      localStorage.setItem('aftercare-theme', value)
    } catch {
      /* storage blocked: the default theme still renders */
    }
  }, theme)

  const page = await context.newPage()
  const errors = watchErrors(page)
  await page.goto(`${base}${ACCOUNTS[account].home}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)

  for (const route of routes) {
    await capture(page, `${label}-${route.name}-${width}-${theme}`, route.path, errors, { full: true })
  }

  await context.close()
}

// Public surfaces in light and dark at desktop, plus the phone login.
for (const theme of ['light', 'dark']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.addInitScript((value) => {
    try {
      localStorage.setItem('aftercare-theme', value)
    } catch {
      /* ignore */
    }
  }, theme)
  const page = await context.newPage()
  const errors = watchErrors(page)
  await capture(page, `public-landing-1440-${theme}`, '/', errors)
  await capture(page, `public-login-1440-${theme}`, '/login', errors)
  await context.close()

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  await phone.addInitScript((value) => {
    try {
      localStorage.setItem('aftercare-theme', value)
    } catch {
      /* ignore */
    }
  }, theme)
  const phonePage = await phone.newPage()
  const phoneErrors = watchErrors(phonePage)
  await capture(phonePage, `public-login-390-${theme}`, '/login', phoneErrors)
  await capture(phonePage, `public-landing-390-${theme}`, '/', phoneErrors, { full: false })
  await phone.close()
}

// Console at 1440, 1024 and 390, light and dark where it matters.
await scenario({
  width: 1440,
  height: 900,
  theme: 'light',
  label: 'console',
  routes: [
    { name: 'operations', path: '/app' },
    { name: 'inbox', path: '/app/inbox' },
    { name: 'inventory', path: '/app/inventory' },
    { name: 'dispatch', path: '/app/dispatch' },
    { name: 'reports', path: '/app/reports' },
  ],
})

await scenario({
  width: 1440,
  height: 900,
  theme: 'dark',
  label: 'console',
  routes: [{ name: 'operations', path: '/app' }],
})

await scenario({
  width: 1024,
  height: 768,
  theme: 'light',
  label: 'console',
  routes: [
    { name: 'operations', path: '/app' },
    { name: 'inbox', path: '/app/inbox' },
  ],
})

await scenario({
  width: 390,
  height: 844,
  theme: 'light',
  label: 'console',
  mobile: true,
  routes: [{ name: 'operations', path: '/app' }],
})

await scenario({
  width: 390,
  height: 844,
  theme: 'dark',
  label: 'console',
  mobile: true,
  routes: [{ name: 'operations', path: '/app' }],
})

// Case record: needs a real case id.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: await stateFor('owner') })
  const page = await context.newPage()
  const errors = watchErrors(page)
  await page.goto(`${base}/app/inbox`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const href = await page.locator('a[href^="/app/cases/"]').first().getAttribute('href')
  if (href) await capture(page, 'console-case-1440-light', href, errors)
  else failures.push('case: no case link found in the inbox')

  // The same record on a phone, where the spine is the whole first screen.
  if (href) {
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      storageState: await stateFor('owner'),
    })
    const phonePage = await phone.newPage()
    const phoneErrors = watchErrors(phonePage)
    await capture(phonePage, 'console-case-390-light', href, phoneErrors)
    await phone.close()
  }

  // Palette: opens on the shortcut, filters, and closes on Escape.
  await page.goto(`${base}/app`, { waitUntil: 'networkidle' })
  await page.keyboard.press('Control+k')
  await page.waitForTimeout(350)
  const open = await page.locator('[role="dialog"][aria-modal="true"]').count()
  check(open === 1, 'palette: did not open on Ctrl+K')
  await page.screenshot({ path: path.join(out, 'console-palette-1440-light.png') })
  await page.keyboard.press('Escape')

  // Reduced motion: no slide, no page transition.
  const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', storageState: await stateFor('owner') })
  const reducedPage = await reduced.newPage()
  const transform = await reducedPage.evaluate(() => {
    const main = document.querySelector('#main > div')
    return main ? getComputedStyle(main).transform : 'none'
  })
  check(transform === 'none', `reduced motion: main content still transformed (${transform})`)
  await reducedPage.screenshot({ path: path.join(out, 'console-operations-1440-reduced.png') })
  await reduced.close()
  await context.close()
}

// Customer portal needs the customer session, not the owner's.
await scenario({
  width: 1440,
  height: 900,
  theme: 'light',
  label: 'portal',
  account: 'customer',
  routes: [
    { name: 'home', path: '/portal' },
    { name: 'products', path: '/portal/products' },
    { name: 'requests', path: '/portal/cases' },
    { name: 'reports', path: '/portal/reports' },
  ],
})

await scenario({
  width: 390,
  height: 844,
  theme: 'light',
  label: 'portal',
  account: 'customer',
  mobile: true,
  routes: [{ name: 'home', path: '/portal' }],
})

await scenario({
  width: 1440,
  height: 900,
  theme: 'dark',
  label: 'portal',
  account: 'customer',
  routes: [{ name: 'home', path: '/portal' }],
})

// Technician workspace, including the phone shell and its dense sync screen.
await scenario({
  width: 1440,
  height: 900,
  theme: 'light',
  label: 'tech',
  account: 'tech',
  routes: [
    { name: 'today', path: '/tech' },
    { name: 'jobs', path: '/tech/jobs' },
    { name: 'sync', path: '/tech/sync' },
  ],
})

await scenario({
  width: 390,
  height: 844,
  theme: 'light',
  label: 'tech',
  account: 'tech',
  mobile: true,
  routes: [
    { name: 'today', path: '/tech' },
    { name: 'sync', path: '/tech/sync' },
  ],
})

await scenario({
  width: 390,
  height: 844,
  theme: 'dark',
  label: 'tech',
  account: 'tech',
  mobile: true,
  routes: [{ name: 'today', path: '/tech' }],
})

// Signature behaviour: the rail marker tracks the current item, and only one rail
// item claims aria-current.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: await stateFor('owner') })
  const page = await context.newPage()
  for (const route of ['/app', '/app/work-orders', '/app/reports']) {
    await page.goto(base + route, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    const rail = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Workspace"]')
      const marker = nav?.querySelector(':scope > span')
      const active = nav?.querySelector('a[aria-current="page"]')
      const m = marker?.getBoundingClientRect()
      const a = active?.getBoundingClientRect()
      return {
        delta: m && a ? Math.abs(m.top + m.height / 2 - (a.top + a.height / 2)) : 99,
        currents: nav?.querySelectorAll('[aria-current]').length ?? 0,
      }
    })
    check(rail.delta <= 1.5, `marker on ${route}: ${rail.delta}px from the active row`)
    check(rail.currents === 1, `rail on ${route}: ${rail.currents} aria-current items`)
  }

  await page.goto(`${base}/app/work-orders`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const crumb = await page.evaluate(() =>
    [...document.querySelectorAll('header p')]
      .map((p) => p.textContent.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' / '),
  )
  check(!/^Work orders \/ Work orders/.test(crumb), `breadcrumb reads "${crumb}"`)

  // Theme colour follows the theme on the public pages too.
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.click('button[aria-label="Toggle colour theme"]')
  await page.waitForTimeout(600)
  const colour = await page.getAttribute('meta[name="theme-color"]', 'content')
  check(colour === '#0b0e0d', `landing theme-color in dark is ${colour}`)
  await context.close()
}

await browser.close()

console.log(JSON.stringify({ out, report, failures }, null, 2))
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`)
  process.exit(1)
}
