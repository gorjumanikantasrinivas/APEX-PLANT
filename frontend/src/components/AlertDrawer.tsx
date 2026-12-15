import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, FileText, X } from "lucide-react";
import {
  Area,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertItem, SensorChartData, UserRole, WhatIfResult } from "../types";
import { Escalation } from "./Escalation";
import { WhatIf } from "./WhatIf";

interface Props {
  alert: AlertItem;
  sensorChart: SensorChartData | null;
  role: UserRole;
  whatIfPreview: WhatIfResult | null;
  onClose: () => void;
  onAction: (alertId: string, action: "ack" | "assign" | "escalate" | "resolve", payload?: Record<string, unknown>) => Promise<void>;
  onPreviewWhatIf: (actionType: string, lineId: string, targetLine: string, orderId: string) => Promise<void>;
  onApplyWhatIf: (actionType: string, lineId: string, targetLine: string, orderId: string) => Promise<void>;
}

export const AlertDrawer: React.FC<Props> = ({
  alert,
  sensorChart,
  role,
  whatIfPreview,
  onClose,
  onAction,
  onPreviewWhatIf,
  onApplyWhatIf,
}) => {
  const [typedText, setTypedText] = useState("");

  useEffect(() => {
    const full = alert.explanation || "";
    setTypedText("");
    let i = 0;
    const id = window.setInterval(() => {
      i += 4;
      setTypedText(full.slice(0, i));
      if (i >= full.length) window.clearInterval(id);
    }, 14);
    return () => window.clearInterval(id);
  }, [alert.explanation, alert.id, role]);

  const bd = alert.impact_breakdown;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.aside
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 280, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-white/10 bg-[#0b0c10] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-red-500/40 bg-red-950/60 px-2 py-0.5 font-mono-num text-xs font-semibold text-red-200">
                {alert.severity.toUpperCase()} · {Math.round(alert.probability * 100)}%
              </span>
              <span className="font-mono-num text-xs text-amber-300">
                ETA {alert.hours_ahead.toFixed(1)}h ahead
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight text-white">
              {alert.line_id} / {alert.machine_id} — {alert.risk_type} Risk
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-zinc-900 p-1.5 text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="col-span-2 rounded-xl border border-red-500/35 bg-red-950/20 p-3 sm:col-span-1">
              <div className="text-[10px] uppercase tracking-wider text-red-300">Total Risk</div>
              <div className="font-mono-num text-base font-semibold text-red-200">
                Rs {(bd.total_inr / 100000).toFixed(2)}L
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-2.5">
              <div className="text-[10px] text-zinc-500">Lost Output</div>
              <div className="font-mono-num text-xs font-semibold text-zinc-100">
                Rs {Math.round(bd.lost_production_inr).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-2.5">
              <div className="text-[10px] text-zinc-500">Overtime</div>
              <div className="font-mono-num text-xs font-semibold text-zinc-100">
                Rs {Math.round(bd.overtime_inr).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-2.5">
              <div className="text-[10px] text-zinc-500">Scrap Cost</div>
              <div className="font-mono-num text-xs font-semibold text-zinc-100">
                Rs {Math.round(bd.scrap_inr).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-2.5">
              <div className="text-[10px] text-zinc-500">Late Penalty</div>
              <div className="font-mono-num text-xs font-semibold text-amber-300">
                Rs {Math.round(bd.late_penalty_inr).toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#101218] p-4">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-200">
                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                Root Cause Brief ({role})
              </div>
              <span className="font-mono-num text-[10px] text-zinc-500">Compound Model</span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-300">{typedText}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#101218] p-4">
            <div className="mb-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-300">
              Top Contributing Signals
            </div>
            <div className="space-y-2">
              {alert.contributing_signals.map((sig) => (
                <div key={sig.feature} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-200">{sig.label}</span>
                    <span className="font-mono-num text-zinc-400">
                      {sig.value} · {sig.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, Math.max(8, sig.pct * 2.2))}%` }}
                      className="h-full rounded-full bg-zinc-200"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {sensorChart && sensorChart.points.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#101218] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.1em] text-zinc-300">
                  Vibration Trajectory & Forecast Cone (mm/s)
                </span>
                <div className="flex items-center gap-3 text-[10px] font-mono-num">
                  <span className="text-emerald-300">Early Signal: {sensorChart.ai_warned_at}</span>
                  <span className="text-red-300">Static Alarm: {sensorChart.static_alarm_at}</span>
                </div>
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={sensorChart.points}>
                    <XAxis dataKey="time" stroke="#71717a" fontSize={10} />
                    <YAxis stroke="#71717a" fontSize={10} domain={[1, 8]} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#101218", borderColor: "rgba(255,255,255,0.12)", fontSize: "11px" }}
                    />
                    <Area type="monotone" dataKey="forecast_high" stroke="none" fill="#ef4444" fillOpacity={0.14} name="Forecast Upper" />
                    <Line type="monotone" dataKey="vibration" stroke="#e4e4e7" strokeWidth={2} dot={false} name="Actual Vib (mm/s)" />
                    <Line type="monotone" dataKey="forecast_vib" stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 4" dot={false} name="Forecast Vib" />
                    <ReferenceLine y={sensorChart.static_threshold_vib} stroke="#ef4444" strokeDasharray="3 3" />
                    <ReferenceLine x={sensorChart.ai_warned_at} stroke="#10b981" strokeWidth={1.5} label={{ value: "Early", fill: "#6ee7b7", fontSize: 10, position: "insideTopLeft" }} />
                    <ReferenceLine x={sensorChart.static_alarm_at} stroke="#ef4444" strokeWidth={1.5} label={{ value: "Static", fill: "#fca5a5", fontSize: 10, position: "insideTopRight" }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#101218] p-4">
            <div className="mb-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-300">
              Recommended Actions
            </div>
            <div className="space-y-2">
              {alert.playbook.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0b0c10] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-zinc-100">{act.title}</div>
                    <div className="text-[11px] text-zinc-400">
                      Owner: <span className="text-zinc-200">{act.owner_role}</span> · {act.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-semibold text-emerald-300">
                      Save Rs {(act.rs_saved / 100000).toFixed(2)}L
                    </span>
                    <button
                      onClick={() => void onApplyWhatIf(act.id, alert.line_id, "L2", alert.order)}
                      className="flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                    >
                      <Check className="h-3 w-3" /> Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <WhatIf
            lineId={alert.line_id}
            orderId={alert.order}
            preview={whatIfPreview}
            onPreview={onPreviewWhatIf}
            onApply={onApplyWhatIf}
          />

          <Escalation alertId={alert.id} escalation={alert.escalation} onAction={onAction} />
        </div>
      </motion.aside>
    </motion.div>
  );
};
