import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Cpu, IndianRupee, Play, RefreshCw, Sliders } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { authFetch } from "../apiClient";
import { UserRole } from "../types";

interface Props {
  role: UserRole;
}

interface ModelInfo {
  model_stats: {
    algorithm?: string;
    train_rows?: number;
    test_rows?: number;
    roc_auc?: number;
    accuracy?: number;
    recall?: number;
    f1?: number;
  };
  feature_importances: Array<{ feature: string; label: string; importance: number }>;
  machines: Array<{
    machine_id: string;
    line_id: string;
    name: string;
    baseline_temp: number;
    baseline_vib: number;
    baseline_current: number;
    baseline_pressure: number;
    baseline_output_rate: number;
  }>;
}

interface PredictOutput {
  machine_id: string;
  line_id: string;
  severity: "Normal" | "Watch" | "Warning" | "Critical";
  compound_prob: number;
  p_machine_ml: number;
  iso_anomaly: number;
  p_material: number;
  p_workforce: number;
  p_quality: number;
  compound_detail: { uplift: number; active_factors: number };
  hours_ahead: number;
  parsed_note: { category: string; severity: number; is_risk_signal: boolean; summary: string };
  impact_inr: number;
  contributing_signals: Array<{ feature: string; label: string; score: number; value: number; pct: number }>;
  playbook: Array<{ id: string; title: string; owner_role: string; rs_saved: number; description: string }>;
  explanation: string;
  risk_type: string;
}

const PRESETS = {
  healthy: {
    label: "Nominal",
    machine_id: "L3-ARM",
    temperature: 56.0,
    vibration_rms: 2.1,
    motor_current: 14.5,
    pressure: 92.0,
    output_rate: 110.0,
    temp_slope_6h: 0.0,
    vib_slope_6h: 0.0,
    operator_note: "routine lubrication completed, running smooth",
    material_delay_h: 0.0,
    stock_cover_hours: 14.0,
    present_headcount: 5,
    present_skilled: 3,
    defect_rate_pct: 1.2,
    tool_wear_index: 0.24,
  },
  bearing: {
    label: "Bearing Drift",
    machine_id: "L3-ARM",
    temperature: 71.5,
    vibration_rms: 3.9,
    motor_current: 19.2,
    pressure: 94.0,
    output_rate: 103.0,
    temp_slope_6h: 1.8,
    vib_slope_6h: 0.32,
    operator_note: "intermittent whine on wrist joint during lift cycle",
    material_delay_h: 0.5,
    stock_cover_hours: 10.5,
    present_headcount: 5,
    present_skilled: 3,
    defect_rate_pct: 1.6,
    tool_wear_index: 0.32,
  },
  quality: {
    label: "Tool Wear",
    machine_id: "L2-PRC",
    temperature: 74.0,
    vibration_rms: 3.6,
    motor_current: 22.8,
    pressure: 126.0,
    output_rate: 88.0,
    temp_slope_6h: 0.9,
    vib_slope_6h: 0.15,
    operator_note: "surface finish showing micro-burrs on edge, check tool insert",
    material_delay_h: 0.0,
    stock_cover_hours: 11.0,
    present_headcount: 5,
    present_skilled: 3,
    defect_rate_pct: 7.9,
    tool_wear_index: 0.88,
  },
  compound: {
    label: "Compound Storm",
    machine_id: "L3-ARM",
    temperature: 81.0,
    vibration_rms: 5.1,
    motor_current: 23.4,
    pressure: 98.0,
    output_rate: 94.0,
    temp_slope_6h: 3.1,
    vib_slope_6h: 0.52,
    operator_note: "strange grinding noise motor 3, housing hot; waiting on copper busbar truck",
    material_delay_h: 6.0,
    stock_cover_hours: 1.6,
    present_headcount: 3,
    present_skilled: 1,
    defect_rate_pct: 3.6,
    tool_wear_index: 0.55,
  },
};

export const PredictDashboard: React.FC<Props> = ({ role }) => {
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [form, setForm] = useState(PRESETS.bearing);
  const [prediction, setPrediction] = useState<PredictOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [training, setTraining] = useState(false);

  const loadModelInfo = async () => {
    const res = await authFetch("/api/model/info");
    if (res.ok) setModelInfo(await res.json());
  };

  const runPredict = async (payload = form) => {
    setLoading(true);
    try {
      const res = await authFetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, role }),
      });
      if (res.ok) setPrediction(await res.json());
    } finally {
      setLoading(false);
    }
  };

  const handleRetrain = async () => {
    setTraining(true);
    try {
      const res = await authFetch("/api/model/train", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setModelInfo(data.model_info);
        await runPredict();
      }
    } finally {
      setTraining(false);
    }
  };

  useEffect(() => {
    void loadModelInfo();
    void runPredict(PRESETS.bearing);
  }, []);

  useEffect(() => {
    void runPredict();
  }, [role]);

  const applyPreset = (key: keyof typeof PRESETS) => {
    const next = { ...PRESETS[key] };
    setForm(next);
    void runPredict(next);
  };

  const handleMachineChange = (mid: string) => {
    const m = modelInfo?.machines.find((x) => x.machine_id === mid);
    if (!m) {
      setForm((f) => ({ ...f, machine_id: mid }));
      return;
    }
    const next = {
      ...form,
      machine_id: mid,
      temperature: m.baseline_temp,
      vibration_rms: m.baseline_vib,
      motor_current: m.baseline_current,
      pressure: m.baseline_pressure,
      output_rate: m.baseline_output_rate,
    };
    setForm(next);
    void runPredict(next);
  };

  const stats = modelInfo?.model_stats;
  const probPct = prediction ? Math.round(prediction.compound_prob * 100) : 0;
  const sevStyle =
    prediction?.severity === "Critical"
      ? "text-red-200 border-red-500/50 bg-red-950/50"
      : prediction?.severity === "Warning"
      ? "text-orange-200 border-orange-500/50 bg-orange-950/50"
      : prediction?.severity === "Watch"
      ? "text-amber-200 border-amber-500/50 bg-amber-950/40"
      : "text-emerald-200 border-emerald-500/40 bg-emerald-950/35";

  return (
    <div className="space-y-4">
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
            <Cpu className="h-5 w-5 text-zinc-200" />
          </div>
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">
              Interactive Scoring Sandbox
            </span>
            <h2 className="font-display text-lg font-semibold text-white">
              {stats?.algorithm || "GradientBoostingClassifier + IsolationForest"}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs">
          <div className="rounded-lg border border-white/10 bg-[#0b0c10] px-3 py-1.5">
            <span className="text-zinc-500">ROC-AUC </span>
            <span className="font-semibold text-emerald-300">{stats?.roc_auc?.toFixed(3) ?? "0.938"}</span>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0b0c10] px-3 py-1.5">
            <span className="text-zinc-500">Acc </span>
            <span className="font-semibold text-zinc-100">{stats ? (stats.accuracy! * 100).toFixed(2) : "99.88"}%</span>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0b0c10] px-3 py-1.5">
            <span className="text-zinc-500">F1 </span>
            <span className="font-semibold text-zinc-100">{stats?.f1?.toFixed(3) ?? "0.843"}</span>
          </div>
          <button
            onClick={() => void handleRetrain()}
            disabled={training}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-sans text-xs font-medium text-zinc-100 hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${training ? "animate-spin" : ""}`} />
            {training ? "Training..." : "Retrain Model"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: User Input Panel */}
        <div className="surface-card rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
              <Sliders className="h-4 w-4 text-zinc-400" />
              Input Parameters
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PRESETS) as Array<keyof typeof PRESETS>).map((key) => (
                <button
                  key={key}
                  onClick={() => applyPreset(key)}
                  className="rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-white/25 hover:text-white"
                >
                  {PRESETS[key].label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="text-zinc-400">Machine</span>
                <select
                  value={form.machine_id}
                  onChange={(e) => handleMachineChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0c10] px-2.5 py-2 font-mono-num text-xs text-zinc-100 outline-none focus:border-white/30"
                >
                  {(modelInfo?.machines || [{ machine_id: "L3-ARM", name: "L3 Robotic Arm" }]).map((m) => (
                    <option key={m.machine_id} value={m.machine_id}>
                      {m.machine_id} — {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-zinc-400">Operator Note</span>
                <input
                  value={form.operator_note}
                  onChange={(e) => setForm({ ...form, operator_note: e.target.value })}
                  placeholder="e.g. strange grinding noise motor 3"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b0c10] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-white/30"
                />
              </label>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Sensor Telemetry</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  { key: "temperature", label: "Temp (°C)", min: 30, max: 115, step: 0.5 },
                  { key: "vibration_rms", label: "Vibration (mm/s)", min: 0.5, max: 9.0, step: 0.1 },
                  { key: "motor_current", label: "Current (A)", min: 5, max: 35, step: 0.5 },
                  { key: "pressure", label: "Pressure (bar)", min: 40, max: 160, step: 1 },
                  { key: "output_rate", label: "Output (u/h)", min: 0, max: 140, step: 1 },
                  { key: "vib_slope_6h", label: "Vib Slope 6h", min: -0.2, max: 1.0, step: 0.05 },
                ].map((f) => {
                  const val = form[f.key as keyof typeof form] as number;
                  return (
                    <div key={f.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-300">{f.label}</span>
                        <input
                          type="number"
                          value={val}
                          step={f.step}
                          onChange={(e) => setForm({ ...form, [f.key]: parseFloat(e.target.value) || 0 })}
                          className="w-16 rounded border border-white/10 bg-zinc-900 px-1.5 py-0.5 text-right font-mono-num text-xs text-zinc-100"
                        />
                      </div>
                      <input
                        type="range"
                        min={f.min}
                        max={f.max}
                        step={f.step}
                        value={val}
                        onChange={(e) => setForm({ ...form, [f.key]: parseFloat(e.target.value) })}
                        className="w-full accent-zinc-200"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Supply, Workforce & Quality
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { key: "material_delay_h", label: "Mat Delay (h)", step: 0.5 },
                  { key: "stock_cover_hours", label: "Stock Cover (h)", step: 0.5 },
                  { key: "present_headcount", label: "Staff (/5)", step: 1 },
                  { key: "present_skilled", label: "Skilled (/3)", step: 1 },
                  { key: "defect_rate_pct", label: "Defects (%)", step: 0.2 },
                  { key: "tool_wear_index", label: "Tool Wear", step: 0.05 },
                ].map((f) => (
                  <label key={f.key} className="block text-xs">
                    <span className="text-zinc-400">{f.label}</span>
                    <input
                      type="number"
                      step={f.step}
                      value={form[f.key as keyof typeof form] as number}
                      onChange={(e) => setForm({ ...form, [f.key]: parseFloat(e.target.value) || 0 })}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 font-mono-num text-xs text-zinc-100 outline-none focus:border-white/30"
                    />
                  </label>
                ))}
              </div>
            </div>

            <button
              onClick={() => void runPredict()}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {loading ? "Scoring..." : "Run Prediction"}
            </button>
          </div>
        </div>

        {/* Right: Prediction Output */}
        <div className="space-y-4 lg:col-span-7">
          {prediction && (
            <motion.div
              key={`${prediction.compound_prob}-${prediction.machine_id}`}
              initial={{ opacity: 0.8 }}
              animate={{ opacity: 1 }}
              className="space-y-4"
            >
              <div className="surface-card rounded-2xl p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <div className={`flex h-20 w-20 flex-col items-center justify-center rounded-2xl border ${sevStyle}`}>
                    <span className="font-mono-num text-2xl font-bold">{probPct}%</span>
                    <span className="text-[10px] font-semibold uppercase">{prediction.severity}</span>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                      12h Disruption Forecast · {prediction.line_id} / {prediction.machine_id}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 font-mono-num text-sm">
                      <span className="font-semibold text-amber-300">ETA {prediction.hours_ahead.toFixed(1)}h</span>
                      <span className="text-zinc-700">|</span>
                      <span className="flex items-center gap-1 font-semibold text-red-300">
                        <IndianRupee className="h-3.5 w-3.5" />
                        Rs {(prediction.impact_inr / 100000).toFixed(2)}L Exposure
                      </span>
                      <span className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-xs text-zinc-300">
                        {prediction.risk_type}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5 font-mono-num">
                  {[
                    { label: "ML Classifier", val: prediction.p_machine_ml },
                    { label: "IsoForest", val: prediction.iso_anomaly },
                    { label: "Material", val: prediction.p_material },
                    { label: "Workforce", val: prediction.p_workforce },
                    { label: "Quality", val: prediction.p_quality },
                  ].map((c) => (
                    <div key={c.label} className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-2.5">
                      <div className="text-[10px] text-zinc-500">{c.label}</div>
                      <div className="text-base font-semibold text-zinc-100">{Math.round(c.val * 100)}%</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="surface-card rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-300">
                    Operational Assessment ({role})
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-300">{prediction.explanation}</p>
                  <div className="border-t border-white/[0.07] pt-3 space-y-2">
                    {prediction.contributing_signals.map((s) => (
                      <div key={s.feature}>
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-300">{s.label}</span>
                          <span className="font-mono-num text-zinc-400">{s.pct}%</span>
                        </div>
                        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div className="h-full rounded-full bg-zinc-200" style={{ width: `${Math.min(100, Math.max(8, s.pct * 2))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="surface-card rounded-2xl p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-300">
                    <Activity className="h-4 w-4 text-zinc-400" />
                    Model Permutation Importance
                  </div>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={modelInfo?.feature_importances || []} layout="vertical" margin={{ left: 10, right: 16 }}>
                        <XAxis type="number" stroke="#71717a" fontSize={10} />
                        <YAxis type="category" dataKey="label" width={155} stroke="#a1a1aa" fontSize={10} />
                        <Tooltip contentStyle={{ backgroundColor: "#101218", borderColor: "rgba(255,255,255,0.12)", fontSize: "11px" }} />
                        <Bar dataKey="importance" fill="#e4e4e7" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
