// Captures the screens used in README.md against a running web app.
//   node scripts/capture-readme.mjs [baseUrl]
// Defaults to http://127.0.0.1:3000. Writes to docs/assets/screens.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3000';
const OUT = 'docs/assets/screens';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

async function login(email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', 'Aftercare!2026');
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(app|portal|tech)/, { timeout: 20000 });
  await page.waitForLoadState('networkidle');
}

async function shot(name, path = null) {
  if (path) await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name);
}

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/login.png` });
console.log('login');

await login('owner@meridian.test');
await shot('operations', '/app');
await shot('inbox', '/app/inbox');
await shot('inventory', '/app/inventory');
await shot('reports', '/app/reports');

await page.goto(`${BASE}/app/inbox`, { waitUntil: 'networkidle' });
const res = await page.request.get(`${BASE}/api/v1/cases?pageSize=20`);
const rows = (await res.json())?.data ?? [];
const chosen = rows.find((c) => c.status === 'IN_PROGRESS') ?? rows[0];
if (chosen) {
  await page.goto(`${BASE}/app/cases/${chosen.id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/case.png` });
  console.log('case');
}

await context.clearCookies();
await login('customer2@example.test');
await shot('portal', '/portal');

await context.clearCookies();
await login('tech1@meridian.test');
await shot('technician', '/tech/jobs');

await browser.close();
