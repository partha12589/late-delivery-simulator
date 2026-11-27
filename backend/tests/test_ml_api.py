from fastapi.testclient import TestClient

from app.main import app


def test_model_metrics_and_active_orders():
    with TestClient(app) as client:
        m_resp = client.get("/api/model-metrics")
        assert m_resp.status_code == 200
        metrics = m_resp.json()
        assert metrics["roc_auc"] >= 0.80
        assert len(metrics["feature_importances"]) == 10

        o_resp = client.get("/api/active-orders")
        assert o_resp.status_code == 200
        orders_data = o_resp.json()
        assert orders_data["count"] == 40
        assert orders_data["orders"][0]["delay_probability"] >= orders_data["orders"][-1]["delay_probability"]


def test_what_if_air_freight_reduces_delay_risk():
    baseline = {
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
    }
    simulated = {**baseline, "shipping_mode": "Air Freight"}

    with TestClient(app) as client:
        resp = client.post(
            "/api/simulate",
            json={"baseline": baseline, "simulated": simulated},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["simulated"]["delay_probability"] < data["baseline"]["delay_probability"]
        assert data["deltas"]["delay_probability_delta_pct"] < -15.0
        assert data["deltas"]["shipping_cost_delta_usd"] > 0
        assert len(data["mode_tradeoff_curve"]) == 4
        assert any(m["is_optimal"] for m in data["mode_tradeoff_curve"])
        assert len(data["warehouse_load_sweep"]) == 12
