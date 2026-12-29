import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useBank } from '../../lib/content';
import { useProgress } from '../../lib/progress';
import { GATE_INDEX } from '../../lib/tracks';
import { drawGateTest, gateBlueprint, loadSitting, newSitting, saveSitting, SECTION_LABEL, type Section, type Sitting } from './engine';
import SittingView from './SittingView';
import { GATE_PASS_MARK, gateUnlocked } from '../quest-board/gates';

export default function GateTestPage() {
  const { gateId = '' } = useParams();
  const { bank } = useBank();
  const progress = useProgress();
  const meta = GATE_INDEX[gateId];
  const saved = loadSitting();
  const [sitting, setSitting] = useState<Sitting | null>(saved && saved.kind === 'gate' && saved.gate === gateId ? saved : null);

  if (!meta) return <p>Unknown gate.</p>;
  if (!bank) return <p className="text-slate-500">Loading…</p>;
  if (sitting) return <SittingView bank={bank} initial={sitting} />;

  const bp = gateBlueprint(gateId);
  const open = gateUnlocked(gateId, progress);
  const passed = progress.gates[gateId];
  const start = () => {
    const items = drawGateTest(bank, gateId, progress);
    const s = newSitting('gate', `Gate ${gateId} pass test`, items, bp.minutes, gateId);
    saveSitting(s);
    setSitting(s);
  };
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <nav className="text-sm text-slate-500"><Link to="/" className="hover:underline">Quest Board</Link> / Gate {gateId}</nav>
      <h1 className="text-2xl font-semibold">Gate {gateId} pass test: {meta.gate.title}</h1>
      <p className="text-slate-600 dark:text-slate-300">{meta.gate.blurb}</p>
      <ul className="list-disc pl-5 text-sm">
        {Object.entries(bp.counts).map(([k, n]) => (
          <li key={k}>{n} {SECTION_LABEL[k as Section]} question{n === 1 ? '' : 's'}</li>
        ))}
        <li>{bp.minutes} minutes, timed, no hints</li>
        <li>Pass mark {Math.round(GATE_PASS_MARK * 100)}%. Passing opens the next gate in {meta.track.title}.</li>
      </ul>
      {passed && <p className="text-emerald-600 dark:text-emerald-400">You passed this gate on {new Date(passed.at).toLocaleDateString()} with {Math.round(passed.score * 100)}%. You can retake it for practice.</p>}
      {!open && <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-2 text-sm">Pass the previous gate first to open this one.</p>}
      <button type="button" className="btn-primary" onClick={start} disabled={!open}>
        Start the pass test
      </button>
    </div>
  );
}
