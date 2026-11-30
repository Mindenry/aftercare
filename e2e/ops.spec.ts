import { expect, test } from '@playwright/test';

const SEEDED_CASE = 'CASE-2026-0003';
const SEEDED_WORK_ORDER = 'WO-2026-0001';

/**
 * Operations console journey on seeded data:
 * dashboard -> inbox -> case -> work orders tab -> work order detail.
 */
test.describe('ops console', () => {
  test('opens on the operations dashboard', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Operations' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Inbox/i }).first()).toBeVisible();
  });

  test('filters the inbox and keeps the filter in the URL state', async ({ page }) => {
    await page.goto('/app/inbox');
    await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(SEEDED_CASE) })).toBeVisible();

    // The input is server-rendered before Vue attaches. Filling it too early
    // sets the DOM value but not the reactive state, so the list never filters.
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() =>
      Boolean(
        (document.querySelector('#__nuxt') as unknown as { __vue_app__?: unknown } | null)
          ?.__vue_app__,
      ),
    );
    await page.getByRole('textbox', { name: 'Search' }).fill(SEEDED_CASE);
    await expect(page.getByRole('link', { name: new RegExp(SEEDED_CASE) })).toBeVisible();
    await expect(page.getByRole('link', { name: /CASE-2026-0004/ })).toHaveCount(0);
  });

  test('goes from the inbox to a case and its work order', async ({ page }) => {
    await page.goto('/app/inbox');

    await page.getByRole('link', { name: new RegExp(SEEDED_CASE) }).click();
    await expect(page).toHaveURL(/\/app\/cases\/[0-9a-f-]+$/);
    await expect(page.getByText(SEEDED_CASE).first()).toBeVisible();

    await page.getByRole('tab', { name: /Work orders/ }).click();
    const workOrderLink = page.getByRole('link', { name: new RegExp(SEEDED_WORK_ORDER) });
    await expect(workOrderLink).toBeVisible();

    await workOrderLink.click();
    await expect(page).toHaveURL(/\/app\/work-orders\/[0-9a-f-]+$/);
    await expect(page.getByText(SEEDED_WORK_ORDER).first()).toBeVisible();
  });

  test('creates a case from the inbox dialog', async ({ page }) => {
    test.skip(
      true,
      'Data isolation: the dialog is wired to POST /cases (proved 201 by the live API suite), but ' +
        'cases have no delete endpoint, so a UI run would leave a permanent extra case in the shared ' +
        'demo seed. Exercised manually in this gate with SQL cleanup instead.',
    );
    await page.goto('/app/inbox');
    await page.getByRole('button', { name: 'New case' }).click();
    await page.getByLabel('Customer').selectOption({ index: 1 });
    await page.getByLabel('Subject').fill(`QA E2E case ${Date.now()}`);
    await page.getByRole('button', { name: 'Create case' }).click();
    await expect(page).toHaveURL(/\/app\/cases\/[0-9a-f-]+$/);
  });
});

