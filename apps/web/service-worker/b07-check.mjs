import { chromium } from 'playwright'

const BASE = process.env.AFTERCARE_BASE || 'http://localhost:3510'
const browser = await chromium.launch()

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', 'Aftercare!2026')
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20000 })
}

// Non-technician: 404 must show written copy + request id, never raw text or an empty state.
const ownerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const ownerPage = await ownerContext.newPage()
let todayStatus = null
let todayRequestId = null
ownerPage.on('response', async (response) => {
  if (response.url().includes('/api/v1/technicians/me/today')) {
    todayStatus = response.status()
    try {
      todayRequestId = (await response.json())?.error?.requestId ?? null
    } catch {}
  }
})
await login(ownerPage, 'owner@meridian.test')
await ownerPage.goto(`${BASE}/tech`, { waitUntil: 'networkidle' })
await ownerPage.getByRole('alert').waitFor({ timeout: 15000 })
await ownerPage.waitForTimeout(800)

const ownerBody = await ownerPage.locator('body').innerText()
const alertText = await ownerPage.getByRole('alert').innerText()
const emptyCount = await ownerPage.getByText('No jobs today').count()
const rawCount = await ownerPage.getByText('Caller is not a technician').count()
const reference = ownerPage.getByRole('alert').getByText(/Reference:/)
const referenceCount = await reference.count()

console.log('owner today status', todayStatus, 'requestId', todayRequestId)
console.log('alert', alertText.replace(/\n/g, ' | '))
console.log('raw', rawCount, 'empty', emptyCount, 'reference', referenceCount)
console.log('body has technician profile', ownerBody.includes('Technician profile needed'))
await ownerPage.screenshot({ path: 'C:/Users/Administrator/AppData/Local/Temp/ac-b07-owner.png', fullPage: true })

if (todayStatus !== 404) throw new Error(`expected 404, got ${todayStatus}`)
if (rawCount !== 0) throw new Error('raw API message is in the DOM')
if (emptyCount !== 0) throw new Error('empty state is shown alongside the error')
if (referenceCount !== 1) throw new Error('request reference is missing')
if (todayRequestId && !alertText.includes(todayRequestId)) throw new Error('requestId does not match the API envelope')

// Technician: the same route renders jobs, no error state.
const techContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const techPage = await techContext.newPage()
await login(techPage, 'tech2@meridian.test')
await techPage.goto(`${BASE}/tech`, { waitUntil: 'networkidle' })
await techPage.getByRole('heading', { name: 'Today', exact: true }).waitFor()
await techPage.waitForTimeout(1200)
const techAlert = await techPage.getByRole('alert').count()
const techBody = await techPage.locator('body').innerText()
console.log('tech alert', techAlert, 'has next up', techBody.includes('NEXT UP'))
await techPage.screenshot({ path: 'C:/Users/Administrator/AppData/Local/Temp/ac-b07-tech.png', fullPage: true })
if (techAlert !== 0) throw new Error('technician sees an error state')

console.log('B07 RESULT PASS')
await browser.close()
