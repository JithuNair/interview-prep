import { expect, test } from '@playwright/test';
import { setEditor } from './helpers';

test('home page loads the Quest Board quickly', async ({ page }) => {
  const t0 = Date.now();
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Quest Board' })).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(3000);
  await expect(page.getByRole('heading', { name: /A\. SQL/ })).toBeVisible();
});

test('a SQL problem runs and grades end to end', async ({ page }) => {
  await page.goto('./#/practice/sql-a1-signups-by-channel');
  await expect(page.getByRole('heading', { name: 'Signups by acquisition channel' })).toBeVisible();
  await setEditor(
    page,
    'SELECT acquisition_channel, COUNT(*) AS users FROM users GROUP BY acquisition_channel ORDER BY users DESC, acquisition_channel',
  );
  await page.getByRole('button', { name: 'Submit for grading' }).click();
  await expect(page.getByText('Correct on both the practice and the hidden data.')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('heading', { name: 'Explanation' })).toBeVisible();
});

test('a wrong SQL answer gets a clear diff', async ({ page }) => {
  await page.goto('./#/practice/sql-a1-signups-by-channel');
  await setEditor(page, 'SELECT acquisition_channel, COUNT(*) AS n FROM users GROUP BY 1');
  await page.getByRole('button', { name: 'Submit for grading' }).click();
  await expect(page.getByText(/Missing: users/).first()).toBeVisible({ timeout: 90_000 });
});

test('a Python problem runs and grades end to end', async ({ page }) => {
  await page.goto('./#/practice/py-b2-best-week-spend');
  await setEditor(
    page,
    [
      'def best_window(daily, k):',
      '    total = sum(daily[:k])',
      '    best, best_i = total, 0',
      '    for i in range(k, len(daily)):',
      '        total += daily[i] - daily[i - k]',
      '        if total > best:',
      '            best, best_i = total, i - k + 1',
      '    return best_i',
    ].join('\n'),
  );
  await page.getByRole('button', { name: 'Submit for grading' }).click();
  await expect(page.getByText('All tests passed.')).toBeVisible({ timeout: 200_000 });
});
