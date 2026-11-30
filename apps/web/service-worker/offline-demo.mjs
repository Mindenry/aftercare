/**
 * End-to-end offline demonstration for the technician PWA.
 * Preconditions: web preview on :3103 pointed at the current API on :3102, seeded database.
 *
 * Run: node apps/web/service-worker/offline-demo.mjs
 *
 * It creates a temporary work order, exercises the real offline queue and conflict path,
 * then cancels the temporary record. It never edits the seeded work orders.
 */
import { chromium, request } from 'playwright'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3103'
const TECH = { email: 'tech2@meridian.test', password: 'Aftercare!2026' }
const OWNER = { email: 'owner@meridian.test', password: 'Aftercare!2026' }
const SHOTS = 'C:/Users/Administrator/AppData/Local/Temp'

function log(step, detail = '') {
  console.log(`${step}${detail ? ` :: ${detail}` : ''}`)
}

async function queueDump(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('aftercare-offline')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    return new Promise((resolve) => {
      const tx = db.transaction('queue', 'readonly')
      const rows = tx.objectStore('queue').getAll()
      rows.onsuccess = () =>
        resolve(rows.result.map((row) => ({ kind: row.kind, status: row.status, path: row.path, attempts: row.attempts, error: row.lastError })))
    })
  })
}

async function csrfToken(ctx) {
  const state = await ctx.storageState()
  const cookie = state.cookies.find((item) => item.name === 'aftercare_csrf')
  return cookie?.value ?? ''
}

async function api(ctx, method, path, body, extraHeaders = {}) {
  const headers = { 'x-csrf-token': await csrfToken(ctx), ...extraHeaders }
  const response = await ctx.fetch(path, {
    method,
    headers,
    data: body,
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status: response.status(), json, text }
}

const owner = await request.newContext({ baseURL: BASE })
const csrf = await owner.get('/api/v1/auth/csrf')
const csrfBody = await csrf.json()
await owner.post('/api/v1/auth/login', {
  data: OWNER,
  headers: { 'x-csrf-token': csrfBody.data.csrfToken },
})

const technicians = await owner.get('/api/v1/technicians?search=TECH-002')
const tech2 = (await technicians.json()).data[0]
if (!tech2) throw new Error('TECH-002 not found')

// Idempotent cleanup: cancel demo orders left by an earlier interrupted run.
const leftovers = await owner.get('/api/v1/work-orders?search=Offline%20demo&pageSize=50')
for (const row of (await leftovers.json()).data ?? []) {
  if (['CANCELLED', 'COMPLETED'].includes(row.status)) continue
  const cancelled = await api(owner, 'POST', `/api/v1/work-orders/${row.id}/transition`, {
    to: 'CANCELLED',
    reason: 'Offline demo cleanup',
  }, { 'if-match': `"${row.version}"` })
  log('cleanup old demo job', `${row.woNumber} ${cancelled.status}`)
}

const created = await api(owner, 'POST', '/api/v1/work-orders', {
  title: 'Offline demo job',
  type: 'INSPECTION',
  priority: 'LOW',
  description: 'Temporary record created by the offline PWA demonstration.',
  serviceAddress: '1 Demo Road, Sukhumvit',
  serviceCity: 'Bangkok',
  servicePostalCode: '10110',
  scheduledStart: '2026-12-20T03:00:00.000Z',
  scheduledEnd: '2026-12-20T05:00:00.000Z',
  estimatedMinutes: 60,
  taskTitles: ['Demo checklist item'],
}, { 'idempotency-key': `offline-demo-${Date.now()}` })
if (created.status !== 201 && created.status !== 200) throw new Error(`create ${created.status} ${created.text}`)
const workOrder = created.json.data
const WO = workOrder.id
log('created', `${workOrder.woNumber} ${WO}`)

const assigned = await api(owner, 'POST', `/api/v1/work-orders/${WO}/assignments`, {
  technicianId: tech2.id,
  method: 'MANUAL',
  note: 'Offline demo assignment',
}, { 'if-match': '"0"' })
if (assigned.status >= 300) throw new Error(`assign ${assigned.status} ${assigned.text}`)
log('assigned', `to ${tech2.employeeCode}`)

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const page = await context.newPage()
const consoleErrors = []
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`))

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
await page.fill('input[type="email"]', TECH.email)
await page.fill('input[type="password"]', TECH.password)
await page.click('button[type="submit"]')
await page.waitForURL('**/tech', { timeout: 20000 })
await page.waitForTimeout(1500)

await page.goto(`${BASE}/tech/jobs/${WO}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Offline demo job' }).waitFor({ timeout: 15000 })
await page.evaluate(async () => {
  await navigator.serviceWorker.ready
  await fetch('/api/v1/auth/me', { credentials: 'include' })
})
await page.waitForTimeout(800)
const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
log('job loaded online', `service worker controlling: ${controlled}`)
if (!controlled) throw new Error('service worker is not controlling the page')

// ---- offline: checklist + note ------------------------------------------------
await context.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event('offline')))
await page.waitForTimeout(400)
log('offline signal', await page.evaluate(() => `navigator.onLine=${navigator.onLine}`))

await page.locator('label').filter({ hasText: 'Demo checklist item' }).locator('input[type="checkbox"]').click()
await page.waitForTimeout(500)

await page.getByRole('button', { name: 'Add note' }).click()
await page.getByPlaceholder('What the customer reported').fill('Unit reports E4 at startup.')
await page.getByPlaceholder('What you measured or saw').fill('Outdoor board LED blinks twice.')
await page.getByPlaceholder('Confirmed fault').fill('Inverter board communication fault.')
await page.getByPlaceholder('Repair, replace, monitor').fill('Replace the inverter board.')
await page.getByRole('button', { name: 'Save diagnosis' }).click()
await page.waitForTimeout(700)

const queuedBeforeReload = await page.locator('#saved-heading').textContent()
log('offline actions queued', queuedBeforeReload?.trim())
log('queue dump', JSON.stringify(await queueDump(page)))
await page.screenshot({ path: `${SHOTS}/ac-offline-queued.png`, fullPage: true })

// ---- reload while offline -----------------------------------------------------
await page.reload({ waitUntil: 'domcontentloaded' })
await page.getByRole('heading', { name: 'Offline demo job' }).waitFor({ timeout: 15000 })
await page.waitForTimeout(1200)
log('after reload online signal', await page.evaluate(() => `navigator.onLine=${navigator.onLine}`))
log('queue after reload', JSON.stringify(await queueDump(page)))
const offlineBanner = await page.getByText('Working offline').count()
const checkbox = await page.locator('label').filter({ hasText: 'Demo checklist item' }).locator('input[type="checkbox"]').isChecked()
const queuedAfterReload = await page.locator('#saved-heading').textContent()
log('reload body', (await page.locator('body').innerText()).slice(0, 400).replace(/\n/g, ' | '))
log('console errors', JSON.stringify(consoleErrors.slice(0, 5)))
log('offline reload', `banner=${offlineBanner} checklistChecked=${checkbox} queued=${queuedAfterReload?.trim()}`)
if (offlineBanner === 0) throw new Error('offline banner missing after reload')
if (!checkbox) throw new Error('checklist state was lost after reload')
await page.screenshot({ path: `${SHOTS}/ac-offline-reload.png`, fullPage: true })

// ---- reconnect and sync -------------------------------------------------------
await context.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await page.waitForTimeout(1200)
await page.goto(`${BASE}/tech/sync`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
const waiting = await page.locator('#queue-heading').textContent()
log('after reconnect', waiting?.trim())
log('queue after sync', JSON.stringify(await queueDump(page)))
await page.screenshot({ path: `${SHOTS}/ac-synced.png`, fullPage: true })

// ---- conflict: queue a transition, then move the server version ---------------
await page.goto(`${BASE}/tech/jobs/${WO}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Offline demo job' }).waitFor()
await page.waitForTimeout(800)

await context.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event('offline')))
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'Accept job' }).click()
await page.waitForTimeout(600)
await page.screenshot({ path: `${SHOTS}/ac-conflict-queued.png`, fullPage: true })

const bumped = await api(owner, 'PATCH', `/api/v1/work-orders/${WO}`, {
  title: 'Offline demo job edited by office',
}, { 'if-match': '"1"' })
log('server version bumped', `${bumped.status} v${bumped.json?.data?.version}`)
if (bumped.status >= 300) throw new Error(`patch ${bumped.status} ${bumped.text}`)

await context.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await page.waitForTimeout(1200)
await page.goto(`${BASE}/tech/sync`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: /Conflicts/ }).waitFor({ timeout: 15000 })
const conflictText = await page.locator('#conflicts-heading').locator('..').innerText()
log('conflict visible', conflictText.replace(/\n/g, ' | ').slice(0, 240))
await page.screenshot({ path: `${SHOTS}/ac-conflict.png`, fullPage: true })

await page.getByRole('button', { name: 'Keep server version' }).click()
await page.waitForTimeout(1000)

// ---- cleanup ------------------------------------------------------------------
const cancelled = await api(owner, 'POST', `/api/v1/work-orders/${WO}/transition`, {
  to: 'CANCELLED',
  reason: 'Offline demo cleanup',
}, { 'if-match': '"2"' })
log('cleanup', `cancel ${cancelled.status}`)

log('console errors', String(consoleErrors.length))
if (consoleErrors.length) console.log(consoleErrors.slice(0, 6).join('\n'))

await browser.close()
await owner.dispose()
log('RESULT', 'PASS')
