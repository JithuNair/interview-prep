import { describe, expect, it } from 'vitest';
import { drawFrom, mulberry32, summarise, newSitting } from './engine';
import type { QuestItem } from '../../lib/content';

const mk = (id: string, difficulty: number): QuestItem =>
  ({ id, type: 'mcq', track: 'C', gate: 'C1', difficulty, minutes: 1, tags: ['x'], title: id, prompt: 'p', explanation: 'e', options: ['a', 'b', 'c'], answer: [0] }) as QuestItem;

describe('drawFrom', () => {
  const pool = Array.from({ length: 30 }, (_, i) => mk(`q${i}`, (i % 5) + 1));
  it('draws the requested count without repeats', () => {
    const out = drawFrom(pool, 10, 'mixed', [], mulberry32(1));
    expect(out).toHaveLength(10);
    expect(new Set(out.map((o) => o.id)).size).toBe(10);
  });
  it('is reproducible for a seed', () => {
    const a = drawFrom(pool, 8, 'mixed', [], mulberry32(7)).map((x) => x.id);
    const b = drawFrom(pool, 8, 'mixed', [], mulberry32(7)).map((x) => x.id);
    expect(a).toEqual(b);
  });
  it('avoids recently seen items when it can', () => {
    const recent = pool.slice(0, 20).map((p) => p.id);
    let seenRecent = 0;
    for (let s = 0; s < 50; s++) seenRecent += drawFrom(pool, 5, 'mixed', recent, mulberry32(s)).filter((x) => recent.includes(x.id)).length;
    expect(seenRecent / (50 * 5)).toBeLessThan(0.15);
  });
  it('returns fewer when the pool is small', () => {
    expect(drawFrom(pool.slice(0, 3), 5, 'mixed', [], mulberry32(1))).toHaveLength(3);
  });
  it('leans harder when asked', () => {
    let hard = 0;
    for (let s = 0; s < 40; s++) hard += drawFrom(pool, 5, 'harder', [], mulberry32(s)).filter((x) => x.difficulty >= 4).length;
    expect(hard / 200).toBeGreaterThan(0.5);
  });
});

describe('summarise', () => {
  it('weights sections and applies the pass mark', () => {
    const s = newSitting('gate', 'G', [mk('a', 1), mk('b', 2)], 10, 'C1');
    const att = summarise(
      s,
      [
        { itemId: 'a', type: 'mcq', score: 1, seconds: 10 },
        { itemId: 'b', type: 'sql', score: 0.5, seconds: 20 },
      ],
      0.7,
    );
    expect(att.sections.find((x) => x.section === 'sql')).toEqual({ section: 'sql', score: 1.5, max: 3 });
    expect(att.percent).toBeCloseTo(2.5 / 4);
    expect(att.passed).toBe(false);
  });
});
