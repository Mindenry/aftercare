import { expect, test } from '@playwright/test';

/**
 * Technician workspace.
 *
 * MOBILE owns this surface. The job screen appeared while this phase-1 suite
 * was being written, so the tests read the technician's own seeded work order
 * from the API and open it. Offline mutation sync is covered by MOBILE's unit
 * tests and is skipped here with a reason rather than faked.
 */
test.describe('technician workspace', () => {
  test('loads the today shell for a seeded technician', async ({ page }) => {
    await page.goto('/tech');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();

    // Either the empty state or a job card is legitimate; both are real states.
    const empty = page.getByText('No jobs today');
    const nextUp = page.getByText('Next up');
    await expect(page.getByText(/job/i).first()).toBeVisible();
    await expect(empty.or(nextUp).first()).toBeVisible({ timeout: 15_000 });
  });

  test('opens an assigned seeded job with its checklist', async ({ page, request }) => {
    const response = await request.get('/api/v1/work-orders?pageSize=50');
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    const job = (body.data as Array<Record<string, unknown>>).find((row) =>
      ['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS', 'READY'].includes(
        String(row.status),
      ),
    );

    test.skip(!job, 'No assigned work order exists for the technician seed.');

    await page.goto(`/tech/jobs/${String(job!.id)}`);
    await expect(page.locator('h1')).toHaveText(String(job!.title));
    await expect(page.getByText('Checklist', { exact: true })).toBeVisible();
  });

  test('completes a checklist offline and syncs it', async ({ page, context }) => {
    test.skip(
      true,
      'Offline capture and queue replay are MOBILE phase-2 behaviour and are exercised by ' +
        "MOBILE's own unit tests; this gate only proves the job screen opens on seeded data.",
    );
    await page.goto('/tech');
    await context.setOffline(true);
    await page.getByRole('checkbox').first().check();
    await context.setOffline(false);
    await expect(page.getByText(/synced/i)).toBeVisible();
  });
});
