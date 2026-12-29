import { Link, useParams } from 'react-router-dom';
import { useBank, type McqItem, type QuestItem } from '../../lib/content';
import { useProgress, type MockQuestionRecord } from '../../lib/progress';
import { SECTION_LABEL } from './engine';
import Markdown from '../../components/Markdown';
import ItemHeader from '../../components/ItemHeader';
import McqView from '../../components/items/McqView';
import { GATE_INDEX } from '../../lib/tracks';

function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
}

function Bar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums font-medium">{pct}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700" role="img" aria-label={`${label}: ${pct}%`}>
        <div className={`h-full ${pct >= 70 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function MockReport() {
  const { attemptId } = useParams();
  const progress = useProgress();
  const { bank } = useBank();
  const m = progress.mocks.find((x) => x.id === attemptId);
  if (!m) return <p>Report not found. <Link to="/mock" className="underline">Back to Mock Test</Link></p>;
  const totalSec = m.questions.reduce((a, q) => a + q.seconds, 0);
  const nextGate = m.gate ? `${m.gate[0]}${Number(m.gate[1]) + 1}` : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-1">
        <nav className="text-sm text-slate-500"><Link to="/mock" className="hover:underline">Mock Test</Link> / Report</nav>
        <h1 className="text-2xl font-semibold">{m.title}: score report</h1>
        <p className="text-slate-600 dark:text-slate-300">
          Submitted {new Date(m.submittedAt ?? m.startedAt).toLocaleString()} · {mmss(totalSec)} spent of {m.limitMinutes} minutes
        </p>
      </header>

      <section className="card space-y-4 p-5" aria-labelledby="score-h">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 id="score-h" className="text-4xl font-semibold tabular-nums">{Math.round(m.percent * 100)}%</h2>
          {m.kind === 'gate' && (
            <p className={m.passed ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'font-medium text-amber-600'}>
              {m.passed
                ? nextGate && GATE_INDEX[nextGate]
                  ? `Passed. Gate ${nextGate} is now open.`
                  : 'Passed. That was the last gate in this track.'
                : 'Not passed yet. 70% opens the next gate. Review below and try again whenever you like.'}
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {m.sections.map((s) => (
            <Bar key={s.section} label={`${SECTION_LABEL[s.section]} (${+s.score.toFixed(2)} / ${s.max} pts)`} value={s.max ? s.score / s.max : 0} />
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Points: multiple choice 1 each, SQL 3 each, Python 4 each, with partial credit per test case.</p>
      </section>

      <section aria-labelledby="time-h" className="space-y-2">
        <h2 id="time-h" className="text-lg font-semibold">Time per question</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-ink-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-left dark:bg-ink-800">
              <tr>
                <th scope="col" className="px-3 py-2">#</th>
                <th scope="col" className="px-3 py-2">Question</th>
                <th scope="col" className="px-3 py-2">Section</th>
                <th scope="col" className="px-3 py-2 text-right">Time</th>
                <th scope="col" className="px-3 py-2 text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {m.questions.map((q, i) => (
                <tr key={q.itemId} className="border-t border-slate-200 dark:border-ink-700">
                  <td className="px-3 py-1.5 tabular-nums">{i + 1}</td>
                  <td className="px-3 py-1.5"><a href={`#q-${q.itemId}`} className="hover:underline" onClick={(e) => { e.preventDefault(); document.getElementById(`q-${q.itemId}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{bank?.byId.get(q.itemId)?.title ?? q.itemId}</a></td>
                  <td className="px-3 py-1.5">{SECTION_LABEL[q.type]}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{mmss(q.seconds)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{Math.round(q.score * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="review-h" className="space-y-4">
        <h2 id="review-h" className="text-lg font-semibold">Explanations and reference solutions</h2>
        {bank
          ? m.questions.map((q, i) => {
              const item = bank.byId.get(q.itemId) as QuestItem | undefined;
              return item ? <Review key={q.itemId} n={i + 1} item={item} q={q} /> : null;
            })
          : <p className="text-slate-500">Loading…</p>}
      </section>
      <div className="flex gap-2">
        <Link to="/mock" className="btn-secondary">Back to Mock Test</Link>
        <Link to="/" className="btn-ghost">Quest Board</Link>
      </div>
    </div>
  );
}

function Review({ n, item, q }: { n: number; item: QuestItem; q: MockQuestionRecord }) {
  const detail = (q.detail ?? {}) as { error?: string; visible?: string; hidden?: string; tests?: { name: string; passed: boolean; hidden: boolean; message?: string }[]; stdout_compare?: { matched: number; total: number } };
  return (
    <details id={`q-${item.id}`} className="card group p-4" open={q.score < 0.999}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {n}. {item.title}
        </span>
        <span className={`tabular-nums text-sm ${q.score >= 0.999 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}`}>{Math.round(q.score * 100)}%</span>
      </summary>
      <div className="mt-3 space-y-3">
        <ItemHeader item={item} />
        <Markdown>{item.prompt}</Markdown>
        {item.type === 'mcq' && <McqView item={item as McqItem} picked={(q.answer as number[]) ?? []} onPick={() => {}} locked reveal />}
        {item.type !== 'mcq' && (
          <div className="space-y-2 text-sm">
            <h3 className="font-semibold">Your answer</h3>
            <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[12.5px] dark:bg-ink-950">{(q.answer as string) || '(no answer)'}</pre>
            {detail.error && <p className="text-rose-600 dark:text-rose-400">{detail.error}</p>}
            {detail.visible && <p>Practice data: {detail.visible}</p>}
            {detail.hidden && <p>Hidden data: {detail.hidden}</p>}
            {detail.stdout_compare && <p>{detail.stdout_compare.matched} of {detail.stdout_compare.total} expected output lines matched.</p>}
            {detail.tests && detail.tests.length > 0 && (
              <ul className="space-y-0.5">
                {detail.tests.map((t, i) => (
                  <li key={i}>
                    {t.passed ? '✓' : '✗'} {t.name}
                    {t.hidden ? ' (hidden)' : ''}
                    {!t.passed && t.message ? `: ${t.message}` : ''}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-semibold">Reference solution</h3>
            <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[12.5px] dark:bg-ink-950">{item.solution}</pre>
          </div>
        )}
        <h3 className="text-sm font-semibold">Explanation</h3>
        <Markdown>{item.explanation}</Markdown>
        <Link to={`/practice/${item.id}`} className="text-sm text-emerald-700 underline dark:text-emerald-400">Practise this question again</Link>
      </div>
    </details>
  );
}
