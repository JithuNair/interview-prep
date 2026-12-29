import { useEffect, useState } from 'react';
import { getManifest, previewTable, type QueryResult } from '../engines/duckdb';
import type { SqlManifest } from '../engines/sqlText';
import ResultTable from './ResultTable';

export function useManifest(): SqlManifest | null {
  const [m, setM] = useState<SqlManifest | null>(null);
  useEffect(() => {
    getManifest().then(setM, () => setM(null));
  }, []);
  return m;
}

export default function SchemaPanel({ tables }: { tables: string[] }) {
  const manifest = useManifest();
  const [preview, setPreview] = useState<{ table: string; res?: QueryResult; err?: string } | null>(null);
  if (!manifest) return null;
  const show = async (t: string) => {
    setPreview({ table: t });
    try {
      setPreview({ table: t, res: await previewTable(t) });
    } catch (e) {
      setPreview({ table: t, err: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <section aria-label="Tables for this problem" className="space-y-2">
      <h3 className="text-sm font-semibold">Tables</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {tables.map((t) => (
          <div key={t} className="rounded-lg border border-slate-200 p-2 text-xs dark:border-ink-700">
            <div className="mb-1 flex items-center justify-between">
              <code className="font-semibold">{t}</code>
              <button type="button" className="text-emerald-700 underline dark:text-emerald-400" onClick={() => show(t)}>
                Preview rows
              </button>
            </div>
            <ul className="font-mono text-slate-600 dark:text-slate-300">
              {(manifest.tables[t] ?? []).map((c) => (
                <li key={c.name}>
                  {c.name} <span className="text-slate-400">{c.type.toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {preview && (
        <div className="space-y-1" aria-live="polite">
          {!preview.res && !preview.err && <p className="text-xs text-slate-500">Loading {preview.table}…</p>}
          {preview.err && <p className="text-xs text-rose-600">{preview.err}</p>}
          {preview.res && <ResultTable columns={preview.res.columns} rows={preview.res.rows} caption={`First rows of ${preview.table}`} />}
        </div>
      )}
    </section>
  );
}
