"""Write the Case Room datasets (public/data/py/case_*.csv) and planted truth (content/cases/truth.json).

Run:  python scripts/generate_cases.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from sims.labs import ALL  # noqa: E402

OUT = ROOT / "public" / "data" / "py"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    truth = {}
    for case_id, sim in ALL.items():
        frames, t = sim()
        for name, df in frames.items():
            df.to_csv(OUT / name, index=False)
        truth[case_id] = {"simulator": sim.__name__, "files": sorted(frames), **t}
        print(f"{case_id}: {', '.join(f'{k} ({len(v)} rows)' for k, v in frames.items())}")
    (ROOT / "content" / "cases").mkdir(parents=True, exist_ok=True)
    (ROOT / "content" / "cases" / "truth.json").write_text(json.dumps(truth, indent=2, default=float) + "\n")


if __name__ == "__main__":
    main()
