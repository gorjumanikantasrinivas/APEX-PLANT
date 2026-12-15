import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import { AlertItem, PlantState } from "../types";

interface Props {
  alerts: AlertItem[];
  resolvedOutcomes: PlantState["resolved_outcomes"];
  selectedId: string | null;
  onSelect: (alertId: string) => void;
}

function formatEta(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `in ${h}h ${String(m).padStart(2, "0")}m`;
}

function formatSla(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const SEV_STYLES = {
  Critical: { bar: "bg-red-500", ring: "#ef4444", badge: "text-red-200 bg-red-950/70 border-red-500/40" },
  Warning: { bar: "bg-orange-400", ring: "#f97316", badge: "text-orange-200 bg-orange-950/70 border-orange-500/40" },
  Watch: { bar: "bg-amber-400", ring: "#f59e0b", badge: "text-amber-200 bg-amber-950/60 border-amber-500/40" },
};

export const AlertFeed: React.FC<Props> = ({ alerts, resolvedOutcomes, selectedId, onSelect }) => {
  return (
    <div className="surface-card flex h-full flex-col rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-zinc-300" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
            Prioritized Risk Feed
          </h2>
        </div>
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-num text-[11px] text-zinc-300">
          {alerts.length} Active
        </span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        <AnimatePresence>
          {alerts.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.02] py-12 text-center"
            >
              <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-400" />
              <p className="text-sm font-medium text-zinc-200">All Lines Operating Nominal</p>
              <p className="mt-1 text-xs text-zinc-500">12 machines monitored within baseline</p>
            </motion.div>
          ) : (
            alerts.map((alert) => {
              const st = SEV_STYLES[alert.severity] || SEV_STYLES.Watch;
              const pct = Math.round(alert.probability * 100);
              const circ = 2 * Math.PI * 16;
              const dashOffset = circ * (1 - alert.probability);
              const isSelected = selectedId === alert.id;

              return (
                <motion.button
                  key={alert.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                  onClick={() => onSelect(alert.id)}
                  className={`relative w-full overflow-hidden rounded-xl border text-left transition ${
                    isSelected
                      ? "border-white/30 bg-white/[0.07]"
                      : "border-white/[0.07] bg-[#0e1015] hover:border-white/20"
                  }`}
                >
                  <div className={`absolute bottom-0 left-0 top-0 w-1 ${st.bar}`} />

                  <div className="flex items-start gap-3 p-3 pl-4">
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                      <svg className="h-11 w-11 -rotate-90" viewBox="0 0 40 40">
                        <circle cx="20" cy="20" r="16" fill="none" stroke="#27272a" strokeWidth="3.5" />
                        <circle
                          cx="20"
                          cy="20"
                          r="16"
                          fill="none"
                          stroke={st.ring}
                          strokeWidth="3.5"
                          strokeDasharray={circ}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="absolute font-mono-num text-[11px] font-semibold text-zinc-100">{pct}%</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-num text-xs font-semibold text-zinc-100">
                          {alert.line_id} · {alert.machine_id}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${st.badge}`}>
                          {alert.severity}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between font-mono-num text-xs">
                        <span className="font-semibold text-red-300">
                          Rs {(alert.impact_inr / 100000).toFixed(2)}L at risk
                        </span>
                        <span className="text-amber-300">{formatEta(alert.hours_ahead)}</span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="truncate rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-300">
                          {alert.drivers[0] || alert.risk_type}
                        </span>
                        {alert.risk_type === "COMPOUND" && (
                          <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-300">
                            COMPOUND
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 text-[10px] text-zinc-400">
                        <span className="flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3 text-amber-400" />
                          {alert.escalation.level_title}
                        </span>
                        <span className="flex items-center gap-1 font-mono-num text-zinc-300">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          {formatSla(alert.escalation.sla_remaining_seconds)}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })
          )}
        </AnimatePresence>

        {resolvedOutcomes.length > 0 && (
          <div className="mt-3 border-t border-white/[0.07] pt-3">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-400">
              Resolved Outcomes ({resolvedOutcomes.length})
            </div>
            <div className="space-y-1.5">
              {resolvedOutcomes.slice(0, 3).map((res, idx) => (
                <div
                  key={`${res.alert_id}-${idx}`}
                  className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between font-mono-num">
                    <span className="font-medium text-emerald-300">{res.line_id} · {res.machine_id}</span>
                    <span className="text-emerald-400">+Rs {(res.rs_saved / 100000).toFixed(2)}L</span>
                  </div>
                  <div className="truncate text-[10px] text-zinc-400">{res.resolution_note}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
