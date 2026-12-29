// Run Lighthouse accessibility audits against a running preview server and fail under 90.
// Usage: CHROME_PATH=... node scripts/a11y-check.mjs http://localhost:4173/interview-prep/
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4173/interview-prep/';
const pages = [
  '',
  '#/browse',
  '#/practice/sql-a1-signups-by-channel',
  '#/practice/py-b2-best-week-spend',
  '#/practice/mcq-c1-p-value-meaning',
  '#/mock',
  '#/flashcards',
  '#/cases',
  '#/cases/case-d2-cuped-holdout',
  '#/progress',
];
const MIN = 0.9;
mkdirSync('lighthouse', { recursive: true });
let failed = false;
for (const [i, p] of pages.entries()) {
  const out = `lighthouse/page-${i}.json`;
  execFileSync(
    'npx',
    ['--yes', 'lighthouse@13', base + p, '--only-categories=accessibility', '--output=json', `--output-path=${out}`, '--quiet', '--chrome-flags=--headless=new --no-sandbox'],
    { stdio: 'inherit' },
  );
  const report = JSON.parse(readFileSync(out, 'utf8'));
  const score = report.categories.accessibility.score;
  const fails = Object.values(report.audits).filter((a) => a.score === 0 && a.scoreDisplayMode === 'binary').map((a) => a.id);
  console.log(`${score >= MIN ? 'PASS' : 'FAIL'} ${Math.round(score * 100)} ${p || '#/'}${fails.length ? `  failing audits: ${fails.join(', ')}` : ''}`);
  if (score < MIN) failed = true;
}
process.exit(failed ? 1 : 0);
