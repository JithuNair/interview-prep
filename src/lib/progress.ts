import { useSyncExternalStore } from 'react';

export interface Attempt {
  best: number; // 0..1
  last: number; // 0..1
  tries: number;
  solved: boolean;
  lastAt: number;
  draft?: string; // code drafts for SQL/Python
  picked?: number[]; // last MCQ selection
  hintsShown?: number;
}

export interface GatePass {
  at: number;
  score: number;
}

export interface CardState {
  ef: number; // SM-2 easiness factor
  interval: number; // days
  reps: number;
  due: number; // epoch ms
  lapses: number;
  lastGrade?: number;
}

export interface MockSectionScore {
  section: 'mcq' | 'sql' | 'python';
  score: number; // points earned
  max: number;
}

export interface MockQuestionRecord {
  itemId: string;
  type: 'mcq' | 'sql' | 'python';
  score: number; // 0..1
  seconds: number;
  answer?: string | number[];
  detail?: unknown;
}

export interface MockAttempt {
  id: string;
  kind: 'mock' | 'gate';
  gate?: string;
  title: string;
  startedAt: number;
  submittedAt?: number;
  limitMinutes: number;
  itemIds: string[];
  sections: MockSectionScore[];
  questions: MockQuestionRecord[];
  percent: number;
  passed?: boolean;
}

export interface CaseState {
  answers: Record<string, string>;
  checked?: Record<string, boolean | null>;
  written?: string;
  rubric?: Record<number, number>;
  code?: string;
  aiFeedback?: string;
  updatedAt: number;
}

export interface Progress {
  version: 1;
  attempts: Record<string, Attempt>;
  gates: Record<string, GatePass>;
  cards: Record<string, CardState>;
  mocks: MockAttempt[];
  cases: Record<string, CaseState>;
  recent: { id: string; at: number }[];
  lastVisited?: { path: string; label: string; at: number };
}

const KEY = 'ml.progress.v1';

function empty(): Progress {
  return { version: 1, attempts: {}, gates: {}, cards: {}, mocks: [], cases: {}, recent: [] };
}

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return sanitize(JSON.parse(raw));
  } catch {
    return empty();
  }
}

function sanitize(p: unknown): Progress {
  const base = empty();
  if (!p || typeof p !== 'object') return base;
  const o = p as Partial<Progress>;
  return {
    version: 1,
    attempts: o.attempts && typeof o.attempts === 'object' ? o.attempts : {},
    gates: o.gates && typeof o.gates === 'object' ? o.gates : {},
    cards: o.cards && typeof o.cards === 'object' ? o.cards : {},
    mocks: Array.isArray(o.mocks) ? o.mocks : [],
    cases: o.cases && typeof o.cases === 'object' ? o.cases : {},
    recent: Array.isArray(o.recent) ? o.recent : [],
    lastVisited: o.lastVisited,
  };
}

let state: Progress = typeof localStorage === 'undefined' ? empty() : read();
const listeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* quota or private mode: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function getProgress(): Progress {
  return state;
}

export function update(fn: (draft: Progress) => void) {
  const next: Progress = structuredClone(state);
  fn(next);
  state = next;
  persist();
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export function recordAttempt(id: string, score: number, extra: Partial<Attempt> = {}) {
  update((p) => {
    const a = p.attempts[id] ?? { best: 0, last: 0, tries: 0, solved: false, lastAt: 0 };
    a.tries += 1;
    a.last = score;
    a.best = Math.max(a.best, score);
    a.solved = a.solved || score >= 0.999;
    a.lastAt = Date.now();
    Object.assign(a, extra);
    p.attempts[id] = a;
    markSeen(p, id);
  });
}

export function saveDraft(id: string, draft: string) {
  update((p) => {
    const a = p.attempts[id] ?? { best: 0, last: 0, tries: 0, solved: false, lastAt: 0 };
    a.draft = draft;
    p.attempts[id] = a;
  });
}

export function markSeen(p: Progress, id: string) {
  p.recent = [{ id, at: Date.now() }, ...p.recent.filter((r) => r.id !== id)].slice(0, 200);
}

export function setLastVisited(path: string, label: string) {
  update((p) => {
    p.lastVisited = { path, label, at: Date.now() };
  });
}

export function exportProgress(): string {
  return JSON.stringify({ app: 'measure-lab', exportedAt: new Date().toISOString(), progress: state }, null, 2);
}

export function importProgress(text: string): { ok: boolean; message: string } {
  try {
    const parsed = JSON.parse(text);
    const p = parsed && parsed.app === 'measure-lab' ? parsed.progress : parsed;
    if (!p || typeof p !== 'object' || !('attempts' in p)) return { ok: false, message: 'That file does not look like a Measure Lab progress export.' };
    state = sanitize(p);
    persist();
    return { ok: true, message: 'Progress imported.' };
  } catch {
    return { ok: false, message: 'Could not read that file as JSON.' };
  }
}

export function resetProgress() {
  state = empty();
  persist();
}

/** For tests. */
export function _setState(p: Progress) {
  state = p;
}
