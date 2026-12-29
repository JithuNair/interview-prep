import type { CardState } from '../../lib/progress';

export const DAY_MS = 86_400_000;

/** Map the four review buttons to SM-2 quality grades (0..5). */
export const GRADES = [
  { key: '1', label: 'Again', quality: 1, hint: 'Forgot' },
  { key: '2', label: 'Hard', quality: 3, hint: 'Recalled with effort' },
  { key: '3', label: 'Good', quality: 4, hint: 'Recalled' },
  { key: '4', label: 'Easy', quality: 5, hint: 'Instant' },
] as const;

export function newCard(now = Date.now()): CardState {
  return { ef: 2.5, interval: 0, reps: 0, due: now, lapses: 0 };
}

/**
 * SM-2 scheduling (SuperMemo 2):
 *  - quality < 3: the card lapses; repetitions reset and it comes back soon (10 minutes).
 *  - otherwise intervals go 1 day, 6 days, then previous interval × EF.
 *  - EF' = EF + (0.1 − (5 − q)(0.08 + (5 − q)·0.02)), floored at 1.3.
 */
export function review(card: CardState, quality: number, now = Date.now()): CardState {
  const q = Math.max(0, Math.min(5, quality));
  const ef = Math.max(1.3, card.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  if (q < 3) {
    return { ef, interval: 0, reps: 0, due: now + 10 * 60_000, lapses: card.lapses + 1, lastGrade: q };
  }
  const reps = card.reps + 1;
  const interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(card.interval * ef);
  return { ef, interval, reps, due: now + interval * DAY_MS, lapses: card.lapses, lastGrade: q };
}

export function isDue(card: CardState | undefined, now = Date.now()): boolean {
  return !!card && card.due <= now;
}
