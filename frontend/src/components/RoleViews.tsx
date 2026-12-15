import React, { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, ClipboardCheck, IndianRupee, Users, Wrench } from "lucide-react";
import { AlertItem, LineState, MachineState, OrderItem, UserRole } from "../types";

interface Props {
  role: UserRole;
  lines: LineState[];
  machines: MachineState[];
  orders: OrderItem[];
  alerts: AlertItem[];
  onApproveMove: (orderId: string, fromLine: string, toLine: string) => Promise<void>;
  onOpenAlert: (alertId: string) => void;
}

export const RoleViews: React.FC<Props> = ({
  role,
  lines,
  machines,
  orders,
  alerts,
  onApproveMove,
  onOpenAlert,
}) => {
  const [checkedParts, setCheckedParts] = useState<Record<string, boolean>>({
    "6206-2RS Bearing Assembly": false,
    "Synthetic Lithium Grease Cartridge": false,
    "Torque Calibration Gauge": false,
  });

  return (
    <motion.div
      key={role}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-card rounded-2xl p-4"
    >
      {role === "Manager" && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
              <IndianRupee className="h-4 w-4 text-zinc-400" />
              Manager Workspace · Orders & Financial Decisions
            </div>
            <span className="text-[11px] text-zinc-500">One-click SLA protection</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {orders.slice(0, 3).map((ord) => {
              const line = lines.find((l) => l.line_id === ord.line_id);
              const atRisk = (line?.compound_prob ?? 0) >= 0.35;
              return (
                <div
                  key={ord.order_id}
                  className={`rounded-xl border p-3 ${
                    atRisk ? "border-red-500/40 bg-red-950/15" : "border-white/[0.07] bg-[#0e1015]"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-num text-xs">
                    <span className="font-semibold text-zinc-100">{ord.order_id}</span>
                    <span className={atRisk ? "font-semibold text-red-300" : "text-emerald-400"}>
                      {atRisk ? "ENDANGERED" : "ON TRACK"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-300">
                    {ord.customer} · {ord.product}
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono-num text-[11px] text-zinc-500">
                    <span>Line {ord.line_id} · {ord.completed_qty}/{ord.qty}u</span>
                    <span className="text-amber-300">Rs {(ord.late_penalty_per_day_inr / 1000).toFixed(0)}k/d</span>
                  </div>
                  {atRisk && (
                    <button
                      onClick={() => void onApproveMove(ord.order_id, ord.line_id, "L2")}
                      className="mt-2.5 w-full rounded-lg bg-white py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                    >
                      Approve Transfer to Line 2
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {role === "Supervisor" && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
              <Users className="h-4 w-4 text-zinc-400" />
              Supervisor Workspace · Shift Coverage & Buffers
            </div>
            <span className="text-[11px] text-zinc-500">Live shift roster</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {lines.map((l) => {
              const gap = l.present_headcount < l.required_headcount || l.present_skilled < l.required_skilled;
              return (
                <div
                  key={l.line_id}
                  className={`rounded-xl border p-3 ${
                    gap ? "border-amber-500/40 bg-amber-950/15" : "border-white/[0.07] bg-[#0e1015]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-zinc-100">{l.line_id}</span>
                    <span className={`font-mono-num ${gap ? "text-amber-300" : "text-emerald-300"}`}>
                      {l.present_headcount}/{l.required_headcount} Staff
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400">
                    Certified: <span className="font-mono-num text-zinc-200">{l.present_skilled}/{l.required_skilled}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400">
                    Buffer Cover: <span className="font-mono-num text-zinc-200">{l.stock_cover_hours.toFixed(1)}h</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {role === "Maintenance" && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
              <Wrench className="h-4 w-4 text-zinc-400" />
              Maintenance Workspace · Work Orders & Parts Crib B-14
            </div>
            <span className="text-[11px] text-zinc-500">Diagnostics & spares</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] bg-[#0e1015] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-zinc-100">
                <span>Work Order: {alerts[0]?.machine_id || "L3-ARM"}</span>
                {alerts[0] && (
                  <button onClick={() => onOpenAlert(alerts[0].id)} className="text-zinc-300 hover:text-white underline">
                    Inspect Telemetry
                  </button>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {alerts[0]?.drivers.join(" · ") || "All 12 machines inside nominal vibration & thermal bounds."}
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 font-mono-num text-[11px]">
                {machines.filter((m) => m.line_id === (alerts[0]?.line_id || "L3")).map((m) => (
                  <div key={m.machine_id} className="rounded border border-white/[0.06] bg-zinc-900/80 p-1.5">
                    <div className="text-zinc-500">{m.machine_id}</div>
                    <div className="font-semibold text-zinc-100">{m.vibration_rms} mm/s</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0e1015] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                Spare Parts Readiness
              </div>
              <div className="space-y-1.5">
                {Object.entries(checkedParts).map(([part, checked]) => (
                  <label
                    key={part}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.06] bg-zinc-900/70 px-2.5 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-2 text-zinc-200">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setCheckedParts((p) => ({ ...p, [part]: !p[part] }))}
                        className="accent-emerald-400"
                      />
                      {part}
                    </span>
                    {checked && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
