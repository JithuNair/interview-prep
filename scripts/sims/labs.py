"""Seeded simulators for the ten Case Room labs.

Each `sim_*` function plants known effects, returns {file_name: DataFrame} and a
`truth` dict. `scripts/generate_cases.py` writes the CSVs to public/data/py/ and the
planted truth to content/cases/truth.json, which the case answers are checked against.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


def adstock(x: np.ndarray, decay: float) -> np.ndarray:
    out = np.empty(len(x))
    carry = 0.0
    for i, v in enumerate(x):
        carry = v + decay * carry
        out[i] = carry
    return out


def hill(x: np.ndarray, half: float, slope: float = 1.0) -> np.ndarray:
    return x**slope / (x**slope + half**slope)


# 1. MMM recovery: five channels with adstock, saturation and seasonality.
def sim_mmm_recovery(seed: int = 101):
    rng = np.random.default_rng(seed)
    n = 156
    weeks = pd.date_range("2022-01-03", periods=n, freq="W-MON")
    t = np.arange(n)
    season = 1 + 0.18 * np.sin(2 * np.pi * t / 52) + 0.08 * np.cos(4 * np.pi * t / 52)
    params = {
        #           decay, half,   beta,  mean spend
        "tv":      (0.70, 60_000, 260_000, 45_000),
        "search":  (0.20, 25_000, 210_000, 22_000),
        "social":  (0.40, 30_000, 140_000, 20_000),
        "display": (0.30, 20_000, 45_000, 12_000),
        "radio":   (0.50, 15_000, 40_000, 8_000),
    }
    data = {"week": weeks.strftime("%Y-%m-%d")}
    contrib = {}
    for ch, (decay, half, beta, mean) in params.items():
        on = rng.random(n) < (0.55 if ch in ("tv", "radio") else 0.9)
        spend = np.where(on, rng.gamma(4.0, mean / 4.0, n), 0.0).round(0)
        data[ch] = spend
        contrib[ch] = beta * hill(adstock(spend, decay), half)
    base = 400_000 * season + 600 * t
    sales = base + sum(contrib.values()) + rng.normal(0, 12_000, n)
    df = pd.DataFrame(data)
    df["sales"] = sales.round(0)
    truth = {}
    for ch in params:
        truth[f"roi_{ch}"] = float(contrib[ch].sum() / df[ch].sum())
    total_media = sum(c.sum() for c in contrib.values())
    truth["media_share"] = float(total_media / sales.sum())
    truth["params"] = {ch: {"decay": p[0], "half": p[1], "beta": p[2]} for ch, p in params.items()}
    return {"case_mmm_weekly.csv": df}, truth


# 2. Collinear channels: search and shopping always move together.
def sim_collinear(seed: int = 102):
    rng = np.random.default_rng(seed)
    n = 104
    weeks = pd.date_range("2023-01-02", periods=n, freq="W-MON")
    plan = rng.gamma(5.0, 4_000.0, n)
    search = (plan * rng.normal(1.0, 0.04, n)).round(0)
    shopping = (0.6 * plan * rng.normal(1.0, 0.04, n)).round(0)
    video = rng.gamma(3.0, 5_000.0, n).round(0)
    b_search, b_shopping, b_video = 2.2, 1.6, 0.9
    sales = 150_000 + b_search * search + b_shopping * shopping + b_video * video + rng.normal(0, 9_000, n)
    df = pd.DataFrame({"week": weeks.strftime("%Y-%m-%d"), "search": search, "shopping": shopping, "video": video, "sales": sales.round(0)})
    lift = pd.DataFrame({"channel": ["search"], "test_weeks": [6], "incremental_sales_per_dollar": [2.2], "ci_low": [1.8], "ci_high": [2.6]})
    truth = {"b_search": b_search, "b_shopping": b_shopping, "b_video": b_video,
             "combined_per_dollar": float((b_search * search.sum() + b_shopping * shopping.sum()) / (search.sum() + shopping.sum()))}
    return {"case_collinear_weekly.csv": df, "case_collinear_lift_test.csv": lift}, truth


# 3. User-level holdout with a pre-period covariate (CUPED).
def sim_cuped_holdout(seed: int = 105):
    rng = np.random.default_rng(seed)
    n = 20_000
    group = np.where(rng.random(n) < 0.5, "treatment", "holdout")
    pre = rng.gamma(1.6, 25.0, n)
    true_lift = 2.0
    post = np.clip(5 + 0.8 * pre + np.where(group == "treatment", true_lift, 0.0) + rng.normal(0, 18, n), 0, None)
    df = pd.DataFrame({"user_id": np.arange(1, n + 1), "group": group, "pre_spend": pre.round(2), "post_spend": post.round(2)})
    return {"case_cuped_users.csv": df}, {"true_lift_per_user": true_lift}


# 4. Geo-lift across 20 markets, analysed with synthetic control.
def sim_geo_lift(seed: int = 104):
    rng = np.random.default_rng(seed)
    markets = [f"G{i:02d}" for i in range(1, 21)]
    treated = ["G03", "G08", "G14", "G19"]
    n_pre, n_test = 52, 8
    n = n_pre + n_test
    t = np.arange(n)
    common = 1 + 0.12 * np.sin(2 * np.pi * t / 52) + 0.004 * t
    factors = rng.normal(0, 1, (2, n)).cumsum(axis=1) * 0.01
    rows = []
    lift = 0.06
    incr_total = 0.0
    for m in markets:
        size = rng.uniform(40_000, 160_000)
        load = rng.normal(0, 1, 2)
        y = size * (common + load @ factors) * (1 + rng.normal(0, 0.015, n))
        if m in treated:
            extra = y[n_pre:] * lift
            incr_total += extra.sum()
            y = y.copy()
            y[n_pre:] += extra
        for i in range(n):
            rows.append((m, i + 1, "test" if i >= n_pre else "pre", int(m in treated), round(float(y[i]), 2)))
    df = pd.DataFrame(rows, columns=["market", "week", "period", "treated", "sales"])
    return {"case_geo_sales.csv": df}, {"lift_pct": lift, "incremental_sales": float(incr_total), "treated": treated}


# 5. Calibrating an MMM with a lift test: social spend follows unobserved demand.
def sim_calibration(seed: int = 105):
    rng = np.random.default_rng(seed)
    n = 130
    weeks = pd.date_range("2023-01-02", periods=n, freq="W-MON")
    t = np.arange(n)
    demand = 30_000 * np.sin(2 * np.pi * t / 52) + rng.normal(0, 6_000, n)  # unobserved
    social = np.clip(20_000 + 0.5 * demand + rng.normal(0, 4_000, n), 1_000, None).round(0)
    search = rng.gamma(6.0, 3_000.0, n).round(0)
    b_social, b_search = 1.5, 2.4
    quarter = ((weeks.month - 1) // 3 + 1).astype(int)
    sales = 200_000 + demand + b_social * social + b_search * search + rng.normal(0, 7_000, n)
    df = pd.DataFrame({"week": weeks.strftime("%Y-%m-%d"), "quarter": quarter, "social": social, "search": search, "sales": sales.round(0)})
    lift = pd.DataFrame({"channel": ["social"], "incremental_sales_per_dollar": [1.5], "ci_low": [1.2], "ci_high": [1.8]})
    return {"case_calibration_weekly.csv": df, "case_calibration_lift_test.csv": lift}, {"b_social": b_social, "b_search": b_search}


# 6. Platform ROAS versus incremental ROAS.
def sim_platform_vs_incremental(seed: int = 109):
    rng = np.random.default_rng(seed)
    n = 80_000
    group = np.where(rng.random(n) < 0.7, "exposed", "holdout")
    intent = rng.random(n)
    base_p = 0.02 + 0.10 * intent
    p = base_p + np.where(group == "exposed", 0.008, 0.0)
    purchased = rng.random(n) < p
    revenue = np.where(purchased, rng.gamma(16.0, 3.75, n), 0.0).round(2)
    # The platform claims any purchase by an exposed user who saw an ad (high intent users see more ads).
    saw_ad = (group == "exposed") & (rng.random(n) < 0.35 + 0.5 * intent)
    attributed = purchased & saw_ad
    spend_total = 30_000.0
    df = pd.DataFrame({"user_id": np.arange(1, n + 1), "group": group, "saw_ad": saw_ad.astype(int), "purchased": purchased.astype(int),
                       "revenue": revenue, "platform_attributed": attributed.astype(int)})
    spend = pd.DataFrame({"campaign": ["prospecting_social"], "spend": [spend_total]})
    exposed = group == "exposed"
    true_incr = 0.008 * exposed.sum() * 60.0  # mean revenue per purchase = 16 * 3.75
    return {"case_platform_users.csv": df, "case_platform_spend.csv": spend}, {"true_iroas": float(true_incr / spend_total)}


# 7. Budget reallocation with marginal ROI.
def sim_budget(seed: int = 107):
    rng = np.random.default_rng(seed)
    chans = ["search", "social", "video", "display"]
    beta = (np.array([180_000, 140_000, 220_000, 50_000.0]) * rng.uniform(0.9, 1.1, 4)).round(-3)
    half = (np.array([30_000, 40_000, 90_000, 15_000.0]) * rng.uniform(0.9, 1.1, 4)).round(-3)
    spend = np.array([55_000, 25_000, 30_000, 30_000.0])
    df = pd.DataFrame({"channel": chans, "current_spend": spend, "beta": beta, "half": half})
    return {"case_budget_curves.csv": df}, {"total_budget": float(spend.sum())}


# 8. Uplift targeting with planted heterogeneous effects.
def sim_uplift(seed: int = 108):
    rng = np.random.default_rng(seed)
    n = 60_000
    segment = rng.choice(["new", "lapsed", "loyal", "deal_seeker"], n, p=[0.3, 0.25, 0.3, 0.15])
    treated = rng.random(n) < 0.5
    base = {"new": 0.05, "lapsed": 0.03, "loyal": 0.20, "deal_seeker": 0.08}
    uplift = {"new": 0.025, "lapsed": 0.04, "loyal": 0.0, "deal_seeker": -0.01}
    p = np.array([base[s] for s in segment]) + treated * np.array([uplift[s] for s in segment])
    converted = rng.random(n) < p
    df = pd.DataFrame({"customer_id": np.arange(1, n + 1), "segment": segment, "treated": treated.astype(int), "converted": converted.astype(int)})
    return {"case_uplift_customers.csv": df}, {f"uplift_{k}": v for k, v in uplift.items()}


# 9. Funnel drop-off root cause.
def sim_funnel(seed: int = 109):
    rng = np.random.default_rng(seed)
    days = pd.date_range("2025-04-01", periods=42, freq="D")
    rows = []
    break_day = 24  # 1-based day number when the bug ships
    lost = 0.0
    for d_i, day in enumerate(days, start=1):
        for platform, version, share in [("web", "-", 0.45), ("ios", "7.4", 0.25), ("android", "5.1", 0.15), ("android", "5.2", 0.15)]:
            if version == "5.2" and d_i < 15:
                share_eff = 0.0  # 5.2 rolls out on day 15
            else:
                share_eff = share
            if version == "5.1" and d_i >= 15:
                share_eff = share * 0.2
            sessions = rng.poisson(40_000 * share_eff * (1.1 if day.weekday() >= 5 else 1.0))
            views = rng.binomial(sessions, 0.62)
            carts = rng.binomial(views, 0.21)
            checkouts = rng.binomial(carts, 0.55)
            p_order = 0.78
            if version == "5.2" and d_i >= break_day:
                p_order = 0.48
                lost += checkouts * (0.78 - 0.48)
            orders = rng.binomial(checkouts, p_order)
            rows.append((day.strftime("%Y-%m-%d"), d_i, platform, version, sessions, views, carts, checkouts, orders))
    df = pd.DataFrame(rows, columns=["date", "day_number", "platform", "app_version", "sessions", "product_views", "add_to_carts", "checkouts", "orders"])
    n_after = len(days) - break_day + 1
    return {"case_funnel_daily.csv": df}, {"break_day": break_day, "lost_orders_per_day": float(lost / n_after)}


# 10. Multi-country rollout test design.
def sim_test_design(seed: int = 110):
    rng = np.random.default_rng(seed)
    countries = ["IN", "ID", "BR", "MX", "DE", "AE"]
    traffic = rng.integers(3_000, 60_000, len(countries))
    base = rng.uniform(0.03, 0.12, len(countries)).round(4)
    df = pd.DataFrame({"country": countries, "daily_eligible_users": traffic, "baseline_conversion": base})
    return {"case_design_countries.csv": df}, {"note": "answers are computed from the inputs"}


ALL = {
    "case-d3-mmm-recovery": sim_mmm_recovery,
    "case-d3-collinear-channels": sim_collinear,
    "case-d2-cuped-holdout": sim_cuped_holdout,
    "case-d2-geo-lift-synthetic-control": sim_geo_lift,
    "case-d3-mmm-lift-calibration": sim_calibration,
    "case-d2-platform-vs-incremental-roas": sim_platform_vs_incremental,
    "case-d4-budget-reallocation": sim_budget,
    "case-d4-uplift-targeting": sim_uplift,
    "case-d4-funnel-root-cause": sim_funnel,
    "case-d4-multi-country-test-design": sim_test_design,
}
