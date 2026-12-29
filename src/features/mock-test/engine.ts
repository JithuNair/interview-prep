import type { Bank, Item, QuestItem } from '../../lib/content';
import { isQuest } from '../../lib/content';
import type { Progress, MockAttempt, MockQuestionRecord, MockSectionScore } from '../../lib/progress';
import type { TrackId } from '../../lib/tracks';
import { TRACKS } from '../../lib/tracks';

export type Section = 'mcq' | 'sql' | 'python';
export const SECTION_LABEL: Record<Section, string> = { mcq: 'Multiple choice', sql: 'SQL', python: 'Python' };
export const SECTION_WEIGHT: Record<Section, number> = { mcq: 1, sql: 3, python: 4 };

export type DifficultyMix = 'mixed' | 'easier' | 'harder';

export interface Blueprint {
  mcq: number;
  sql: number;
  python: number;
  mcqTracks: TrackId[];
  minutes: number;
  difficulty: DifficultyMix;
  /** Include one long, multi-step assessment-style SQL problem when possible. */
  longSql: boolean;
}

export const DEFAULT_BLUEPRINT: Blueprint = {
  mcq: 10,
  sql: 2,
  python: 1,
  mcqTracks: ['C'],
  minutes: 120,
  difficulty: 'mixed',
  longSql: true,
};

export interface Sitting {
  id: string;
  kind: 'mock' | 'gate';
  gate?: string;
  title: string;
  limitMinutes: number;
  startedAt: number;
  itemIds: string[];
  answers: Record<string, { picked?: number[]; code?: string }>;
  seconds: Record<string, number>;
  flagged: string[];
  current: number;
}

const SITTING_KEY = 'ml.sitting.v1';

export function saveSitting(s: Sitting | null) {
  try {
    if (s) localStorage.setItem(SITTING_KEY, JSON.stringify(s));
    else localStorage.removeItem(SITTING_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSitting(): Sitting | null {
  try {
    const raw = localStorage.getItem(SITTING_KEY);
    return raw ? (JSON.parse(raw) as Sitting) : null;
  } catch {
    return null;
  }
}

/** Seeded PRNG so draws can be reproduced in tests. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIX_WEIGHTS: Record<DifficultyMix, number[]> = {
  // weight for difficulty 1..5
  mixed: [0.6, 1, 1.2, 1, 0.6],
  easier: [1.4, 1.4, 0.8, 0.3, 0.1],
  harder: [0.1, 0.4, 1, 1.4, 1.4],
};

/**
 * Weighted sampling without replacement. Items seen recently get a strong penalty so
 * repeated mocks rotate through the bank; the penalty fades with recency rank.
 */
export function drawFrom(pool: QuestItem[], n: number, mix: DifficultyMix, recent: string[], rand: () => number): QuestItem[] {
  const recentRank = new Map(recent.map((id, i) => [id, i]));
  const weighted = pool.map((it) => {
    const base = MIX_WEIGHTS[mix][Math.min(5, Math.max(1, it.difficulty)) - 1];
    const r = recentRank.get(it.id);
    const penalty = r === undefined ? 1 : r < 40 ? 0.03 : r < 120 ? 0.25 : 0.6;
    return { it, w: base * penalty };
  });
  const out: QuestItem[] = [];
  while (out.length < n && weighted.length) {
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let pick = rand() * total;
    let idx = 0;
    for (; idx < weighted.length - 1; idx++) {
      pick -= weighted[idx].w;
      if (pick <= 0) break;
    }
    out.push(weighted[idx].it);
    weighted.splice(idx, 1);
  }
  return out;
}

export function drawMock(bank: Bank, bp: Blueprint, progress: Progress, seed = Date.now()): QuestItem[] {
  const rand = mulberry32(seed);
  const recent = progress.recent.map((r) => r.id);
  const quests = bank.items.filter(isQuest);
  const mcqPool = quests.filter((i) => i.type === 'mcq' && bp.mcqTracks.includes(i.track));
  const sqlPool = quests.filter((i) => i.type === 'sql');
  const pyPool = quests.filter((i) => i.type === 'python');
  const mcqs = drawFrom(mcqPool, bp.mcq, bp.difficulty, recent, rand);
  let sqls: QuestItem[] = [];
  if (bp.sql > 0) {
    if (bp.longSql) {
      const long = drawFrom(sqlPool.filter((i) => i.type === 'sql' && i.assessment), 1, bp.difficulty, recent, rand);
      const rest = drawFrom(sqlPool.filter((i) => !long.includes(i) && !(i.type === 'sql' && i.assessment)), bp.sql - long.length, bp.difficulty, recent, rand);
      sqls = [...rest, ...long];
    } else sqls = drawFrom(sqlPool, bp.sql, bp.difficulty, recent, rand);
  }
  // The Python task in a mock is a modelling or from-scratch task when available.
  const modelling = pyPool.filter((i) => i.gate === 'B4' || i.gate === 'B3');
  const pys = drawFrom(modelling.length >= bp.python ? modelling : pyPool, bp.python, bp.difficulty, recent, rand);
  return [...mcqs, ...sqls, ...pys];
}

export interface GateBlueprint {
  counts: Partial<Record<Section, number>>;
  minutes: number;
}

export function gateBlueprint(gate: string): GateBlueprint {
  const track = gate[0];
  if (track === 'A') return { counts: { sql: 3 }, minutes: 30 };
  if (track === 'B') return { counts: { python: 2 }, minutes: 30 };
  return { counts: { mcq: 8 }, minutes: 14 };
}

export function drawGateTest(bank: Bank, gate: string, progress: Progress, seed = Date.now()): QuestItem[] {
  const rand = mulberry32(seed);
  const recent = progress.recent.map((r) => r.id);
  const bp = gateBlueprint(gate);
  const pool = bank.items.filter((i): i is QuestItem => isQuest(i) && i.gate === gate);
  const out: QuestItem[] = [];
  for (const [section, n] of Object.entries(bp.counts) as [Section, number][]) {
    out.push(...drawFrom(pool.filter((i) => i.type === section), n, 'mixed', recent, rand));
  }
  return out;
}

export function sectionOf(item: Item): Section {
  return item.type === 'sql' ? 'sql' : item.type === 'python' ? 'python' : 'mcq';
}

export function newSitting(kind: 'mock' | 'gate', title: string, items: QuestItem[], minutes: number, gate?: string): Sitting {
  const order: Section[] = ['mcq', 'sql', 'python'];
  const sorted = [...items].sort((a, b) => order.indexOf(sectionOf(a)) - order.indexOf(sectionOf(b)));
  return {
    id: `${kind}-${Date.now().toString(36)}`,
    kind,
    gate,
    title,
    limitMinutes: minutes,
    startedAt: Date.now(),
    itemIds: sorted.map((i) => i.id),
    answers: {},
    seconds: {},
    flagged: [],
    current: 0,
  };
}

export function summarise(sitting: Sitting, questions: MockQuestionRecord[], passMark?: number): MockAttempt {
  const sections: MockSectionScore[] = [];
  for (const s of ['mcq', 'sql', 'python'] as Section[]) {
    const qs = questions.filter((q) => q.type === s);
    if (!qs.length) continue;
    sections.push({ section: s, score: qs.reduce((a, q) => a + q.score * SECTION_WEIGHT[s], 0), max: qs.length * SECTION_WEIGHT[s] });
  }
  const earned = sections.reduce((a, s) => a + s.score, 0);
  const max = sections.reduce((a, s) => a + s.max, 0);
  const percent = max ? earned / max : 0;
  return {
    id: sitting.id,
    kind: sitting.kind,
    gate: sitting.gate,
    title: sitting.title,
    startedAt: sitting.startedAt,
    submittedAt: Date.now(),
    limitMinutes: sitting.limitMinutes,
    itemIds: sitting.itemIds,
    sections,
    questions,
    percent,
    passed: passMark === undefined ? undefined : percent >= passMark,
  };
}

export function describeBlueprint(bp: Blueprint): string {
  const parts = [];
  if (bp.mcq) parts.push(`${bp.mcq} multiple choice`);
  if (bp.sql) parts.push(`${bp.sql} SQL`);
  if (bp.python) parts.push(`${bp.python} Python`);
  const tracks = bp.mcqTracks.map((t) => TRACKS.find((x) => x.id === t)?.short).join(' + ');
  return `${parts.join(', ')} · ${bp.minutes} minutes${bp.mcq ? ` · MCQs from ${tracks}` : ''}`;
}
