import { runQuery, type QueryResult, QueryError, type Dataset } from '../engines/duckdb';
import { runPython, type PyRunResult } from '../engines/pyodide';
import { compareResults, type SqlDiff } from './sql';
import { gradeMcq } from './mcq';
import { dataUrl, type McqItem, type PythonItem, type SqlItem } from '../lib/content';

export interface SqlGrade {
  score: number;
  pass: boolean;
  error?: string;
  visible?: SqlDiff;
  hidden?: { pass: boolean; score: number; summary: string };
  userVisible?: QueryResult;
}

const refCache = new Map<string, Promise<QueryResult>>();

function reference(item: SqlItem, ds: Dataset): Promise<QueryResult> {
  const key = `${item.id}:${ds}`;
  let p = refCache.get(key);
  if (!p) {
    p = runQuery(item.solution, ds);
    refCache.set(key, p);
    p.catch(() => refCache.delete(key));
  }
  return p;
}

/** Grade a SQL answer on the practice data and on the hidden grading data. Each copy is one test case. */
export async function gradeSql(item: SqlItem, code: string): Promise<SqlGrade> {
  let userVisible: QueryResult;
  try {
    userVisible = await runQuery(code, 'visible');
  } catch (e) {
    return { score: 0, pass: false, error: e instanceof QueryError || e instanceof Error ? e.message : String(e) };
  }
  const refVisible = await reference(item, 'visible');
  const visible = compareResults(refVisible, userVisible, item.ordered);
  let hidden: SqlGrade['hidden'];
  try {
    const [refHidden, userHidden] = [await reference(item, 'hidden'), await runQuery(code, 'hidden')];
    const d = compareResults(refHidden, userHidden, item.ordered);
    hidden = { pass: d.pass, score: d.score, summary: d.pass ? 'Passed on the hidden data.' : 'Did not match on the hidden data.' };
  } catch (e) {
    hidden = { pass: false, score: 0, summary: `Failed on the hidden data: ${e instanceof Error ? e.message : e}` };
  }
  const score = (visible.score + hidden.score) / 2;
  return { score, pass: visible.pass && hidden.pass, visible, hidden, userVisible };
}

export function pythonSpec(item: PythonItem, code: string, grade: boolean) {
  return {
    code,
    setup: item.setup,
    kind: item.kind,
    tests: item.tests ?? [],
    expected_stdout: item.expected_stdout,
    grade,
  };
}

export function runPythonItem(item: PythonItem, code: string, grade: boolean): Promise<PyRunResult> {
  return runPython(pythonSpec(item, code, grade), {
    packages: item.packages ?? [],
    files: (item.files ?? []).map((f) => ({ path: f, url: dataUrl(f) })),
  });
}

export async function gradePython(item: PythonItem, code: string): Promise<PyRunResult> {
  try {
    return await runPythonItem(item, code, true);
  } catch (e) {
    return { stdout: '', error: e instanceof Error ? e.message : String(e), tests: [], score: 0, kind: item.kind };
  }
}

export function gradeMcqItem(item: McqItem, picked: number[]) {
  return gradeMcq(item.answer, picked);
}
