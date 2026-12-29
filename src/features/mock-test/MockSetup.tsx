import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBank, isQuest } from '../../lib/content';
import { useProgress } from '../../lib/progress';
import { TRACKS, type TrackId } from '../../lib/tracks';
import { DEFAULT_BLUEPRINT, describeBlueprint, drawMock, loadSitting, newSitting, saveSitting, type Blueprint, type DifficultyMix } from './engine';

export default function MockSetup() {
  const { bank } = useBank();
  const progress = useProgress();
  const navigate = useNavigate();
  const [bp, setBp] = useState<Blueprint>(DEFAULT_BLUEPRINT);
  const [custom, setCustom] = useState(false);
  const existing = loadSitting();

  const pool = bank?.items.filter(isQuest) ?? [];
  const avail = {
    mcq: pool.filter((i) => i.type === 'mcq' && bp.mcqTracks.includes(i.track)).length,
    sql: pool.filter((i) => i.type === 'sql').length,
    python: pool.filter((i) => i.type === 'python').length,
  };
  const valid = bp.mcq + bp.sql + bp.python > 0 && bp.minutes >= 5 && (bp.mcq === 0 || bp.mcqTracks.length > 0);

  const start = (blueprint: Blueprint) => {
    if (!bank) return;
    const items = drawMock(bank, blueprint, progress);
    const s = newSitting('mock', blueprint === DEFAULT_BLUEPRINT ? 'Standard mock test' : 'Custom mock test', items, blueprint.minutes);
    saveSitting(s);
    navigate('/mock/run');
  };

  const num = (k: 'mcq' | 'sql' | 'python', max: number) => (
    <label className="text-sm">
      <span className="mb-1 block">{k === 'mcq' ? 'Multiple choice' : k === 'sql' ? 'SQL problems' : 'Python problems'}</span>
      <input
        type="number"
        min={0}
        max={max}
        value={bp[k]}
        onChange={(e) => setBp({ ...bp, [k]: Math.max(0, Math.min(max, Number(e.target.value) || 0)) })}
        className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800"
      />
      <span className="ml-2 text-xs text-slate-500">of {max}</span>
    </label>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timed Mock Test</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          One sitting with a countdown, modelled on online assessments. You can move between sections. There are no hints or explanations until you submit.
        </p>
      </div>
      {existing && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          You have a test in progress ({existing.title}). <Link to={existing.kind === 'gate' ? `/gate/${existing.gate}/test` : '/mock/run'} className="font-medium underline">Resume it</Link> or start a new one below, which replaces it.
        </div>
      )}
      <section className="card space-y-3 p-5" aria-labelledby="std-h">
        <h2 id="std-h" className="text-lg font-semibold">Standard blueprint</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>10 multiple-choice questions on statistics, experiments and ML</li>
          <li>2 SQL problems, one of them long and multi-step</li>
          <li>1 Python modelling task</li>
          <li>120 minutes</li>
        </ul>
        <p className="text-xs text-slate-500 dark:text-slate-400">Questions are drawn at random across difficulty levels, avoiding ones you have seen recently.</p>
        <button type="button" className="btn-primary" disabled={!bank} onClick={() => start(DEFAULT_BLUEPRINT)}>
          Start the standard mock
        </button>
      </section>

      <section className="card space-y-4 p-5" aria-labelledby="custom-h">
        <div className="flex items-center justify-between">
          <h2 id="custom-h" className="text-lg font-semibold">Custom blueprint</h2>
          <button type="button" className="btn-ghost" aria-expanded={custom} onClick={() => setCustom((c) => !c)}>
            {custom ? 'Hide' : 'Build your own'}
          </button>
        </div>
        {custom && (
          <>
            <div className="flex flex-wrap gap-5">
              {num('mcq', avail.mcq)}
              {num('sql', avail.sql)}
              {num('python', avail.python)}
              <label className="text-sm">
                <span className="mb-1 block">Time limit (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={bp.minutes}
                  onChange={(e) => setBp({ ...bp, minutes: Math.max(5, Math.min(240, Number(e.target.value) || 5)) })}
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800"
                />
              </label>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm">Draw multiple-choice questions from</legend>
              <div className="flex flex-wrap gap-3">
                {TRACKS.filter((t) => t.id !== 'A' && t.id !== 'B').map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="accent-emerald-600"
                      checked={bp.mcqTracks.includes(t.id)}
                      onChange={(e) =>
                        setBp({ ...bp, mcqTracks: e.target.checked ? [...bp.mcqTracks, t.id] : bp.mcqTracks.filter((x: TrackId) => x !== t.id) })
                      }
                    />
                    {t.id}. {t.title}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-5 text-sm">
              <label>
                <span className="mb-1 block">Difficulty</span>
                <select
                  value={bp.difficulty}
                  onChange={(e) => setBp({ ...bp, difficulty: e.target.value as DifficultyMix })}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-ink-600 dark:bg-ink-800"
                >
                  <option value="mixed">Mixed</option>
                  <option value="easier">Easier</option>
                  <option value="harder">Harder</option>
                </select>
              </label>
              <label className="flex items-center gap-2 self-end">
                <input type="checkbox" className="accent-emerald-600" checked={bp.longSql} onChange={(e) => setBp({ ...bp, longSql: e.target.checked })} />
                Include a long, multi-step SQL problem
              </label>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{describeBlueprint(bp)}</p>
            <button type="button" className="btn-primary" disabled={!bank || !valid} onClick={() => start(bp)}>
              Start custom mock
            </button>
          </>
        )}
      </section>

      {progress.mocks.length > 0 && (
        <section aria-labelledby="past-h" className="space-y-2">
          <h2 id="past-h" className="text-lg font-semibold">Past attempts</h2>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-ink-700 dark:border-ink-700">
            {progress.mocks.slice(0, 12).map((m) => (
              <li key={m.id}>
                <Link to={`/mock/report/${m.id}`} className="flex justify-between px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-ink-800">
                  <span>
                    {m.title} · {new Date(m.startedAt).toLocaleDateString()}
                  </span>
                  <span className="tabular-nums">{Math.round(m.percent * 100)}%{m.kind === 'gate' ? (m.passed ? ' · passed' : ' · not passed') : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
