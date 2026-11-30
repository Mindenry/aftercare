/**
 * T09 final — technician and customer file permissions against the frozen API.
 * Web :3510, API :3501 NODE_ENV=test. Creates its own work orders; cleans files and attachments.
 *
 * Run: node apps/web/service-worker/photo-rbac-check.mjs
 */
import { createHash } from 'node:crypto'
import { request } from 'playwright'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3510'
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlxoAAAAASUVORK5CYII=',
  'base64',
)

function log(step, detail = '') {
  console.log(`${step}${detail ? ` :: ${detail}` : ''}`)
}

async function login(email) {
  const ctx = await request.newContext({ baseURL: BASE })
  const csrf = (await (await ctx.get('/api/v1/auth/csrf')).json()).data.csrfToken
  const response = await ctx.post('/api/v1/auth/login', {
    data: { email, password: 'Aftercare!2026' },
    headers: { 'x-csrf-token': csrf },
  })
  if (response.status() !== 200) throw new Error(`login ${email} -> ${response.status()}`)
  return ctx
}

async function token(ctx) {
  const state = await ctx.storageState()
  return state.cookies.find((cookie) => cookie.name === 'aftercare_csrf')?.value ?? ''
}

async function call(ctx, method, path, body, headers = {}) {
  const response = await ctx.fetch(path, {
    method,
    headers: { 'x-csrf-token': await token(ctx), ...headers },
    data: body,
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {}
  return { status: response.status(), json, text }
}

async function presign(ctx, entityType, entityId, name) {
  return call(ctx, 'POST', '/api/v1/files/presign', {
    purpose: 'case-attachment',
    fileName: name,
    mimeType: 'image/png',
    sizeBytes: PNG.length,
    entityType,
    entityId,
  })
}

async function put(url, headers) {
  const response = await fetch(url, { method: 'PUT', headers, body: PNG })
  return { status: response.status, text: response.ok ? '' : (await response.text()).slice(0, 200) }
}

async function digest(url) {
  const response = await fetch(url)
  const body = Buffer.from(await response.arrayBuffer())
  return { status: response.status, sha: createHash('sha256').update(body).digest('hex') }
}

const owner = await login('owner@meridian.test')
const tech2 = await login('tech2@meridian.test')
const tech1 = await login('tech1@meridian.test')
const customer1 = await login('customer1@example.test')

const techList = (await (await owner.get('/api/v1/technicians?pageSize=50')).json()).data
const t1 = techList.find((row) => row.employeeCode === 'TECH-001')
const t2 = techList.find((row) => row.employeeCode === 'TECH-002')

async function createAssigned(title, day, technicianId) {
  const created = await call(owner, 'POST', '/api/v1/work-orders', {
    title,
    type: 'INSPECTION',
    priority: 'LOW',
    serviceAddress: '4 Upload Road',
    serviceCity: 'Bangkok',
    scheduledStart: `${day}T03:00:00.000Z`,
    scheduledEnd: `${day}T05:00:00.000Z`,
    estimatedMinutes: 30,
  }, { 'idempotency-key': `upload-check-${title}-${Date.now()}` })
  if (created.status >= 300) throw new Error(`create ${created.status} ${created.text}`)
  const assigned = await call(owner, 'POST', `/api/v1/work-orders/${created.json.data.id}/assignments`, {
    technicianId,
    method: 'MANUAL',
  }, { 'if-match': '"0"' })
  if (assigned.status >= 300) throw new Error(`assign ${assigned.status} ${assigned.text}`)
  return created.json.data
}

const ownWo = await createAssigned('Phase 3 upload own', '2026-12-22', t2.id)
const foreignWo = await createAssigned('Phase 3 upload foreign', '2026-12-23', t1.id)
log('work orders', `${ownWo.woNumber} tech2 | ${foreignWo.woNumber} tech1`)

// ---- technician: own work order -> 201/200/201/200 ----------------------------
const techPresign = await presign(tech2, 'work_order', ownWo.id, 'tech-own.png')
log('tech own presign', techPresign.status)
if (techPresign.status !== 201) throw new Error(techPresign.text)

const techPut = await put(techPresign.json.data.uploadUrl, techPresign.json.data.headers)
log('tech own put', techPut.status)
if (techPut.status !== 200) throw new Error(techPut.text)

const techComplete = await call(tech2, 'POST', '/api/v1/files/complete', { fileId: techPresign.json.data.fileId })
log('tech own complete', techComplete.status)
if (techComplete.status !== 201 && techComplete.status !== 200) throw new Error(techComplete.text)

const techMeta = await call(tech2, 'GET', `/api/v1/files/${techPresign.json.data.fileId}`)
const techUrlResponse = await call(tech2, 'GET', `/api/v1/files/${techPresign.json.data.fileId}/download-url`)
log('tech own metadata/download-url', `${techMeta.status}/${techUrlResponse.status}`)
if (techMeta.status !== 200 || techUrlResponse.status !== 200) throw new Error('tech own read failed')
const techDownload = await digest(techUrlResponse.json.data.url)
const expectedSha = createHash('sha256').update(PNG).digest('hex')
log('tech own download', `${techDownload.status} sha-match=${techDownload.sha === expectedSha}`)
if (techDownload.status !== 200 || techDownload.sha !== expectedSha) throw new Error('tech download mismatch')

// ---- technician: another technician's work order -> 404/403 -------------------
const foreignPresign = await presign(tech2, 'work_order', foreignWo.id, 'tech-foreign.png')
log("tech other's WO presign", foreignPresign.status)
if (![403, 404].includes(foreignPresign.status)) throw new Error(`expected 403/404, got ${foreignPresign.status}`)

// ---- customer: own case -> 201/200/201, attach 201, download 200 ---------------
const ownCases = await (await customer1.get('/api/v1/portal/cases?pageSize=1')).json()
const ownCase = ownCases.data[0]
if (!ownCase) throw new Error('customer1 has no case')
const customerPresign = await presign(customer1, 'case', ownCase.id, 'customer-own.png')
log('customer own presign', customerPresign.status)
if (customerPresign.status !== 201) throw new Error(customerPresign.text)
const customerPut = await put(customerPresign.json.data.uploadUrl, customerPresign.json.data.headers)
log('customer own put', customerPut.status)
if (customerPut.status !== 200) throw new Error(customerPut.text)
const customerComplete = await call(customer1, 'POST', '/api/v1/files/complete', {
  fileId: customerPresign.json.data.fileId,
})
log('customer own complete', customerComplete.status)
if (customerComplete.status !== 201 && customerComplete.status !== 200) throw new Error(customerComplete.text)

const beforeAttach = await call(customer1, 'GET', `/api/v1/files/${customerPresign.json.data.fileId}`)
log('customer file before attach', beforeAttach.status)
const attached = await call(customer1, 'POST', `/api/v1/portal/cases/${ownCase.id}/attachments`, {
  fileIds: [customerPresign.json.data.fileId],
})
log('customer attach own case', attached.status)
if (attached.status !== 201 && attached.status !== 200) throw new Error(attached.text)
const customerMeta = await call(customer1, 'GET', `/api/v1/files/${customerPresign.json.data.fileId}`)
const customerUrl = await call(customer1, 'GET', `/api/v1/files/${customerPresign.json.data.fileId}/download-url`)
log('customer metadata/download-url', `${customerMeta.status}/${customerUrl.status}`)
if (customerMeta.status !== 200 || customerUrl.status !== 200) throw new Error('customer own read failed')
const customerDownload = await digest(customerUrl.json.data.url)
log('customer own download', `${customerDownload.status} sha-match=${customerDownload.sha === expectedSha}`)
if (customerDownload.status !== 200 || customerDownload.sha !== expectedSha) throw new Error('customer download mismatch')

// ---- customer: foreign case -> 404 ------------------------------------------
const allCases = (await (await owner.get('/api/v1/cases?pageSize=100')).json()).data
const foreignCase = allCases.find((row) => row.customerUserId !== ownCase.customerUserId)
if (!foreignCase) throw new Error('no foreign case in seed')
const foreignCasePresign = await presign(customer1, 'case', foreignCase.id, 'customer-foreign.png')
log('customer foreign case presign', foreignCasePresign.status)
if (foreignCasePresign.status !== 404) throw new Error(`expected 404, got ${foreignCasePresign.status}`)

// ---- cleanup -----------------------------------------------------------------
const attachments = await (await customer1.get(`/api/v1/portal/cases/${ownCase.id}?include=attachments`)).json()
const attachment = (attachments.data?.attachments ?? []).find(
  (row) => row.fileId === customerPresign.json.data.fileId,
)
if (attachment) {
  const removed = await call(owner, 'DELETE', `/api/v1/cases/${ownCase.id}/attachments/${attachment.id}`)
  log('cleanup attachment', removed.status)
}
const removedCustomerFile = await call(owner, 'DELETE', `/api/v1/files/${customerPresign.json.data.fileId}`)
const removedTechFile = await call(owner, 'DELETE', `/api/v1/files/${techPresign.json.data.fileId}`)
log('cleanup files', `${removedCustomerFile.status}/${removedTechFile.status}`)
for (const wo of [ownWo, foreignWo]) {
  const detail = await (await owner.get(`/api/v1/work-orders/${wo.id}`)).json()
  const cancelled = await call(owner, 'POST', `/api/v1/work-orders/${wo.id}/transition`, { to: 'CANCELLED', reason: 'Upload check cleanup' }, { 'if-match': `"${detail.data.version}"` })
  log('cleanup work order', `${wo.woNumber} ${cancelled.status}`)
}

log('RESULT', 'PASS')
for (const ctx of [owner, tech2, tech1, customer1]) await ctx.dispose()
