"""Validate the whole content bank. Runs in CI.

Checks
  * every item validates against its JSON Schema (content/schema)
  * SQL: the reference solution runs in DuckDB on both the visible and the hidden
    data, returns rows, and matches its stored expected output (content/expected)
  * Python: the reference solution passes all of its own tests (or prints the exact
    expected output), and the starter code does NOT pass (so tests test something)
  * Cases: the simulator's data files exist and the reference analysis recovers
    every planted answer within tolerance
  * minimum counts per type (with --min)

Usage
  python scripts/validate_content.py            validate
  python scripts/validate_content.py --update   rewrite content/expected/*.json snapshots
  python scripts/validate_content.py --min      also enforce the v1 minimum counts
  python scripts/validate_content.py --only ID  check one item
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
EXPECTED = CONTENT / "expected"
PYDATA = ROOT / "public" / "data" / "py"
HARNESS = ROOT / "src" / "graders" / "harness.py"
FOLDERS = {"mcq": "mcq", "sql": "sql", "python": "python", "cases": "case", "flashcards": "flashcard"}
MINIMUMS = {"mcq": 120, "sql": 40, "python": 30, "case": 10, "flashcard": 150}

sys.path.insert(0, str(ROOT / "scripts"))


def load_items(only: str | None) -> list[tuple[Path, dict]]:
    out = []
    for folder in FOLDERS:
        d = CONTENT / folder
        if not d.exists():
            continue
        for p in sorted(d.glob("*.yaml")):
            item = yaml.safe_load(p.read_text())
            if only and item.get("id") != only:
                continue
            out.append((p, item))
    return out


def schema_validators() -> dict[str, Draft202012Validator]:
    schemas = {p.name: json.loads(p.read_text()) for p in (CONTENT / "schema").glob("*.json")}
    registry = Registry().with_resources(
        [(f"https://measure-lab.local/schema/{name}", Resource.from_contents(s)) for name, s in schemas.items()]
    )
    return {name[:-5]: Draft202012Validator(s, registry=registry) for name, s in schemas.items()}


def norm_value(v):
    if isinstance(v, float):
        if math.isnan(v):
            return "NaN"
        return float(f"{v:.6g}")
    return v


def result_hash(res: dict) -> str:
    rows = sorted(json.dumps([norm_value(v) for v in r], default=str) for r in res["rows"])
    payload = json.dumps({"columns": [c.lower() for c in res["columns"]], "rows": rows})
    return hashlib.sha256(payload.encode()).hexdigest()[:16]


def check_sql(item: dict, con, update: bool) -> list[str]:
    import sqlkit

    errs = []
    snap = {}
    for ds in ("visible", "hidden"):
        try:
            res = sqlkit.run(con, item["solution"], ds)
        except Exception as e:  # noqa: BLE001
            return [f"reference solution failed on {ds} data: {e}"]
        if ds == "visible" and not res["rows"]:
            errs.append("reference solution returns no rows on the visible data")
        if len(res["rows"]) >= sqlkit.MAX_RESULT_ROWS:
            errs.append(f"reference result on {ds} data exceeds {sqlkit.MAX_RESULT_ROWS} rows")
        snap[ds] = {"columns": res["columns"], "row_count": len(res["rows"]), "hash": result_hash(res)}
        if ds == "visible":
            snap["preview"] = [[norm_value(v) for v in r] for r in res["rows"][:5]]
    if item.get("ordered") and "order by" not in item["solution"].lower():
        errs.append("ordered is true but the solution has no ORDER BY")
    path = EXPECTED / f"{item['id']}.json"
    if update:
        EXPECTED.mkdir(exist_ok=True)
        path.write_text(json.dumps(snap, indent=2) + "\n")
    elif not path.exists():
        errs.append(f"no expected output snapshot ({path.relative_to(ROOT)}); run with --update")
    else:
        stored = json.loads(path.read_text())
        for ds in ("visible", "hidden"):
            if stored.get(ds) != snap[ds]:
                errs.append(f"reference output on {ds} data does not match content/expected/{item['id']}.json")
    return errs


def run_harness(spec: dict, files: list[str], packages_needed: bool = True) -> dict:
    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = Path(tmp)
        (tmpdir / "data").mkdir()
        for f in files:
            shutil.copy(PYDATA / Path(f).name, tmpdir / "data" / Path(f).name)
        shutil.copy(HARNESS, tmpdir / "ml_harness.py")
        (tmpdir / "spec.json").write_text(json.dumps(spec))
        code = "import ml_harness, json; print(ml_harness.run_job(open('spec.json').read()))"
        proc = subprocess.run(
            [sys.executable, "-I", "-c", f"import sys; sys.path.insert(0, '.'); {code}"],
            cwd=tmpdir,
            capture_output=True,
            text=True,
            timeout=120,
        )
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr.strip()[-800:])
        return json.loads(proc.stdout.strip().splitlines()[-1])


def check_python(item: dict) -> list[str]:
    errs = []
    base = {
        "setup": item.get("setup", ""),
        "kind": item["kind"],
        "tests": item.get("tests", []),
        "expected_stdout": item.get("expected_stdout", ""),
        "grade": True,
    }
    files = item.get("files", [])
    if item["kind"] == "stdout" and not item.get("expected_stdout"):
        return ["stdout problems need expected_stdout"]
    if item["kind"] == "function" and len(item.get("tests", [])) < 2:
        return ["function problems need at least two tests"]
    try:
        ref = run_harness({**base, "code": item["solution"]}, files)
    except Exception as e:  # noqa: BLE001
        return [f"harness crashed on the reference solution: {e}"]
    if ref["error"]:
        errs.append(f"reference solution raised: {ref['error'][-400:]}")
    if ref["score"] < 1:
        failed = [t["name"] for t in ref.get("tests", []) if not t["passed"]]
        detail = ref.get("stdout_compare") or failed
        errs.append(f"reference solution scored {ref['score']:.2f}: {detail}")
    if item["kind"] == "function" and not any(t.get("hidden") for t in item["tests"]):
        errs.append("function problems need at least one hidden test")
    if item["kind"] == "function" and all(t.get("hidden") for t in item["tests"]):
        errs.append("function problems need at least one visible test")
    try:
        starter = run_harness({**base, "code": item["starter"]}, files)
        if starter["score"] >= 1:
            errs.append("the starter code already passes every test")
    except Exception as e:  # noqa: BLE001
        errs.append(f"harness crashed on the starter code: {e}")
    return errs


def check_case(item: dict) -> list[str]:
    errs = []
    for f in item["files"]:
        if not (PYDATA / Path(f).name).exists():
            errs.append(f"missing data file {f}")
    if errs:
        return errs
    from sims import labs

    if not callable(getattr(labs, item["simulator"], None)):
        errs.append(f"missing simulator {item['simulator']} in scripts/sims/labs.py")
    spec = {"code": item["reference_solution"], "kind": "stdout", "expected_stdout": "", "grade": False}
    try:
        res = run_harness(spec, item["files"])
    except Exception as e:  # noqa: BLE001
        return [f"harness crashed on the reference analysis: {e}"]
    if res["error"]:
        return [f"reference analysis raised: {res['error'][-400:]}"]
    try:
        answers = json.loads(res["stdout"].strip().splitlines()[-1])
    except Exception:  # noqa: BLE001
        return ["reference analysis must print a JSON object of answers on its last line"]
    for q in item["questions"]:
        got = answers.get(q["id"])
        if got is None:
            errs.append(f"reference analysis gave no answer for {q['id']}")
            continue
        tol = q["tolerance"] * (abs(q["answer"]) if q.get("relative") else 1)
        if abs(got - q["answer"]) > tol:
            errs.append(f"{q['id']}: reference analysis got {got:.4g}, planted answer {q['answer']} (tolerance {tol:.4g})")
    total = sum(r["points"] for r in item["rubric"])
    if total < 5:
        errs.append("rubric should be worth at least 5 points")
    return errs


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--update", action="store_true")
    ap.add_argument("--min", action="store_true")
    ap.add_argument("--only")
    ap.add_argument("--skip-python", action="store_true")
    args = ap.parse_args()

    validators = schema_validators()
    items = load_items(args.only)
    failures: list[str] = []
    counts: dict[str, int] = {}
    con = None
    for path, item in items:
        rel = path.relative_to(ROOT)
        t = FOLDERS[path.parent.name]
        counts[t] = counts.get(t, 0) + 1
        problems = [f"{'/'.join(map(str, e.absolute_path)) or '/'}: {e.message}" for e in validators[t].iter_errors(item)]
        if not problems:
            if path.stem != item["id"]:
                problems.append("file name must equal id")
            if t == "sql":
                if con is None:
                    import sqlkit

                    con = sqlkit.connect()
                problems += check_sql(item, con, args.update)
            elif t == "python" and not args.skip_python:
                problems += check_python(item)
            elif t == "case" and not args.skip_python:
                problems += check_case(item)
        status = "ok" if not problems else "FAIL"
        print(f"[{status}] {rel}")
        for p in problems:
            print(f"    - {p}")
            failures.append(f"{rel}: {p}")

    if args.min and not args.only:
        for t, n in MINIMUMS.items():
            if counts.get(t, 0) < n:
                failures.append(f"only {counts.get(t, 0)} {t} items; v1 needs at least {n}")
    print(f"\nCounts: {json.dumps(counts)}")
    if failures:
        print(f"\n{len(failures)} problem(s):")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("All content valid.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
