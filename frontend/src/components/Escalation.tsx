import React from "react";
import { ArrowUpRight, Check, Clock, ShieldCheck, UserCheck } from "lucide-react";
import { EscalationState } from "../types";

interface Props {
  alertId: string;
  escalation: EscalationState;
  onAction: (alertId: string, action: "ack" | "assign" | "escalate" | "resolve", payload?: Record<string, unknown>) => Promise<void>;
}

const STAGES: EscalationState["stage"][] = ["New", "Acknowledged", "Assigned", "In Progress", "Resolved"];

function formatSla(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const Escalation: React.FC<Props> = ({ alertId, escalation, onAction }) => {
  const currentIdx = STAGES.indexOf(escalation.stage);

  return (
    <div className="rounded-xl border border-white/10 bg-[#101218] p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.1em] text-zinc-200">
            Escalation & SLA Workflow
          </div>
          <div className="text-[11px] text-zinc-400">
            {escalation.level_title} · <span className="text-zinc-200">{escalation.owner}</span>
          </div>
        </div>

        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono-num text-xs font-semibold ${
            escalation.auto_escalated
              ? "border-red-500/50 bg-red-950/60 text-red-200"
              : "border-amber-500/40 bg-amber-950/40 text-amber-200"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>SLA {formatSla(escalation.sla_remaining_seconds)}</span>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-1">
        {STAGES.map((stage, idx) => {
          const done = idx <= currentIdx;
          return (
            <div key={stage} className="flex flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <div className={`h-px flex-1 ${idx === 0 ? "bg-transparent" : done ? "bg-zinc-200" : "bg-zinc-800"}`} />
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold ${
                    done
                      ? "border-zinc-200 bg-white text-zinc-950"
                      : "border-zinc-700 bg-zinc-900 text-zinc-500"
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : idx + 1}
                </div>
                <div className={`h-px flex-1 ${idx === STAGES.length - 1 ? "bg-transparent" : idx < currentIdx ? "bg-zinc-200" : "bg-zinc-800"}`} />
              </div>
              <span className={`mt-1 text-[10px] ${done ? "font-medium text-zinc-200" : "text-zinc-500"}`}>
                {stage}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => void onAction(alertId, "ack")}
          className="flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white/10"
        >
          <UserCheck className="h-3.5 w-3.5" /> Acknowledge
        </button>
        <button
          onClick={() => void onAction(alertId, "assign", { assignee: "Vikram S. (Maintenance Lead)" })}
          className="rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/25"
        >
          Assign Maintenance
        </button>
        <button
          onClick={() => void onAction(alertId, "escalate")}
          className="flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/40 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-950/70"
        >
          <ArrowUpRight className="h-3.5 w-3.5" /> Escalate Tier
        </button>
        <button
          onClick={() => void onAction(alertId, "resolve", { resolution_note: "Standby & rebalance executed" })}
          className="ml-auto flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Resolve
        </button>
      </div>

      <div className="mt-2.5 max-h-20 space-y-1 overflow-y-auto border-t border-white/[0.07] pt-2 text-[10px] text-zinc-400">
        {escalation.history.map((h, i) => (
          <div key={i} className="flex gap-2">
            <span className="font-mono-num text-zinc-300">[{h.ts}]</span>
            <span>{h.event}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
