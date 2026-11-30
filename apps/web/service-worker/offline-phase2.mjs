/**
 * AFTERCARE-001-T09 phase 2 — offline queue against the real API.
 * Web :3510, API :3501 (NODE_ENV=test). Creates and cleans up its own work orders.
 *
 * Covers: on-site status (clock-in), checklist + diagnosis queue, offline reload,
 * photo presign attempt, automatic retry after a forced network failure, work completion
 * (clock-out), and a 409 invalid-transition conflict.
 *
 * Run: node apps/web/service-worker/offline-phase2.mjs
 */
import { chromium, request } from 'playwright'
import { createHash } from 'node:crypto'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3510'
const SHOTS = 'C:/Users/Administrator/AppData/Local/Temp'

function log(step, detail = '') {
  console.log(`${step}${detail ? ` :: ${detail}` : ''}`)
}

async function tokenOf(ctx) {
  const state = await ctx.storageState()
  return state.cookies.find((item) => item.name === 'aftercare_csrf')?.value ?? ''
}

async function ownerApi(method, path, body, headers = {}) {
  const response = await owner.fetch(path, {
    method,
    headers: { 'x-csrf-token': await tokenOf(owner), ...headers },
    data: body,
  })
  const text = await response.text()
  return { status: response.status(), json: text ? JSON.parse(text) : null, text }
}

async function techApi(page, method, path, body, headers = {}) {
  const cookies = await page.context().cookies(BASE)
  const token = cookies.find((item) => item.name === 'aftercare_csrf')?.value ?? ''
  const response = await page.context().request.fetch(`${BASE}${path}`, {
    method,
    headers: { 'x-csrf-token': token, ...headers },
    data: body,
  })
  const text = await response.text()
  return { status: response.status(), json: text ? JSON.parse(text) : null, text }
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
        resolve(
          rows.result.map((row) => ({
            kind: row.kind,
            status: row.status,
            attempts: row.attempts,
            error: row.lastError,
            http: row.lastHttpStatus,
          })),
        )
    })
  })
}

async function photoRows(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('aftercare-offline')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    return new Promise((resolve) => {
      const tx = db.transaction('photos', 'readonly')
      const rows = tx.objectStore('photos').getAll()
      rows.onsuccess = () =>
        resolve(rows.result.map((row) => ({ id: row.id, workOrderId: row.workOrderId, uploadedFileId: row.uploadedFileId ?? null })))
    })
  })
}

async function waitForQueue(page, predicate, timeout = 25000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const rows = await queueDump(page)
    if (predicate(rows)) return rows
    await page.waitForTimeout(400)
  }
  throw new Error(`queue did not settle: ${JSON.stringify(await queueDump(page))}`)
}

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'Aftercare!2026')
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20000 })
}

const owner = await request.newContext({ baseURL: BASE })
const csrf = await (await owner.get('/api/v1/auth/csrf')).json()
await owner.post('/api/v1/auth/login', {
  data: { email: 'owner@meridian.test', password: 'Aftercare!2026' },
  headers: { 'x-csrf-token': csrf.data.csrfToken },
})
const tech2 = (await (await owner.get('/api/v1/technicians?search=TECH-002')).json()).data[0]

// Remove demo orders from an interrupted earlier run.
for (const row of (await (await owner.get('/api/v1/work-orders?search=Phase%202&pageSize=50')).json()).data ?? []) {
  if (['CANCELLED', 'COMPLETED'].includes(row.status)) continue
  const to = row.status === 'PENDING_INSPECTION' ? 'COMPLETED' : 'CANCELLED'
  await ownerApi('POST', `/api/v1/work-orders/${row.id}/transition`, { to, reason: 'Phase 2 cleanup' }, { 'if-match': `"${row.version}"` })
}

async function createDemo(title, day, taskTitle) {
  const created = await ownerApi('POST', '/api/v1/work-orders', {
    title,
    type: 'INSPECTION',
    priority: 'LOW',
    serviceAddress: '9 Phase Two Road',
    serviceCity: 'Bangkok',
    scheduledStart: `${day}T03:00:00.000Z`,
    scheduledEnd: `${day}T05:00:00.000Z`,
    estimatedMinutes: 60,
    taskTitles: [taskTitle],
  }, { 'idempotency-key': `phase2-${Date.now()}-${title}` })
  if (created.status >= 300) throw new Error(`create ${created.status} ${created.text}`)
  const workOrder = created.json.data
  const assigned = await ownerApi('POST', `/api/v1/work-orders/${workOrder.id}/assignments`, {
    technicianId: tech2.id,
    method: 'MANUAL',
  }, { 'if-match': '"0"' })
  if (assigned.status >= 300) throw new Error(`assign ${assigned.status} ${assigned.text}`)
  return workOrder
}

const jobA = await createDemo('Phase 2 offline job', '2026-12-20', 'Phase 2 checklist item')
const jobB = await createDemo('Phase 2 conflict job', '2026-12-21', 'Conflict checklist item')
log('created', `${jobA.woNumber} ${jobA.id} / ${jobB.woNumber} ${jobB.id}`)

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const page = await context.newPage()
const consoleErrors = []
page.on('console', (message) => message.type() === 'error' && consoleErrors.push(message.text()))
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`))

await login(page, 'tech2@meridian.test')
await page.waitForTimeout(1200)

// Move job A to ON_SITE online so "Start work" is the clock-in action.
for (const to of ['ACCEPTED', 'EN_ROUTE', 'ON_SITE']) {
  const detail = await techApi(page, 'GET', `/api/v1/work-orders/${jobA.id}`)
  const moved = await techApi(page, 'POST', `/api/v1/work-orders/${jobA.id}/transition`, { to }, {
    'if-match': `"${detail.json.data.version}"`,
  })
  if (moved.status >= 300) throw new Error(`prep ${to} ${moved.status} ${moved.text}`)
  log('prepared status', to)
}

await page.goto(`${BASE}/tech/jobs/${jobA.id}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Phase 2 offline job' }).waitFor({ timeout: 15000 })
await page.evaluate(async () => {
  await navigator.serviceWorker.ready
  await fetch('/api/v1/auth/me', { credentials: 'include' })
})
await page.waitForTimeout(500)

// ---- offline: clock-in, checklist, diagnosis, photo ---------------------------
await context.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event('offline')))
await page.waitForTimeout(300)

await page.getByRole('button', { name: 'Start work' }).click()
await page.waitForTimeout(400)
await page.locator('label').filter({ hasText: 'Phase 2 checklist item' }).locator('input[type="checkbox"]').click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'Add note' }).click()
await page.getByPlaceholder('What the customer reported').fill('No cooling after 10 minutes.')
await page.getByPlaceholder('What you measured or saw').fill('Compressor current is below spec.')
await page.getByPlaceholder('Confirmed fault').fill('Compressor winding fault.')
await page.getByPlaceholder('Repair, replace, monitor').fill('Replace the compressor.')
await page.getByRole('button', { name: 'Save diagnosis' }).click()
await page.waitForTimeout(400)

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlxoAAAAASUVORK5CYII=',
  'base64',
)
await page.locator('input[type="file"]').setInputFiles({ name: 'phase2.png', mimeType: 'image/png', buffer: png })
await page.waitForTimeout(500)

const queuedBefore = await queueDump(page)
log('offline queued', JSON.stringify(queuedBefore.map((row) => row.kind)))
await page.screenshot({ path: `${SHOTS}/ac-p2-offline.png`, fullPage: true })

await page.reload({ waitUntil: 'domcontentloaded' })
await page.getByRole('heading', { name: 'Phase 2 offline job' }).waitFor({ timeout: 15000 })
await page.waitForTimeout(1000)
const offlineText = await page.locator('body').innerText()
const checked = await page.locator('label').filter({ hasText: 'Phase 2 checklist item' }).locator('input[type="checkbox"]').isChecked()
log('offline reload', `banner=${offlineText.includes('Working offline')} checked=${checked} queued=${offlineText.includes('Saved on device')}`)
if (!offlineText.includes('Working offline') || !checked) throw new Error('offline reload lost state')
await page.screenshot({ path: `${SHOTS}/ac-p2-offline-reload.png`, fullPage: true })

// ---- reconnect with one forced network failure on the checklist replay --------
let aborted = false
await page.route('**/api/v1/work-orders/*/tasks/*/complete', async (route) => {
  if (!aborted) {
    aborted = true
    await route.abort('failed')
    return
  }
  await route.continue()
})

await context.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online')))
const settled = await waitForQueue(
  page,
  (rows) => rows.length > 0 && rows.every((row) => ['synced', 'failed', 'conflict'].includes(row.status)),
)
log('after reconnect queue', JSON.stringify(settled))
const taskRow = settled.find((row) => row.kind === 'task.complete')
if (!taskRow || taskRow.status !== 'synced' || taskRow.attempts < 1) {
  throw new Error(`retry did not recover the checklist: ${JSON.stringify(taskRow)}`)
}
const photoRow = settled.find((row) => row.kind === 'photo.upload')
log('photo upload result', JSON.stringify(photoRow))
if (!photoRow || photoRow.status !== 'synced') throw new Error(`photo queue did not sync: ${JSON.stringify(photoRow)}`)

const storedPhoto = (await photoRows(page)).find((row) => row.workOrderId === jobA.id)
log('photo record', JSON.stringify(storedPhoto))
if (!storedPhoto?.uploadedFileId) throw new Error('photo has no uploaded file id')
const fileMeta = await techApi(page, 'GET', `/api/v1/files/${storedPhoto.uploadedFileId}`)
const fileUrl = await techApi(page, 'GET', `/api/v1/files/${storedPhoto.uploadedFileId}/download-url`)
if (fileMeta.status !== 200 || fileUrl.status !== 200) throw new Error('uploaded photo cannot be read back')
const downloaded = Buffer.from(await (await fetch(fileUrl.json.data.url)).arrayBuffer())
const originalSha = createHash('sha256').update(png).digest('hex')
const downloadedSha = createHash('sha256').update(downloaded).digest('hex')
log('photo download', `status=200 sha-match=${originalSha === downloadedSha}`)
if (originalSha !== downloadedSha) throw new Error('downloaded photo differs from the captured bytes')

await page.goto(`${BASE}/tech/jobs/${jobA.id}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Phase 2 offline job' }).waitFor()
await page.waitForTimeout(800)
const afterIn = await techApi(page, 'GET', `/api/v1/work-orders/${jobA.id}?include=tasks,diagnoses`)
log('after clock-in', `status=${afterIn.json.data.status} taskDone=${afterIn.json.data.tasks[0].isDone} diagnoses=${afterIn.json.data.diagnoses.length}`)
if (afterIn.json.data.status !== 'IN_PROGRESS') throw new Error('clock-in transition did not reach the server')
if (!afterIn.json.data.tasks[0].isDone) throw new Error('checklist did not reach the server')
if (afterIn.json.data.diagnoses.length !== 1) throw new Error('diagnosis did not reach the server')
await page.screenshot({ path: `${SHOTS}/ac-p2-clockin.png`, fullPage: true })

// ---- clock-out: work complete offline ----------------------------------------
await context.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event('offline')))
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'Work complete' }).click()
await page.waitForTimeout(400)
await context.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await waitForQueue(page, (rows) => rows.every((row) => row.kind === 'photo.upload' || row.status === 'synced'))
const afterOut = await techApi(page, 'GET', `/api/v1/work-orders/${jobA.id}`)
log('after clock-out', `status=${afterOut.json.data.status}`)
if (afterOut.json.data.status !== 'PENDING_INSPECTION') throw new Error('clock-out transition did not reach the server')

// ---- 409 conflict: office closes the job before an offline diagnosis replays -----
await page.goto(`${BASE}/tech/jobs/${jobB.id}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Phase 2 conflict job' }).waitFor()
await page.waitForTimeout(500)

let conflictStatus = null
page.on('response', (response) => {
  if (response.url().includes(`/work-orders/${jobB.id}/diagnoses`)) conflictStatus = response.status()
})

await context.setOffline(true)
await page.evaluate(() => window.dispatchEvent(new Event('offline')))
await page.waitForTimeout(300)
await page.getByRole('button', { name: 'Add note' }).click()
await page.getByPlaceholder('What the customer reported').fill('Intermittent noise at start-up.')
await page.getByPlaceholder('What you measured or saw').fill('Fan blade clearance is out of spec.')
await page.getByPlaceholder('Confirmed fault').fill('Fan motor bearing wear.')
await page.getByPlaceholder('Repair, replace, monitor').fill('Replace the fan motor.')
await page.getByRole('button', { name: 'Save diagnosis' }).click()
await page.waitForTimeout(500)

const detailB = await ownerApi('GET', `/api/v1/work-orders/${jobB.id}`)
const cancelled = await ownerApi('POST', `/api/v1/work-orders/${jobB.id}/transition`, {
  to: 'CANCELLED',
  reason: 'Office cancelled while the technician was offline',
}, { 'if-match': `"${detailB.json.data.version}"` })
log('office cancelled conflict job', `${cancelled.status} v${cancelled.json?.data?.version}`)
if (cancelled.status >= 300) throw new Error(`cancel ${cancelled.status} ${cancelled.text}`)

await context.setOffline(false)
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await page.waitForTimeout(1500)
await page.goto(`${BASE}/tech/sync`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: /Conflicts/ }).waitFor({ timeout: 15000 })
const conflictText = await page.locator('#conflicts-heading').locator('..').innerText()
log('conflict', `http=${conflictStatus} ${conflictText.replace(/\n/g, ' | ').slice(0, 220)}`)
if (conflictStatus !== 409) throw new Error(`expected 409, got ${conflictStatus}`)
if (!/Cancelled/.test(conflictText)) throw new Error('server status is not shown in the conflict')
await page.screenshot({ path: `${SHOTS}/ac-p2-conflict.png`, fullPage: true })
await page.getByRole('button', { name: 'Keep server version' }).click()
await page.waitForTimeout(800)

// ---- cleanup ------------------------------------------------------------------
const removedPhotoFile = await ownerApi('DELETE', `/api/v1/files/${storedPhoto.uploadedFileId}`)
log('cleanup photo file', removedPhotoFile.status)
const finalA = await ownerApi('GET', `/api/v1/work-orders/${jobA.id}`)
const completed = await ownerApi('POST', `/api/v1/work-orders/${jobA.id}/transition`, {
  to: 'COMPLETED',
  reason: 'Phase 2 verification cleanup',
}, { 'if-match': `"${finalA.json.data.version}"` })
log('cleanup', `A->COMPLETED ${completed.status}, B stays CANCELLED`)

log('console errors', String(consoleErrors.length))
console.log(consoleErrors.slice(0, 6).join('\n'))
log('RESULT', 'PASS')
await browser.close()
await owner.dispose()
