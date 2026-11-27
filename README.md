# Late-Delivery Predictor & "What-If" Shipment Simulator

An interactive ML decision-making control tower built with **XGBoost**, **scikit-learn**, **FastAPI**, and **Next.js + Recharts**. Instead of a static notebook accuracy score, operations managers can inspect active shipments at risk of missing SLA deadlines and use live **What-If sliders** to test interventions (such as upgrading from Standard Class to Air Freight) and view the exact cost-vs-delay trade-off curve.

## Architecture

```mermaid
flowchart LR
    DATA[6,000 Historical Shipments CSV] --> PIPE[scikit-learn ColumnTransformer + XGBoost Classifier]
    PIPE --> API[FastAPI Scoring & Simulator API :8002]
    UI[Next.js + Recharts Control Tower] --> API
    API --> SIM[What-If Delta Engine + 4-Mode Trade-Off Curve + Warehouse Load Sweep]
    SIM --> UI
```

## Key Features
- **XGBoost Binary Risk Classifier**: Trained with `StandardScaler` + `OneHotEncoder` pipeline on 6,000 historical shipments (distance, shipping mode, carrier, warehouse load, season, weather severity, product category, weight, SLA days, order value).
- **Live What-If Simulator**: Adjust shipping mode, carrier, hub load (35%–99%), distance, weather, and SLA days with real-time deltas for Delay Probability, Freight Cost, Expected SLA Penalty Savings, and Net ROI.
- **Interactive Trade-Off & Sensitivity Charts**:
  - **4-Mode Trade-Off Chart**: Compares Standard Class, Second Class, First Class, and Air Freight simultaneously to highlight the economically optimal choice.
  - **Warehouse Congestion Sweep**: Plots baseline vs. simulated delay risk across 40%–95% hub load.
  - **Local Risk Drivers**: Perturbation-based feature attribution showing what drives risk on the selected order.
- **Active Orders Risk Queue**: 40 scored shipments ranked by delay risk with one-click **"Simulate Fix →"** handoff.
- **Model Explainability Tab**: Holdout ROC-AUC, PR-AUC, F1, Confusion Matrix, ROC Curve, and Global Feature Importances.

## Quick Start

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8002
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:3002** (or run `.\start.ps1`).

## Running Tests
```powershell
cd backend
pytest -v
```
