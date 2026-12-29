import type { PyRunResult } from '../../engines/pyodide';

export default function PyResultView({ result, graded }: { result: PyRunResult; graded: boolean }) {
  const pct = Math.round(result.score * 100);
  const cmp = result.stdout_compare;
  return (
    <div className="space-y-2 text-sm">
      {graded && (
        <p
          className={`rounded-lg border p-2.5 font-medium ${result.score >= 0.999 ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-amber-500/50 bg-amber-500/10'}`}
        >
          {result.score >= 0.999 ? 'All tests passed.' : `Score: ${pct}%.`}
          {result.kind === 'stdout' && cmp && ` ${cmp.matched} of ${cmp.total} expected lines match.`}
        </p>
      )}
      {result.error && (
        <pre className="whitespace-pre-wrap rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">{result.error}</pre>
      )}
      {result.tests.length > 0 && (
        <ul className="space-y-1" aria-label="Test results">
          {result.tests.map((t, i) => (
            <li key={i} className="rounded-md border border-slate-200 p-2 dark:border-ink-700">
              <span className={t.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                {t.passed ? '✓ Passed' : '✗ Failed'}
              </span>{' '}
              <span className="font-medium">{t.name}</span>
              {t.hidden && <span className="chip ml-2">hidden</span>}
              {!t.passed && t.message && <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.message}</div>}
              {!t.passed && t.code && <pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-xs dark:bg-ink-950">{t.code}</pre>}
            </li>
          ))}
        </ul>
      )}
      {!graded && result.kind === 'function' && result.tests.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Sample tests only. Submitting also runs hidden tests.</p>
      )}
      {cmp?.first_diff && (
        <div className="rounded-lg border border-slate-200 p-2 text-xs dark:border-ink-700">
          <p className="font-medium">First difference at line {cmp.first_diff.line}</p>
          <p>
            Expected: <code>{cmp.first_diff.expected ?? '(no line)'}</code>
          </p>
          <p>
            Yours: <code>{cmp.first_diff.got ?? '(no line)'}</code>
          </p>
        </div>
      )}
      <div>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Output</h3>
        <pre className="max-h-72 overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-[12.5px] dark:bg-ink-950">
          {result.stdout || <span className="text-slate-400">(no output)</span>}
        </pre>
        {result.ms !== undefined && <p className="mt-1 text-xs text-slate-500">Ran in {Math.round(result.ms)} ms.</p>}
      </div>
    </div>
  );
}
