import { mkdir } from 'node:fs/promises';
import { test as setup, expect } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const password = 'Aftercare!2026';

const accounts = [
  { name: 'owner', email: 'owner@meridian.test' },
  { name: 'customer', email: 'customer1@example.test' },
  { name: 'tech', email: 'tech1@meridian.test' },
];

for (const account of accounts) {
  setup(`authenticate ${account.name}`, async ({ playwright }) => {
    await mkdir('e2e/.auth', { recursive: true });

    const context = await playwright.request.newContext({ baseURL });
    const login = await context.post('/api/v1/auth/login', {
      data: { email: account.email, password },
    });
    expect(
      login.status(),
      `login for ${account.email} returned ${login.status()} ${await login.text()}`,
    ).toBe(200);

    // The app reads this cookie for non-GET requests after the session exists.
    const csrf = await context.get('/api/v1/auth/csrf');
    expect(csrf.status()).toBe(200);

    await context.storageState({ path: `e2e/.auth/${account.name}.json` });
    await context.dispose();
  });
}
