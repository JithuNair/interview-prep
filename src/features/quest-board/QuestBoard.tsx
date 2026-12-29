import { TRACKS, ACCENT } from '../../lib/tracks';

export default function QuestBoard() {
  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Quest Board</h1>
        <p className="mt-1 max-w-2xl text-slate-600 dark:text-slate-300">
          Four tracks, four gates each. Pick any open quest. Pass a gate test to open the next gate.
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        {TRACKS.map((t) => (
          <section key={t.id} className="card p-4" aria-labelledby={`track-${t.id}`}>
            <h2 id={`track-${t.id}`} className={`text-lg font-semibold ${ACCENT[t.accent].text}`}>
              {t.id}. {t.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.blurb}</p>
            <ol className="mt-3 space-y-2">
              {t.gates.map((g) => (
                <li key={g.id} className="rounded-lg border border-slate-200 p-3 dark:border-ink-700">
                  <div className="font-medium">
                    Gate {g.id}: {g.title}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400">{g.blurb}</div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
