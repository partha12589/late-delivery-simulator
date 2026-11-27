export interface ShipmentFeatures {
  distance_km: number;
  shipping_mode: string;
  carrier: string;
  warehouse_load_pct: number;
  season: string;
  weather_severity: string;
  product_category: string;
  order_weight_kg: number;
  sla_days: number;
  order_value_usd: number;
}

export interface ActiveOrder extends ShipmentFeatures {
  order_id: string;
  customer_name: string;
  origin_hub: string;
  destination_city: string;
  delay_probability: number;
  delay_probability_pct: number;
  risk_tier: "Critical" | "High" | "Medium" | "Low";
  estimated_shipping_cost_usd: number;
  sla_penalty_if_late_usd: number;
  expected_sla_penalty_usd: number;
}

export interface PredictionResult {
  delay_probability: number;
  delay_probability_pct: number;
  risk_tier: string;
  estimated_shipping_cost_usd: number;
  sla_penalty_if_late_usd: number;
  expected_sla_penalty_usd: number;
  total_expected_cost_usd: number;
  risk_drivers?: {
    feature: string;
    current_value: string;
    impact_pct: number;
  }[];
}

export interface ModeTradeoffPoint {
  shipping_mode: string;
  delay_probability_pct: number;
  shipping_cost_usd: number;
  expected_sla_penalty_usd: number;
  total_expected_cost_usd: number;
  is_optimal: boolean;
}

export interface WarehouseSweepPoint {
  warehouse_load_pct: number;
  baseline_risk_pct: number;
  simulated_risk_pct: number;
}

export interface SimulationResponse {
  baseline: PredictionResult;
  simulated: PredictionResult;
  deltas: {
    delay_probability_delta_pct: number;
    shipping_cost_delta_usd: number;
    expected_penalty_savings_usd: number;
    net_economic_savings_usd: number;
    optimal_mode: string;
    recommendation: string;
  };
  mode_tradeoff_curve: ModeTradeoffPoint[];
  warehouse_load_sweep: WarehouseSweepPoint[];
}

export interface ModelMetrics {
  model_type: string;
  train_rows: number;
  test_rows: number;
  positive_rate_pct: number;
  roc_auc: number;
  pr_auc: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  roc_curve: { fpr: number; tpr: number }[];
  feature_importances: {
    feature: string;
    label: string;
    importance_pct: number;
  }[];
}
