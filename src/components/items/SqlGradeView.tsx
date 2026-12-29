import type { SqlGrade } from '../../graders/grade';
import { formatCell } from '../../graders/sql';
import ResultTable from '../ResultTable';

export default function SqlGradeView({ grade, ordered, compact }: { grade: SqlGrade; ordered: boolean; compact?: boolean }) {
  if (grade.error) {
    return (
      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm">
        <p className="font-medium text-rose-700 dark:text-rose-300">Your query did not run.</p>
        <pre className="mt-1 whitespace-pre-wrap text-rose-700 dark:text-rose-300">{grade.error}</pre>
      </div>
    );
  }
  const v = grade.visible!;
  const pct = Math.round(grade.score * 100);
  return (
    <div className={`space-y-2 rounded-lg border p-3 text-sm ${grade.pass ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-amber-500/50 bg-amber-500/10'}`}>
      <p className="font-medium">
        {grade.pass ? 'Correct on both the practice and the hidden data.' : `Not quite: ${pct}% credit.`}
      </p>
      <ul className="list-disc pl-5">
        <li>Practice data: {v.pass ? 'matches.' : v.summary}</li>
        <li>Hidden data: {grade.hidden?.summary}</li>
        <li className="text-slate-600 dark:text-slate-300">{ordered ? 'Row order is graded for this problem.' : 'Row order is not graded for this problem.'}</li>
      </ul>
      {!compact && !v.pass && (
        <div className="space-y-2">
          {v.columnIssue && (
            <p>
              Expected columns: <code>{v.columnIssue.expected.join(', ')}</code>. Yours: <code>{v.columnIssue.got.join(', ') || '(none)'}</code>.
            </p>
          )}
          {v.missingRows.length > 0 && !v.columnIssue && (
            <ResultTable
              columns={grade.userVisible?.columns ?? []}
              rows={v.missingRows}
              caption="Expected rows your result is missing (up to 10)"
              highlight="missing"
            />
          )}
          {v.extraRows.length > 0 && !v.columnIssue && (
            <ResultTable columns={grade.userVisible?.columns ?? []} rows={v.extraRows} caption="Rows in your result that are not expected (up to 10)" highlight="extra" />
          )}
          {v.firstOrderMismatch && !v.missingRows.length && !v.extraRows.length && (
            <p>
              First row out of place: row {v.firstOrderMismatch.index + 1}. Expected <code>{v.firstOrderMismatch.expected.map(formatCell).join(', ')}</code>, got{' '}
              <code>{v.firstOrderMismatch.got.map(formatCell).join(', ')}</code>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
