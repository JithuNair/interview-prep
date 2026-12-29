"""Grading harness for Python problems.

The same file runs in two places:
  * in the browser, inside Pyodide (src/engines/pyodide.worker.ts), and
  * in CI under CPython (scripts/validate_content.py),
so a reference solution that passes in CI is graded the same way in the app.

run_job(spec_json) -> result_json

spec: {
  "code": str,              user code
  "setup": str,             optional code run before the user's code
  "kind": "function" | "stdout",
  "tests": [{"name": str, "code": str, "hidden": bool}],
  "expected_stdout": str,   for kind == "stdout"
  "grade": bool             False = just run (and visible tests); True = everything
}
"""

from __future__ import annotations

import contextlib
import io
import json
import math
import traceback

USER_FILE = "<your code>"
MAX_OUTPUT = 20000


def close(a, b, tol=1e-6):
    """Helper available to test code: relative-or-absolute float comparison."""
    try:
        if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
            return len(a) == len(b) and all(close(x, y, tol) for x, y in zip(a, b))
        a = float(a)
        b = float(b)
    except (TypeError, ValueError):
        return a == b
    if math.isnan(a) and math.isnan(b):
        return True
    return abs(a - b) <= tol * max(1.0, abs(a), abs(b))


def _user_traceback(exc: BaseException) -> str:
    frames = traceback.extract_tb(exc.__traceback__)
    keep = [f for f in frames if f.filename == USER_FILE]
    lines = []
    for f in keep:
        lines.append(f'  line {f.lineno}, in {f.name}')
        if f.line:
            lines.append(f"    {f.line}")
    head = "Traceback (your code):\n" + "\n".join(lines) + "\n" if lines else ""
    return head + f"{type(exc).__name__}: {exc}"


def _norm_lines(text: str) -> list[str]:
    lines = [ln.rstrip() for ln in text.replace("\r\n", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return lines


def compare_stdout(got: str, expected: str) -> dict:
    g = _norm_lines(got)
    e = _norm_lines(expected)
    n = max(len(g), len(e), 1)
    matched = sum(1 for a, b in zip(g, e) if a == b)
    first_diff = None
    for i in range(max(len(g), len(e))):
        a = g[i] if i < len(g) else None
        b = e[i] if i < len(e) else None
        if a != b:
            first_diff = {"line": i + 1, "got": a, "expected": b}
            break
    return {"score": matched / n, "matched": matched, "total": len(e), "first_diff": first_diff}


def run_job(spec_json: str) -> str:
    spec = json.loads(spec_json)
    grade = bool(spec.get("grade"))
    ns: dict = {"__name__": "__main__"}
    out = io.StringIO()
    result: dict = {"stdout": "", "error": None, "tests": [], "score": 0.0, "kind": spec.get("kind", "function")}

    setup = spec.get("setup") or ""
    if setup:
        exec(compile(setup, "<setup>", "exec"), ns)

    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            exec(compile(spec.get("code", ""), USER_FILE, "exec"), ns)
    except SyntaxError as exc:
        result["error"] = f"SyntaxError: {exc.msg} (line {exc.lineno})"
    except BaseException as exc:  # noqa: BLE001 - report everything the user's code raised
        result["error"] = _user_traceback(exc)

    text = out.getvalue()
    result["stdout"] = text[:MAX_OUTPUT] + ("\n… output truncated" if len(text) > MAX_OUTPUT else "")

    if result["kind"] == "stdout":
        if grade or spec.get("compare_on_run"):
            cmp = compare_stdout(text, spec.get("expected_stdout", ""))
            result["stdout_compare"] = cmp
            result["score"] = 0.0 if result["error"] and cmp["matched"] == 0 else cmp["score"]
        return json.dumps(result)

    tests = [t for t in spec.get("tests", []) if grade or not t.get("hidden")]
    passed = 0
    for i, t in enumerate(tests):
        tns = dict(ns)
        tns["close"] = close
        entry = {"name": t.get("name") or f"Test {i + 1}", "hidden": bool(t.get("hidden")), "passed": False}
        if result["error"]:
            entry["message"] = "Your code raised an error before the tests could run."
        else:
            tout = io.StringIO()
            try:
                with contextlib.redirect_stdout(tout):
                    exec(compile(t["code"], f"<test {i + 1}>", "exec"), tns)
                entry["passed"] = True
                passed += 1
            except AssertionError as exc:
                entry["message"] = "Assertion failed" if t.get("hidden") else (str(exc) or "Assertion failed")
                if not t.get("hidden"):
                    entry["code"] = t["code"]
            except BaseException as exc:  # noqa: BLE001
                entry["message"] = (
                    f"{type(exc).__name__} while testing"
                    if t.get("hidden")
                    else f"{type(exc).__name__}: {exc}"
                )
                if not t.get("hidden"):
                    entry["code"] = t["code"]
        result["tests"].append(entry)
    result["score"] = passed / len(tests) if tests else 0.0
    return json.dumps(result)
