import { useEngineStatus, sqlStatus, pyStatus } from '../engines/status';

export default function EngineStatusBar({ engine }: { engine: 'sql' | 'python' }) {
  const s = useEngineStatus(engine === 'sql' ? sqlStatus : pyStatus);
  if (s.state === 'ready' || s.state === 'idle') return null;
  const pct = Math.round(s.progress * 100);
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-ink-700" role="status" aria-live="polite">
      <div className="mb-1.5 flex justify-between gap-2">
        <span className={s.state === 'error' ? 'text-rose-600 dark:text-rose-400' : ''}>{s.message}</span>
        {s.state === 'loading' && <span className="tabular-nums text-slate-500">{pct}%</span>}
      </div>
      {s.state === 'loading' && (
        <div
          className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700"
          role="progressbar"
          aria-label={`${engine === 'sql' ? 'SQL' : 'Python'} engine loading`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {engine === 'python' && s.state === 'loading' && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          The first load downloads Python and its data libraries (tens of MB). They are cached for next time.
        </p>
      )}
    </div>
  );
}
