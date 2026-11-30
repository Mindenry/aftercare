/**
 * Renders the PWA icons from the existing AFTERCARE mark.
 * Run: node apps/web/service-worker/make-icons.mjs
 * Playwright is already a root dev dependency; no package is added.
 */
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../public/icons')
await mkdir(outDir, { recursive: true })

const mark = (size, scale) => `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:${size}px;height:${size}px;background:#131516}
  .wrap{width:${size}px;height:${size}px;display:grid;place-items:center}
  svg{width:${Math.round(size * scale)}px;height:${Math.round(size * scale)}px}
</style></head>
<body><div class="wrap">
  <svg viewBox="0 0 34 34" fill="none" stroke="#B84C22" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M5 27 L16 6 L27 27" />
    <path d="M8.9 19.5 L31.5 19.5" />
  </svg>
</div></body></html>`

const targets = [
  { file: 'icon-192.png', size: 192, scale: 0.8 },
  { file: 'icon-512.png', size: 512, scale: 0.8 },
  { file: 'icon-192-maskable.png', size: 192, scale: 0.6 },
  { file: 'icon-512-maskable.png', size: 512, scale: 0.6 },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.8 },
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 })
for (const target of targets) {
  await page.setViewportSize({ width: target.size, height: target.size })
  await page.setContent(mark(target.size, target.scale), { waitUntil: 'load' })
  await page.screenshot({ path: resolve(outDir, target.file), type: 'png' })
  console.log('wrote', target.file)
}
await browser.close()
