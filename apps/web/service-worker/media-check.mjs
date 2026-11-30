/**
 * Verifies on-device photo + signature capture and records the current S3 upload result.
 * The S3 presign in the API returns a URL with a CRC32 checksum query parameter that the
 * browser cannot satisfy (BadDigest), so this script reports capture as PASS and upload as
 * BLOCKED with the exact response. It removes its temporary work order afterwards.
 *
 * Run: node apps/web/service-worker/media-check.mjs
 */
import { chromium, request } from 'playwright'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3103'
const SHOTS = 'C:/Users/Administrator/AppData/Local/Temp'

async function csrfToken(ctx) {
  const state = await ctx.storageState()
  return state.cookies.find((item) => item.name === 'aftercare_csrf')?.value ?? ''
}

async function api(ctx, method, path, body, extraHeaders = {}) {
  const response = await ctx.fetch(path, {
    method,
    headers: { 'x-csrf-token': await csrfToken(ctx), ...extraHeaders },
    data: body,
  })
  const text = await response.text()
  return { status: response.status(), json: text ? JSON.parse(text) : null }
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
      rows.onsuccess = () => resolve(rows.result.map((row) => ({ kind: row.kind, status: row.status, error: row.lastError })))
    })
  })
}

const owner = await request.newContext({ baseURL: BASE })
const csrf = await owner.get('/api/v1/auth/csrf')
await owner.post('/api/v1/auth/login', {
  data: { email: 'owner@meridian.test', password: 'Aftercare!2026' },
  headers: { 'x-csrf-token': (await csrf.json()).data.csrfToken },
})
const tech2 = (await (await owner.get('/api/v1/technicians?search=TECH-002')).json()).data[0]

const leftovers = await (await owner.get('/api/v1/work-orders?search=Media%20check&pageSize=50')).json()
for (const row of leftovers.data ?? []) {
  if (['CANCELLED', 'COMPLETED'].includes(row.status)) continue
  await api(owner, 'POST', `/api/v1/work-orders/${row.id}/transition`, { to: 'CANCELLED', reason: 'Media check cleanup' }, { 'if-match': `"${row.version}"` })
}

const created = await api(owner, 'POST', '/api/v1/work-orders', {
  title: 'Media check job',
  type: 'INSPECTION',
  priority: 'LOW',
  serviceAddress: '2 Demo Road',
  serviceCity: 'Bangkok',
  scheduledStart: '2026-12-20T03:00:00.000Z',
  scheduledEnd: '2026-12-20T05:00:00.000Z',
  estimatedMinutes: 30,
}, { 'idempotency-key': `media-check-${Date.now()}` })
const WO = created.json.data.id
const assigned = await api(owner, 'POST', `/api/v1/work-orders/${WO}/assignments`, {
  technicianId: tech2.id,
  method: 'MANUAL',
}, { 'if-match': '"0"' })
if (assigned.status >= 300) throw new Error(`assign ${assigned.status}`)

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const page = await context.newPage()
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
await page.fill('input[type="email"]', 'tech2@meridian.test')
await page.fill('input[type="password"]', 'Aftercare!2026')
await page.click('button[type="submit"]')
await page.waitForURL('**/tech')
await page.goto(`${BASE}/tech/jobs/${WO}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'Media check job' }).waitFor()

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlxoAAAAASUVORK5CYII=',
  'base64',
)
await page.locator('input[type="file"]').setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: png })
await page.waitForTimeout(2500)
const photos = await page.locator('img[alt="Job photo"]').count()
console.log('photo captured on device', photos)
console.log('queue after photo', JSON.stringify(await queueDump(page)))

await page.locator('canvas').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
const box = await page.locator('canvas').boundingBox()
if (box) {
  await page.mouse.move(box.x + 40, box.y + 90)
  await page.mouse.down()
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 6 })
  await page.mouse.move(box.x + 200, box.y + 110, { steps: 6 })
  await page.mouse.up()
}
const save = page.getByRole('button', { name: 'Save signature' })
console.log('signature button enabled', await save.isEnabled())
await save.click()
await page.waitForTimeout(2500)
const signatures = await page.locator('img[alt="Captured customer signature"]').count()
console.log('signature captured on device', signatures)
console.log('queue after signature', JSON.stringify(await queueDump(page)))
await page.screenshot({ path: `${SHOTS}/ac-media.png`, fullPage: true })

const cancelled = await api(owner, 'POST', `/api/v1/work-orders/${WO}/transition`, { to: 'CANCELLED', reason: 'Media check cleanup' }, { 'if-match': '"1"' })
console.log('cleanup cancel', cancelled.status)
console.log('RESULT', photos > 0 && signatures > 0 ? 'CAPTURE PASS' : 'CAPTURE FAIL')

await browser.close()
await owner.dispose()
