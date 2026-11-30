/**
 * Proves the API presign → PUT → complete → metadata → delete path with a permitted user.
 * Used to separate the S3 checksum fix (works) from the technician permission gap (403).
 *
 * Run: node apps/web/service-worker/presign-owner-check.mjs
 */
import { request } from 'playwright'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3510'
const ctx = await request.newContext({ baseURL: BASE })
const csrf = (await (await ctx.get('/api/v1/auth/csrf')).json()).data.csrfToken
await ctx.post('/api/v1/auth/login', {
  data: { email: 'owner@meridian.test', password: 'Aftercare!2026' },
  headers: { 'x-csrf-token': csrf },
})
const state = await ctx.storageState()
const token = state.cookies.find((cookie) => cookie.name === 'aftercare_csrf')?.value

const workOrders = await (await ctx.get('/api/v1/work-orders?pageSize=1')).json()
const workOrderId = workOrders.data[0].id
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlxoAAAAASUVORK5CYII=',
  'base64',
)

const presign = await ctx.post('/api/v1/files/presign', {
  data: {
    purpose: 'case-attachment',
    fileName: 'presign-owner-check.png',
    mimeType: 'image/png',
    sizeBytes: png.length,
    entityType: 'work_order',
    entityId: workOrderId,
  },
  headers: { 'x-csrf-token': token },
})
console.log('presign', presign.status())
const body = await presign.json()
if (presign.status() >= 300) {
  console.log(body)
  process.exit(1)
}

const upload = await fetch(body.data.uploadUrl, {
  method: body.data.method,
  headers: body.data.headers,
  body: png,
})
console.log('put', upload.status)
if (!upload.ok) console.log((await upload.text()).slice(0, 300))
if (!upload.ok) process.exit(1)

const complete = await ctx.post('/api/v1/files/complete', {
  data: { fileId: body.data.fileId },
  headers: { 'x-csrf-token': token },
})
console.log('complete', complete.status())
const file = await complete.json()

const meta = await ctx.get(`/api/v1/files/${body.data.fileId}`)
const metaBody = await meta.json()
console.log('metadata', meta.status(), metaBody.data?.sizeBytes, metaBody.data?.mimeType)

const removed = await ctx.delete(`/api/v1/files/${body.data.fileId}`, {
  headers: { 'x-csrf-token': token },
})
console.log('delete', removed.status())
console.log('RESULT', meta.status() === 200 && metaBody.data?.sizeBytes === png.length ? 'PASS' : 'FAIL')
await ctx.dispose()
