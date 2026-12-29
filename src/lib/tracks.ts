export type TrackId = 'A' | 'B' | 'C' | 'D';
export type GateId = `${TrackId}${1 | 2 | 3 | 4}`;

export interface GateMeta {
  id: GateId;
  title: string;
  blurb: string;
}

export interface TrackMeta {
  id: TrackId;
  title: string;
  short: string;
  blurb: string;
  accent: string;
  gates: GateMeta[];
}

export const TRACKS: TrackMeta[] = [
  {
    id: 'A',
    title: 'SQL',
    short: 'SQL',
    blurb: 'Querying a marketing warehouse, from joins to attribution.',
    accent: 'sky',
    gates: [
      { id: 'A1', title: 'Foundations', blurb: 'Filters, joins, grouping and date handling.' },
      { id: 'A2', title: 'Windows and CTEs', blurb: 'Ranking, running totals, lag and lead, layered CTEs.' },
      { id: 'A3', title: 'Hard patterns', blurb: 'Gaps and islands, sessions, cohorts, funnels, medians.' },
      { id: 'A4', title: 'Marketing SQL', blurb: 'Attribution, CAC and ROAS, holdout lift with intervals.' },
    ],
  },
  {
    id: 'B',
    title: 'Python and coding patterns',
    short: 'Python',
    blurb: 'pandas wrangling, classic patterns, from-scratch methods and modelling.',
    accent: 'violet',
    gates: [
      { id: 'B1', title: 'pandas wrangling', blurb: 'Reshape, merge, group and clean real-looking data.' },
      { id: 'B2', title: 'Coding patterns', blurb: 'Hashing, two pointers, windows, stacks, search, BFS.' },
      { id: 'B3', title: 'From scratch', blurb: 'Gradient descent, bootstrap, permutation tests, adstock.' },
      { id: 'B4', title: 'Modelling tasks', blurb: 'Clean, split, fit and report in an exact format.' },
    ],
  },
  {
    id: 'C',
    title: 'Statistics, experiments and causal inference',
    short: 'Stats',
    blurb: 'Probability, testing, experiment design, ML judgement and causal methods.',
    accent: 'amber',
    gates: [
      { id: 'C1', title: 'Probability and inference', blurb: 'Distributions, CLT, intervals, tests and p-values.' },
      { id: 'C2', title: 'Experimentation', blurb: 'Power, MDE, SRM, peeking, novelty and interference.' },
      { id: 'C3', title: 'Modelling judgement', blurb: 'Bias and variance, regularisation, metrics, leakage.' },
      { id: 'C4', title: 'Causal inference', blurb: 'DiD, synthetic control, IV, RDD, propensity, uplift.' },
    ],
  },
  {
    id: 'D',
    title: 'Marketing data science',
    short: 'Marketing',
    blurb: 'Unit economics, incrementality, MMM and measurement under signal loss.',
    accent: 'emerald',
    gates: [
      { id: 'D1', title: 'Unit economics', blurb: 'CAC, LTV, payback, ROAS and contribution.' },
      { id: 'D2', title: 'Incrementality', blurb: 'Holdouts, geo-lift, iROAS and lift tests.' },
      { id: 'D3', title: 'MMM and attribution', blurb: 'Adstock, saturation, MMM, MTA and calibration.' },
      { id: 'D4', title: 'Measurement strategy', blurb: 'Signal loss, budget allocation, test design.' },
    ],
  },
];

export const GATE_INDEX: Record<string, { track: TrackMeta; gate: GateMeta; order: number }> = Object.fromEntries(
  TRACKS.flatMap((t) => t.gates.map((g, i) => [g.id, { track: t, gate: g, order: i }])),
);

export function previousGate(gate: GateId): GateId | null {
  const n = Number(gate[1]);
  return n > 1 ? (`${gate[0]}${n - 1}` as GateId) : null;
}

export const ACCENT: Record<string, { text: string; bg: string; border: string; ring: string }> = {
  sky: { text: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500/10', border: 'border-sky-500/40', ring: 'bg-sky-500' },
  violet: { text: 'text-violet-600 dark:text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/40', ring: 'bg-violet-500' },
  amber: { text: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/40', ring: 'bg-amber-500' },
  emerald: { text: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/40', ring: 'bg-emerald-500' },
};
