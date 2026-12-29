import { Link } from 'react-router-dom';
import { useBank, type CaseItem } from '../../lib/content';
import { useProgress } from '../../lib/progress';
import { GATE_INDEX } from '../../lib/tracks';
import { Difficulty } from '../../components/ItemHeader';

export default function CaseList() {
  const { bank } = useBank();
  const progress = useProgress();
  const cases = (bank?.items.filter((i) => i.type === 'case') as CaseItem[] | undefined) ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Case Room</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          Marketing analytics labs with simulated data. Each simulator plants the true effects, so your numbers are checked against the truth. Analyse in the
          built-in Python scratchpad, answer the numeric questions, then write the note and grade it against the rubric.
        </p>
      </div>
      {!bank && <p className="text-slate-500">Loading…</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {cases.map((c) => {
          const st = progress.cases[c.id];
          const done = st?.checked ? Object.values(st.checked).filter((x) => x === true).length : 0;
          return (
            <li key={c.id}>
              <Link to={`/cases/${c.id}`} className="card block h-full p-4 hover:border-emerald-500/60">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="chip">Gate {c.gate}: {GATE_INDEX[c.gate].gate.title}</span>
                  <Difficulty level={c.difficulty} />
                  <span className="chip">~{c.minutes} min</span>
                </div>
                <h2 className="font-semibold">{c.title}</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{c.tags.join(' · ')}</p>
                {st && <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">Started · {done}/{c.questions.length} answers correct{st.written ? ' · note drafted' : ''}</p>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
