import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useBank, isQuest, type McqItem, type PythonItem, type SqlItem, type QuestItem } from '../../lib/content';
import { recordAttempt, saveDraft, setLastVisited, useProgress, update } from '../../lib/progress';
import { gradeMcqItem } from '../../graders/grade';
import ItemHeader from '../../components/ItemHeader';
import Markdown from '../../components/Markdown';
import McqView from '../../components/items/McqView';
import SqlView from '../../components/items/SqlView';
import PythonView from '../../components/items/PythonView';
import { GATE_INDEX } from '../../lib/tracks';
import { gateUnlocked } from '../quest-board/gates';

export default function PracticePage() {
  const { id = '' } = useParams();
  const { bank, error } = useBank();
  const item = bank?.byId.get(id);
  if (error) return <p className="text-rose-600">{error}</p>;
  if (!bank) return <p className="text-slate-500">Loading…</p>;
  if (!item || !isQuest(item)) return <p>That question was not found. <Link className="underline" to="/browse">Browse questions</Link>.</p>;
  return <Practice key={item.id} item={item} gateItems={bank.items.filter((i): i is QuestItem => isQuest(i) && i.gate === item.gate)} />;
}

function Practice({ item, gateItems }: { item: QuestItem; gateItems: QuestItem[] }) {
  const progress = useProgress();
  const navigate = useNavigate();
  const attempt = progress.attempts[item.id];
  const [hints, setHints] = useState(attempt?.hintsShown ?? 0);
  const [answered, setAnswered] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [code, setCode] = useState<string>(() =>
    item.type === 'mcq' ? '' : attempt?.draft ?? (item.type === 'sql' ? item.starter ?? '' : (item as PythonItem).starter),
  );
  const [showSolution, setShowSolution] = useState(false);
  const locked = !gateUnlocked(item.gate, progress);

  useEffect(() => {
    setLastVisited(`/practice/${item.id}`, item.title);
  }, [item.id, item.title]);

  useEffect(() => {
    if (item.type === 'mcq') return;
    const t = setTimeout(() => saveDraft(item.id, code), 600);
    return () => clearTimeout(t);
  }, [code, item.id, item.type]);

  const idx = gateItems.findIndex((i) => i.id === item.id);
  const prev = idx > 0 ? gateItems[idx - 1] : null;
  const next = idx >= 0 && idx < gateItems.length - 1 ? gateItems[idx + 1] : null;
  const gate = GATE_INDEX[item.gate];

  const revealHint = () => {
    const n = Math.min(hints + 1, item.hints?.length ?? 0);
    setHints(n);
    update((p) => {
      const a = p.attempts[item.id] ?? { best: 0, last: 0, tries: 0, solved: false, lastAt: 0 };
      a.hintsShown = n;
      p.attempts[item.id] = a;
    });
  };

  const checkMcq = () => {
    const g = gradeMcqItem(item as McqItem, picked);
    recordAttempt(item.id, g.score, { picked });
    setAnswered(true);
  };

  const mcqGrade = useMemo(() => (item.type === 'mcq' && answered ? gradeMcqItem(item, picked) : null), [answered, item, picked]);

  return (
    <article className="mx-auto max-w-4xl space-y-5" aria-labelledby="item-title">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:underline">Quest Board</Link> / {gate.track.title} / Gate {item.gate}: {gate.gate.title}
      </nav>
      <header className="space-y-2">
        <ItemHeader item={item} />
        <h1 id="item-title" className="text-2xl font-semibold tracking-tight">{item.title}</h1>
        {attempt?.solved && <p className="text-sm text-emerald-600 dark:text-emerald-400">Solved before. Best score {Math.round(attempt.best * 100)}%.</p>}
        {locked && (
          <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-2 text-sm">
            This gate is still locked, so this quest does not count toward the board yet. You can still practise it.
          </p>
        )}
      </header>

      <section className="card p-4" aria-label="Problem">
        <Markdown>{item.prompt}</Markdown>
      </section>

      <section aria-label="Your answer" className="space-y-3">
        {item.type === 'mcq' && (
          <>
            <McqView item={item} picked={picked} onPick={setPicked} locked={answered} reveal={answered} />
            {!answered ? (
              <button type="button" className="btn-primary" onClick={checkMcq} disabled={picked.length === 0}>
                Check answer
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3" aria-live="polite">
                <p className={`font-medium ${mcqGrade?.correct ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {mcqGrade?.correct ? 'Correct.' : mcqGrade && mcqGrade.score > 0 ? `Partly right (${Math.round(mcqGrade.score * 100)}%).` : 'Not correct.'}
                </p>
                <button type="button" className="btn-ghost" onClick={() => { setAnswered(false); setPicked([]); }}>
                  Try again
                </button>
              </div>
            )}
          </>
        )}
        {item.type === 'sql' && (
          <SqlView
            item={item as SqlItem}
            code={code}
            onCode={setCode}
            mode="practice"
            onGraded={(g) => {
              recordAttempt(item.id, g.score, { draft: code });
              setAnswered(true);
            }}
          />
        )}
        {item.type === 'python' && (
          <PythonView
            item={item as PythonItem}
            code={code}
            onCode={setCode}
            mode="practice"
            onGraded={(r) => {
              recordAttempt(item.id, r.score, { draft: code });
              setAnswered(true);
            }}
          />
        )}
      </section>

      {item.hints && item.hints.length > 0 && !answered && (
        <section aria-label="Hints" className="space-y-2">
          {item.hints.slice(0, hints).map((h, i) => (
            <div key={i} className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm">
              <span className="font-medium">Hint {i + 1}: </span>
              <Markdown className="inline [&>p]:inline">{h}</Markdown>
            </div>
          ))}
          {hints < item.hints.length && (
            <button type="button" className="btn-ghost" onClick={revealHint}>
              Show hint {hints + 1} of {item.hints.length}
            </button>
          )}
        </section>
      )}

      {answered && (
        <section className="card space-y-3 p-4" aria-labelledby="explain-h">
          <h2 id="explain-h" className="text-lg font-semibold">Explanation</h2>
          <Markdown>{item.explanation}</Markdown>
          {item.type !== 'mcq' && (
            <div>
              <button type="button" className="btn-secondary" onClick={() => setShowSolution((s) => !s)} aria-expanded={showSolution}>
                {showSolution ? 'Hide reference solution' : 'Show reference solution'}
              </button>
              {showSolution && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[13px] dark:bg-ink-950">{item.solution}</pre>
              )}
            </div>
          )}
        </section>
      )}

      <nav aria-label="Quest navigation" className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4 dark:border-ink-700">
        {prev ? <button type="button" className="btn-ghost" onClick={() => navigate(`/practice/${prev.id}`)}>← {prev.title}</button> : <span />}
        {next ? <button type="button" className="btn-secondary" onClick={() => navigate(`/practice/${next.id}`)}>{next.title} →</button> : <Link className="btn-secondary" to="/">Back to the board</Link>}
      </nav>
    </article>
  );
}
