import React from "react";
import { motion } from "framer-motion";
import { Truck } from "lucide-react";
import { MachineState } from "../types";

interface Props {
  machine: MachineState;
  materialRisk: number;
  etaDelayH: number;
  lineDown: boolean;
  onClick: () => void;
}

export const Conveyor: React.FC<Props> = ({ machine, materialRisk, etaDelayH, lineDown, onClick }) => {
  const isMaterialStarved = materialRisk >= 0.35;
  const st = lineDown ? "DOWN" : machine.status;
  const stroke =
    st === "CRITICAL"
      ? "#ef4444"
      : st === "WARNING"
      ? "#f97316"
      : st === "WATCH" || isMaterialStarved
      ? "#f59e0b"
      : st === "DOWN"
      ? "#52525b"
      : "#10b981";

  return (
    <div
      onClick={onClick}
      className="group relative flex flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-[#0c0e13] p-2.5 cursor-pointer transition hover:border-white/25"
    >
      {isMaterialStarved && (
        <div className="absolute -top-2.5 left-1.5 z-20 flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/95 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold text-amber-200">
          <Truck className="h-2.5 w-2.5" />
          <span>ETA +{etaDelayH.toFixed(1)}h</span>
        </div>
      )}

      <svg viewBox="0 0 150 96" className="h-20 w-32 overflow-visible">
        <rect x="8" y="54" width="134" height="16" rx="8" fill="#18181b" stroke="#3f3f46" strokeWidth="1.5" />
        <line
          x1="16"
          y1="57"
          x2="134"
          y2="57"
          stroke={stroke}
          strokeWidth="1.8"
          strokeDasharray="6 8"
          className={st === "DOWN" ? "" : isMaterialStarved ? "anim-belt-slow" : "anim-belt"}
        />

        {[22, 48, 75, 102, 128].map((cx) => (
          <motion.g
            key={cx}
            style={{ originX: `${cx}px`, originY: "62px" }}
            animate={st === "DOWN" ? {} : { rotate: 360 }}
            transition={{ duration: isMaterialStarved ? 3.2 : 1.1, repeat: Infinity, ease: "linear" }}
          >
            <circle cx={cx} cy="62" r="4.5" fill="#27272a" stroke="#71717a" strokeWidth="1.1" />
            <line x1={cx - 3} y1="62" x2={cx + 3} y2="62" stroke="#a1a1aa" strokeWidth="1" />
          </motion.g>
        ))}

        {st === "DOWN" ? (
          <g>
            <rect x="14" y="42" width="12" height="11" rx="1.5" fill="#3f3f46" stroke="#71717a" strokeWidth="1" />
            <rect x="28" y="42" width="12" height="11" rx="1.5" fill="#3f3f46" stroke="#71717a" strokeWidth="1" />
            <rect x="20" y="30" width="12" height="11" rx="1.5" fill="#52525b" stroke="#a1a1aa" strokeWidth="1" />
            <text x="98" y="46" fill="#71717a" fontSize="8" fontFamily="monospace">STARVED</text>
          </g>
        ) : isMaterialStarved ? (
          <text x="75" y="44" textAnchor="middle" fill="#f59e0b" fontSize="8.5" fontFamily="monospace">
            LOW BUFFER COVER
          </text>
        ) : (
          [0, 1, 2].map((idx) => (
            <motion.rect
              key={idx}
              y="41"
              width="13"
              height="11"
              rx="1.5"
              fill="#d4d4d8"
              fillOpacity="0.82"
              stroke="#71717a"
              strokeWidth="1"
              animate={{ x: [12, 124], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, delay: idx * 0.85, ease: "linear" }}
            />
          ))
        )}
      </svg>

      <div className="mt-1 flex w-full items-center justify-between text-[10px]">
        <span className="font-mono-num font-medium text-zinc-300 truncate">{machine.machine_id}</span>
        <span className="font-mono-num text-zinc-400">{machine.output_rate.toFixed(0)} u/h</span>
      </div>

      <div className="pointer-events-none absolute -top-14 left-1/2 z-30 hidden w-40 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0c0e13]/95 p-2 text-[10px] shadow-2xl group-hover:block">
        <div className="mb-1 font-medium text-zinc-200 truncate">{machine.name}</div>
        <div className="grid grid-cols-3 gap-1 font-mono-num text-zinc-300">
          <div><span className="text-zinc-500">T</span> {machine.temperature}°</div>
          <div><span className="text-zinc-500">V</span> {machine.vibration_rms}</div>
          <div><span className="text-zinc-500">A</span> {machine.motor_current}</div>
        </div>
      </div>
    </div>
  );
};
