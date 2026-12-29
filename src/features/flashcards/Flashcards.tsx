import { useCallback, useEffect, useMemo, useState } from 'react';
import { useBank, type FlashcardItem } from '../../lib/content';
import { update, useProgress } from '../../lib/progress';
import { TRACKS } from '../../lib/tracks';
import Markdown from '../../components/Markdown';
import { GRADES, isDue, newCard, review } from './sm2';

type Mode = 'due' | 'new' | 'all';
const KIND_LABEL = { definition: 'Definition', formula: 'Formula', marketer: 'Explain it to a marketer' } as const;
const BATCH = 20;

export default function Flashcards() {
  const { bank } = useBank();
  const progress = useProgress();
  const [track, setTrack] = useState('');
  const [kind, setKind] = useState('');
  const [queue, setQueue] = useState<string[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);

  const cards = useMemo(
    () =>
      (bank?.items.filter((i) => i.type === 'flashcard') as FlashcardItem[] | undefined)?.filter(
        (c) => (!track || c.track === track) && (!kind || c.card_kind === kind),
      ) ?? [],
    [bank, track, kind],
  );
  const now = Date.now();
  const due = cards.filter((c) => isDue(progress.cards[c.id], now));
  const fresh = cards.filter((c) => !progress.cards[c.id]);
  const learned = cards.length - fresh.length;

  const start = (mode: Mode) => {
    let ids: string[];
    if (mode === 'due') ids = due.sort((a, b) => progress.cards[a.id].due - progress.cards[b.id].due).map((c) => c.id);
    else if (mode === 'new') ids = fresh.slice(0, BATCH).map((c) => c.id);
    else ids = [...cards].sort(() => Math.random() - 0.5).slice(0, BATCH).map((c) => c.id);
    setQueue(ids);
    setIdx(0);
    setFlipped(false);
    setReviewed(0);
  };

  const current = queue && bank ? (bank.byId.get(queue[idx]) as FlashcardItem | undefined) : undefined;

  const grade = useCallback(
    (quality: number) => {
      if (!current || !queue) return;
      update((p) => {
        p.cards[current.id] = review(p.cards[current.id] ?? newCard(), quality);
      });
      setReviewed((r) => r + 1);
      // Lapsed cards return at the end of this session.
      const next = quality < 3 ? [...queue, current.id] : queue;
      setQueue(next);
      setIdx((i) => i + 1);
      setFlipped(false);
    },
    [current, queue],
  );

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (!flipped) {
          e.preventDefault();
          setFlipped(true);
        }
      } else if (flipped) {
        const g = GRADES.find((x) => x.key === e.key);
        if (g) grade(g.quality);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, flipped, grade]);

  if (!bank) return <p className="text-slate-500">Loading…</p>;

  if (queue && current) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
          <span>
            Card {idx + 1} of {queue.length}
          </span>
          <button type="button" className="btn-ghost" onClick={() => setQueue(null)}>
            End session
          </button>
        </div>
        <section className="card min-h-64 space-y-4 p-6" aria-live="polite" aria-labelledby="fc-title">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="chip">{KIND_LABEL[current.card_kind]}</span>
            <span className="chip">{TRACKS.find((t) => t.id === current.track)?.short}</span>
          </div>
          <h1 id="fc-title" className="text-xl font-semibold">{current.title}</h1>
          <Markdown className="text-lg">{current.prompt}</Markdown>
          {flipped && (
            <div className="border-t border-slate-200 pt-4 dark:border-ink-700">
              <h2 className="sr-only">Answer</h2>
              <Markdown>{current.explanation}</Markdown>
            </div>
          )}
        </section>
        {!flipped ? (
          <button type="button" className="btn-primary w-full" onClick={() => setFlipped(true)} autoFocus>
            Show answer (Space)
          </button>
        ) : (
          <div role="group" aria-label="How well did you recall it?" className="grid grid-cols-4 gap-2">
            {GRADES.map((g) => (
              <button key={g.key} type="button" className="btn-secondary flex-col py-3" onClick={() => grade(g.quality)}>
                <span>{g.label}</span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {g.hint} · key {g.key}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Flashcards</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          Spaced repetition (SM-2) over definitions, formulas and &ldquo;explain it to a marketer&rdquo; prompts. Cards you know well come back less often.
        </p>
      </div>
      {queue && !current && (
        <p className="rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-3" role="status">
          Session finished: {reviewed} review{reviewed === 1 ? '' : 's'}.
        </p>
      )}
      <div className="flex flex-wrap gap-3 text-sm">
        <label>
          <span className="mb-1 block">Track</span>
          <select value={track} onChange={(e) => setTrack(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800">
            <option value="">All tracks</option>
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id}. {t.short}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block">Card type</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800">
            <option value="">All types</option>
            <option value="definition">Definitions</option>
            <option value="formula">Formulas</option>
            <option value="marketer">Explain it to a marketer</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <div className="text-3xl font-semibold tabular-nums">{due.length}</div>
          <div className="text-sm text-slate-500 dark:text-slate-400">due for review</div>
          <button type="button" className="btn-primary mt-3 w-full" disabled={!due.length} onClick={() => start('due')}>
            Review due cards
          </button>
        </div>
        <div className="card p-4">
          <div className="text-3xl font-semibold tabular-nums">{fresh.length}</div>
          <div className="text-sm text-slate-500 dark:text-slate-400">not yet studied</div>
          <button type="button" className="btn-secondary mt-3 w-full" disabled={!fresh.length} onClick={() => start('new')}>
            Learn {Math.min(BATCH, fresh.length)} new cards
          </button>
        </div>
        <div className="card p-4">
          <div className="text-3xl font-semibold tabular-nums">{learned}</div>
          <div className="text-sm text-slate-500 dark:text-slate-400">in rotation of {cards.length}</div>
          <button type="button" className="btn-secondary mt-3 w-full" disabled={!cards.length} onClick={() => start('all')}>
            Shuffle {Math.min(BATCH, cards.length)} cards
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">Keyboard: Space shows the answer, then 1–4 grades it.</p>
    </div>
  );
}
