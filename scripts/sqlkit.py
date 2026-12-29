"""Load the SQL warehouse into DuckDB and run queries exactly as the browser engine does.

Mirrors src/engines/sqlText.ts and src/engines/duckdb.ts.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data" / "sql"
RESULT_TABLE = "__ml_result"
MAX_RESULT_ROWS = 5000
NUMERIC = re.compile(
    r"^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|DECIMAL|DOUBLE|FLOAT|REAL)(\(\d+\s*,\s*\d+\))?$",
    re.I,
)


def connect() -> duckdb.DuckDBPyConnection:
    manifest = json.loads((DATA / "manifest.json").read_text())
    con = duckdb.connect()
    for ds in ("visible", "hidden"):
        con.execute(f"CREATE SCHEMA {ds}")
        for table, cols in manifest["tables"].items():
            spec = ", ".join(f"'{c['name']}': '{c['type']}'" for c in cols)
            path = (DATA / ds / f"{table}.csv").as_posix()
            con.execute(
                f"CREATE TABLE {ds}.{table} AS SELECT * FROM read_csv('{path}', header = true, auto_detect = false, "
                f"columns = {{{spec}}}, nullstr = '', quote = '\"', escape = '\"')"
            )
    return con


def clean(sql: str) -> str:
    s = sql.strip()
    while s.endswith(";"):
        s = s[:-1].rstrip()
    return s


def portable_select(desc: list[tuple[str, str]]) -> str:
    parts = []
    for name, typ in desc:
        q = '"' + name.replace('"', '""') + '"'
        t = typ.upper()
        if t == "DATE":
            parts.append(f"strftime({q}, '%Y-%m-%d') AS {q}")
        elif t.startswith("TIMESTAMP"):
            parts.append(f"strftime({q}::TIMESTAMP, '%Y-%m-%d %H:%M:%S') AS {q}")
        elif NUMERIC.match(t):
            parts.append(f"{q}::DOUBLE AS {q}")
        elif t in ("BOOLEAN", "VARCHAR"):
            parts.append(q)
        else:
            parts.append(f"{q}::VARCHAR AS {q}")
    return f"SELECT {', '.join(parts)} FROM {RESULT_TABLE} ORDER BY rowid LIMIT {MAX_RESULT_ROWS + 1}"


def run(con: duckdb.DuckDBPyConnection, sql: str, dataset: str = "visible") -> dict:
    con.execute(f"SET search_path = '{dataset}'")
    con.execute("BEGIN TRANSACTION")
    try:
        con.execute(f"CREATE TEMP TABLE {RESULT_TABLE} AS {clean(sql)}")
        desc = [(r[0], r[1]) for r in con.execute(f"DESCRIBE {RESULT_TABLE}").fetchall()]
        rows = [list(r) for r in con.execute(portable_select(desc)).fetchall()]
    finally:
        con.execute("ROLLBACK")
    return {"columns": [d[0] for d in desc], "types": [d[1] for d in desc], "rows": rows[:MAX_RESULT_ROWS]}
