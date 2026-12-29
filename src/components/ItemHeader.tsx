import { GATE_INDEX, ACCENT } from '../lib/tracks';
import { TYPE_LABEL, type Item } from '../lib/content';

export function Difficulty({ level }: { level: number }) {
  return (
    <span className="chip" title={`Difficulty ${level} of 5`}>
      <span aria-hidden="true">{'●'.repeat(level)}{'○'.repeat(5 - level)}</span>
      <span className="sr-only">Difficulty {level} of 5</span>
    </span>
  );
}

export default function ItemHeader({ item, showTags = true }: { item: Item; showTags?: boolean }) {
  const g = GATE_INDEX[item.gate];
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className={`chip ${ACCENT[g.track.accent].border} ${ACCENT[g.track.accent].text}`}>
        {g.track.short} · Gate {item.gate}
      </span>
      <span className="chip">{TYPE_LABEL[item.type]}</span>
      <Difficulty level={item.difficulty} />
      <span className="chip">~{item.minutes} min</span>
      {showTags && item.tags.slice(0, 4).map((t) => <span key={t} className="chip opacity-80">{t}</span>)}
    </div>
  );
}
