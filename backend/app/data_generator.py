from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"
HIST_CSV_PATH = SAMPLE_DIR / "historical_shipments.csv"
ACTIVE_CSV_PATH = SAMPLE_DIR / "active_orders.csv"

SHIPPING_MODES = ["Standard Class", "Second Class", "First Class", "Air Freight"]
CARRIERS = [
    "FedEx Freight",
    "UPS Supply Chain",
    "DHL Global",
    "XPO Logistics",
    "Maersk Regional",
]
SEASONS = ["Q1 Winter", "Q2 Spring", "Q3 Back-to-School", "Q4 Peak Holiday"]
WEATHER_LEVELS = ["Clear", "Rain/Wind", "Storm", "Severe"]
PRODUCT_CATEGORIES = [
    "Enterprise Servers",
    "Latitude Laptops",
    "PowerEdge Storage",
    "Monitors & Peripherals",
    "Networking Gear",
]

MODE_SPEED_RISK = {
    "Standard Class": 1.65,
    "Second Class": 0.45,
    "First Class": -0.85,
    "Air Freight": -3.45,
}

CARRIER_RISK = {
    "DHL Global": -0.30,
    "FedEx Freight": -0.15,
    "UPS Supply Chain": 0.05,
    "Maersk Regional": 0.30,
    "XPO Logistics": 0.45,
}

WEATHER_RISK = {
    "Clear": -0.50,
    "Rain/Wind": 0.25,
    "Storm": 0.90,
    "Severe": 1.45,
}

SEASON_RISK = {
    "Q1 Winter": 0.20,
    "Q2 Spring": -0.25,
    "Q3 Back-to-School": 0.30,
    "Q4 Peak Holiday": 0.65,
}

CATEGORY_PENALTY_RATE = {
    "Enterprise Servers": 0.14,
    "PowerEdge Storage": 0.13,
    "Networking Gear": 0.11,
    "Latitude Laptops": 0.09,
    "Monitors & Peripherals": 0.07,
}


def estimate_shipping_cost(
    distance_km: float,
    order_weight_kg: float,
    shipping_mode: str,
    carrier: str,
    season: str,
) -> float:
    base_fee = {
        "Standard Class": 38.0,
        "Second Class": 65.0,
        "First Class": 125.0,
        "Air Freight": 285.0,
    }.get(shipping_mode, 65.0)

    per_km_rate = {
        "Standard Class": 0.032,
        "Second Class": 0.048,
        "First Class": 0.082,
        "Air Freight": 0.165,
    }.get(shipping_mode, 0.048)

    per_kg_rate = {
        "Standard Class": 0.45,
        "Second Class": 0.65,
        "First Class": 1.15,
        "Air Freight": 2.40,
    }.get(shipping_mode, 0.65)

    carrier_mult = {
        "DHL Global": 1.08,
        "FedEx Freight": 1.05,
        "UPS Supply Chain": 1.00,
        "Maersk Regional": 0.94,
        "XPO Logistics": 0.91,
    }.get(carrier, 1.0)

    peak_mult = 1.14 if "Q4" in season else (1.06 if "Q3" in season else 1.0)
    raw = (base_fee + distance_km * per_km_rate + order_weight_kg * per_kg_rate) * carrier_mult * peak_mult
    return round(float(raw), 2)


def estimate_sla_penalty(order_value_usd: float, product_category: str) -> float:
    rate = CATEGORY_PENALTY_RATE.get(product_category, 0.10)
    return round(float(order_value_usd * rate), 2)


def _true_delay_logit(row: dict[str, Any]) -> float:
    dist_term = (row["distance_km"] - 1800.0) / 1650.0
    load_term = ((row["warehouse_load_pct"] - 70.0) / 15.0) * 0.95
    if row["warehouse_load_pct"] >= 85:
        load_term += 0.45
    sla_term = (3.5 - row["sla_days"]) * 0.55
    weight_term = (row["order_weight_kg"] - 80.0) / 220.0

    # Interaction: long distance + standard class amplifies delay nonlinearly
    interaction = 0.0
    if row["shipping_mode"] == "Standard Class" and row["distance_km"] > 2200:
        interaction += 0.65
    if row["shipping_mode"] == "Air Freight" and (row["weather_severity"] in ("Storm", "Severe") or row["warehouse_load_pct"] >= 80):
        interaction -= 0.95  # Air freight bypasses LTL ground hub congestion & storm backlogs

    logit = (
        -1.05
        + dist_term
        + load_term
        + sla_term
        + weight_term
        + MODE_SPEED_RISK.get(row["shipping_mode"], 0.0)
        + CARRIER_RISK.get(row["carrier"], 0.0)
        + WEATHER_RISK.get(row["weather_severity"], 0.0)
        + SEASON_RISK.get(row["season"], 0.0)
        + interaction
    )
    return logit


def generate_datasets(force: bool = False) -> tuple[Path, Path]:
    """Generate deterministic historical training shipments (6,000 rows) and 40 active orders."""
    SAMPLE_DIR.mkdir(parents=True, exist_ok=True)
    if HIST_CSV_PATH.exists() and ACTIVE_CSV_PATH.exists() and not force:
        return HIST_CSV_PATH, ACTIVE_CSV_PATH

    rng = np.random.default_rng(42)
    n_hist = 6000

    hist_rows: list[dict[str, Any]] = []
    for i in range(n_hist):
        mode = str(rng.choice(SHIPPING_MODES, p=[0.42, 0.25, 0.20, 0.13]))
        carrier = str(rng.choice(CARRIERS, p=[0.24, 0.24, 0.20, 0.17, 0.15]))
        season = str(rng.choice(SEASONS, p=[0.22, 0.23, 0.27, 0.28]))
        weather = str(rng.choice(WEATHER_LEVELS, p=[0.52, 0.27, 0.14, 0.07]))
        category = str(rng.choice(PRODUCT_CATEGORIES))

        distance_km = float(np.round(rng.uniform(180, 5800), 1))
        warehouse_load = float(np.round(np.clip(rng.normal(72, 14), 35, 99), 1))
        weight_kg = float(np.round(rng.uniform(5, 420), 1))
        sla_days = int(
            rng.choice([1, 2, 3, 4, 5, 6], p=[0.08, 0.22, 0.30, 0.22, 0.12, 0.06])
        )
        order_value = float(np.round(rng.uniform(1800, 48000), 2))

        feat = {
            "distance_km": distance_km,
            "shipping_mode": mode,
            "carrier": carrier,
            "warehouse_load_pct": warehouse_load,
            "season": season,
            "weather_severity": weather,
            "product_category": category,
            "order_weight_kg": weight_kg,
            "sla_days": sla_days,
            "order_value_usd": order_value,
        }
        logit = _true_delay_logit(feat) + float(rng.normal(0, 0.35))
        prob = 1.0 / (1.0 + math.exp(-logit))
        is_late = int(rng.random() < prob)
        feat["is_late"] = is_late
        hist_rows.append(feat)

    pd.DataFrame(hist_rows).to_csv(HIST_CSV_PATH, index=False)

    # Generate 40 realistic active orders spanning high-risk to low-risk scenarios
    customers = [
        "Apex Cloud Systems",
        "JPMorgan Infrastructure",
        "Mayo Clinic IT",
        "Texas State University",
        "Siemens Mobility",
        "Barclays Ops",
        "Lockheed Digital",
        "NTT Data APJ",
        "Chevron Core Tech",
        "Target Supply Corp",
    ]
    hubs = ["Austin TX Hub", "Nashville TN Hub", "Rotterdam EU Hub", "Singapore APJ Hub"]
    cities = [
        "New York, NY",
        "Chicago, IL",
        "Seattle, WA",
        "Frankfurt, DE",
        "London, UK",
        "Tokyo, JP",
        "Toronto, CA",
        "Dallas, TX",
    ]

    active_rows: list[dict[str, Any]] = []
    # Seed first 3 orders as clear high-risk showcase orders for immediate simulator demo
    showcase_orders = [
        {
            "distance_km": 3450.0,
            "shipping_mode": "Standard Class",
            "carrier": "XPO Logistics",
            "warehouse_load_pct": 91.0,
            "season": "Q4 Peak Holiday",
            "weather_severity": "Storm",
            "product_category": "Enterprise Servers",
            "order_weight_kg": 240.0,
            "sla_days": 3,
            "order_value_usd": 38500.0,
        },
        {
            "distance_km": 2890.0,
            "shipping_mode": "Standard Class",
            "carrier": "Maersk Regional",
            "warehouse_load_pct": 87.0,
            "season": "Q3 Back-to-School",
            "weather_severity": "Rain/Wind",
            "product_category": "PowerEdge Storage",
            "order_weight_kg": 185.0,
            "sla_days": 3,
            "order_value_usd": 29200.0,
        },
        {
            "distance_km": 4120.0,
            "shipping_mode": "Second Class",
            "carrier": "UPS Supply Chain",
            "warehouse_load_pct": 89.0,
            "season": "Q4 Peak Holiday",
            "weather_severity": "Severe",
            "product_category": "Latitude Laptops",
            "order_weight_kg": 140.0,
            "sla_days": 2,
            "order_value_usd": 24000.0,
        },
    ]

    for idx in range(40):
        if idx < len(showcase_orders):
            base = showcase_orders[idx]
        else:
            base = {
                "distance_km": float(np.round(rng.uniform(250, 5200), 0)),
                "shipping_mode": str(rng.choice(SHIPPING_MODES, p=[0.42, 0.25, 0.20, 0.13])),
                "carrier": str(rng.choice(CARRIERS)),
                "warehouse_load_pct": float(np.round(rng.uniform(42, 95), 0)),
                "season": str(rng.choice(SEASONS)),
                "weather_severity": str(rng.choice(WEATHER_LEVELS, p=[0.48, 0.28, 0.16, 0.08])),
                "product_category": str(rng.choice(PRODUCT_CATEGORIES)),
                "order_weight_kg": float(np.round(rng.uniform(10, 360), 0)),
                "sla_days": int(rng.choice([2, 3, 4, 5])),
                "order_value_usd": float(np.round(rng.uniform(3200, 45000), 0)),
            }

        active_rows.append(
            {
                "order_id": f"SHP-{9001 + idx}",
                "customer_name": customers[idx % len(customers)],
                "origin_hub": hubs[idx % len(hubs)],
                "destination_city": cities[idx % len(cities)],
                **base,
            }
        )

    pd.DataFrame(active_rows).to_csv(ACTIVE_CSV_PATH, index=False)
    return HIST_CSV_PATH, ACTIVE_CSV_PATH
