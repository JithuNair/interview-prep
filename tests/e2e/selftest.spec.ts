import { expect, test } from '@playwright/test';

// Runs every SQL and Python reference solution in the real browser engines.
test('every reference solution passes in the browser engines', async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto('./#/selftest');
  await page.getByRole('button', { name: 'Run all' }).click();
  const status = page.getByTestId('selftest-status');
  await expect(status).toHaveText(/Finished/, { timeout: 880_000 });
  const failures = page.getByTestId('selftest-failures');
  if (await failures.count()) {
    throw new Error(`Self-test failures:\n${await failures.innerText()}`);
  }
  await expect(status).toHaveText(/, 0 failed/);
});
