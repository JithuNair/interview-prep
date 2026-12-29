import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TRACKS, ACCENT, type TrackMeta, type GateMeta } from '../../lib/tracks';
import { useBank, isQuest, TYPE_LABEL, type Bank, type QuestItem } from '../../lib/content';
import { useProgress, type Progress } from '../../lib/progress';
import { gateQuests, gateStats, gateUnlocked, gatePassed } from './gates';
import { loadSitting, drawFrom, mulberry32 } from '../mock-test/engine';
import { Difficulty } from '../../components/ItemHeader';

export function pickWarmup(bank: Bank, p: Progress, seed = Date.now()): QuestItem | null {
  const passed = Object.keys(p.gates);
  const pool = bank.items.filter((i): i is QuestItem => isQuest(i) && passed.includes(i.gate) && i.minutes <= 6);
  if (!pool.length) return null;
  return drawFrom(pool, 1, 'mixed', p.recent.map((r) => r.id), mulberry32(seed))[0] ?? null;
}

export default function QuestBoard() {
  const { bank, error } = useBank();
  const progress = useProgress();
  const navigate = useNavigate();
  const sitting = loadSitting();
  const warmupReady = bank ? Object.keys(progress.gates).length > 0 : false;
  const totalSolved = Object.values(progress.attempts).filter((a) => a.solved).length;
  const hasHistory = totalSolved > 0 || Object.keys(progress.attempts).length > 0 || progress.mocks.length > 0;

  const warmup = () => {
    if (!bank) return;
    const it = pickWarmup(bank, progress);
    if (it) navigate(`/practice/${it.id}`);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Quest Board</h1>
          <p className="mt-1 max-w-2xl text-slate-600 dark:text-slate-300">
            Four tracks, four gates each. Pick any open quest in any track. Pass a gate&apos;s test to open the next gate.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={warmup}
            disabled={!warmupReady}
            title={warmupReady ? 'One short question from a gate you have passed' : 'Pass any gate test to unlock warm-up reps'}
          >
            Warm-up rep (5 min)
          </button>
          <Link to="/mock" className="btn-primary">Take a mock test</Link>
        </div>
      </section>
      {!warmupReady && (
        <p className="-mt-3 text-xs text-slate-500 dark:text-slate-400">Warm-up reps draw from gates you have passed. They open after your first gate test.</p>
      )}

      {(sitting || (hasHistory && progress.lastVisited)) && (
        <section className="card flex flex-wrap items-center gap-3 border-emerald-500/40 p-4" aria-labelledby="resume-h">
          <h2 id="resume-h" className="font-semibold">Pick up where you left off</h2>
          {sitting && (
            <Link className="btn-primary" to={sitting.kind === 'gate' ? `/gate/${sitting.gate}/test` : '/mock/run'}>
              Resume {sitting.title}
            </Link>
          )}
          {progress.lastVisited && (
            <Link className="btn-secondary" to={progress.lastVisited.path}>
              {progress.lastVisited.label}
            </Link>
          )}
          <span className="ml-auto text-sm text-slate-500 dark:text-slate-400">{totalSolved} quests solved so far</span>
        </section>
      )}

      {error && <p className="text-rose-600">{error}</p>}
      <div className="grid gap-5 xl:grid-cols-2">
        {TRACKS.map((t) => (
          <TrackCard key={t.id} track={t} bank={bank} progress={progress} />
        ))}
      </div>
    </div>
  );
}

function TrackCard({ track, bank, progress }: { track: TrackMeta; bank: Bank | null; progress: Progress }) {
  const a = ACCENT[track.accent];
  return (
    <section className="card overflow-hidden" aria-labelledby={`track-${track.id}`}>
      <header className={`border-b border-slate-200 p-4 dark:border-ink-700 ${a.bg}`}>
        <h2 id={`track-${track.id}`} className={`text-lg font-semibold ${a.text}`}>
          {track.id}. {track.title}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{track.blurb}</p>
      </header>
      <ol className="divide-y divide-slate-200 dark:divide-ink-700">
        {track.gates.map((g) => (
          <GateRow key={g.id} gate={g} track={track} bank={bank} progress={progress} />
        ))}
      </ol>
    </section>
  );
}

function GateRow({ gate, track, bank, progress }: { gate: GateMeta; track: TrackMeta; bank: Bank | null; progress: Progress }) {
  const open = gateUnlocked(gate.id, progress);
  const passed = gatePassed(gate.id, progress);
  const [expanded, setExpanded] = useState(open && !passed && gate.id.endsWith('1'));
  const stats = bank ? gateStats(bank.items, gate.id, progress) : { total: 0, solved: 0, tried: 0 };
  const quests = useMemo(() => (bank ? gateQuests(bank.items, gate.id) : []), [bank, gate.id]);
  const labs = useMemo(() => (bank ? bank.items.filter((i) => i.type === 'case' && i.gate === gate.id) : []), [bank, gate.id]);
  const pct = stats.total ? Math.round((stats.solved / stats.total) * 100) : 0;
  const status = passed ? 'Passed' : open ? 'Open' : 'Locked';
  const panelId = `gate-panel-${gate.id}`;

  return (
    <li className={!open ? 'opacity-80' : ''}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
            passed ? 'bg-emerald-500 text-white' : open ? `${ACCENT[track.accent].ring} text-white` : 'bg-slate-300 text-slate-600 dark:bg-ink-700 dark:text-slate-400'
          }`}
          aria-hidden="true"
        >
          {passed ? '✓' : open ? gate.id[1] : '🔒'}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">
            Gate {gate.id}: {gate.title} <span className="sr-only">({status})</span>
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{gate.blurb}</p>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700" aria-hidden="true">
              <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
            </div>
            <span>
              {stats.solved}/{stats.total} quests solved{labs.length ? ` · ${labs.length} labs` : ''}
            </span>
            <span className={`chip ${passed ? 'border-emerald-500/50 text-emerald-600 dark:text-emerald-400' : ''}`}>{status}</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded((e) => !e)}>
            {expanded ? 'Hide quests' : 'Show quests'}
          </button>
          {open ? (
            <Link to={`/gate/${gate.id}/test`} className={passed ? 'btn-secondary' : 'btn-primary'}>
              {passed ? 'Retake test' : 'Gate pass test'}
            </Link>
          ) : (
            <span className="btn-secondary pointer-events-none opacity-60" aria-disabled="true">
              Pass {gate.id[0]}{Number(gate.id[1]) - 1} to open
            </span>
          )}
        </div>
      </div>
      {expanded && (
        <div id={panelId} className="px-4 pb-4">
          {!open && <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">This gate is locked, but you can look at its quests.</p>}
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {quests.map((q) => {
              const at = progress.attempts[q.id];
              return (
                <li key={q.id}>
                  <Link
                    to={`/practice/${q.id}`}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:border-emerald-500/60 dark:border-ink-700"
                  >
                    <span className={`w-4 text-center ${at?.solved ? 'text-emerald-500' : 'text-slate-300 dark:text-ink-600'}`} aria-hidden="true">
                      {at?.solved ? '✓' : '•'}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{q.title}</span>
                    <span className="text-xs text-slate-500">{TYPE_LABEL[q.type]}</span>
                    <Difficulty level={q.difficulty} />
                    {at?.solved && <span className="sr-only">solved</span>}
                  </Link>
                </li>
              );
            })}
            {labs.map((l) => (
              <li key={l.id}>
                <Link to={`/cases/${l.id}`} className="flex items-center gap-2 rounded-lg border border-dashed border-emerald-500/50 px-3 py-2 text-sm hover:border-emerald-500">
                  <span aria-hidden="true">🧪</span>
                  <span className="min-w-0 flex-1 truncate">{l.title}</span>
                  <span className="text-xs text-slate-500">Case lab</span>
                </Link>
              </li>
            ))}
            {quests.length === 0 && labs.length === 0 && <li className="text-sm text-slate-500">No quests here yet.</li>}
          </ul>
        </div>
      )}
    </li>
  );
}
