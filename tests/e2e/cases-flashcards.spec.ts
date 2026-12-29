import { expect, test } from '@playwright/test';

test('flashcards: study a new card and grade it', async ({ page }) => {
  await page.goto('./#/flashcards');
  await page.getByRole('button', { name: /Learn \d+ new cards/ }).click();
  await page.getByRole('button', { name: /Show answer/ }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByText(/Card 2 of/)).toBeVisible();
});

test('case room: run the scratchpad and check an answer', async ({ page }) => {
  await page.goto('./#/cases/case-d4-multi-country-test-design');
  await expect(page.getByRole('heading', { name: 'Design a multi-country rollout test' })).toBeVisible();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.getByText('baseline_conversion').first()).toBeVisible({ timeout: 120_000 });
  await page.getByLabel(/Days needed in MX/).fill('30');
  await page.getByRole('button', { name: 'Check answers' }).click();
  await expect(page.getByText('✓ Within tolerance').first()).toBeVisible();
});
