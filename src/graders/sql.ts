// Compare a user's result set with the reference result set.
// Rules: column names match case-insensitively and in order; row order is ignored
// unless the problem requires ORDER BY; floats match within 1e-6 relative.

export type Cell = string | number | boolean | null;
export interface ResultSet {
  columns: string[];
  rows: Cell[][];
}

export interface SqlDiff {
  pass: boolean;
  /** 0..1, fraction of expected rows matched (0 when columns are wrong). */
  score: number;
  columnIssue?: { expected: string[]; got: string[]; message: string };
  missingRows: Cell[][];
  extraRows: Cell[][];
  firstOrderMismatch?: { index: number; expected: Cell[]; got: Cell[] };
  expectedCount: number;
  gotCount: number;
  summary: string;
}

export const REL_TOL = 1e-6;
const MAX_SHOWN = 10;

export function cellsEqual(a: Cell, b: Cell, tol = REL_TOL): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return true;
    return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (typeof a === 'number' || typeof b === 'number') {
    // Accept numeric strings against numbers (for example a CASE that returned text digits).
    const na = typeof a === 'number' ? a : Number(a);
    const nb = typeof b === 'number' ? b : Number(b);
    if (typeof a === 'boolean' || typeof b === 'boolean' || Number.isNaN(na) || Number.isNaN(nb) || a === '' || b === '') return false;
    return cellsEqual(na, nb, tol);
  }
  return a === b;
}

export function rowsEqual(a: Cell[], b: Cell[]): boolean {
  return a.length === b.length && a.every((v, i) => cellsEqual(v, b[i]));
}

function sortKey(row: Cell[]): string {
  return JSON.stringify(
    row.map((v) => (typeof v === 'number' ? Number(v.toPrecision(6)) : v)),
  );
}

export function formatCell(v: Cell): string {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(10)));
  return String(v);
}

export function compareResults(expected: ResultSet, got: ResultSet, ordered: boolean): SqlDiff {
  const base = { missingRows: [], extraRows: [], expectedCount: expected.rows.length, gotCount: got.rows.length };
  const ec = expected.columns.map((c) => c.toLowerCase());
  const gc = got.columns.map((c) => c.toLowerCase());
  if (ec.length !== gc.length || ec.some((c, i) => c !== gc[i])) {
    const missing = ec.filter((c) => !gc.includes(c));
    const extra = gc.filter((c) => !ec.includes(c));
    let message: string;
    if (ec.length !== gc.length) message = `Expected ${ec.length} column${ec.length === 1 ? '' : 's'}, got ${gc.length}.`;
    else if (!missing.length && !extra.length) message = 'Columns are right but in a different order.';
    else message = 'Column names do not match.';
    if (missing.length) message += ` Missing: ${missing.join(', ')}.`;
    if (extra.length) message += ` Unexpected: ${extra.join(', ')}.`;
    return { ...base, pass: false, score: 0, columnIssue: { expected: expected.columns, got: got.columns, message }, summary: message };
  }

  if (ordered) {
    const n = Math.max(expected.rows.length, got.rows.length);
    let matched = 0;
    let first: SqlDiff['firstOrderMismatch'];
    for (let i = 0; i < n; i++) {
      const e = expected.rows[i];
      const g = got.rows[i];
      if (e && g && rowsEqual(e, g)) matched++;
      else if (!first) first = { index: i, expected: e ?? [], got: g ?? [] };
    }
    // Also report content differences ignoring order, which is usually the more useful hint.
    const unordered = compareResults(expected, got, false);
    const pass = matched === expected.rows.length && got.rows.length === expected.rows.length;
    const score = expected.rows.length ? matched / Math.max(expected.rows.length, got.rows.length) : got.rows.length ? 0 : 1;
    let summary = pass ? 'Correct.' : unordered.pass ? 'Right rows, wrong order. Check your ORDER BY.' : unordered.summary;
    if (!pass && first && unordered.pass) summary += ` First difference at row ${first.index + 1}.`;
    return {
      ...base,
      pass,
      score,
      missingRows: unordered.missingRows,
      extraRows: unordered.extraRows,
      firstOrderMismatch: pass ? undefined : first,
      summary,
    };
  }

  // Unordered multiset match with tolerance: bucket by rounded key, then match within buckets.
  const buckets = new Map<string, Cell[][]>();
  for (const r of expected.rows) {
    const k = sortKey(r);
    const list = buckets.get(k);
    if (list) list.push(r);
    else buckets.set(k, [r]);
  }
  const extra: Cell[][] = [];
  const unmatchedGot: Cell[][] = [];
  for (const r of got.rows) {
    const list = buckets.get(sortKey(r));
    const idx = list ? list.findIndex((e) => rowsEqual(e, r)) : -1;
    if (list && idx >= 0) list.splice(idx, 1);
    else unmatchedGot.push(r);
  }
  // Second pass: tolerance-only matches across buckets (values near a rounding boundary).
  const leftovers = [...buckets.values()].flat();
  for (const r of unmatchedGot) {
    const idx = leftovers.findIndex((e) => rowsEqual(e, r));
    if (idx >= 0) leftovers.splice(idx, 1);
    else extra.push(r);
  }
  const missing = leftovers;
  const matched = expected.rows.length - missing.length;
  const pass = missing.length === 0 && extra.length === 0;
  const denom = Math.max(expected.rows.length, got.rows.length);
  const score = denom === 0 ? 1 : matched / denom;
  let summary = 'Correct.';
  if (!pass) {
    const parts: string[] = [];
    if (got.rows.length !== expected.rows.length) parts.push(`Expected ${expected.rows.length} rows, got ${got.rows.length}.`);
    if (missing.length) parts.push(`${missing.length} expected row${missing.length === 1 ? ' is' : 's are'} missing.`);
    if (extra.length) parts.push(`${extra.length} row${extra.length === 1 ? ' is' : 's are'} not in the expected result.`);
    summary = parts.join(' ');
  }
  return { ...base, pass, score, missingRows: missing.slice(0, MAX_SHOWN), extraRows: extra.slice(0, MAX_SHOWN), summary };
}
