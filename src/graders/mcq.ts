export interface McqGrade {
  correct: boolean;
  /** Partial credit for multiple-answer questions: (hits - false picks) / answers, floored at 0. */
  score: number;
}

export function gradeMcq(answer: number[], picked: number[]): McqGrade {
  const a = new Set(answer);
  const p = new Set(picked);
  const correct = a.size === p.size && [...a].every((x) => p.has(x));
  if (a.size <= 1) return { correct, score: correct ? 1 : 0 };
  const hits = [...p].filter((x) => a.has(x)).length;
  const wrong = p.size - hits;
  return { correct, score: Math.max(0, (hits - wrong) / a.size) };
}
