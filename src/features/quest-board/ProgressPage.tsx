import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { exportProgress, importProgress, resetProgress, useProgress } from '../../lib/progress';
import { useBank, isQuest } from '../../lib/content';
import { TRACKS } from '../../lib/tracks';

export default function ProgressPage() {
  const progress = useProgress();
  const { bank } = useBank();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const download = () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `measure-lab-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Progress exported.');
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const r = importProgress(await f.text());
    setMsg(r.message);
    if (fileRef.current) fileRef.current.value = '';
  };

  const quests = bank?.items.filter(isQuest) ?? [];
  const cards = Object.values(progress.cards);
  const due = cards.filter((c) => c.due <= Date.now()).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
      <section className="card p-5" aria-labelledby="sum-h">
        <h2 id="sum-h" className="mb-3 text-lg font-semibold">Where you are</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {TRACKS.map((t) => {
            const tq = quests.filter((q) => q.track === t.id);
            const solved = tq.filter((q) => progress.attempts[q.id]?.solved).length;
            const gates = t.gates.filter((g) => progress.gates[g.id]).length;
            return (
              <div key={t.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-ink-700">
                <div className="font-medium">{t.id}. {t.title}</div>
                <div className="text-slate-600 dark:text-slate-300">{solved} of {tq.length} quests solved · {gates} of 4 gates passed</div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {progress.mocks.length} test sittings · {cards.length} flashcards studied{cards.length ? `, ${due} due for review` : ''} · {Object.keys(progress.cases).length} case labs started
        </p>
      </section>

      <section className="card space-y-3 p-5" aria-labelledby="data-h">
        <h2 id="data-h" className="text-lg font-semibold">Your data</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Progress lives only in this browser&apos;s local storage. Export it to back it up or move it to another device. API keys for the optional AI grader are never included in exports.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={download}>Export progress (JSON)</button>
          <label className="btn-secondary cursor-pointer">
            Import progress
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {!confirmReset ? (
            <button type="button" className="btn-ghost text-rose-600" onClick={() => setConfirmReset(true)}>Reset all progress</button>
          ) : (
            <span className="flex items-center gap-2 text-sm">
              Delete all progress on this device?
              <button type="button" className="btn-ghost text-rose-600" onClick={() => { resetProgress(); setConfirmReset(false); setMsg('Progress reset.'); }}>Yes, reset</button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
            </span>
          )}
        </div>
        <p aria-live="polite" className="text-sm text-emerald-700 dark:text-emerald-400">{msg}</p>
      </section>

      {progress.mocks.length > 0 && (
        <p className="text-sm"><Link to="/mock" className="underline">See past test reports</Link></p>
      )}
    </div>
  );
}
