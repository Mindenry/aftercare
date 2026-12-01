// Captures the redesigned surfaces at desktop and phone widths and reports layout faults.
// Usage: node scripts/ux-shots.mjs [baseUrl]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:3930'
const out = 'C:/Users/Administrator/AppData/Local/Temp/opencode/ux-shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const report = []

async function capture(page, name, path, { full = true } = {}) {
  await page.goto(base + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const metrics = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('a, button')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24)
    }).length,
    title: document.title,
  }))
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full })
  report.push({ name, ...metrics })
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await desktop.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`)
})

await capture(page, 'landing-1440', '/')
await capture(page, 'login-1440', '/login')

await page.goto(`${base}/login`, { waitUntil: 'networkidle' })
await page.fill('input[type="email"]', 'owner@meridian.test')
await page.fill('input[type="password"]', 'Aftercare!2026')
await page.click('button[type="submit"]')
await page.waitForURL('**/app', { timeout: 20000 })
await page.waitForTimeout(1200)

await capture(page, 'operations-1440', '/app')

await page.goto(`${base}/app/inbox`, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const caseHref = await page.locator('a[href^="/app/cases/"]').first().getAttribute('href')
if (caseHref) await capture(page, 'case-1440', caseHref)

await capture(page, 'inventory-1440', '/app/inventory')
await capture(page, 'dispatch-1440', '/app/dispatch')
await capture(page, 'reports-1440', '/app/reports')
await capture(page, 'portal-1440', '/portal')

// Keyboard: command palette opens and jumps.
await page.goto(`${base}/app`, { waitUntil: 'networkidle' })
await page.keyboard.press('Control+k')
await page.waitForTimeout(400)
const paletteOpen = await page.locator('[role="dialog"][aria-modal="true"]').count()
await page.screenshot({ path: `${out}/palette-1440.png`, fullPage: false })
await page.keyboard.press('Escape')

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
})
const mobile = await phone.newPage()
await capture(mobile, 'landing-390', '/')
await capture(mobile, 'login-390', '/login')

await mobile.goto(`${base}/login`, { waitUntil: 'networkidle' })
await mobile.fill('input[type="email"]', 'owner@meridian.test')
await mobile.fill('input[type="password"]', 'Aftercare!2026')
await mobile.click('button[type="submit"]')
await mobile.waitForURL('**/app', { timeout: 20000 })
await mobile.waitForTimeout(1200)
await capture(mobile, 'operations-390', '/app', { full: true })

// Dark theme, same session shape.
const dark = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await dark.addInitScript(() => {
  try {
    localStorage.setItem('aftercare-theme', 'dark')
  } catch {}
})
const darkPage = await dark.newPage()
await darkPage.goto(`${base}/login`, { waitUntil: 'networkidle' })
await darkPage.fill('input[type="email"]', 'owner@meridian.test')
await darkPage.fill('input[type="password"]', 'Aftercare!2026')
await darkPage.click('button[type="submit"]')
await darkPage.waitForURL('**/app', { timeout: 20000 })
await darkPage.waitForTimeout(1200)
await capture(darkPage, 'operations-dark-1440', '/app')

console.log(JSON.stringify({ report, paletteOpen, errors: errors.slice(0, 20) }, null, 2))
await browser.close()
