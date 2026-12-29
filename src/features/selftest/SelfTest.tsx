import { useState } from 'react';
import { useBank, dataUrl, type CaseItem, type PythonItem, type SqlItem } from '../../lib/content';
import { runPython } from '../../engines/pyodide';
import { gradePython, gradeSql } from '../../graders/grade';

interface Row {
  id: string;
  type: string;
  score: number | null;
  note: string;
}

/**
 * Content self-test: runs every SQL and Python reference solution through the real
 * in-browser engines and graders. Used by contributors and by the CI browser tests.
 */
export default function SelfTest() {
  const { bank } = useBank();
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  const run = async (only?: 'sql' | 'python' | 'case') => {
    if (!bank) return;
    setRunning(true);
    setDone(false);
    setRows([]);
    const items = bank.items.filter((i) => (only ? i.type === only : i.type === 'sql' || i.type === 'python' || i.type === 'case'));
    for (const it of items) {
      let row: Row;
      try {
        if (it.type === 'sql') {
          const g = await gradeSql(it as SqlItem, (it as SqlItem).solution);
          row = { id: it.id, type: 'sql', score: g.score, note: g.error ?? (g.pass ? '' : g.visible?.summary ?? '') };
        } else if (it.type === 'case') {
          const c = it as CaseItem;
          const r = await runPython({ code: c.reference_solution, kind: 'stdout', grade: false }, { packages: c.packages ?? [], files: c.files.map((f) => ({ path: f, url: dataUrl(f) })) });
          const last = r.stdout.trim().split('\n').pop() ?? '{}';
          const ans = r.error ? {} : (JSON.parse(last) as Record<string, number>);
          const bad = c.questions.filter((q) => {
            const v = ans[q.id];
            const tol = q.relative ? q.tolerance * Math.abs(q.answer) : q.tolerance;
            return typeof v !== 'number' || Math.abs(v - q.answer) > tol + 1e-12;
          });
          row = { id: it.id, type: 'case', score: r.error ? 0 : 1 - bad.length / c.questions.length, note: r.error ?? bad.map((q) => `${q.id}=${ans[q.id]}`).join(', ') };
        } else {
          const r = await gradePython(it as PythonItem, (it as PythonItem).solution);
          const failed = r.tests.filter((t) => !t.passed).map((t) => t.name);
          const diff = r.stdout_compare?.first_diff;
          row = {
            id: it.id,
            type: 'python',
            score: r.score,
            note: r.error ?? (failed.length ? `failed: ${failed.join(', ')}` : diff ? `line ${diff.line}: got ${diff.got} expected ${diff.expected}` : ''),
          };
        }
      } catch (e) {
        row = { id: it.id, type: it.type, score: null, note: e instanceof Error ? e.message : String(e) };
      }
      setRows((r) => [...r, row]);
    }
    setRunning(false);
    setDone(true);
  };

  const failures = rows.filter((r) => r.score === null || r.score < 0.999);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">Content self-test</h1>
      <p className="text-slate-600 dark:text-slate-300">
        Runs every reference solution (SQL, Python and case labs) through the in-browser engines and graders. Every row should score 100%.
      </p>
      <div className="flex gap-2">
        <button type="button" className="btn-primary" disabled={!bank || running} onClick={() => run()}>Run all</button>
        <button type="button" className="btn-secondary" disabled={!bank || running} onClick={() => run('sql')}>SQL only</button>
        <button type="button" className="btn-secondary" disabled={!bank || running} onClick={() => run('python')}>Python only</button>
        <button type="button" className="btn-secondary" disabled={!bank || running} onClick={() => run('case')}>Cases only</button>
      </div>
      <p role="status" data-testid="selftest-status">
        {running ? `Running… ${rows.length} done` : done ? `Finished: ${rows.length} checked, ${failures.length} failed` : 'Not started'}
      </p>
      {failures.length > 0 && (
        <ul data-testid="selftest-failures" className="list-disc pl-5 text-sm text-rose-600 dark:text-rose-400">
          {failures.map((f) => (
            <li key={f.id}>{f.id}: {f.score === null ? 'error' : `${Math.round(f.score * 100)}%`} {f.note}</li>
          ))}
        </ul>
      )}
      <table className="w-full text-sm">
        <thead><tr className="text-left"><th>Item</th><th>Type</th><th>Score</th><th>Note</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-slate-200 dark:border-ink-700">
              <td className="font-mono text-xs">{r.id}</td><td>{r.type}</td>
              <td className={r.score !== null && r.score >= 0.999 ? 'text-emerald-600' : 'text-rose-600'}>{r.score === null ? '-' : `${Math.round(r.score * 100)}%`}</td>
              <td className="text-xs">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
