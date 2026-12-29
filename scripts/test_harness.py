"""Unit tests for the Python grading harness (python -m pytest scripts/test_harness.py)."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "graders"))
import harness  # noqa: E402


def run(**spec):
    return json.loads(harness.run_job(json.dumps(spec)))


TESTS = [
    {"name": "visible", "code": "assert f(2) == 4, 'f(2) should be 4'"},
    {"name": "hidden", "code": "assert f(3) == 9", "hidden": True},
]


def test_function_all_pass():
    r = run(code="def f(x):\n    return x * x", kind="function", tests=TESTS, grade=True)
    assert r["score"] == 1 and all(t["passed"] for t in r["tests"])


def test_run_mode_skips_hidden_tests():
    r = run(code="def f(x):\n    return x * x", kind="function", tests=TESTS, grade=False)
    assert [t["name"] for t in r["tests"]] == ["visible"]


def test_partial_credit_and_hidden_message_is_masked():
    r = run(code="def f(x):\n    return 4", kind="function", tests=TESTS, grade=True)
    assert r["score"] == 0.5
    hidden = r["tests"][1]
    assert not hidden["passed"] and hidden["message"] == "Assertion failed" and "code" not in hidden


def test_visible_failure_shows_message_and_code():
    r = run(code="def f(x):\n    return 0", kind="function", tests=TESTS, grade=True)
    assert r["tests"][0]["message"] == "f(2) should be 4" and "code" in r["tests"][0]


def test_user_error_reports_user_frames_only():
    r = run(code="def f(x):\n    return 1 / 0\nf(1)", kind="function", tests=TESTS, grade=True)
    assert "ZeroDivisionError" in r["error"] and "line 2" in r["error"] and r["score"] == 0


def test_syntax_error():
    r = run(code="def f(:\n", kind="function", tests=TESTS, grade=True)
    assert r["error"].startswith("SyntaxError")


def test_stdout_exact_and_partial():
    exp = "a: 1\nb: 2\n"
    assert run(code="print('a: 1')\nprint('b: 2')", kind="stdout", expected_stdout=exp, grade=True)["score"] == 1
    r = run(code="print('a: 1')\nprint('b: 3')", kind="stdout", expected_stdout=exp, grade=True)
    assert r["score"] == 0.5 and r["stdout_compare"]["first_diff"]["line"] == 2


def test_stdout_ignores_trailing_whitespace():
    assert run(code="print('x  ')\nprint()", kind="stdout", expected_stdout="x", grade=True)["score"] == 1


def test_close_helper():
    assert harness.close(1.0, 1.0 + 1e-9)
    assert harness.close([1, 2.0], [1.0, 2.0000000001])
    assert not harness.close(1.0, 1.1)
