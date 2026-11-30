import { expect, test } from '@playwright/test';

test.describe('sign in', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    // The inputs are server-rendered before Vue attaches. On a cold production
    // build Playwright can fill the DOM while the form state is still empty.
    // Wait for Vue to mount (Nuxt marks the #__nuxt container with __vue_app__)
    // before typing so v-model receives the values.
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() =>
      Boolean(
        (document.querySelector('#__nuxt') as unknown as { __vue_app__?: unknown } | null)
          ?.__vue_app__,
      ),
    );
  });

  test('shows a real error for bad credentials', async ({ page }) => {
    await page.getByPlaceholder('you@company.com').fill('owner@meridian.test');
    await page.getByPlaceholder('Your password').fill('DefinitelyWrong!2026');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
    await expect(page).toHaveURL(/\/login/);
  });

  test('signs the seeded owner in and lands on the ops dashboard', async ({ page }) => {
    await page.getByPlaceholder('you@company.com').fill('owner@meridian.test');
    await page.getByPlaceholder('Your password').fill('Aftercare!2026');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('heading', { name: 'Operations dashboard' })).toBeVisible();
    await expect(page.getByText('Meridian Home Services').first()).toBeVisible();
  });
});
