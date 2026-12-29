import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Bank, McqItem, PythonItem, QuestItem, SqlItem } from '../../lib/content';
import { recordAttempt, update, type MockQuestionRecord } from '../../lib/progress';
import { gradeMcqItem, gradePython, gradeSql } from '../../graders/grade';
import { saveSitting, sectionOf, SECTION_LABEL, summarise, type Section, type Sitting } from './engine';
import Markdown from '../../components/Markdown';
import ItemHeader from '../../components/ItemHeader';
import McqView from '../../components/items/McqView';
import SqlView from '../../components/items/SqlView';
import PythonView from '../../components/items/PythonView';
import { GATE_PASS_MARK } from '../quest-board/gates';

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

function answered(item: QuestItem, a: Sitting['answers'][string] | undefined): boolean {
  if (!a) return false;
  if (item.type === 'mcq') return !!a.picked?.length;
  const starter = item.type === 'sql' ? item.starter ?? '' : item.starter;
  return !!a.code && a.code.trim() !== starter.trim();
}

export default function SittingView({ bank, initial }: { bank: Bank; initial: Sitting }) {
  const navigate = useNavigate();
  const [s, setS] = useState<Sitting>(initial);
  const [now, setNow] = useState(Date.now());
  const [grading, setGrading] = useState<{ done: number; total: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const submittedRef = useRef(false);
  const items = useMemo(() => s.itemIds.map((id) => bank.byId.get(id)).filter(Boolean) as QuestItem[], [bank, s.itemIds]);
  const item = items[s.current];
  const deadline = s.startedAt + s.limitMinutes * 60_000;
  const remaining = (deadline - now) / 1000;

  const patch = useCallback((fn: (d: Sitting) => void) => {
    setS((prev) => {
      const next = structuredClone(prev);
      fn(next);
      saveSitting(next);
      return next;
    });
  }, []);

  // One tick per second: countdown and time-on-question.
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === 'visible' && !submittedRef.current) {
        setS((prev) => {
          const id = prev.itemIds[prev.current];
          const next = { ...prev, seconds: { ...prev.seconds, [id]: (prev.seconds[id] ?? 0) + 1 } };
          saveSitting(next);
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirming(false);
    const sitting = s;
    const records: MockQuestionRecord[] = [];
    setGrading({ done: 0, total: items.length });
    for (const [i, it] of items.entries()) {
      const a = sitting.answers[it.id] ?? {};
      const seconds = sitting.seconds[it.id] ?? 0;
      let score = 0;
      let detail: unknown;
      if (it.type === 'mcq') {
        score = gradeMcqItem(it as McqItem, a.picked ?? []).score;
      } else if (it.type === 'sql') {
        if (answered(it, a)) {
          const g = await gradeSql(it as SqlItem, a.code ?? '');
          score = g.score;
          detail = { pass: g.pass, error: g.error, visible: g.visible?.summary, hidden: g.hidden?.summary };
        } else detail = { error: 'Not answered' };
      } else {
        if (answered(it, a)) {
          const r = await gradePython(it as PythonItem, a.code ?? '');
          score = r.score;
          detail = { error: r.error, tests: r.tests, stdout_compare: r.stdout_compare };
        } else detail = { error: 'Not answered' };
      }
      records.push({ itemId: it.id, type: sectionOf(it), score, seconds, answer: it.type === 'mcq' ? a.picked ?? [] : a.code ?? '', detail });
      if (answered(it, a)) recordAttempt(it.id, score, it.type === 'mcq' ? { picked: a.picked } : {});
      setGrading({ done: i + 1, total: items.length });
    }
    const attempt = summarise(sitting, records, sitting.kind === 'gate' ? GATE_PASS_MARK : undefined);
    update((p) => {
      p.mocks = [attempt, ...p.mocks].slice(0, 50);
      if (sitting.kind === 'gate' && sitting.gate && attempt.passed && !p.gates[sitting.gate]) {
        p.gates[sitting.gate] = { at: Date.now(), score: attempt.percent };
      }
    });
    saveSitting(null);
    navigate(`/mock/report/${attempt.id}`, { replace: true });
  }, [items, navigate, s]);

  // Auto-submit when time runs out.
  useEffect(() => {
    if (remaining <= 0 && !submittedRef.current) void submit();
  }, [remaining, submit]);

  if (!item) return <p>This test has no questions.</p>;

  if (grading) {
    const pct = Math.round((grading.done / grading.total) * 100);
    return (
      <div className="mx-auto max-w-lg space-y-3 py-16 text-center" role="status" aria-live="polite">
        <h1 className="text-xl font-semibold">Grading your answers…</h1>
        <p className="text-slate-600 dark:text-slate-300">
          {grading.done} of {grading.total} questions graded. SQL and Python answers run against hidden data and tests.
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700" role="progressbar" aria-label="Grading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }

  const a = s.answers[item.id] ?? {};
  const sections = (['mcq', 'sql', 'python'] as Section[]).filter((sec) => items.some((i) => sectionOf(i) === sec));
  const answeredCount = items.filter((i) => answered(i, s.answers[i.id])).length;
  const low = remaining < 300;
  const minutesLeft = Math.ceil(remaining / 60);

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Test navigation">
        <div className={`card p-3 ${low ? 'border-rose-500' : ''}`}>
          <div className="text-xs text-slate-500 dark:text-slate-400">{s.title}</div>
          <div role="timer" aria-label="Time remaining" className={`font-mono text-3xl tabular-nums ${low ? 'text-rose-600 dark:text-rose-400' : ''}`}>
            {fmt(remaining)}
          </div>
          {/* Announce once a minute rather than every second. */}
          <span className="sr-only" aria-live="polite">{`${minutesLeft} minute${minutesLeft === 1 ? '' : 's'} remaining`}</span>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {answeredCount} of {items.length} answered
          </div>
        </div>
        {sections.map((sec) => (
          <nav key={sec} aria-label={`${SECTION_LABEL[sec]} questions`}>
            <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{SECTION_LABEL[sec]}</h2>
            <ol className="grid grid-cols-5 gap-1.5">
              {items.map((it, idx) =>
                sectionOf(it) !== sec ? null : (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={() => patch((d) => void (d.current = idx))}
                      aria-current={idx === s.current ? 'step' : undefined}
                      aria-label={`Question ${idx + 1}${answered(it, s.answers[it.id]) ? ', answered' : ', not answered'}${s.flagged.includes(it.id) ? ', flagged' : ''}`}
                      className={`relative h-9 w-full rounded-md border text-sm tabular-nums ${
                        idx === s.current
                          ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                          : 'border-slate-300 dark:border-ink-600'
                      } ${answered(it, s.answers[it.id]) ? 'bg-emerald-500/15' : 'bg-white dark:bg-ink-850'}`}
                    >
                      {idx + 1}
                      {s.flagged.includes(it.id) && <span aria-hidden="true" className="absolute -right-1 -top-1 text-[10px] text-amber-500">⚑</span>}
                    </button>
                  </li>
                ),
              )}
            </ol>
          </nav>
        ))}
        <button type="button" className="btn-primary w-full" onClick={() => setConfirming(true)}>
          Submit test
        </button>
      </aside>

      <section className="min-w-0 space-y-4" aria-labelledby="q-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ItemHeader item={item} showTags={false} />
          <button
            type="button"
            className="btn-ghost text-xs"
            aria-pressed={s.flagged.includes(item.id)}
            onClick={() =>
              patch((d) => {
                d.flagged = d.flagged.includes(item.id) ? d.flagged.filter((x) => x !== item.id) : [...d.flagged, item.id];
              })
            }
          >
            {s.flagged.includes(item.id) ? '⚑ Flagged' : '⚐ Flag for review'}
          </button>
        </div>
        <h1 id="q-title" className="text-xl font-semibold">
          Question {s.current + 1}. {item.title}
        </h1>
        <div className="card p-4">
          <Markdown>{item.prompt}</Markdown>
        </div>
        {item.type === 'mcq' && (
          <McqView key={item.id} item={item} picked={a.picked ?? []} onPick={(p) => patch((d) => void (d.answers[item.id] = { ...d.answers[item.id], picked: p }))} />
        )}
        {item.type === 'sql' && (
          <SqlView
            key={item.id}
            item={item}
            mode="mock"
            code={a.code ?? item.starter ?? ''}
            onCode={(c) => patch((d) => void (d.answers[item.id] = { ...d.answers[item.id], code: c }))}
          />
        )}
        {item.type === 'python' && (
          <PythonView
            key={item.id}
            item={item}
            mode="mock"
            code={a.code ?? item.starter}
            onCode={(c) => patch((d) => void (d.answers[item.id] = { ...d.answers[item.id], code: c }))}
          />
        )}
        <div className="flex justify-between border-t border-slate-200 pt-3 dark:border-ink-700">
          <button type="button" className="btn-ghost" disabled={s.current === 0} onClick={() => patch((d) => void (d.current -= 1))}>
            ← Previous
          </button>
          <button type="button" className="btn-secondary" disabled={s.current === items.length - 1} onClick={() => patch((d) => void (d.current += 1))}>
            Next →
          </button>
        </div>
      </section>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-h"
          onKeyDown={(e) => e.key === 'Escape' && setConfirming(false)}
        >
          <div className="card max-w-md space-y-3 p-5">
            <h2 id="confirm-h" className="text-lg font-semibold">Submit the test?</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You have answered {answeredCount} of {items.length} questions{s.flagged.length ? ` and flagged ${s.flagged.length}` : ''}. You cannot change answers after submitting.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" autoFocus onClick={() => setConfirming(false)}>
                Keep working
              </button>
              <button type="button" className="btn-primary" onClick={() => void submit()}>
                Submit and see results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
