# Measure Lab

**A free, in-browser practice gym for data science interviews in the marketing domain.**

Measure Lab feels like an online assessment platform (multiple-choice questions, a SQL editor, a Python editor, timed mock tests and automatic grading), but everything runs in your browser. There is no backend, no login and no tracking: your progress stays on your device.

![Measure Lab: Quest Board, SQL and Python grading, a timed mock test, flashcards and the Case Room](docs/measure-lab.gif)

## What is inside

| Mode | What you do |
|---|---|
| **Quest Board** | Four tracks (SQL; Python and coding patterns; statistics, experiments and causal inference; marketing data science), each with four gates. Pick any open quest. Passing a gate's pass test (70%) opens the next gate. A *Warm-up rep* serves one short question from a gate you have passed. No streaks, no daily goals. |
| **Practice** | One problem at a time. Hints are revealed one by one; explanations and reference solutions appear as soon as you answer. |
| **Timed Mock Test** | A countdown sitting modelled on online assessments: 10 MCQs, 2 SQL problems (one long and multi-step) and 1 Python modelling task in 120 minutes, or a custom blueprint. Questions are drawn across difficulty levels, avoiding ones you saw recently. You get a score report by section, time per question, then full explanations and reference solutions. |
| **Flashcards** | Spaced repetition (SM-2) over definitions, formulas and "explain it to a marketer" prompts. |
| **Case Room** | Ten marketing analytics labs with simulated data where the true effects are planted, so your numbers are checked against the truth. Analyse in a Python scratchpad, answer numeric questions, write a note and grade it against a rubric. An optional AI reviewer can use your own API key (off by default). |

### Content bank (v1)

| Type | Count | Notes |
|---|---:|---|
| Multiple choice | 121 | Probability, inference, experimentation, ML judgement, causal inference, marketing measurement |
| SQL | 40 | One shared fictional marketing warehouse; 8 long assessment-style problems |
| Python | 30 | pandas wrangling, 8 algorithm patterns, from-scratch methods, exact-output modelling tasks |
| Case labs | 10 | MMM recovery, collinearity, CUPED holdout, geo-lift with synthetic control, MMM calibration, platform vs incremental ROAS, budget reallocation, uplift targeting, funnel root cause, multi-country test design |
| Flashcards | 163 | Across all four tracks |

All questions, datasets and explanations are original.

## How it works

* **SQL** runs in [DuckDB-WASM](https://github.com/duckdb/duckdb-wasm) (a PostgreSQL-like dialect) inside a Web Worker. The warehouse is loaded twice from CSV: a *practice* copy you explore and a *hidden* copy generated from a different seed. Your query and the reference query run on both. Results are compared ignoring row order (unless the problem requires `ORDER BY`), with case-insensitive column names and a relative float tolerance of 1e-6. You see missing rows, extra rows and column mismatches. Only single `SELECT` statements run, inside a transaction that is rolled back.
* **Python** runs in [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly) with NumPy, pandas, SciPy, scikit-learn and statsmodels, inside a Web Worker. The runtime and packages load from a public CDN on first use, with a progress bar, and a service worker caches them for later visits. Problems are graded by hidden assertion tests against your functions, or by exact comparison of printed output. Partial credit is per test case (or per output line).
* Every run has a **10-second limit**. A runaway query or script is stopped by terminating its worker, which then restarts.
* **Progress** is stored in `localStorage`. Export and import it as JSON from the Progress page.

### Scoring

* MCQ: immediate in Practice, deferred in the Mock Test. Multiple-answer questions give partial credit: (correct picks − wrong picks) / correct answers, floored at zero.
* SQL: the practice data and the hidden data each count as one test case, with partial credit for the share of rows matched.
* Mock and gate tests weight sections by effort: MCQ 1 point, SQL 3, Python 4.

## Run it locally

Requirements: Node 22+ (and Python 3.11+ only if you edit content or datasets).

```bash
npm ci
npm run dev        # builds the question bank, then starts Vite at http://localhost:5173/interview-prep/
npm run build      # production build in dist/
npm run preview    # serve the production build
```

Tests:

```bash
npm test                         # Vitest unit tests (graders, SM-2, mock draws)
npx playwright install chromium
npx playwright test              # browser tests, including every reference solution in the real engines
```

Content tooling:

```bash
pip install -r scripts/requirements.txt
python scripts/generate_data.py      # SQL warehouse (visible and hidden copies)
python scripts/generate_py_data.py   # datasets for Python problems
python scripts/generate_cases.py     # Case Room simulators (planted truth in content/cases/truth.json)
python scripts/validate_content.py   # schema + every reference solution
```

The in-app page `#/selftest` runs every SQL, Python and case reference solution through the browser engines.

## Deploying to GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and deploys on every push to `main`. One-time setup in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The Vite `base` defaults to `/interview-prep/`; set `BASE_PATH` (the workflow does this from the repository name) when hosting elsewhere.

## Adding questions

Each item is one YAML file in `content/<type>/`, validated against `content/schema/*.json`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the format of each type, the datasets, and how CI checks reference solutions.

## Project layout

```
content/{mcq,sql,python,cases,flashcards}/*.yaml   question bank, one file per item
content/schema/*.json                              JSON Schemas for each item type
content/expected/*.json                            expected-output snapshots for SQL references
public/data/                                       generated datasets (SQL warehouse, Python and case CSVs)
scripts/                                           data generators, case simulators, content validator
src/engines/                                       duckdb.worker.ts, pyodide.worker.ts and their clients
src/graders/                                       SQL, MCQ and Python grading (harness.py runs in Pyodide and in CI)
src/features/{quest-board,practice,mock-test,flashcards,case-room}
.github/workflows/                                 ci.yml (tests, validation, accessibility), deploy.yml
```

## Privacy

Nothing leaves your browser except requests for the app's own files and the Python runtime from the CDN. The optional AI reviewer in the Case Room is off by default; if you enable it, your API key is stored in `localStorage` (never in progress exports) and sent only to the endpoint you enter.

## Known limitations

* The first Python run downloads tens of megabytes; later visits use the cache.
* Hidden tests and hidden SQL data ship to the browser, so a determined user can read them. This is a practice tool, not a proctored exam.
* SQL uses DuckDB's dialect. It is close to PostgreSQL, but a few functions differ (both spellings are shown in hints where it matters).
* The 10-second limit applies to the Case Room scratchpad too, so heavy analyses need to be written efficiently.
* Mobile layouts work, but the editors are designed for a keyboard.

## Licence

Code and content are released under the [Apache License 2.0](LICENSE). The datasets are synthetic and generated by the scripts in this repository.
