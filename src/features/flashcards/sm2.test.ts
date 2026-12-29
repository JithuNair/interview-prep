import { describe, expect, it } from 'vitest';
import { DAY_MS, newCard, review } from './sm2';

describe('SM-2', () => {
  const t0 = 1_700_000_000_000;
  it('schedules 1 day, 6 days, then interval × EF', () => {
    let c = review(newCard(t0), 4, t0);
    expect(c.interval).toBe(1);
    expect(c.due).toBe(t0 + DAY_MS);
    c = review(c, 4, t0);
    expect(c.interval).toBe(6);
    c = review(c, 4, t0);
    expect(c.interval).toBe(Math.round(6 * c.ef));
  });
  it('keeps EF at 2.5 for quality 4, raises it for 5 and lowers it for 3', () => {
    expect(review(newCard(t0), 4, t0).ef).toBeCloseTo(2.5);
    expect(review(newCard(t0), 5, t0).ef).toBeCloseTo(2.6);
    expect(review(newCard(t0), 3, t0).ef).toBeCloseTo(2.36);
  });
  it('resets on a lapse and brings the card back soon', () => {
    let c = review(review(review(newCard(t0), 4, t0), 4, t0), 4, t0);
    c = review(c, 1, t0);
    expect(c.reps).toBe(0);
    expect(c.interval).toBe(0);
    expect(c.lapses).toBe(1);
    expect(c.due - t0).toBe(10 * 60_000);
  });
  it('never lets EF fall below 1.3', () => {
    let c = newCard(t0);
    for (let i = 0; i < 20; i++) c = review(c, 0, t0);
    expect(c.ef).toBe(1.3);
  });
});
