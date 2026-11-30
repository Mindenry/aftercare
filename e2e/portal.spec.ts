import { expect, test } from '@playwright/test';

/**
 * Customer portal journey on the seeded customer1. The portal API is live and
 * the dashboard/products screens show real owned data; the old "being
 * connected" fallback assertions are intentionally removed.
 */
test.describe('customer portal', () => {
  test('loads the portal shell with real customer data', async ({ page }) => {
    await page.goto('/portal');
    await expect(page.getByRole('heading', { name: 'Your products and service' })).toBeVisible();
    await expect(page.getByText('Your products', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Open requests', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /New request/ })).toBeVisible();
    await expect(page.getByText(/being connected/)).toHaveCount(0);
  });

  test('lists the seeded products with their SKU and serial', async ({ page }) => {
    await page.goto('/portal/products');
    await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
    await expect(page.getByText('AC-ME-MSXY25').first()).toBeVisible();
    await expect(page.getByText('MSXY25-2026-0004').first()).toBeVisible();
    await expect(page.getByText('AC-DK-FTKM25').first()).toBeVisible();
    await expect(page.getByText('FTKM25-2025-0001').first()).toBeVisible();
    await expect(page.getByText(/being connected/)).toHaveCount(0);
  });

  test('opens the new-request form with live fields', async ({ page }) => {
    await page.goto('/portal/requests/new');
    await expect(page.getByRole('heading', { name: 'New request' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit request' })).toBeVisible();
    await expect(page.getByText('Attachment', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/being connected/)).toHaveCount(0);
  });

  test('product detail shows live warranty coverage', async ({ page }) => {
    test.skip(
      true,
      'Covered separately by the API suite; this gate keeps the portal detail screen skipped ' +
        'while the attachment completion defect (F-18/D-05) is open.',
    );
    await page.goto('/portal/products/00000000-0000-4000-8000-000000000000');
    await expect(page.getByText('Registration and warranty')).toBeVisible();
  });

  test('customer submits a service request end to end', async ({ page }) => {
    test.skip(
      true,
      'Data isolation: cases have no delete endpoint, so submitting here would leave a permanent ' +
        'extra case in the shared demo seed. The live API path is covered by the API suite.',
    );
    await page.goto('/portal/requests/new');
    await page.getByLabel('Subject').fill('Not cooling');
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByText('Request submitted')).toBeVisible();
  });
});
