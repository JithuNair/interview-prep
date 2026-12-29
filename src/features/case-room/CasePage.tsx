import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useBank, dataUrl, type CaseItem } from '../../lib/content';
import { update, useProgress, setLastVisited, type CaseState } from '../../lib/progress';
import Markdown from '../../components/Markdown';
import ItemHeader from '../../components/ItemHeader';
import CodeEditor from '../../components/CodeEditor';
import EngineStatusBar from '../../components/EngineStatus';
import PyResultView from '../../components/items/PyResultView';
import { runPython, type PyRunResult } from '../../engines/pyodide';
import { buildPrompt, DEFAULT_AI, forgetAi, loadAi, requestFeedback, saveAi, validateEndpoint, type AiSettings } from './aiGrader';

export function checkAnswer(value: string, answer: number, tolerance: number, relative?: boolean): boolean | null {
  const v = Number(value.replace(/[,\s$%]/g, ''));
  if (value.trim() === '' || Number.isNaN(v)) return null;
  const tol = relative ? tolerance * Math.abs(answer) : tolerance;
  return Math.abs(v - answer) <= tol + 1e-12;
}

function formatAnswer(x: number) {
  return Math.abs(x) >= 100 ? x.toLocaleString(undefined, { maximumFractionDigits: 1 }) : String(Number(x.toPrecision(4)));
}

export default function CasePage() {
  const { id = '' } = useParams();
  const { bank } = useBank();
  const item = bank?.byId.get(id) as CaseItem | undefined;
  if (!bank) return <p className="text-slate-500">Loading…</p>;
  if (!item || item.type !== 'case') return <p>Case not found. <Link to="/cases" className="underline">All cases</Link></p>;
  return <Case key={item.id} item={item} />;
}

function Case({ item }: { item: CaseItem }) {
  const progress = useProgress();
  const saved: CaseState = progress.cases[item.id] ?? { answers: {}, updatedAt: 0 };
  const [code, setCode] = useState(saved.code ?? item.starter ?? '');
  const [answers, setAnswers] = useState<Record<string, string>>(saved.answers);
  const [checked, setChecked] = useState<Record<string, boolean | null> | null>(saved.checked ?? null);
  const [revealed, setRevealed] = useState(false);
  const [written, setWritten] = useState(saved.written ?? '');
  const [rubric, setRubric] = useState<Record<number, number>>(saved.rubric ?? {});
  const [run, setRun] = useState<PyRunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);

  useEffect(() => setLastVisited(`/cases/${item.id}`, item.title), [item.id, item.title]);

  // Persist work in progress.
  useEffect(() => {
    const t = setTimeout(
      () =>
        update((p) => {
          p.cases[item.id] = { ...(p.cases[item.id] ?? { answers: {} }), answers, checked: checked ?? undefined, written, rubric, code, updatedAt: Date.now() };
        }),
      500,
    );
    return () => clearTimeout(t);
  }, [answers, checked, written, rubric, code, item.id]);

  const runCode = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setRun(
        await runPython(
          { code, kind: 'stdout', grade: false },
          { packages: item.packages ?? [], files: item.files.map((f) => ({ path: f, url: dataUrl(f) })) },
        ),
      );
    } catch (e) {
      setRun({ stdout: '', error: e instanceof Error ? e.message : String(e), tests: [], score: 0, kind: 'stdout' });
    } finally {
      setBusy(false);
    }
  };

  const check = () => {
    const res: Record<string, boolean | null> = {};
    for (const q of item.questions) res[q.id] = checkAnswer(answers[q.id] ?? '', q.answer, q.tolerance, q.relative);
    setChecked(res);
  };
  const correct = checked ? Object.values(checked).filter((x) => x === true).length : 0;
  const rubricMax = item.rubric.reduce((a, r) => a + r.points, 0);
  const rubricScore = item.rubric.reduce((a, _r, i) => a + (rubric[i] ?? 0), 0);

  return (
    <article className="mx-auto max-w-4xl space-y-6" aria-labelledby="case-title">
      <nav className="text-sm text-slate-500"><Link to="/cases" className="hover:underline">Case Room</Link> / {item.title}</nav>
      <header className="space-y-2">
        <ItemHeader item={item} />
        <h1 id="case-title" className="text-2xl font-semibold tracking-tight">{item.title}</h1>
      </header>

      <section className="card p-5" aria-label="Brief">
        <Markdown>{item.prompt}</Markdown>
      </section>

      <section aria-labelledby="data-h" className="space-y-2">
        <h2 id="data-h" className="text-lg font-semibold">Data</h2>
        <ul className="space-y-2">
          {item.files.map((f) => (
            <FilePreview key={f} path={f} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="pad-h" className="space-y-3">
        <h2 id="pad-h" className="text-lg font-semibold">Python scratchpad</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          The data files are available at the paths above. Use <code>print</code> to show results. Each run has a 10-second limit.
        </p>
        <EngineStatusBar engine="python" />
        <CodeEditor value={code} onChange={setCode} language="python" label={`Python scratchpad for ${item.title}`} onRun={runCode} minHeight={280} />
        <div className="flex gap-2">
          <button type="button" className="btn-primary" onClick={runCode} disabled={busy}>{busy ? 'Running…' : 'Run'}</button>
          <button type="button" className="btn-ghost" onClick={() => setCode(item.starter ?? '')} disabled={busy}>Reset to starter</button>
        </div>
        <div aria-live="polite">{run && <PyResultView result={run} graded={false} />}</div>
      </section>

      <section aria-labelledby="q-h" className="card space-y-4 p-5">
        <h2 id="q-h" className="text-lg font-semibold">Numeric questions</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Answers are checked against values planted by this lab&apos;s simulator, within the stated tolerance.</p>
        <ol className="space-y-4">
          {item.questions.map((q, i) => {
            const st = checked?.[q.id];
            return (
              <li key={q.id} className="space-y-1.5">
                <label htmlFor={`q-${q.id}`} className="block">
                  <span className="font-medium">{i + 1}.</span> <Markdown className="inline [&>p]:inline">{q.prompt}</Markdown>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id={`q-${q.id}`}
                    inputMode="decimal"
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                    className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono dark:border-ink-600 dark:bg-ink-800"
                    aria-describedby={`q-${q.id}-status`}
                  />
                  {q.unit && <span className="text-sm text-slate-500">{q.unit}</span>}
                  <span id={`q-${q.id}-status`} className="text-sm" aria-live="polite">
                    {st === true && <span className="text-emerald-600 dark:text-emerald-400">✓ Within tolerance</span>}
                    {st === false && <span className="text-rose-600 dark:text-rose-400">✗ Not within tolerance</span>}
                    {st === null && checked && <span className="text-slate-500">Enter a number</span>}
                  </span>
                  {revealed && (
                    <span className="text-sm text-slate-600 dark:text-slate-300">
                      Answer: <strong>{formatAnswer(q.answer)}</strong> (± {q.relative ? `${q.tolerance * 100}%` : formatAnswer(q.tolerance)})
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" onClick={check}>Check answers</button>
          {checked && <span className="text-sm" role="status">{correct} of {item.questions.length} correct.</span>}
          {checked && !revealed && (
            <button type="button" className="btn-ghost" onClick={() => setRevealed(true)}>Reveal answers</button>
          )}
        </div>
      </section>

      <section aria-labelledby="w-h" className="card space-y-4 p-5">
        <h2 id="w-h" className="text-lg font-semibold">Written answer</h2>
        <Markdown>{item.written_task}</Markdown>
        <label htmlFor="written" className="sr-only">Your written answer</label>
        <textarea
          id="written"
          value={written}
          onChange={(e) => setWritten(e.target.value)}
          rows={10}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm dark:border-ink-600 dark:bg-ink-800"
          placeholder="Write your note here. It is saved on this device."
        />
        <p className="text-xs text-slate-500">{written.trim() ? written.trim().split(/\s+/).length : 0} words</p>

        <fieldset className="space-y-3">
          <legend className="font-semibold">Grade yourself against the rubric</legend>
          {item.rubric.map((r, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3 dark:border-ink-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{r.criterion}</span>
                <label className="flex items-center gap-2 text-sm">
                  Score
                  <select
                    value={rubric[i] ?? 0}
                    onChange={(e) => setRubric({ ...rubric, [i]: Number(e.target.value) })}
                    className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-ink-600 dark:bg-ink-800"
                  >
                    {Array.from({ length: r.points + 1 }, (_, k) => (
                      <option key={k} value={k}>{k} / {r.points}</option>
                    ))}
                  </select>
                </label>
              </div>
              {r.guidance && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.guidance}</p>}
            </div>
          ))}
          <p className="text-sm font-medium" role="status">Self-assessed: {rubricScore} / {rubricMax}</p>
        </fieldset>

        <AiPanel item={item} written={written} onFeedback={(f) => update((p) => void (p.cases[item.id] = { ...(p.cases[item.id] ?? { answers: {}, updatedAt: 0 }), aiFeedback: f }))} savedFeedback={saved.aiFeedback} />
      </section>

      <section aria-labelledby="walk-h" className="space-y-3">
        <h2 id="walk-h" className="text-lg font-semibold">Walkthrough</h2>
        {!showWalkthrough ? (
          <button type="button" className="btn-secondary" onClick={() => setShowWalkthrough(true)} aria-expanded={false}>
            Show the walkthrough and reference analysis
          </button>
        ) : (
          <div className="card space-y-3 p-5">
            <Markdown>{item.explanation}</Markdown>
            <h3 className="font-semibold">Reference analysis</h3>
            <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[12.5px] dark:bg-ink-950">{item.reference_solution}</pre>
          </div>
        )}
      </section>
    </article>
  );
}

function parseCsvPreview(text: string, maxRows = 6) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const rows = lines.slice(0, maxRows + 1).map((l) => l.split(','));
  return { header: rows[0] ?? [], rows: rows.slice(1), total: Math.max(0, lines.length - 1) };
}

function FilePreview({ path }: { path: string }) {
  const [preview, setPreview] = useState<ReturnType<typeof parseCsvPreview> | null>(null);
  const url = dataUrl(path);
  const load = async () => {
    const res = await fetch(url);
    setPreview(parseCsvPreview(await res.text()));
  };
  return (
    <li className="rounded-lg border border-slate-200 p-3 text-sm dark:border-ink-700">
      <div className="flex flex-wrap items-center gap-3">
        <code className="font-semibold">{path}</code>
        <button type="button" className="text-emerald-700 underline dark:text-emerald-400" onClick={load}>Preview</button>
        <a href={url} download className="text-emerald-700 underline dark:text-emerald-400">Download CSV</a>
        {preview && <span className="text-xs text-slate-500">{preview.total.toLocaleString()} rows</span>}
      </div>
      {preview && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full font-mono text-xs">
            <thead>
              <tr>{preview.header.map((h, i) => <th key={i} scope="col" className="px-2 py-1 text-left">{h}</th>)}</tr>
            </thead>
            <tbody>
              {preview.rows.map((r, i) => (
                <tr key={i} className="border-t border-slate-200 dark:border-ink-700">{r.map((c, j) => <td key={j} className="px-2 py-1">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}

function AiPanel({ item, written, onFeedback, savedFeedback }: { item: CaseItem; written: string; onFeedback: (f: string) => void; savedFeedback?: string }) {
  const [s, setS] = useState<AiSettings>(() => loadAi());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(savedFeedback ?? null);
  const endpointError = useMemo(() => (s.endpoint ? validateEndpoint(s.endpoint) : null), [s.endpoint]);
  const ready = s.enabled && !!s.apiKey && !!s.endpoint && !endpointError && !!s.model && written.trim().length > 20;

  const set = (patch: Partial<AiSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    if (next.enabled) saveAi(next);
  };

  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const f = await requestFeedback(s, buildPrompt({ title: item.title, situation: item.prompt, task: item.written_task, rubric: item.rubric, answer: written }));
      setFeedback(f);
      onFeedback(f);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-3 dark:border-ink-600">
      <button type="button" className="btn-ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide' : 'Optional:'} AI feedback on your write-up
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
            <strong>Off by default.</strong> If you turn this on, your API key is stored in this browser&apos;s local storage (not in progress exports) and
            is sent only to the endpoint you enter below, together with the case text and your answer. Anyone with access to this browser profile could read
            it. Use a key with a spending limit, and remove it when you are done. Requests may cost money on your account.
          </p>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-emerald-600" checked={s.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
            Enable AI feedback
          </label>
          {s.enabled && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block">Request format</span>
                <select value={s.format} onChange={(e) => set({ format: e.target.value as AiSettings['format'] })} className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800">
                  <option value="chat">Chat completions (Bearer token)</option>
                  <option value="messages">Messages (x-api-key header)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block">Model name</span>
                <input value={s.model} onChange={(e) => set({ model: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono dark:border-ink-600 dark:bg-ink-800" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block">Endpoint URL (https)</span>
                <input value={s.endpoint} onChange={(e) => set({ endpoint: e.target.value })} placeholder="https://…" className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono dark:border-ink-600 dark:bg-ink-800" aria-invalid={!!endpointError} />
                {endpointError && <span className="text-rose-600">{endpointError}</span>}
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block">API key</span>
                <input type="password" autoComplete="off" value={s.apiKey} onChange={(e) => set({ apiKey: e.target.value })} className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono dark:border-ink-600 dark:bg-ink-800" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="block">Extra headers (optional JSON, for providers that need version or browser-access headers)</span>
                <input value={s.extraHeaders} onChange={(e) => set({ extraHeaders: e.target.value })} placeholder='{"header-name": "value"}' className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono dark:border-ink-600 dark:bg-ink-800" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="button" className="btn-primary" disabled={!ready || busy} onClick={go}>
                  {busy ? 'Waiting for feedback…' : 'Get AI feedback'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => { forgetAi(); setS(DEFAULT_AI); }}>
                  Forget key and settings
                </button>
              </div>
              {!written.trim() && <p className="text-slate-500 sm:col-span-2">Write your answer first.</p>}
            </div>
          )}
          {err && <p className="text-rose-600 dark:text-rose-400" role="alert">{err}</p>}
          {feedback && (
            <div className="rounded-lg bg-slate-100 p-3 dark:bg-ink-950" aria-live="polite">
              <h3 className="mb-1 font-semibold">AI feedback</h3>
              <Markdown>{feedback}</Markdown>
              <p className="mt-2 text-xs text-slate-500">AI feedback can be wrong. Treat it as a second opinion next to the rubric.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
