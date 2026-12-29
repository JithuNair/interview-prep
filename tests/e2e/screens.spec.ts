import { test } from '@playwright/test';
import { setEditor } from './helpers';

// Captures README screenshots. Runs only when SCREENSHOTS=1.
test.skip(!process.env.SCREENSHOTS, 'screenshots only on demand');
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });

test('capture screens', async ({ page }) => {
  test.setTimeout(300_000);
  const shot = (name: string) => page.screenshot({ path: `docs/screens/${name}.png` });
  await page.goto('./');
  await page.getByRole('heading', { name: 'Quest Board' }).waitFor();
  await page.waitForTimeout(500);
  await shot('01-quest-board');

  await page.goto('./#/practice/sql-a2-rank-campaigns-in-channel');
  await setEditor(
    page,
    'WITH totals AS (\n  SELECT c.channel, c.campaign_id, SUM(s.spend) AS spend\n  FROM campaigns c\n  JOIN ad_spend s ON s.campaign_id = c.campaign_id\n  GROUP BY 1, 2\n)\nSELECT channel, campaign_id, ROUND(spend, 2) AS spend,\n  DENSE_RANK() OVER (PARTITION BY channel ORDER BY spend DESC) AS spend_rank\nFROM totals',
  );
  await page.getByRole('button', { name: 'Submit for grading' }).click();
  await page.getByText('Correct on both').waitFor({ timeout: 60_000 });
  await page.getByText('Correct on both').scrollIntoViewIfNeeded();
  await shot('02-sql-graded');

  await page.goto('./#/practice/py-b3-cuped-adjustment');
  await setEditor(page, 'import numpy as np\n\ndef cuped(y, x):\n    y = np.asarray(y, float); x = np.asarray(x, float)\n    theta = np.cov(x, y, ddof=1)[0, 1] / np.var(x, ddof=1)\n    return y - theta * (x - x.mean()), float(theta)\n');
  await page.getByRole('button', { name: 'Submit for grading' }).click();
  await page.getByText('All tests passed.').waitFor({ timeout: 200_000 });
  await page.getByText('All tests passed.').scrollIntoViewIfNeeded();
  await shot('03-python-graded');

  await page.goto('./#/mock');
  await page.getByRole('button', { name: 'Start the standard mock' }).click();
  await page.getByRole('timer').waitFor();
  await page.getByRole('radio').nth(1).check();
  await shot('04-mock-test');
  await page.getByRole('button', { name: 'Submit test' }).click();
  await page.getByRole('button', { name: 'Submit and see results' }).click();
  await page.getByRole('heading', { name: /score report/ }).waitFor({ timeout: 200_000 });
  await shot('05-score-report');

  await page.goto('./#/flashcards');
  await page.getByRole('button', { name: /Learn \d+ new cards/ }).click();
  await page.getByRole('button', { name: /Show answer/ }).click();
  await shot('06-flashcards');

  await page.goto('./#/cases/case-d2-geo-lift-synthetic-control');
  await page.getByRole('heading', { name: /Geo-lift/ }).waitFor();
  await shot('07-case-room');
});
