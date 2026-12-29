import { expect, test } from '@playwright/test';
import { setEditor } from './helpers';

test('a mini mock test can be taken and scored end to end', async ({ page }) => {
  await page.goto('./#/mock');
  await page.getByRole('button', { name: 'Build your own' }).click();
  await page.getByLabel('Multiple choice').fill('2');
  await page.getByLabel('SQL problems').fill('1');
  await page.getByLabel('Python problems').fill('0');
  await page.getByLabel('Time limit (minutes)').fill('10');
  await page.getByLabel('Include a long, multi-step SQL problem').uncheck();
  await page.getByRole('button', { name: 'Start custom mock' }).click();

  await expect(page.getByRole('timer', { name: 'Time remaining' })).toBeVisible();
  // Answer the first MCQ, skip the second, answer the SQL question.
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: /^Question 3/ }).click();
  await setEditor(page, 'SELECT 1 AS x');
  await page.getByRole('button', { name: 'Submit test' }).click();
  await page.getByRole('button', { name: 'Submit and see results' }).click();

  await expect(page.getByRole('heading', { name: /score report/ })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('heading', { name: 'Time per question' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Explanations and reference solutions' })).toBeVisible();
  await expect(page.getByText('Reference solution').first()).toBeVisible();
});
