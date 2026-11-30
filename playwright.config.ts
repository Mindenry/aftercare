import { defineConfig, devices } from '@playwright/test';

/**
 * AFTERCARE end-to-end configuration.
 *
 * The suites run against a real web server and a real API process:
 *   web  http://localhost:3000  (Nuxt)
 *   api  http://localhost:3001  (Nest, /api/v1)
 *
 * Local runs reuse servers that are already up. In CI both are started here.
 * The API is started with NODE_ENV=test so the application's own throttler
 * guard skips rate limits for suite traffic (see
 * apps/api/src/common/guards/throttler.guard.ts). Rate-limit behaviour is
 * covered separately in docs/TESTING.md.
 */
const webUrl = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
const webPort = new URL(webUrl).port || '3000';
const apiPort = new URL(apiUrl).port || '3001';

// CI builds the web app once and serves the production output. Starting the
// Nuxt dev server there is slower and can exceed the webServer timeout.
const webServerCommand = process.env.CI
  ? 'node apps/web/.output/server/index.mjs'
  : `npm run dev -w @aftercare/web -- --port ${webPort}`;
const webServerEnv = process.env.CI
  ? {
      NUXT_API_INTERNAL: apiUrl,
      NUXT_PUBLIC_API_BASE: '/api/v1',
      PORT: webPort,
      NITRO_PORT: webPort,
      HOST: '127.0.0.1',
    }
  : { NUXT_API_INTERNAL: apiUrl };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  // A cold CI runner can attach Vue a beat later than a warm local machine.
  // One retry absorbs that without hiding a real failure, which still surfaces
  // after the second attempt.
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  outputDir: 'test-results',
  use: {
    baseURL: webUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'public',
      testMatch: /login\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'ops',
      testMatch: /ops\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/owner.json' },
    },
    {
      name: 'portal',
      testMatch: /portal\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/customer.json' },
    },
    {
      name: 'technician',
      testMatch: /technician\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/tech.json' },
    },
  ],
  webServer: [
    {
      command: 'node apps/api/dist/main.js',
      url: `${apiUrl}/health/ready`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { NODE_ENV: 'test', API_PORT: apiPort },
    },
    {
      command: webServerCommand,
      url: webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: webServerEnv,
    },
  ],
});
