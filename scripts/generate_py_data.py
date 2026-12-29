"""Seeded datasets for the Python problems (public/data/py/*.csv).

Each generator plants a known structure so tasks have checkable answers.
Run:  python scripts/generate_py_data.py
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "public" / "data" / "py"


def ad_sales(rng: np.random.Generator) -> pd.DataFrame:
    """Weekly sales against spend in three channels (linear, plus noise)."""
    n = 104
    search = rng.uniform(20, 80, n).round(2)
    social = rng.uniform(10, 60, n).round(2)
    tv = rng.uniform(0, 120, n).round(2)
    promo = rng.integers(0, 2, n)
    sales = 300 + 3.2 * search + 1.8 * social + 0.9 * tv + 45 * promo + rng.normal(0, 25, n)
    weeks = pd.date_range("2023-01-02", periods=n, freq="W-MON")
    return pd.DataFrame(
        {"week": weeks.strftime("%Y-%m-%d"), "search": search, "social": social, "tv": tv, "promo": promo, "sales": sales.round(2)}
    )


def churn(rng: np.random.Generator) -> pd.DataFrame:
    """Subscriber churn with a logistic ground truth, some missing values and a leaky column."""
    n = 3000
    tenure = rng.integers(1, 60, n)
    orders_90d = rng.poisson(4, n)
    support = rng.poisson(0.6, n)
    plan = rng.choice(["basic", "plus", "pro"], n, p=[0.5, 0.35, 0.15])
    discount = rng.integers(0, 2, n)
    logit = 0.8 - 0.05 * tenure - 0.35 * orders_90d + 0.55 * support + np.where(plan == "pro", -0.6, 0) + 0.4 * discount
    p = 1 / (1 + np.exp(-logit))
    churned = (rng.random(n) < p).astype(int)
    df = pd.DataFrame(
        {
            "customer_id": np.arange(1, n + 1),
            "tenure_months": tenure,
            "orders_90d": orders_90d.astype(float),
            "support_tickets": support,
            "plan": plan,
            "on_discount": discount,
            "cancel_reason_code": np.where(churned == 1, rng.choice(["price", "service", "moved"], n), ""),
            "churned": churned,
        }
    )
    miss = rng.random(n) < 0.04
    df.loc[miss, "orders_90d"] = np.nan
    return df


def conversions(rng: np.random.Generator) -> pd.DataFrame:
    """User-level A/B data with pre-period spend (for CUPED) and a small real lift."""
    n = 8000
    variant = rng.choice(["control", "treatment"], n)
    pre = rng.gamma(2.0, 15.0, n).round(2)
    lift = np.where(variant == "treatment", 1.5, 0.0)
    post = np.clip(0.6 * pre + 8 + lift + rng.normal(0, 12, n), 0, None).round(2)
    converted = (rng.random(n) < (0.10 + np.where(variant == "treatment", 0.012, 0))).astype(int)
    return pd.DataFrame({"user_id": np.arange(1, n + 1), "variant": variant, "pre_spend": pre, "post_spend": post, "converted": converted})


def media_daily(rng: np.random.Generator) -> pd.DataFrame:
    """Daily spend and incremental conversions for one channel with adstock and Hill saturation."""
    n = 200
    spend = np.clip(rng.gamma(2.0, 400.0, n), 0, None)
    spend[rng.random(n) < 0.15] = 0
    decay, half, slope, beta = 0.55, 900.0, 1.6, 420.0
    ad = np.zeros(n)
    for t in range(n):
        ad[t] = spend[t] + (decay * ad[t - 1] if t else 0)
    resp = beta * ad**slope / (ad**slope + half**slope)
    conv = 50 + resp + rng.normal(0, 6, n)
    days = pd.date_range("2024-01-01", periods=n, freq="D")
    return pd.DataFrame({"date": days.strftime("%Y-%m-%d"), "spend": spend.round(2), "conversions": conv.round(2)})


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    gens = {
        "ad_sales": (ad_sales, 11),
        "churn": (churn, 12),
        "conversions": (conversions, 13),
        "media_daily": (media_daily, 14),
    }
    for name, (fn, seed) in gens.items():
        df = fn(np.random.default_rng(seed))
        df.to_csv(OUT / f"{name}.csv", index=False)
        print(f"{name}: {len(df)} rows")


if __name__ == "__main__":
    main()
