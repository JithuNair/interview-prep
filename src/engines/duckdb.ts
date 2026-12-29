import * as duckdb from '@duckdb/duckdb-wasm';
import wasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import { cleanQuery, hasMultipleStatements, loadTableSql, portableSelect, RESULT_TABLE, MAX_RESULT_ROWS } from './sqlText';
import type { SqlManifest } from './sqlText';
import { sqlStatus } from './status';

export type Dataset = 'visible' | 'hidden';

export interface QueryResult {
  columns: string[];
  types: string[];
  rows: (string | number | boolean | null)[][];
  truncated: boolean;
  ms: number;
}

export class QueryError extends Error {
  constructor(
    message: string,
    public kind: 'error' | 'timeout' = 'error',
  ) {
    super(message);
  }
}

export const SQL_TIMEOUT_MS = 10_000;
const base = import.meta.env.BASE_URL;

let dbPromise: Promise<duckdb.AsyncDuckDB> | null = null;
let manifestPromise: Promise<SqlManifest> | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function getManifest(): Promise<SqlManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(`${base}data/sql/manifest.json`).then((r) => {
      if (!r.ok) throw new Error('Could not load the dataset manifest');
      return r.json();
    });
  }
  return manifestPromise;
}

async function boot(): Promise<duckdb.AsyncDuckDB> {
  const onStatus = (m: string, progress: number) => sqlStatus.set({ state: 'loading', message: m, progress });
  onStatus('Starting the SQL engine…', 0.1);
  const worker = new Worker(new URL('./duckdb.worker.ts', import.meta.url), { type: 'module' });
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(new URL(wasmUrl, window.location.href).toString());
  const manifest = await getManifest();
  const conn = await db.connect();
  for (const ds of ['visible', 'hidden'] as Dataset[]) {
    onStatus(`Loading ${ds === 'visible' ? 'practice' : 'grading'} data…`, ds === 'visible' ? 0.5 : 0.8);
    await conn.query(`CREATE SCHEMA ${ds}`);
    await Promise.all(
      Object.keys(manifest.tables).map(async (t) => {
        const res = await fetch(`${base}data/sql/${ds}/${t}.csv`);
        if (!res.ok) throw new Error(`Could not load ${t}.csv`);
        await db.registerFileText(`${ds}_${t}.csv`, await res.text());
      }),
    );
    for (const [t, cols] of Object.entries(manifest.tables)) {
      await conn.query(loadTableSql(ds, t, cols, `${ds}_${t}.csv`));
    }
  }
  await conn.close();
  sqlStatus.set({ state: 'ready', message: 'SQL engine ready', progress: 1 });
  return db;
}

export function getDb(): Promise<duckdb.AsyncDuckDB> {
  if (!dbPromise) {
    dbPromise = boot().catch((e) => {
      dbPromise = null;
      sqlStatus.set({ state: 'error', message: `SQL engine failed to start: ${e instanceof Error ? e.message : e}`, progress: 0 });
      throw e;
    });
  }
  return dbPromise;
}

async function restart(): Promise<void> {
  const old = dbPromise;
  dbPromise = null;
  sqlStatus.set({ state: 'idle', message: 'SQL engine restarting', progress: 0 });
  try {
    const db = await old;
    await db?.terminate();
  } catch {
    /* already gone */
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      void restart();
      reject(new QueryError(`Stopped after ${ms / 1000} seconds. Try a simpler query or add filters.`, 'timeout'));
    }, ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function toJs(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
  return String(v);
}

async function runOnce(sql: string, dataset: Dataset): Promise<QueryResult> {
  const query = cleanQuery(sql);
  if (!query) throw new QueryError('Write a query first.');
  if (hasMultipleStatements(query)) throw new QueryError('Submit a single SELECT statement (one query, no extra statements).');
  const db = await getDb();
  const conn = await db.connect();
  const t0 = performance.now();
  try {
    await conn.query(`SET search_path = '${dataset}'`);
    await conn.query('BEGIN TRANSACTION');
    try {
      await conn.query(`CREATE TEMP TABLE ${RESULT_TABLE} AS ${query}`);
    } catch (e) {
      throw new QueryError(friendlyError(e));
    }
    const describe = (await conn.query(`DESCRIBE ${RESULT_TABLE}`)).toArray().map((r) => r.toJSON()) as {
      column_name: string;
      column_type: string;
    }[];
    const table = await conn.query(portableSelect(describe));
    const columns = describe.map((d) => d.column_name);
    const types = describe.map((d) => d.column_type);
    const rows: QueryResult['rows'] = [];
    const n = Math.min(table.numRows, MAX_RESULT_ROWS);
    const vectors = columns.map((_, i) => table.getChildAt(i));
    for (let r = 0; r < n; r++) rows.push(vectors.map((v) => toJs(v?.get(r))));
    return { columns, types, rows, truncated: table.numRows > MAX_RESULT_ROWS, ms: performance.now() - t0 };
  } finally {
    try {
      await conn.query('ROLLBACK');
    } catch {
      /* no open transaction */
    }
    await conn.close();
  }
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/CREATE TABLE AS requires a SELECT clause/i, 'Only SELECT queries can run here (no CREATE, INSERT, UPDATE or DROP).').replace(/__ml_result/g, 'result');
}

/** Run a query against one copy of the data. Calls are serialised; each has a 10 second limit. */
export function runQuery(sql: string, dataset: Dataset = 'visible'): Promise<QueryResult> {
  const job = queue.then(() => withTimeout(runOnce(sql, dataset), SQL_TIMEOUT_MS));
  queue = job.catch(() => undefined);
  return job;
}

export async function previewTable(table: string, limit = 8): Promise<QueryResult> {
  return runQuery(`SELECT * FROM ${table} LIMIT ${limit}`, 'visible');
}
