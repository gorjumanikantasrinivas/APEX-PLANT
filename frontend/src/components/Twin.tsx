import React from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, CloudRain, ShieldCheck, UserCheck, UserMinus, Users } from "lucide-react";
import { AlertItem, LineState, MachineState } from "../types";
import { Conveyor } from "./Conveyor";
import { ProcessMachine } from "./ProcessMachine";
import { RobotArm } from "./RobotArm";

interface Props {
  lines: LineState[];
  machines: MachineState[];
  alerts: AlertItem[];
  onSelectLineOrAlert: (lineId: string) => void;
}

const LINE_BADGE: Record<string, string> = {
  NORMAL: "border-emerald-500/30 bg-emerald-950/35 text-emerald-300",
  WATCH: "border-amber-500/40 bg-amber-950/40 text-amber-300",
  WARNING: "border-orange-500/50 bg-orange-950/50 text-orange-300",
  CRITICAL: "border-red-500/60 bg-red-950/60 text-red-200",
  DOWN: "border-zinc-700 bg-zinc-900 text-zinc-300",
};

const LINE_BORDER: Record<string, string> = {
  NORMAL: "border-white/[0.08]",
  WATCH: "border-amber-500/35",
  WARNING: "border-orange-500/45",
  CRITICAL: "border-red-500/55",
  DOWN: "border-red-500/40",
};

export const Twin: React.FC<Props> = ({ lines, machines, alerts, onSelectLineOrAlert }) => {
  return (
    <div className="surface-card rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">
            Production Line Telemetry
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            4-Line Cell Inspection Grid
          </h2>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Nominal</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Watch</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-orange-400" /> Warning</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-red-500" /> Critical</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
        {lines.map((line) => {
          const lineMachines = machines.filter((m) => m.line_id === line.line_id);
          const arm = lineMachines.find((m) => m.machine_type === "robotic_arm");
          const conv = lineMachines.find((m) => m.machine_type === "conveyor");
          const proc = lineMachines.find((m) => m.machine_type === "process_machine");
          const lineAlert = alerts.find((a) => a.line_id === line.line_id);
          const lineDown = line.status === "DOWN";
          const absentCount = Math.max(0, line.required_headcount - line.present_headcount);

          return (
            <motion.div
              key={line.line_id}
              layout
              className={`relative rounded-xl border bg-[#101218] p-3.5 transition ${LINE_BORDER[line.status] || LINE_BORDER.NORMAL}`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono-num text-xs font-semibold text-zinc-200">
                    {line.line_id}
                  </span>
                  <span className="text-sm font-semibold text-zinc-100">{line.name.replace(/^Line \d+ · /, "")}</span>
                  <span className="hidden sm:inline-block text-xs text-zinc-500">· {line.product}</span>
                </div>

                <div className="flex items-center gap-2">
                  {line.rain_flag === 1 && (
                    <span className="flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-zinc-300">
                      <CloudRain className="h-3 w-3 text-zinc-400" /> Rain Transit
                    </span>
                  )}
                  <button
                    onClick={() => onSelectLineOrAlert(line.line_id)}
                    className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold transition hover:brightness-110 ${LINE_BADGE[line.status] || LINE_BADGE.NORMAL}`}
                  >
                    {line.status === "NORMAL" ? <ShieldCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    <span>{line.status}</span>
                    <span>{Math.round(line.compound_prob * 100)}%</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 items-center gap-2">
                {arm && (
                  <RobotArm
                    machine={arm}
                    throughputPct={line.throughput_pct}
                    hoursAhead={lineAlert?.hours_ahead ?? 5.7}
                    onClick={() => onSelectLineOrAlert(line.line_id)}
                  />
                )}
                {conv && (
                  <Conveyor
                    machine={conv}
                    materialRisk={line.p_material}
                    etaDelayH={line.material_eta_delay_h}
                    lineDown={lineDown}
                    onClick={() => onSelectLineOrAlert(line.line_id)}
                  />
                )}
                {proc && (
                  <ProcessMachine
                    machine={proc}
                    throughputPct={line.throughput_pct}
                    onClick={() => onSelectLineOrAlert(line.line_id)}
                  />
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-zinc-500" />
                  <div className="flex items-center gap-1">
                    {Array.from({ length: line.present_headcount }).map((_, i) => (
                      <UserCheck key={`p-${i}`} className="h-3.5 w-3.5 text-emerald-400" />
                    ))}
                    {Array.from({ length: absentCount }).map((_, i) => (
                      <UserMinus key={`g-${i}`} className="h-3.5 w-3.5 text-amber-400" />
                    ))}
                  </div>
                  <span className={`font-mono-num ${absentCount > 0 ? "text-amber-300 font-medium" : "text-zinc-400"}`}>
                    Staffing {line.present_headcount}/{line.required_headcount}
                  </span>
                </div>

                <div className="flex items-center gap-3 font-mono-num">
                  <span className={line.stock_cover_hours <= 4 ? "text-amber-300 font-medium" : "text-zinc-400"}>
                    Cover {line.stock_cover_hours.toFixed(1)}h
                  </span>
                  {line.impact_inr > 0 ? (
                    <button
                      onClick={() => onSelectLineOrAlert(line.line_id)}
                      className="flex items-center gap-0.5 font-medium text-red-300 hover:text-red-200"
                    >
                      Rs {(line.impact_inr / 100000).toFixed(2)}L at risk
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <span className="text-emerald-400/90">Nominal</span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
