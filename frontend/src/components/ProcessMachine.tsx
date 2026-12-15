import React from "react";
import { motion } from "framer-motion";
import { MachineState } from "../types";

interface Props {
  machine: MachineState;
  throughputPct: number;
  onClick: () => void;
}

export const ProcessMachine: React.FC<Props> = ({ machine, throughputPct, onClick }) => {
  const st = machine.status;
  const accent =
    st === "CRITICAL"
      ? "#ef4444"
      : st === "WARNING"
      ? "#f97316"
      : st === "WATCH"
      ? "#f59e0b"
      : st === "DOWN"
      ? "#52525b"
      : "#10b981";

  const shakeClass =
    st === "CRITICAL" ? "anim-critical" : st === "WARNING" ? "anim-warning" : st === "WATCH" ? "anim-watch" : "";
  const strokeSec = st === "DOWN" ? 0 : Math.max(0.9, 2.2 - (throughputPct / 100) * 1.0);

  return (
    <div
      onClick={onClick}
      className={`group relative flex flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-[#0c0e13] p-2.5 cursor-pointer transition hover:border-white/25 ${shakeClass}`}
    >
      <svg viewBox="0 0 120 96" className="h-20 w-28 overflow-visible">
        <rect x="20" y="14" width="80" height="70" rx="4" fill="#18181b" stroke="#3f3f46" strokeWidth="1.8" />
        <rect x="34" y="6" width="52" height="10" rx="2" fill="#27272a" stroke="#52525b" strokeWidth="1.2" />

        <motion.g
          animate={st === "DOWN" ? { y: 0 } : { y: [0, 18, 0] }}
          transition={st === "DOWN" ? {} : { duration: strokeSec, repeat: Infinity, ease: "easeInOut" }}
        >
          <rect x="52" y="18" width="16" height="22" rx="1.5" fill="#3f3f46" stroke="#a1a1aa" strokeWidth="1.3" />
          <rect x="40" y="38" width="40" height="8" rx="1.5" fill="#52525b" stroke={accent} strokeWidth="1.4" />
        </motion.g>

        <rect x="34" y="64" width="52" height="12" rx="2" fill="#27272a" stroke="#3f3f46" strokeWidth="1.2" />

        <motion.circle
          cx="88"
          cy="24"
          r="3.2"
          fill={accent}
          animate={st === "DOWN" ? { opacity: 0.25 } : { opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 1.0, repeat: Infinity }}
        />

        {st === "DOWN" && (
          <g transform="rotate(-10 60 48)">
            <rect x="24" y="38" width="72" height="20" rx="2" fill="#090a0d" stroke="#ef4444" strokeWidth="1.5" />
            <text x="60" y="52" textAnchor="middle" fill="#fca5a5" fontSize="10" fontWeight="600" letterSpacing="1.2">
              STOPPED
            </text>
          </g>
        )}
      </svg>

      <div className="mt-1 flex w-full items-center justify-between text-[10px]">
        <span className="font-mono-num font-medium text-zinc-300 truncate">{machine.machine_id}</span>
        <span className="font-mono-num text-zinc-400">{machine.rpm.toFixed(0)} rpm</span>
      </div>

      <div className="pointer-events-none absolute -top-14 left-1/2 z-30 hidden w-40 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0c0e13]/95 p-2 text-[10px] shadow-2xl group-hover:block">
        <div className="mb-1 font-medium text-zinc-200 truncate">{machine.name}</div>
        <div className="grid grid-cols-3 gap-1 font-mono-num text-zinc-300">
          <div><span className="text-zinc-500">T</span> {machine.temperature}°</div>
          <div><span className="text-zinc-500">P</span> {machine.pressure}b</div>
          <div><span className="text-zinc-500">A</span> {machine.motor_current}</div>
        </div>
      </div>
    </div>
  );
};
