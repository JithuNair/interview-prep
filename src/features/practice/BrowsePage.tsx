import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useBank, isQuest, TYPE_LABEL, type QuestItem } from '../../lib/content';
import { useProgress } from '../../lib/progress';
import { TRACKS } from '../../lib/tracks';
import { Difficulty } from '../../components/ItemHeader';

export default function BrowsePage() {
  const { bank, error } = useBank();
  const progress = useProgress();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const track = params.get('track') ?? '';
  const type = params.get('type') ?? '';
  const status = params.get('status') ?? '';

  const items = useMemo(() => {
    if (!bank) return [];
    const needle = q.trim().toLowerCase();
    return bank.items
      .filter(isQuest)
      .filter((i) => !track || i.track === track)
      .filter((i) => !type || i.type === type)
      .filter((i) => {
        const a = progress.attempts[i.id];
        if (status === 'solved') return a?.solved;
        if (status === 'todo') return !a?.solved;
        return true;
      })
      .filter((i) => !needle || i.title.toLowerCase().includes(needle) || i.tags.some((t) => t.includes(needle)))
      .sort((a, b) => a.gate.localeCompare(b.gate) || a.difficulty - b.difficulty || a.title.localeCompare(b.title));
  }, [bank, q, track, type, status, progress.attempts]);

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };

  if (error) return <p className="text-rose-600">{error}</p>;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Practice</h1>
        <p className="text-slate-600 dark:text-slate-300">Every question in the bank. Explanations show as soon as you answer.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3" role="search">
        <label className="text-sm">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or tag" className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 dark:border-ink-600 dark:bg-ink-800" />
        </label>
        <Select label="Track" value={track} onChange={(v) => set('track', v)} options={[['', 'All tracks'], ...TRACKS.map((t) => [t.id, `${t.id}. ${t.short}`] as [string, string])]} />
        <Select label="Type" value={type} onChange={(v) => set('type', v)} options={[['', 'All types'], ['mcq', 'Multiple choice'], ['sql', 'SQL'], ['python', 'Python']]} />
        <Select label="Status" value={status} onChange={(v) => set('status', v)} options={[['', 'Any'], ['todo', 'Not solved'], ['solved', 'Solved']]} />
        <span className="ml-auto text-sm text-slate-500" aria-live="polite">{bank ? `${items.length} questions` : 'Loading…'}</span>
      </div>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-ink-700 dark:border-ink-700">
        {items.map((i: QuestItem) => {
          const a = progress.attempts[i.id];
          return (
            <li key={i.id}>
              <Link to={`/practice/${i.id}`} className="flex flex-wrap items-center gap-3 bg-white px-4 py-2.5 hover:bg-slate-50 dark:bg-ink-850 dark:hover:bg-ink-800">
                <span className="w-10 font-mono text-xs text-slate-500">{i.gate}</span>
                <span className="min-w-0 flex-1 font-medium">{i.title}</span>
                <span className="chip">{TYPE_LABEL[i.type]}</span>
                <Difficulty level={i.difficulty} />
                <span className="w-20 text-right text-xs">
                  {a?.solved ? <span className="text-emerald-600 dark:text-emerald-400">✓ Solved</span> : a?.tries ? <span className="text-amber-600">Tried</span> : ''}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-slate-600 dark:text-slate-300">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800">
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}
