from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.ml_pipeline import (
    ensure_model_loaded,
    get_scored_active_orders,
    predict_shipment,
    simulate_what_if,
    train_and_save_model,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_model_loaded()
    yield


app = FastAPI(
    title="Late-Delivery Predictor & What-If Shipment Simulator API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ShipmentFeatures(BaseModel):
    distance_km: float = Field(..., ge=50, le=10000)
    shipping_mode: str
    carrier: str
    warehouse_load_pct: float = Field(..., ge=10, le=100)
    season: str
    weather_severity: str
    product_category: str
    order_weight_kg: float = Field(..., ge=1, le=2000)
    sla_days: int = Field(..., ge=1, le=14)
    order_value_usd: float = Field(..., ge=100, le=500000)


class WhatIfRequest(BaseModel):
    baseline: ShipmentFeatures
    simulated: ShipmentFeatures


@app.get("/api/health")
def health():
    _, metrics = ensure_model_loaded()
    return {
        "status": "ok",
        "model": metrics["model_type"],
        "roc_auc": metrics["roc_auc"],
    }


@app.get("/api/model-metrics")
def model_metrics():
    _, metrics = ensure_model_loaded()
    return metrics


@app.get("/api/active-orders")
def active_orders():
    orders = get_scored_active_orders()
    return {"count": len(orders), "orders": orders}


@app.post("/api/predict")
def api_predict(req: ShipmentFeatures):
    return predict_shipment(req.model_dump())


@app.post("/api/simulate")
def api_simulate(req: WhatIfRequest):
    return simulate_what_if(req.baseline.model_dump(), req.simulated.model_dump())


@app.post("/api/retrain")
def api_retrain():
    metrics = train_and_save_model(force_regen=False)
    return {"status": "retrained", "metrics": metrics}
