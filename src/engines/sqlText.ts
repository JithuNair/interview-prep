// SQL text helpers shared by the browser engine. scripts/sqlkit.py mirrors these
// so CI grades reference solutions exactly the way the browser does.

export interface ManifestColumn {
  name: string;
  type: string;
}
export interface SqlManifest {
  tables: Record<string, ManifestColumn[]>;
}

export const RESULT_TABLE = '__ml_result';
export const MAX_RESULT_ROWS = 5000;

/** Remove trailing semicolons and whitespace; reject empty input. */
export function cleanQuery(sql: string): string {
  let s = sql.trim();
  while (s.endsWith(';')) s = s.slice(0, -1).trimEnd();
  return s;
}

/** True when the query text contains more than one statement (outside quotes and comments). */
export function hasMultipleStatements(sql: string): boolean {
  let inS = false;
  let inD = false;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    const n = sql[i + 1];
    if (inLine) {
      if (c === '\n') inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === '*' && n === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inS) {
      if (c === "'") inS = false;
      continue;
    }
    if (inD) {
      if (c === '"') inD = false;
      continue;
    }
    if (c === '-' && n === '-') inLine = true;
    else if (c === '/' && n === '*') inBlock = true;
    else if (c === "'") inS = true;
    else if (c === '"') inD = true;
    else if (c === ';') {
      if (sql.slice(i + 1).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim().length > 0) return true;
    }
  }
  return false;
}

export function loadTableSql(schema: string, table: string, cols: ManifestColumn[], fileName: string): string {
  const colSpec = cols.map((c) => `'${c.name}': '${c.type}'`).join(', ');
  return `CREATE TABLE ${schema}.${table} AS SELECT * FROM read_csv('${fileName}', header = true, auto_detect = false, columns = {${colSpec}}, nullstr = '', quote = '"', escape = '"')`;
}

/** Build a SELECT over the materialised result that maps every column to a portable type. */
export function portableSelect(describeRows: { column_name: string; column_type: string }[]): string {
  const parts = describeRows.map((r) => {
    const q = `"${r.column_name.replace(/"/g, '""')}"`;
    const t = r.column_type.toUpperCase();
    if (t === 'DATE') return `strftime(${q}, '%Y-%m-%d') AS ${q}`;
    if (t.startsWith('TIMESTAMP')) return `strftime(${q}::TIMESTAMP, '%Y-%m-%d %H:%M:%S') AS ${q}`;
    if (/^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|DECIMAL|DOUBLE|FLOAT|REAL)(\(\d+\s*,\s*\d+\))?$/.test(t))
      return `${q}::DOUBLE AS ${q}`;
    if (t === 'BOOLEAN' || t === 'VARCHAR') return q;
    return `${q}::VARCHAR AS ${q}`;
  });
  return `SELECT ${parts.join(', ')} FROM ${RESULT_TABLE} ORDER BY rowid LIMIT ${MAX_RESULT_ROWS + 1}`;
}

export function isNumericType(t: string): boolean {
  return /^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|DECIMAL|DOUBLE|FLOAT|REAL)(\(\d+\s*,\s*\d+\))?$/i.test(t);
}
