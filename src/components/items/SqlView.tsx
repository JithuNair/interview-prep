import { useState } from 'react';
import type { SqlItem } from '../../lib/content';
import CodeEditor from '../CodeEditor';
import SchemaPanel, { useManifest } from '../SchemaPanel';
import ResultTable from '../ResultTable';
import EngineStatusBar from '../EngineStatus';
import { runQuery, type QueryResult } from '../../engines/duckdb';
import { gradeSql, type SqlGrade } from '../../graders/grade';
import SqlGradeView from './SqlGradeView';

interface Props {
  item: SqlItem;
  code: string;
  onCode: (c: string) => void;
  mode: 'practice' | 'mock';
  onGraded?: (g: SqlGrade) => void;
}

export default function SqlView({ item, code, onCode, mode, onGraded }: Props) {
  const manifest = useManifest();
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [run, setRun] = useState<{ res?: QueryResult; err?: string } | null>(null);
  const [grade, setGrade] = useState<SqlGrade | null>(null);

  const schema = manifest
    ? Object.fromEntries(item.tables.map((t) => [t, (manifest.tables[t] ?? []).map((c) => c.name)]))
    : undefined;

  const doRun = async () => {
    if (busy) return;
    setBusy('run');
    setGrade(null);
    try {
      setRun({ res: await runQuery(code, 'visible') });
    } catch (e) {
      setRun({ err: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };
  const doSubmit = async () => {
    if (busy || mode !== 'practice') return;
    setBusy('submit');
    try {
      const g = await gradeSql(item, code);
      setGrade(g);
      setRun(g.userVisible ? { res: g.userVisible } : g.error ? { err: g.error } : null);
      onGraded?.(g);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <SchemaPanel tables={item.tables} />
      <EngineStatusBar engine="sql" />
      {(manifest || true) && (
        <CodeEditor
          key={`${item.id}-${!!schema}`}
          value={code}
          onChange={onCode}
          language="sql"
          label={`SQL editor for ${item.title}`}
          onRun={doRun}
          onSubmit={mode === 'practice' ? doSubmit : undefined}
          schema={schema}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={doRun} disabled={!!busy}>
          {busy === 'run' ? 'Running…' : 'Run on practice data'}
        </button>
        {mode === 'practice' && (
          <button type="button" className="btn-primary" onClick={doSubmit} disabled={!!busy}>
            {busy === 'submit' ? 'Grading…' : 'Submit for grading'}
          </button>
        )}
        {item.starter && (
          <button type="button" className="btn-ghost" onClick={() => onCode(item.starter ?? '')} disabled={!!busy}>
            Reset to starter
          </button>
        )}
      </div>
      <div aria-live="polite" className="space-y-3">
        {grade && <SqlGradeView grade={grade} ordered={item.ordered} />}
        {run?.err && !grade && (
          <pre className="whitespace-pre-wrap rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">{run.err}</pre>
        )}
        {run?.res && (
          <ResultTable
            columns={run.res.columns}
            rows={run.res.rows}
            caption={`Your result on the practice data: ${run.res.rows.length}${run.res.truncated ? '+' : ''} rows in ${Math.round(run.res.ms)} ms`}
          />
        )}
      </div>
    </div>
  );
}
