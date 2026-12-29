import { describe, expect, it } from 'vitest';
import { buildPrompt, validateEndpoint } from './aiGrader';

describe('AI grader helpers', () => {
  it('only accepts https endpoints', () => {
    expect(validateEndpoint('https://api.example.com/v1/chat/completions')).toBeNull();
    expect(validateEndpoint('http://api.example.com')).toMatch(/https/);
    expect(validateEndpoint('not a url')).toMatch(/full endpoint/);
  });
  it('builds a rubric prompt that includes the answer', () => {
    const p = buildPrompt({ title: 'T', situation: 'S', task: 'W', rubric: [{ criterion: 'C', points: 2 }], answer: 'my note' });
    expect(p).toContain('1. C (2 points)');
    expect(p).toContain('my note');
  });
});
