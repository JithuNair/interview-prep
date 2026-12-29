# Contributing content to Measure Lab

Thank you for adding questions. This guide covers the item format, the datasets and the checks every item must pass.

## Ground rules

* **Original work only.** Do not copy problems, wording or datasets from practice sites, assessment vendors, textbooks or courses. Paraphrasing someone else's problem is still copying.
* **No real companies or products** in questions, data or explanations. Use the fictional marketplace and channels already in the data, or invent neutral names.
* **Explain, don't just answer.** Every explanation should say why the right answer is right, why tempting wrong answers are wrong, and what an interviewer might ask next.
* British spelling for prose, plain language, no em dashes.

## Item basics

One YAML file per item in `content/<folder>/`, named `<id>.yaml`. Every item has:

| Field | Meaning |
|---|---|
| `id` | Lower-case words joined by hyphens, equal to the file name. Convention: `<type>-<gate>-<slug>`, e.g. `sql-a2-running-spend-march`. |
| `type` | `mcq`, `sql`, `python`, `case` or `flashcard` |
| `track`, `gate` | `A`–`D` and `A1`…`D4` (see `src/lib/tracks.ts`) |
| `difficulty` | 1 (warm-up) to 5 (hardest assessment level) |
| `minutes` | Realistic time to solve |
| `tags` | Short topic tags |
| `title` | Short, specific title |
| `prompt` | Markdown. For SQL and Python, state the exact output columns or format. |
| `explanation` | Markdown. Shown after answering. |
| `hints` | Optional list, revealed one at a time |

Schemas live in `content/schema/`. `node scripts/build-content.mjs --check` validates them quickly.

### Multiple choice (`content/mcq/`)

```yaml
options: [ "...", "...", "...", "..." ]   # 3 to 6
answer: [1]                              # zero-based indices
multi: true                              # required when answer has more than one index
```

### SQL (`content/sql/`)

```yaml
tables: [orders, users]       # shown in the schema panel
ordered: true                 # grade row order (the prompt must ask for an ORDER BY)
assessment: true              # optional: long, multi-step, used for the mock's long SQL slot
starter: |                    # optional starting query
solution: |                   # reference query (single SELECT)
```

Tables: `users`, `campaigns`, `ad_spend`, `touchpoints`, `orders`, `experiments`, `assignments`, `geo_markets` (see `public/data/sql/manifest.json`). The data comes from `scripts/generate_data.py`. Grading runs your solution on the practice data **and** on a hidden copy generated from another seed, so make queries general: no hard-coded ids or counts.

Make results deterministic: break ties in `ORDER BY` and in window `ORDER BY` clauses, and ask for rounding explicitly. After adding or changing a SQL item, refresh the expected-output snapshot:

```bash
python scripts/validate_content.py --update --only <id>
```

### Python (`content/python/`)

```yaml
kind: function | stdout
packages: [pandas, scikit-learn]   # loaded before running
files: [data/churn.csv]            # mounted from public/data/py/
starter: |                         # must NOT pass the tests
setup: |                           # optional, runs before the user's code (fixtures, reference helpers)
solution: |                        # must pass every test
tests:                             # kind: function; at least one visible and one hidden
  - name: Shown to the learner
    code: |
      assert f(2) == 4, "message shown on failure"
  - name: Hidden test
    hidden: true
    code: |
      assert close(f(0.1), 0.2)    # close(a, b, tol=1e-6) is available in tests
expected_stdout: |                 # kind: stdout; compared line by line, trailing spaces ignored
```

Hidden test messages are masked, so put the specifics in the test name if learners need a clue. For exact-output tasks, round to 2–4 decimals so results match across library versions.

### Case labs (`content/cases/`)

Each lab has a simulator function in `scripts/sims/labs.py` that plants the true effects and writes CSVs through `scripts/generate_cases.py`. The case YAML lists `files`, `simulator`, numeric `questions` (`answer`, `tolerance`, optional `relative: true`), a `written_task`, a `rubric` and a `reference_solution` that prints a JSON object of answers keyed by question id on its last line. Answers are either computed exactly from the data (tight tolerance) or the planted truth (tolerance wide enough for a correct method).

### Flashcards (`content/flashcards/`)

`prompt` is the front, `explanation` is the back, and `card_kind` is `definition`, `formula` or `marketer`.

## Checks

```bash
pip install -r scripts/requirements.txt
python scripts/validate_content.py          # schemas, SQL snapshots, Python tests, case answers
npm run dev                                 # then open #/selftest and click "Run all"
```

CI runs the same validator, regenerates every dataset to confirm the generators are reproducible, and runs every reference solution in the real browser engines (`tests/e2e/selftest.spec.ts`). A pull request is ready when CI is green.
