import { useState } from 'react';
import type { PythonItem } from '../../lib/content';
import CodeEditor from '../CodeEditor';
import EngineStatusBar from '../EngineStatus';
import { runPythonItem, gradePython } from '../../graders/grade';
import type { PyRunResult } from '../../engines/pyodide';
import PyResultView from './PyResultView';

interface Props {
  item: PythonItem;
  code: string;
  onCode: (c: string) => void;
  mode: 'practice' | 'mock';
  onGraded?: (r: PyRunResult) => void;
}

export default function PythonView({ item, code, onCode, mode, onGraded }: Props) {
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [result, setResult] = useState<{ r: PyRunResult; graded: boolean } | null>(null);

  const doRun = async () => {
    if (busy) return;
    setBusy('run');
    try {
      const r = await runPythonItem(item, code, false);
      setResult({ r, graded: false });
    } catch (e) {
      setResult({ r: { stdout: '', error: e instanceof Error ? e.message : String(e), tests: [], score: 0, kind: item.kind }, graded: false });
    } finally {
      setBusy(null);
    }
  };
  const doSubmit = async () => {
    if (busy || mode !== 'practice') return;
    setBusy('submit');
    try {
      const r = await gradePython(item, code);
      setResult({ r, graded: true });
      onGraded?.(r);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      {item.files && item.files.length > 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Files available to your code: {item.files.map((f) => <code key={f} className="mr-1">{f}</code>)}
        </p>
      )}
      <EngineStatusBar engine="python" />
      <CodeEditor value={code} onChange={onCode} language="python" label={`Python editor for ${item.title}`} onRun={doRun} onSubmit={mode === 'practice' ? doSubmit : undefined} minHeight={260} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={doRun} disabled={!!busy}>
          {busy === 'run' ? 'Running…' : item.kind === 'stdout' ? 'Run' : 'Run sample tests'}
        </button>
        {mode === 'practice' && (
          <button type="button" className="btn-primary" onClick={doSubmit} disabled={!!busy}>
            {busy === 'submit' ? 'Grading…' : 'Submit for grading'}
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={() => onCode(item.starter)} disabled={!!busy}>
          Reset to starter
        </button>
      </div>
      <div aria-live="polite">{result && <PyResultView result={result.r} graded={result.graded} />}</div>
    </div>
  );
}
