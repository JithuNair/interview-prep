import { formatCell, type Cell } from '../graders/sql';

interface Props {
  columns: string[];
  rows: Cell[][];
  caption?: string;
  maxRows?: number;
  highlight?: 'missing' | 'extra';
}

export default function ResultTable({ columns, rows, caption, maxRows = 50, highlight }: Props) {
  const shown = rows.slice(0, maxRows);
  const tone =
    highlight === 'missing'
      ? 'bg-amber-500/10'
      : highlight === 'extra'
        ? 'bg-rose-500/10'
        : '';
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-ink-700">
      <table className="w-full border-collapse text-left font-mono text-[12.5px]">
        {caption && <caption className="px-2 py-1.5 text-left font-sans text-xs text-slate-500 dark:text-slate-400">{caption}</caption>}
        <thead className="bg-slate-100 dark:bg-ink-800">
          <tr>
            {columns.map((c, i) => (
              <th key={i} scope="col" className="whitespace-nowrap px-2 py-1.5 font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={tone}>
          {shown.map((r, i) => (
            <tr key={i} className="border-t border-slate-200 dark:border-ink-700">
              {r.map((v, j) => (
                <td key={j} className={`whitespace-nowrap px-2 py-1 ${v === null ? 'italic text-slate-400' : ''}`}>
                  {formatCell(v)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length || 1} className="px-2 py-2 font-sans text-slate-500">
                No rows.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {rows.length > maxRows && (
        <p className="border-t border-slate-200 px-2 py-1 text-xs text-slate-500 dark:border-ink-700">
          Showing {maxRows} of {rows.length} rows.
        </p>
      )}
    </div>
  );
}
