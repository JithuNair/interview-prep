import { describe, expect, it } from 'vitest';
import { gradeMcq } from './mcq';

describe('gradeMcq', () => {
  it('grades single answer', () => {
    expect(gradeMcq([2], [2])).toEqual({ correct: true, score: 1 });
    expect(gradeMcq([2], [1])).toEqual({ correct: false, score: 0 });
    expect(gradeMcq([2], [])).toEqual({ correct: false, score: 0 });
  });
  it('gives partial credit on multiple answer', () => {
    expect(gradeMcq([0, 2], [0, 2]).score).toBe(1);
    expect(gradeMcq([0, 2], [0]).score).toBe(0.5);
    expect(gradeMcq([0, 2], [0, 1]).score).toBe(0);
    expect(gradeMcq([0, 2, 3], [0, 2, 1]).score).toBeCloseTo(1 / 3);
    expect(gradeMcq([0, 2], [0, 1, 2, 3]).correct).toBe(false);
  });
});
