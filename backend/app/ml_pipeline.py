from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

from app.data_generator import (
    ACTIVE_CSV_PATH,
    HIST_CSV_PATH,
    SHIPPING_MODES,
    estimate_shipping_cost,
    estimate_sla_penalty,
    generate_datasets,
)

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
MODEL_PATH = MODELS_DIR / "xgb_late_delivery.joblib"
METRICS_PATH = MODELS_DIR / "model_metrics.json"

NUMERIC_FEATURES = [
    "distance_km",
    "warehouse_load_pct",
    "order_weight_kg",
    "sla_days",
    "order_value_usd",
]
CATEGORICAL_FEATURES = [
    "shipping_mode",
    "carrier",
    "season",
    "weather_severity",
    "product_category",
]
ALL_FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES

FRIENDLY_FEATURE_NAMES = {
    "distance_km": "Route Distance (km)",
    "warehouse_load_pct": "Warehouse Load (%)",
    "order_weight_kg": "Shipment Weight (kg)",
    "sla_days": "Contracted SLA Window (days)",
    "order_value_usd": "Order Value ($)",
    "shipping_mode": "Shipping Mode",
    "carrier": "Carrier Partner",
    "season": "Quarter / Season",
    "weather_severity": "Weather Severity",
    "product_category": "Product Category",
}

NEUTRAL_BASELINE = {
    "distance_km": 1400.0,
    "shipping_mode": "First Class",
    "carrier": "UPS Supply Chain",
    "warehouse_load_pct": 65.0,
    "season": "Q2 Spring",
    "weather_severity": "Clear",
    "product_category": "Latitude Laptops",
    "order_weight_kg": 75.0,
    "sla_days": 4,
    "order_value_usd": 12000.0,
}

_MODEL_CACHE: Pipeline | None = None
_METRICS_CACHE: dict[str, Any] | None = None


def _aggregate_feature_importances(pipeline: Pipeline) -> list[dict[str, Any]]:
    pre: ColumnTransformer = pipeline.named_steps["preprocessor"]
    clf: XGBClassifier = pipeline.named_steps["classifier"]
    feature_names = pre.get_feature_names_out()
    importances = clf.feature_importances_

    grouped: dict[str, float] = {f: 0.0 for f in ALL_FEATURES}
    for raw_name, imp in zip(feature_names, importances):
        # Names look like 'num__distance_km' or 'cat__shipping_mode_Standard Class'
        clean = raw_name.split("__", 1)[-1]
        matched = next((f for f in ALL_FEATURES if clean == f or clean.startswith(f + "_")), None)
        if matched:
            grouped[matched] += float(imp)

    total = sum(grouped.values()) or 1.0
    result = [
        {
            "feature": k,
            "label": FRIENDLY_FEATURE_NAMES.get(k, k),
            "importance_pct": round(100.0 * v / total, 2),
        }
        for k, v in grouped.items()
    ]
    result.sort(key=lambda x: x["importance_pct"], reverse=True)
    return result


def train_and_save_model(force_regen: bool = False) -> dict[str, Any]:
    global _MODEL_CACHE, _METRICS_CACHE
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    generate_datasets(force=force_regen)

    df = pd.read_csv(HIST_CSV_PATH)
    X = df[ALL_FEATURES]
    y = df["is_late"].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
        ]
    )

    clf = XGBClassifier(
        n_estimators=180,
        max_depth=5,
        learning_rate=0.07,
        subsample=0.85,
        colsample_bytree=0.85,
        eval_metric="logloss",
        random_state=42,
        n_jobs=1,
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("classifier", clf),
        ]
    )
    pipeline.fit(X_train, y_train)

    y_prob = pipeline.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    fpr, tpr, _ = roc_curve(y_test, y_prob)
    # Downsample ROC curve to 25 evenly spaced points for crisp UI rendering
    indices = np.linspace(0, len(fpr) - 1, min(25, len(fpr)), dtype=int)
    roc_points = [
        {"fpr": round(float(fpr[i]), 3), "tpr": round(float(tpr[i]), 3)}
        for i in indices
    ]

    cm = confusion_matrix(y_test, y_pred)
    metrics = {
        "model_type": "XGBClassifier (Gradient Boosted Trees)",
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "positive_rate_pct": round(float(y.mean() * 100), 2),
        "roc_auc": round(float(roc_auc_score(y_test, y_prob)), 4),
        "pr_auc": round(float(average_precision_score(y_test, y_prob)), 4),
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred)), 4),
        "recall": round(float(recall_score(y_test, y_pred)), 4),
        "f1_score": round(float(f1_score(y_test, y_pred)), 4),
        "confusion_matrix": {
            "tn": int(cm[0, 0]),
            "fp": int(cm[0, 1]),
            "fn": int(cm[1, 0]),
            "tp": int(cm[1, 1]),
        },
        "roc_curve": roc_points,
        "feature_importances": _aggregate_feature_importances(pipeline),
    }

    joblib.dump(pipeline, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    _MODEL_CACHE = pipeline
    _METRICS_CACHE = metrics
    return metrics


def ensure_model_loaded() -> tuple[Pipeline, dict[str, Any]]:
    global _MODEL_CACHE, _METRICS_CACHE
    if _MODEL_CACHE is not None and _METRICS_CACHE is not None:
        return _MODEL_CACHE, _METRICS_CACHE

    if not MODEL_PATH.exists() or not METRICS_PATH.exists() or not ACTIVE_CSV_PATH.exists():
        metrics = train_and_save_model(force_regen=False)
        return _MODEL_CACHE, metrics  # type: ignore[return-value]

    _MODEL_CACHE = joblib.load(MODEL_PATH)
    _METRICS_CACHE = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return _MODEL_CACHE, _METRICS_CACHE


def _risk_tier(prob: float) -> str:
    if prob >= 0.70:
        return "Critical"
    if prob >= 0.45:
        return "High"
    if prob >= 0.25:
        return "Medium"
    return "Low"


def _compute_local_risk_drivers(pipeline: Pipeline, features: dict[str, Any], actual_prob: float) -> list[dict[str, Any]]:
    """Measure marginal impact of each feature by substituting a neutral baseline value."""
    drivers: list[dict[str, Any]] = []
    # Batch all single-feature perturbations in one predict_proba call for speed
    perturbed_rows = []
    tested_cols = [
        "shipping_mode",
        "warehouse_load_pct",
        "weather_severity",
        "distance_km",
        "sla_days",
        "carrier",
        "season",
    ]
    for col in tested_cols:
        copy_row = {k: features[k] for k in ALL_FEATURES}
        copy_row[col] = NEUTRAL_BASELINE[col]
        perturbed_rows.append(copy_row)

    probs = pipeline.predict_proba(pd.DataFrame(perturbed_rows))[:, 1]
    for col, base_p in zip(tested_cols, probs):
        impact_pct = round(float((actual_prob - base_p) * 100.0), 2)
        drivers.append(
            {
                "feature": FRIENDLY_FEATURE_NAMES.get(col, col),
                "current_value": str(features[col]),
                "impact_pct": impact_pct,
            }
        )
    drivers.sort(key=lambda d: abs(d["impact_pct"]), reverse=True)
    return drivers


def predict_shipment(features: dict[str, Any], include_drivers: bool = True) -> dict[str, Any]:
    pipeline, _ = ensure_model_loaded()
    row_df = pd.DataFrame([{k: features[k] for k in ALL_FEATURES}])
    prob = float(pipeline.predict_proba(row_df)[0, 1])

    shipping_cost = estimate_shipping_cost(
        features["distance_km"],
        features["order_weight_kg"],
        features["shipping_mode"],
        features["carrier"],
        features["season"],
    )
    sla_penalty = estimate_sla_penalty(
        features["order_value_usd"],
        features["product_category"],
    )
    expected_penalty = round(prob * sla_penalty, 2)
    total_expected_cost = round(shipping_cost + expected_penalty, 2)

    out = {
        "delay_probability": round(prob, 4),
        "delay_probability_pct": round(prob * 100.0, 1),
        "risk_tier": _risk_tier(prob),
        "estimated_shipping_cost_usd": shipping_cost,
        "sla_penalty_if_late_usd": sla_penalty,
        "expected_sla_penalty_usd": expected_penalty,
        "total_expected_cost_usd": total_expected_cost,
    }
    if include_drivers:
        out["risk_drivers"] = _compute_local_risk_drivers(pipeline, features, prob)
    return out


def simulate_what_if(baseline: dict[str, Any], simulated: dict[str, Any]) -> dict[str, Any]:
    pipeline, _ = ensure_model_loaded()

    base_res = predict_shipment(baseline, include_drivers=False)
    sim_res = predict_shipment(simulated, include_drivers=True)

    # 1. Mode trade-off across all 4 shipping modes keeping simulated order parameters fixed
    mode_rows = [{**{k: simulated[k] for k in ALL_FEATURES}, "shipping_mode": m} for m in SHIPPING_MODES]
    mode_probs = pipeline.predict_proba(pd.DataFrame(mode_rows))[:, 1]
    sla_pen = estimate_sla_penalty(simulated["order_value_usd"], simulated["product_category"])

    mode_tradeoff: list[dict[str, Any]] = []
    for mode, p in zip(SHIPPING_MODES, mode_probs):
        ship_c = estimate_shipping_cost(
            simulated["distance_km"],
            simulated["order_weight_kg"],
            mode,
            simulated["carrier"],
            simulated["season"],
        )
        exp_pen = round(float(p) * sla_pen, 2)
        tot_c = round(ship_c + exp_pen, 2)
        mode_tradeoff.append(
            {
                "shipping_mode": mode,
                "delay_probability_pct": round(float(p) * 100.0, 1),
                "shipping_cost_usd": ship_c,
                "expected_sla_penalty_usd": exp_pen,
                "total_expected_cost_usd": tot_c,
                "is_optimal": False,
            }
        )

    best_idx = min(range(len(mode_tradeoff)), key=lambda i: mode_tradeoff[i]["total_expected_cost_usd"])
    mode_tradeoff[best_idx]["is_optimal"] = True
    optimal_mode = mode_tradeoff[best_idx]["shipping_mode"]

    # 2. Warehouse load sweep (40% to 95%) comparing Baseline vs Simulated configuration
    loads = list(range(40, 100, 5))
    sweep_base_rows = [{**{k: baseline[k] for k in ALL_FEATURES}, "warehouse_load_pct": float(l)} for l in loads]
    sweep_sim_rows = [{**{k: simulated[k] for k in ALL_FEATURES}, "warehouse_load_pct": float(l)} for l in loads]
    sweep_base_probs = pipeline.predict_proba(pd.DataFrame(sweep_base_rows))[:, 1]
    sweep_sim_probs = pipeline.predict_proba(pd.DataFrame(sweep_sim_rows))[:, 1]

    warehouse_sweep = [
        {
            "warehouse_load_pct": l,
            "baseline_risk_pct": round(float(bp) * 100.0, 1),
            "simulated_risk_pct": round(float(sp) * 100.0, 1),
        }
        for l, bp, sp in zip(loads, sweep_base_probs, sweep_sim_probs)
    ]

    prob_delta_pct = round(sim_res["delay_probability_pct"] - base_res["delay_probability_pct"], 1)
    cost_delta = round(sim_res["estimated_shipping_cost_usd"] - base_res["estimated_shipping_cost_usd"], 2)
    penalty_savings = round(base_res["expected_sla_penalty_usd"] - sim_res["expected_sla_penalty_usd"], 2)
    net_savings = round(base_res["total_expected_cost_usd"] - sim_res["total_expected_cost_usd"], 2)

    if net_savings > 25:
        rec = (
            f"Recommended Intervention: Switching to {simulated['shipping_mode']} cuts delay risk by "
            f"{abs(prob_delta_pct):.1f} pts and yields ${net_savings:,.2f} in net expected savings after freight upgrade."
        )
    elif prob_delta_pct < -10:
        rec = (
            f"SLA Protection Trade-Off: Delay risk drops {abs(prob_delta_pct):.1f} pts at an extra net expected cost "
            f"of ${abs(net_savings):,.2f}. Lowest total-cost option is {optimal_mode}."
        )
    else:
        rec = (
            f"Economically Optimal Mode is {optimal_mode} (${mode_tradeoff[best_idx]['total_expected_cost_usd']:,.2f} "
            f"total expected cost at {mode_tradeoff[best_idx]['delay_probability_pct']:.1f}% risk)."
        )

    return {
        "baseline": base_res,
        "simulated": sim_res,
        "deltas": {
            "delay_probability_delta_pct": prob_delta_pct,
            "shipping_cost_delta_usd": cost_delta,
            "expected_penalty_savings_usd": penalty_savings,
            "net_economic_savings_usd": net_savings,
            "optimal_mode": optimal_mode,
            "recommendation": rec,
        },
        "mode_tradeoff_curve": mode_tradeoff,
        "warehouse_load_sweep": warehouse_sweep,
    }


def get_scored_active_orders() -> list[dict[str, Any]]:
    pipeline, _ = ensure_model_loaded()
    df = pd.read_csv(ACTIVE_CSV_PATH)
    probs = pipeline.predict_proba(df[ALL_FEATURES])[:, 1]

    records = df.to_dict(orient="records")
    for rec, p in zip(records, probs):
        ship_c = estimate_shipping_cost(
            rec["distance_km"],
            rec["order_weight_kg"],
            rec["shipping_mode"],
            rec["carrier"],
            rec["season"],
        )
        sla_pen = estimate_sla_penalty(rec["order_value_usd"], rec["product_category"])
        rec["delay_probability"] = round(float(p), 4)
        rec["delay_probability_pct"] = round(float(p) * 100.0, 1)
        rec["risk_tier"] = _risk_tier(float(p))
        rec["estimated_shipping_cost_usd"] = ship_c
        rec["sla_penalty_if_late_usd"] = sla_pen
        rec["expected_sla_penalty_usd"] = round(float(p) * sla_pen, 2)

    records.sort(key=lambda r: r["delay_probability"], reverse=True)
    return records
