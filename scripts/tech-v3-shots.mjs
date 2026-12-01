// Technician v3 adoption check: captures every technician surface at desktop and phone
// widths in both themes, and fails on layout, type, target, contrast or motion faults.
// Usage: node scripts/tech-v3-shots.mjs [baseUrl]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const base = process.argv[2] ?? 'http://localhost:3510'
const out = path.join(os.tmpdir(), 'aftercare-tech-v3')
mkdirSync(out, { recursive: true })

const ACCOUNT = { email: 'tech1@meridian.test', password: 'Aftercare!2026' }
const failures = []
const report = []

function check(condition, message) {
  if (!condition) failures.push(message)
}

async function signIn(context) {
  const page = await context.newPage()
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' })
  await page.fill('input[type="email"]', ACCOUNT.email)
  await page.fill('input[type="password"]', ACCOUNT.password)
  await page.click('button[type="submit"]')
  await page.waitForURL('**/tech', { timeout: 20000 })
  await page.waitForTimeout(800)
  return page
}

function watchErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    if (/401 \(Unauthorized\)/.test(message.text())) return
    errors.push(`console: ${message.text()}`)
  })
  return errors
}

const MEASURE = () => {
  const parseColour = (value) => {
    const match = value.match(/rgba?\(([^)]+)\)/)
    if (!match) return null
    const [r, g, b, a = 1] = match[1].split(',').map((part) => Number(part.trim()))
    return { r, g, b, a }
  }
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const v = value / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  }
  const ratio = (a, b) => {
    const l1 = luminance(a)
    const l2 = luminance(b)
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
  }
  const background = (element) => {
    let node = element
    while (node) {
      const colour = parseColour(getComputedStyle(node).backgroundColor)
      if (colour && colour.a > 0.95) return colour
      node = node.parentElement
    }
    return { r: 255, g: 255, b: 255, a: 1 }
  }

  const root = document.querySelector('#main') ?? document.body
  const all = [...root.querySelectorAll('a, button')].filter((element) => {
    const rect = element.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  })
  const small = all.filter((element) => {
    const rect = element.getBoundingClientRect()
    return rect.width < 24 || rect.height < 24
  })

  const texts = [...root.querySelectorAll('p, span, dt, dd, li, figcaption, h1, h2, h3, a, button')].filter(
    (element) => {
      if (element.closest('[aria-hidden="true"]')) return false
      if (!element.textContent.trim()) return false
      if ([...element.children].some((child) => child.textContent.trim())) return false
      const rect = element.getBoundingClientRect()
      return rect.width > 2 && rect.height > 2
    },
  )

  let minFont = Infinity
  let tiny = 0
  let bodyMin = Infinity
  let metaMin = Infinity
  const lowContrast = []

  for (const element of texts) {
    const style = getComputedStyle(element)
    const size = Number.parseFloat(style.fontSize)
    minFont = Math.min(minFont, size)
    if (size < 12) tiny += 1
    const colour = parseColour(style.color)
    if (!colour) continue
    const value = ratio(colour, background(element))
    if (size >= 14) bodyMin = Math.min(bodyMin, value)
    else metaMin = Math.min(metaMin, value)
    if (size >= 14 && value < 4.5) lowContrast.push(`${size}px ${value.toFixed(2)} "${element.textContent.trim().slice(0, 24)}"`)
    if (size < 14 && value < 3) lowContrast.push(`${size}px ${value.toFixed(2)} "${element.textContent.trim().slice(0, 24)}"`)
  }

  const h1 = root.querySelector('h1')
  return {
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: small.length,
    smallLabels: small.slice(0, 5).map((element) => `${element.tagName.toLowerCase()}:${(element.textContent || '').trim().slice(0, 20)}`),
    minFont: Number.isFinite(minFont) ? Number(minFont.toFixed(1)) : null,
    tiny,
    bodyContrast: Number.isFinite(bodyMin) ? Number(bodyMin.toFixed(2)) : null,
    metaContrast: Number.isFinite(metaMin) ? Number(metaMin.toFixed(2)) : null,
    lowContrast: lowContrast.slice(0, 5),
    h1: h1 ? Number.parseFloat(getComputedStyle(h1).fontSize) : null,
  }
}

async function capture(page, name, route, errors) {
  errors.length = 0
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const metrics = await page.evaluate(MEASURE)
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true })
  report.push({ name, ...metrics, errors: errors.length })
  check(metrics.overflow <= 0, `${name}: horizontal overflow ${metrics.overflow}px`)
  check(metrics.small === 0, `${name}: ${metrics.small} targets under 24px: ${metrics.smallLabels.join(', ')}`)
  check(errors.length === 0, `${name}: ${errors.length} console errors: ${errors.slice(0, 2).join(' | ')}`)
  check(metrics.tiny === 0, `${name}: ${metrics.tiny} text nodes under 12px`)
  check(metrics.h1 !== null && metrics.h1 >= 30 && metrics.h1 <= 34, `${name}: h1 is ${metrics.h1}px, expected 30-34`)
  check(metrics.bodyContrast === null || metrics.bodyContrast >= 4.5, `${name}: body contrast ${metrics.bodyContrast}:1`)
  check(metrics.metaContrast === null || metrics.metaContrast >= 3, `${name}: meta contrast ${metrics.metaContrast}:1`)
  check(metrics.lowContrast.length === 0, `${name}: low contrast ${metrics.lowContrast.join(', ')}`)
  return metrics
}

const browser = await chromium.launch()

// A seeded job id, read through the signed-in session.
const bootstrap = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const seedPage = await signIn(bootstrap)
const jobId = await seedPage.evaluate(async () => {
  const response = await fetch('/api/v1/work-orders?mine=true&pageSize=50')
  if (!response.ok) return null
  const body = await response.json()
  const row = (body.data ?? []).find((item) => item.status !== 'CANCELLED')
  return row ? row.id : null
})
await bootstrap.close()
check(Boolean(jobId), 'no seeded technician work order was found')
const jobRoute = `/tech/jobs/${jobId}`

const routes = [
  { name: 'today', path: '/tech' },
  { name: 'jobs', path: '/tech/jobs' },
  { name: 'job', path: jobRoute },
  { name: 'sync', path: '/tech/sync' },
  { name: 'account', path: '/tech/profile' },
]

for (const theme of ['light', 'dark']) {
  for (const viewport of [
    { width: 1440, height: 900, label: '1440', mobile: false },
    { width: 390, height: 844, label: '390', mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.mobile ? 2 : 1,
      isMobile: viewport.mobile,
      hasTouch: viewport.mobile,
    })
    await context.addInitScript((value) => {
      try {
        localStorage.setItem('aftercare-theme', value)
      } catch {
        /* storage blocked: the default theme still renders */
      }
    }, theme)
    const page = await signIn(context)
    const errors = watchErrors(page)
    for (const route of routes) {
      await capture(page, `tech-${route.name}-${viewport.label}-${theme}`, route.path, errors)
    }
    await context.close()
  }
}

// Reduced motion: no transform and no running animation on the content wrapper.
for (const route of ['/tech', jobRoute]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const page = await signIn(context)
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const motion = await page.evaluate(() => {
    const wrapper = document.querySelector('#main > div')
    return {
      transform: wrapper ? getComputedStyle(wrapper).transform : 'missing',
      running: document.getAnimations().filter((animation) => animation.playState === 'running').length,
    }
  })
  check(motion.transform === 'none', `reduced motion ${route}: content transform is ${motion.transform}`)
  check(motion.running === 0, `reduced motion ${route}: ${motion.running} animations still running`)
  report.push({ name: `reduced-${route.replace(/\//g, '-')}`, ...motion })
  await page.screenshot({ path: path.join(out, `tech-reduced${route.replace(/\//g, '-')}.png`), fullPage: true })
  await context.close()
}

// The offline page ships with the worker, so it is checked as its own document.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const page = await context.newPage()
  const errors = watchErrors(page)
  const response = await page.goto(`${base}/offline.html`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  const metrics = await page.evaluate(() => {
    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/)
      if (!match) return null
      const [r, g, b] = match[1].split(',').map((part) => Number(part.trim()))
      return { r, g, b }
    }
    const luminance = ({ r, g, b }) => {
      const channel = (value) => {
        const v = value / 255
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const ratio = (a, b) => {
      const l1 = luminance(a)
      const l2 = luminance(b)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }
    const body = parse(getComputedStyle(document.body).backgroundColor)
    const h1 = document.querySelector('h1')
    const link = document.querySelector('a')
    const paragraph = document.querySelector('p')
    return {
      h1: Number.parseFloat(getComputedStyle(h1).fontSize),
      body: ratio(parse(getComputedStyle(paragraph).color), body),
      h1Contrast: ratio(parse(getComputedStyle(h1).color), body),
      linkHeight: link.getBoundingClientRect().height,
      linkContrast: ratio(parse(getComputedStyle(link).color), parse(getComputedStyle(link).backgroundColor)),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  await page.screenshot({ path: path.join(out, 'tech-offline-390.png'), fullPage: true })
  report.push({ name: 'offline', status: response?.status(), ...metrics, errors: errors.length })
  check(response?.status() === 200, `offline page returned ${response?.status()}`)
  check(metrics.h1 >= 30 && metrics.h1 <= 34, `offline h1 is ${metrics.h1}px, expected 30-34`)
  check(metrics.body >= 4.5 && metrics.h1Contrast >= 4.5, `offline contrast body ${metrics.body}, h1 ${metrics.h1Contrast}`)
  check(metrics.linkHeight >= 44, `offline link is ${metrics.linkHeight}px high`)
  check(metrics.linkContrast >= 4.5, `offline link contrast ${metrics.linkContrast}`)
  check(metrics.overflow <= 0, `offline page overflows by ${metrics.overflow}px`)
  check(errors.length === 0, `offline console errors: ${errors.join(' | ')}`)
  await context.close()
}

await browser.close()

console.log(JSON.stringify({ out, report, failures }, null, 2))
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`)
  process.exit(1)
}
