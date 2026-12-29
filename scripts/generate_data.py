"""Generate the fictional marketing warehouse used by every SQL problem.

Two copies are written from different seeds:
  public/data/sql/visible/*.csv  - the data users explore and see results on
  public/data/sql/hidden/*.csv   - a second world used only for grading

Both share one schema (public/data/sql/manifest.json) so the same DDL works in
DuckDB-WASM in the browser and in DuckDB under CPython in CI.

Run:  python scripts/generate_data.py
"""

from __future__ import annotations

import csv
import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data" / "sql"

START = date(2025, 1, 1)
END = date(2025, 6, 30)

MARKETS = [
    # market_id, country, city, region
    ("M01", "IN", "Pune", "West"),
    ("M02", "IN", "Kochi", "South"),
    ("M03", "IN", "Jaipur", "North"),
    ("M04", "IN", "Indore", "Central"),
    ("M05", "IN", "Mysuru", "South"),
    ("M06", "SG", "Singapore", "Central"),
    ("M07", "AE", "Dubai", "Gulf"),
    ("M08", "AE", "Sharjah", "Gulf"),
    ("M09", "DE", "Leipzig", "East"),
    ("M10", "DE", "Bremen", "North"),
    ("M11", "DE", "Freiburg", "South"),
    ("M12", "BR", "Curitiba", "South"),
    ("M13", "BR", "Recife", "Northeast"),
    ("M14", "BR", "Goiania", "Center-West"),
    ("M15", "MX", "Puebla", "Center"),
    ("M16", "MX", "Merida", "Southeast"),
    ("M17", "MX", "Leon", "Bajio"),
    ("M18", "ID", "Bandung", "Java"),
    ("M19", "ID", "Medan", "Sumatra"),
    ("M20", "ID", "Makassar", "Sulawesi"),
]

COUNTRIES = sorted({m[1] for m in MARKETS})
PAID = ["paid_search", "paid_social", "display", "affiliate"]
ALL_CHANNELS = PAID + ["email", "organic", "referral"]
VERTICALS = ["food", "grocery", "pharmacy", "electronics"]
OBJECTIVES = ["acquisition", "retention", "awareness"]

SCHEMA = {
    "geo_markets": [("market_id", "VARCHAR"), ("country", "VARCHAR"), ("city", "VARCHAR"), ("region", "VARCHAR")],
    "users": [
        ("user_id", "INTEGER"),
        ("signup_date", "DATE"),
        ("country", "VARCHAR"),
        ("city", "VARCHAR"),
        ("acquisition_channel", "VARCHAR"),
    ],
    "campaigns": [
        ("campaign_id", "VARCHAR"),
        ("channel", "VARCHAR"),
        ("country", "VARCHAR"),
        ("start_date", "DATE"),
        ("end_date", "DATE"),
        ("objective", "VARCHAR"),
    ],
    "ad_spend": [
        ("date", "DATE"),
        ("campaign_id", "VARCHAR"),
        ("impressions", "INTEGER"),
        ("clicks", "INTEGER"),
        ("spend", "DOUBLE"),
    ],
    "touchpoints": [("user_id", "INTEGER"), ("ts", "TIMESTAMP"), ("channel", "VARCHAR"), ("campaign_id", "VARCHAR")],
    "orders": [
        ("order_id", "INTEGER"),
        ("user_id", "INTEGER"),
        ("ts", "TIMESTAMP"),
        ("vertical", "VARCHAR"),
        ("gmv", "DOUBLE"),
        ("promo_code", "VARCHAR"),
    ],
    "experiments": [
        ("experiment_id", "VARCHAR"),
        ("name", "VARCHAR"),
        ("start_date", "DATE"),
        ("end_date", "DATE"),
        ("unit", "VARCHAR"),
    ],
    "assignments": [("experiment_id", "VARCHAR"), ("user_id", "INTEGER"), ("variant", "VARCHAR")],
}

# Base daily order propensity by acquisition channel (planted differences).
CHANNEL_QUALITY = {
    "paid_search": 1.15,
    "paid_social": 0.85,
    "display": 0.7,
    "affiliate": 0.95,
    "email": 1.1,
    "organic": 1.25,
    "referral": 1.35,
}
CPC = {"paid_search": 0.45, "paid_social": 0.3, "display": 0.12, "affiliate": 0.6, "email": 0.01}
CPM = {"display": 4.0, "paid_social": 7.0, "email": 1.0}
CTR = {"paid_search": 0.045, "paid_social": 0.012, "display": 0.003, "affiliate": 0.02, "email": 0.03}
AOV = {"food": 18.0, "grocery": 42.0, "pharmacy": 25.0, "electronics": 140.0}


def days(a: date, b: date):
    d = a
    while d <= b:
        yield d
        d += timedelta(days=1)


def fmt_ts(t: datetime) -> str:
    return t.strftime("%Y-%m-%d %H:%M:%S")


def generate(seed: int, n_users: int) -> dict[str, list[tuple]]:
    rng = random.Random(seed)
    tables: dict[str, list[tuple]] = {k: [] for k in SCHEMA}
    tables["geo_markets"] = list(MARKETS)
    cities_by_country: dict[str, list[str]] = {}
    for _, c, city, _ in MARKETS:
        cities_by_country.setdefault(c, []).append(city)

    # Campaigns: each country gets a few paid campaigns plus an email programme.
    cid = 0
    campaigns = []
    for country in COUNTRIES:
        chans = PAID + ["email"]
        for ch in chans:
            n = 1 if ch in ("affiliate", "email") else rng.choice([1, 2])
            for _ in range(n):
                cid += 1
                s = START + timedelta(days=rng.randint(0, 60))
                e = min(END, s + timedelta(days=rng.randint(45, 140)))
                obj = "retention" if ch == "email" else rng.choices(OBJECTIVES, [0.65, 0.1, 0.25])[0]
                campaigns.append((f"C{cid:03d}", ch, country, s.isoformat(), e.isoformat(), obj))
    tables["campaigns"] = campaigns
    camp_by_cc: dict[tuple[str, str], list[tuple]] = {}
    for c in campaigns:
        camp_by_cc.setdefault((c[2], c[1]), []).append(c)

    # Daily spend. Spend has a weekly pattern and a few planted dark days
    # (no row at all) so gaps-and-islands questions have real gaps.
    for c in campaigns:
        camp_id, ch, _, s, e, _ = c
        base_imps = rng.randint(400, 3000) if ch != "email" else rng.randint(200, 900)
        dark = set(rng.sample(range(200), rng.randint(2, 6)))
        for i, d in enumerate(days(date.fromisoformat(s), date.fromisoformat(e))):
            if i in dark:
                continue
            weekday_boost = 1.15 if d.weekday() >= 5 else 1.0
            imps = int(base_imps * weekday_boost * rng.uniform(0.75, 1.25))
            clicks = int(imps * CTR[ch] * rng.uniform(0.7, 1.3))
            if ch in CPM:  # bought on impressions
                spend = round(imps / 1000 * CPM[ch] * rng.uniform(0.85, 1.15), 2)
            else:  # bought on clicks
                spend = round(clicks * CPC[ch] * rng.uniform(0.85, 1.15), 2)
            tables["ad_spend"].append((d.isoformat(), camp_id, imps, clicks, spend))

    # Users.
    channel_weights = [0.22, 0.2, 0.08, 0.08, 0.07, 0.25, 0.1]
    users = []
    span = (END - START).days
    for uid in range(1, n_users + 1):
        country = rng.choice(COUNTRIES)
        city = rng.choice(cities_by_country[country])
        ch = rng.choices(ALL_CHANNELS, channel_weights)[0]
        signup = START + timedelta(days=int(rng.triangular(0, span, span * 0.4)))
        users.append((uid, signup.isoformat(), country, city, ch))
    tables["users"] = users

    # Experiments and assignments.
    experiments = [
        ("E01", "checkout_one_tap", "2025-03-01", "2025-03-28", "user"),
        ("E02", "push_reminder_holdout", "2025-04-01", "2025-05-15", "user"),
        ("E03", "new_home_feed", "2025-05-05", "2025-06-01", "user"),
        ("E04", "free_delivery_banner", "2025-02-10", "2025-03-10", "user"),
    ]
    tables["experiments"] = experiments
    assign: dict[str, dict[int, str]] = {e[0]: {} for e in experiments}
    for uid, signup, *_ in users:
        sd = date.fromisoformat(signup)
        for exp in experiments:
            if sd > date.fromisoformat(exp[3]):
                continue
            if rng.random() < 0.6:
                if exp[0] == "E02":
                    v = "holdout" if rng.random() < 0.2 else "exposed"
                elif exp[0] == "E03":
                    # Planted sample ratio mismatch: treatment over-allocated.
                    v = "treatment" if rng.random() < 0.545 else "control"
                else:
                    v = "treatment" if rng.random() < 0.5 else "control"
                assign[exp[0]][uid] = v
                tables["assignments"].append((exp[0], uid, v))

    # Touchpoints and orders.
    oid = 0
    for uid, signup, country, city, ch in users:
        sd = date.fromisoformat(signup)
        quality = CHANNEL_QUALITY[ch]
        # Acquisition touch on signup day.
        t0 = datetime(sd.year, sd.month, sd.day, rng.randint(7, 22), rng.randint(0, 59), rng.randint(0, 59))
        camp = None
        if ch in PAID or ch == "email":
            live = [c for c in camp_by_cc.get((country, ch), []) if c[3] <= signup <= c[4]]
            camp = rng.choice(live)[0] if live else None
        tables["touchpoints"].append((uid, fmt_ts(t0 - timedelta(minutes=rng.randint(1, 50))), ch, camp))

        # Daily order probability decays with tenure; experiments nudge it.
        p0 = 0.045 * quality
        for d in days(sd, END):
            tenure = (d - sd).days
            p = p0 * (1.6 if tenure == 0 else 1.0) * (0.985 ** (tenure / 7))
            ds = d.isoformat()
            v1 = assign["E01"].get(uid)
            if v1 == "treatment" and "2025-03-01" <= ds <= "2025-03-28":
                p *= 1.12
            v2 = assign["E02"].get(uid)
            if v2 == "exposed" and "2025-04-01" <= ds <= "2025-05-15":
                p *= 1.08
            v4 = assign["E04"].get(uid)
            if v4 == "treatment" and "2025-02-10" <= ds <= "2025-03-10":
                p *= 1.05
            if d.weekday() >= 5:
                p *= 1.2
            if rng.random() >= p:
                continue
            # Some marketing touches precede orders, within a short session window.
            order_t = datetime(d.year, d.month, d.day, rng.randint(8, 22), rng.randint(0, 59), rng.randint(0, 59))
            n_touch = rng.choices([0, 1, 2, 3], [0.35, 0.35, 0.2, 0.1])[0]
            back = 0
            for _ in range(n_touch):
                back += rng.randint(2, 45) if rng.random() < 0.8 else rng.randint(60, 600)
                tch = rng.choices(ALL_CHANNELS, [0.25, 0.22, 0.1, 0.08, 0.15, 0.15, 0.05])[0]
                tcamp = None
                if tch in PAID or tch == "email":
                    live = [c for c in camp_by_cc.get((country, tch), []) if c[3] <= ds <= c[4]]
                    tcamp = rng.choice(live)[0] if live else None
                    if tcamp is None:
                        tch = "organic"
                ts = order_t - timedelta(minutes=back)
                if ts.date() < sd:
                    continue
                tables["touchpoints"].append((uid, fmt_ts(ts), tch, tcamp))
            vertical = rng.choices(VERTICALS, [0.45, 0.3, 0.15, 0.1])[0]
            gmv = round(max(2.0, rng.lognormvariate(0, 0.45) * AOV[vertical]), 2)
            promo = None
            if rng.random() < 0.18:
                promo = rng.choice(["WELCOME10", "FREESHIP", "SPRING25", "LOYAL5"])
                if promo == "WELCOME10" and tenure > 14:
                    promo = "LOYAL5"
            oid += 1
            tables["orders"].append((oid, uid, fmt_ts(order_t), vertical, gmv, promo))

    tables["touchpoints"].sort(key=lambda r: (r[0], r[1]))
    return tables


def write(tables: dict[str, list[tuple]], folder: Path) -> dict[str, int]:
    folder.mkdir(parents=True, exist_ok=True)
    counts = {}
    for name, rows in tables.items():
        with open(folder / f"{name}.csv", "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow([c for c, _ in SCHEMA[name]])
            for r in rows:
                w.writerow(["" if v is None else v for v in r])
        counts[name] = len(rows)
    return counts


def main() -> None:
    visible = write(generate(seed=42, n_users=2500), OUT / "visible")
    hidden = write(generate(seed=7, n_users=1200), OUT / "hidden")
    manifest = {
        "description": "Fictional marketing warehouse. Columns and types shared by visible and hidden copies.",
        "tables": {k: [{"name": c, "type": t} for c, t in v] for k, v in SCHEMA.items()},
        "rows": {"visible": visible, "hidden": hidden},
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(json.dumps(manifest["rows"], indent=2))


if __name__ == "__main__":
    main()
