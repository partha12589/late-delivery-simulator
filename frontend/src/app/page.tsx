"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  DollarSign,
  Gauge,
  Package,
  RefreshCw,
  Sliders,
  TrendingDown,
  Truck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ActiveOrder,
  ModelMetrics,
  ShipmentFeatures,
  SimulationResponse,
} from "@/types/simulator";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8002";

const SHIPPING_MODES = ["Standard Class", "Second Class", "First Class", "Air Freight"];
const CARRIERS = [
  "FedEx Freight",
  "UPS Supply Chain",
  "DHL Global",
  "XPO Logistics",
  "Maersk Regional",
];
const SEASONS = ["Q1 Winter", "Q2 Spring", "Q3 Back-to-School", "Q4 Peak Holiday"];
const WEATHER_LEVELS = ["Clear", "Rain/Wind", "Storm", "Severe"];
const CATEGORIES = [
  "Enterprise Servers",
  "Latitude Laptops",
  "PowerEdge Storage",
  "Monitors & Peripherals",
  "Networking Gear",
];

const DEFAULT_BASELINE: ShipmentFeatures = {
  distance_km: 3450,
  shipping_mode: "Standard Class",
  carrier: "XPO Logistics",
  warehouse_load_pct: 91,
  season: "Q4 Peak Holiday",
  weather_severity: "Storm",
  product_category: "Enterprise Servers",
  order_weight_kg: 240,
  sla_days: 3,
  order_value_usd: 38500,
};

function tierBadge(tier: string) {
  switch (tier) {
    case "Critical":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "High":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "Medium":
      return "bg-sky-100 text-sky-800 border-sky-200";
    default:
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
}

export default function SimulatorPage() {
  const [tab, setTab] = useState<"simulator" | "orders" | "model">("simulator");
  const [activeOrders, setActiveOrders] = useState<ActiveOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("SHP-9001");
  const [baseline, setBaseline] = useState<ShipmentFeatures>(DEFAULT_BASELINE);
  const [simulated, setSimulated] = useState<ShipmentFeatures>({
    ...DEFAULT_BASELINE,
    shipping_mode: "Air Freight",
  });
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [ordersRes, metricsRes] = await Promise.all([
          fetch(`${API_BASE}/api/active-orders`),
          fetch(`${API_BASE}/api/model-metrics`),
        ]);
        if (ordersRes.ok) {
          const oData = await ordersRes.json();
          setActiveOrders(oData.orders || []);
          if (oData.orders?.length) {
            const first: ActiveOrder = oData.orders[0];
            const baseFeat: ShipmentFeatures = {
              distance_km: first.distance_km,
              shipping_mode: first.shipping_mode,
              carrier: first.carrier,
              warehouse_load_pct: first.warehouse_load_pct,
              season: first.season,
              weather_severity: first.weather_severity,
              product_category: first.product_category,
              order_weight_kg: first.order_weight_kg,
              sla_days: first.sla_days,
              order_value_usd: first.order_value_usd,
            };
            setSelectedOrderId(first.order_id);
            setBaseline(baseFeat);
            setSimulated({ ...baseFeat, shipping_mode: "Air Freight" });
          }
        }
        if (metricsRes.ok) {
          setMetrics(await metricsRes.json());
        }
      } catch {
        setError(`Cannot connect to FastAPI ML service at ${API_BASE} (port 8002).`);
      }
    };
    loadInitial();
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/simulate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ baseline, simulated }),
        });
        if (res.ok) {
          setSimResult(await res.json());
          setError(null);
        }
      } catch {
        setError(`Cannot reach FastAPI ML service at ${API_BASE}.`);
      } finally {
        setLoading(false);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [baseline, simulated]);

  const loadOrderIntoSimulator = (order: ActiveOrder) => {
    const feat: ShipmentFeatures = {
      distance_km: order.distance_km,
      shipping_mode: order.shipping_mode,
      carrier: order.carrier,
      warehouse_load_pct: order.warehouse_load_pct,
      season: order.season,
      weather_severity: order.weather_severity,
      product_category: order.product_category,
      order_weight_kg: order.order_weight_kg,
      sla_days: order.sla_days,
      order_value_usd: order.order_value_usd,
    };
    setSelectedOrderId(order.order_id);
    setBaseline(feat);
    setSimulated({ ...feat });
    setTab("simulator");
  };

  const filteredOrders = activeOrders.filter((o) => {
    const matchesSearch =
      o.order_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.carrier.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTier = tierFilter === "ALL" || o.risk_tier === tierFilter;
    return matchesSearch && matchesTier;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-800 bg-dell-dark text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-dell-blue">
              <Truck className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                Late-Delivery Predictor &amp; &ldquo;What-If&rdquo; Shipment Simulator
              </h1>
              <p className="text-xs text-slate-300">
                XGBoost SLA Risk Engine + Live Cost-vs-Delay Trade-Off Simulator
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {metrics && (
              <div className="rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs">
                <span className="text-slate-300">XGBoost Holdout ROC-AUC: </span>
                <span className="font-bold text-emerald-400">{metrics.roc_auc.toFixed(3)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 px-6">
          {[
            { id: "simulator", label: "What-If Simulator", icon: Sliders },
            { id: "orders", label: `Active Orders Queue (${activeOrders.length})`, icon: Package },
            { id: "model", label: "Model Explainability & Metrics", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-sky-400 text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* TAB 1: WHAT-IF SIMULATOR */}
        {tab === "simulator" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Control Panel */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5 xl:col-span-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Sliders className="h-4 w-4 text-dell-blue" />
                  What-If Intervention Controls
                </h2>
                <button
                  onClick={() => setSimulated({ ...baseline })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-dell-blue hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset to Baseline
                </button>
              </div>

              {/* Load Active Order */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Load Active Order Snapshot
                </label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => {
                    const found = activeOrders.find((o) => o.order_id === e.target.value);
                    if (found) loadOrderIntoSimulator(found);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
                >
                  {activeOrders.map((o) => (
                    <option key={o.order_id} value={o.order_id}>
                      {o.order_id} · {o.customer_name} ({o.delay_probability_pct}% risk · {o.risk_tier})
                    </option>
                  ))}
                </select>
              </div>

              {/* Shipping Mode Pill Selector */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Shipping Mode</label>
                  <span className="text-[11px] text-slate-400">Baseline: {baseline.shipping_mode}</span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {SHIPPING_MODES.map((m) => {
                    const active = simulated.shipping_mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSimulated({ ...simulated, shipping_mode: m })}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                          active
                            ? "border-dell-blue bg-dell-blue text-white shadow-sm"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Carrier & Season */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Carrier</label>
                  <select
                    value={simulated.carrier}
                    onChange={(e) => setSimulated({ ...simulated, carrier: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800"
                  >
                    {CARRIERS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Season</label>
                  <select
                    value={simulated.season}
                    onChange={(e) => setSimulated({ ...simulated, season: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800"
                  >
                    {SEASONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Warehouse Load Slider */}
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Warehouse Hub Load</span>
                  <span className="font-mono font-bold text-dell-blue">
                    {simulated.warehouse_load_pct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={99}
                  step={1}
                  value={simulated.warehouse_load_pct}
                  onChange={(e) =>
                    setSimulated({ ...simulated, warehouse_load_pct: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-dell-blue"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>35% (Low)</span>
                  <span>Baseline: {baseline.warehouse_load_pct}%</span>
                  <span>99% (Congested)</span>
                </div>
              </div>

              {/* Distance Slider */}
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">Route Distance</span>
                  <span className="font-mono font-bold text-dell-blue">
                    {simulated.distance_km.toLocaleString()} km
                  </span>
                </div>
                <input
                  type="range"
                  min={150}
                  max={6000}
                  step={50}
                  value={simulated.distance_km}
                  onChange={(e) =>
                    setSimulated({ ...simulated, distance_km: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-dell-blue"
                />
              </div>

              {/* Weather Severity */}
              <div>
                <label className="text-xs font-semibold text-slate-700">Weather Severity</label>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {WEATHER_LEVELS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setSimulated({ ...simulated, weather_severity: w })}
                      className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ${
                        simulated.weather_severity === w
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              {/* SLA Days & Weight */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700">SLA Window</span>
                    <span className="font-mono font-bold">{simulated.sla_days}d</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={simulated.sla_days}
                    onChange={(e) =>
                      setSimulated({ ...simulated, sla_days: Number(e.target.value) })
                    }
                    className="mt-1 w-full accent-dell-blue"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700">Weight</span>
                    <span className="font-mono font-bold">{simulated.order_weight_kg} kg</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={450}
                    step={5}
                    value={simulated.order_weight_kg}
                    onChange={(e) =>
                      setSimulated({ ...simulated, order_weight_kg: Number(e.target.value) })
                    }
                    className="mt-1 w-full accent-dell-blue"
                  />
                </div>
              </div>

              {/* Category & Order Value */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Product Category</label>
                  <select
                    value={simulated.product_category}
                    onChange={(e) =>
                      setSimulated({ ...simulated, product_category: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Order Value ($)</label>
                  <input
                    type="number"
                    min={500}
                    max={250000}
                    step={500}
                    value={simulated.order_value_usd}
                    onChange={(e) =>
                      setSimulated({
                        ...simulated,
                        order_value_usd: Math.max(500, Number(e.target.value) || 500),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Right Results & Charts Panel */}
            <section className="space-y-5 lg:col-span-7 xl:col-span-8">
              {simResult && (
                <>
                  {/* KPI Delta Cards */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Delay Probability</span>
                        <Gauge className="h-4 w-4 text-dell-blue" />
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-sm text-slate-400 line-through">
                          {simResult.baseline.delay_probability_pct}%
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        <span className="text-2xl font-bold text-slate-900">
                          {simResult.simulated.delay_probability_pct}%
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-xs font-semibold ${
                          simResult.deltas.delay_probability_delta_pct <= 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {simResult.deltas.delay_probability_delta_pct > 0 ? "+" : ""}
                        {simResult.deltas.delay_probability_delta_pct} pts vs baseline
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Freight Cost Delta</span>
                        <DollarSign className="h-4 w-4 text-amber-500" />
                      </div>
                      <div className="mt-2 text-2xl font-bold text-slate-900">
                        ${simResult.simulated.estimated_shipping_cost_usd.toLocaleString()}
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {simResult.deltas.shipping_cost_delta_usd >= 0 ? "+" : "-"}$
                        {Math.abs(simResult.deltas.shipping_cost_delta_usd).toLocaleString()} vs
                        baseline
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>SLA Penalty Avoided</span>
                        <TrendingDown className="h-4 w-4 text-emerald-600" />
                      </div>
                      <div className="mt-2 text-2xl font-bold text-emerald-700">
                        {simResult.deltas.expected_penalty_savings_usd >= 0 ? "+" : "-"}$
                        {Math.abs(simResult.deltas.expected_penalty_savings_usd).toLocaleString()}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Max breach penalty: $
                        {simResult.simulated.sla_penalty_if_late_usd.toLocaleString()}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Net Expected Impact</span>
                        <CheckCircle2 className="h-4 w-4 text-dell-blue" />
                      </div>
                      <div
                        className={`mt-2 text-2xl font-bold ${
                          simResult.deltas.net_economic_savings_usd >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {simResult.deltas.net_economic_savings_usd >= 0 ? "+$" : "-$"}
                        {Math.abs(simResult.deltas.net_economic_savings_usd).toLocaleString()}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Optimal mode: <strong>{simResult.deltas.optimal_mode}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Recommendation Banner */}
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs font-medium text-slate-800">
                    <span className="mr-2 font-bold text-dell-blue">DECISION ENGINE:</span>
                    {simResult.deltas.recommendation}
                    {loading && <span className="ml-2 text-slate-400">(updating...)</span>}
                  </div>

                  {/* Chart 1: Live Shipping Mode Cost vs Delay Trade-off */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900">
                      Live Mode Trade-Off: Freight Cost + Expected SLA Penalty vs. Delay Risk (%)
                    </h3>
                    <p className="mb-4 text-xs text-slate-500">
                      Compares all 4 shipping modes on your simulated shipment parameters to locate
                      the cost-risk sweet spot.
                    </p>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={simResult.mode_tradeoff_curve}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="shipping_mode" tick={{ fontSize: 12 }} />
                          <YAxis
                            yAxisId="cost"
                            tick={{ fontSize: 11 }}
                            tickFormatter={(v) => `$${v}`}
                          />
                          <YAxis
                            yAxisId="risk"
                            orientation="right"
                            domain={[0, 100]}
                            tick={{ fontSize: 11 }}
                            tickFormatter={(v) => `${v}%`}
                          />
                          <Tooltip />
                          <Legend />
                          <Bar
                            yAxisId="cost"
                            dataKey="shipping_cost_usd"
                            name="Freight Cost ($)"
                            stackId="a"
                            fill="#0076CE"
                            radius={[0, 0, 0, 0]}
                          />
                          <Bar
                            yAxisId="cost"
                            dataKey="expected_sla_penalty_usd"
                            name="Expected SLA Penalty ($)"
                            stackId="a"
                            fill="#F59E0B"
                            radius={[6, 6, 0, 0]}
                          />
                          <Line
                            yAxisId="risk"
                            type="monotone"
                            dataKey="delay_probability_pct"
                            name="Delay Risk (%)"
                            stroke="#E11D48"
                            strokeWidth={3}
                            dot={{ r: 5 }}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Bottom 2 Charts: Warehouse Load Sweep + Local Risk Drivers */}
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900">
                        Warehouse Congestion Sensitivity Curve
                      </h3>
                      <p className="mb-3 text-xs text-slate-500">
                        Baseline vs. Simulated risk across 40%–95% hub load
                      </p>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={simResult.warehouse_load_sweep}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="warehouse_load_pct"
                              tickFormatter={(v) => `${v}%`}
                              tick={{ fontSize: 11 }}
                            />
                            <YAxis
                              domain={[0, 100]}
                              tickFormatter={(v) => `${v}%`}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip formatter={(v) => `${v}%`} />
                            <Legend />
                            <ReferenceLine y={50} stroke="#94a3b8" strokeDasharray="4 4" />
                            <Line
                              type="monotone"
                              dataKey="baseline_risk_pct"
                              name={`Baseline (${baseline.shipping_mode})`}
                              stroke="#94a3b8"
                              strokeWidth={2.5}
                              dot={false}
                            />
                            <Line
                              type="monotone"
                              dataKey="simulated_risk_pct"
                              name={`Simulated (${simulated.shipping_mode})`}
                              stroke="#0076CE"
                              strokeWidth={3}
                              dot={{ r: 3 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900">
                        Order-Level Risk Drivers (Perturbation Impact)
                      </h3>
                      <p className="mb-3 text-xs text-slate-500">
                        Percentage-point shift vs neutral operational baseline
                      </p>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            layout="vertical"
                            data={simResult.simulated.risk_drivers || []}
                            margin={{ left: 20, right: 20 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              type="number"
                              tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
                              tick={{ fontSize: 11 }}
                            />
                            <YAxis
                              type="category"
                              dataKey="feature"
                              width={125}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip formatter={(v) => `${v} pts`} />
                            <ReferenceLine x={0} stroke="#475569" />
                            <Bar dataKey="impact_pct" name="Risk Impact (pts)" radius={[4, 4, 4, 4]}>
                              {(simResult.simulated.risk_drivers || []).map((entry, idx) => (
                                <Cell
                                  key={idx}
                                  fill={entry.impact_pct >= 0 ? "#E11D48" : "#10B981"}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: ACTIVE ORDERS QUEUE */}
        {tab === "orders" && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Active Shipments SLA Risk Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Click &ldquo;Simulate Fix&rdquo; on any high-risk order to open it directly in
                  the What-If Simulator.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search order ID, customer, carrier..."
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs outline-none"
                />
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="ALL">All Risk Tiers</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Order ID</th>
                    <th className="px-3 py-2.5">Customer</th>
                    <th className="px-3 py-2.5">Mode / Carrier</th>
                    <th className="px-3 py-2.5">Hub Load</th>
                    <th className="px-3 py-2.5">Weather</th>
                    <th className="px-3 py-2.5">Delay Risk</th>
                    <th className="px-3 py-2.5">Tier</th>
                    <th className="px-3 py-2.5">Expected Penalty</th>
                    <th className="px-3 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((o) => (
                    <tr key={o.order_id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                        {o.order_id}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-800">{o.customer_name}</div>
                        <div className="text-[11px] text-slate-400">
                          {o.origin_hub} → {o.destination_city}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium">{o.shipping_mode}</div>
                        <div className="text-[11px] text-slate-400">{o.carrier}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono">{o.warehouse_load_pct}%</td>
                      <td className="px-3 py-2.5">{o.weather_severity}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {o.delay_probability_pct}%
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tierBadge(
                            o.risk_tier
                          )}`}
                        >
                          {o.risk_tier}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-rose-700">
                        ${o.expected_sla_penalty_usd.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => loadOrderIntoSimulator(o)}
                          className="rounded-lg bg-dell-blue px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                        >
                          Simulate Fix →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: MODEL EXPLAINABILITY */}
        {tab === "model" && metrics && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "ROC-AUC", val: metrics.roc_auc.toFixed(3) },
                { label: "PR-AUC", val: metrics.pr_auc.toFixed(3) },
                { label: "Accuracy", val: `${(metrics.accuracy * 100).toFixed(1)}%` },
                { label: "Precision", val: `${(metrics.precision * 100).toFixed(1)}%` },
                { label: "Recall", val: `${(metrics.recall * 100).toFixed(1)}%` },
                { label: "F1 Score", val: metrics.f1_score.toFixed(3) },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <p className="text-[11px] font-semibold uppercase text-slate-500">{m.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{m.val}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900">
                  Global XGBoost Feature Importance (%)
                </h3>
                <p className="mb-3 text-xs text-slate-500">
                  Aggregated across {metrics.train_rows.toLocaleString()} training shipments
                </p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={metrics.feature_importances}
                      margin={{ left: 30, right: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={150}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip formatter={(v) => `${v}%`} />
                      <Bar dataKey="importance_pct" fill="#0076CE" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900">
                  Holdout ROC Curve (Test N = {metrics.test_rows.toLocaleString()})
                </h3>
                <p className="mb-3 text-xs text-slate-500">
                  Confusion Matrix: TP={metrics.confusion_matrix.tp}, TN=
                  {metrics.confusion_matrix.tn}, FP={metrics.confusion_matrix.fp}, FN=
                  {metrics.confusion_matrix.fn}
                </p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={metrics.roc_curve}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="fpr"
                        type="number"
                        domain={[0, 1]}
                        tick={{ fontSize: 11 }}
                        label={{ value: "False Positive Rate", position: "insideBottom", offset: -4, fontSize: 11 }}
                      />
                      <YAxis
                        domain={[0, 1]}
                        tick={{ fontSize: 11 }}
                        label={{ value: "True Positive Rate", angle: -90, position: "insideLeft", fontSize: 11 }}
                      />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="tpr"
                        name="True Positive Rate"
                        stroke="#0076CE"
                        fill="#0076CE"
                        fillOpacity={0.2}
                        strokeWidth={2.5}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
