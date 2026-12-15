import React from "react";
import { motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { MachineState } from "../types";

interface Props {
  machine: MachineState;
  throughputPct: number;
  hoursAhead?: number;
  onClick: () => void;
}

const STATUS_COLORS = {
  NORMAL: { accent: "#10b981", arm: "#d4d4d8", badge: "text-emerald-300 border-emerald-500/30 bg-emerald-950/40" },
  WATCH: { accent: "#f59e0b", arm: "#fde68a", badge: "text-amber-300 border-amber-500/40 bg-amber-950/40" },
  WARNING: { accent: "#f97316", arm: "#fdba74", badge: "text-orange-300 border-orange-500/40 bg-orange-950/50" },
  CRITICAL: { accent: "#ef4444", arm: "#fca5a5", badge: "text-red-300 border-red-500/50 bg-red-950/60" },
  DOWN: { accent: "#52525b", arm: "#52525b", badge: "text-zinc-400 border-zinc-700 bg-zinc-900" },
};

export const RobotArm: React.FC<Props> = ({ machine, throughputPct, hoursAhead = 5.7, onClick }) => {
  const st = machine.status;
  const palette = STATUS_COLORS[st] || STATUS_COLORS.NORMAL;
  const shakeClass =
    st === "CRITICAL" ? "anim-critical" : st === "WARNING" ? "anim-warning" : st === "WATCH" ? "anim-watch" : "";
  const cycleSec = st === "DOWN" ? 0 : Math.max(1.4, 3.2 - (throughputPct / 100) * 1.4);
  const stutter = st === "WARNING" || st === "CRITICAL";

  return (
    <div
      onClick={onClick}
      className={`group relative flex flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-[#0c0e13] p-2.5 cursor-pointer transition hover:border-white/25 ${shakeClass}`}
    >
      {st === "CRITICAL" && (
        <div className="absolute -top-2.5 right-1.5 z-20 flex items-center gap-1 rounded-md border border-red-500/60 bg-red-950/95 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold text-red-200">
          <AlertTriangle className="h-2.5 w-2.5" />
          <span>T-{hoursAhead.toFixed(1)}h</span>
        </div>
      )}

      <svg viewBox="0 0 130 96" className="h-20 w-28 overflow-visible">
        {/* Pedestal */}
        <rect x="14" y="74" width="38" height="12" rx="2" fill="#18181b" stroke="#3f3f46" strokeWidth="1.4" />
        <circle cx="33" cy="70" r="8" fill="#27272a" stroke={palette.accent} strokeWidth="1.6" />

        {/* Articulated 2-segment arm + 4-finger gripper */}
        <motion.g
          style={{ originX: "33px", originY: "70px" }}
          animate={
            st === "DOWN"
              ? { rotate: -22 }
              : stutter
              ? { rotate: [-8, -32, -26, -42, -8] }
              : { rotate: [-6, -38, -6] }
          }
          transition={
            st === "DOWN"
              ? { duration: 0.2 }
              : { duration: cycleSec, repeat: Infinity, ease: stutter ? "easeIn" : "easeInOut" }
          }
        >
          <line x1="33" y1="70" x2="54" y2="34" stroke="#3f3f46" strokeWidth="7" strokeLinecap="round" />
          <line x1="33" y1="70" x2="54" y2="34" stroke={palette.arm} strokeWidth="2" strokeLinecap="round" />
          <circle cx="54" cy="34" r="5" fill="#18181b" stroke={palette.accent} strokeWidth="1.6" />

          <motion.g
            style={{ originX: "54px", originY: "34px" }}
            animate={
              st === "DOWN"
                ? { rotate: 38 }
                : stutter
                ? { rotate: [25, 58, 42, 65, 25] }
                : { rotate: [22, 62, 22] }
            }
            transition={
              st === "DOWN"
                ? { duration: 0.2 }
                : { duration: cycleSec, repeat: Infinity, ease: "easeInOut" }
            }
          >
            <line x1="54" y1="34" x2="94" y2="42" stroke="#3f3f46" strokeWidth="5.5" strokeLinecap="round" />
            <line x1="54" y1="34" x2="94" y2="42" stroke={palette.arm} strokeWidth="1.6" strokeLinecap="round" />
            <rect x="92" y="36" width="8" height="12" rx="1.5" fill="#27272a" stroke={palette.accent} strokeWidth="1.3" />
            <path
              d="M100 37 L109 33 L113 36 M100 40 L111 39 L114 41 M100 44 L111 45 L114 47 M100 47 L108 51 L111 49"
              fill="none"
              stroke={palette.arm}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {st !== "DOWN" && (
              <motion.rect
                x="105"
                y="38"
                width="9"
                height="9"
                rx="1.5"
                fill="#e4e4e7"
                fillOpacity="0.7"
                stroke="#a1a1aa"
                strokeWidth="1"
                animate={{ opacity: [1, 1, 0.2, 1] }}
                transition={{ duration: cycleSec, repeat: Infinity }}
              />
            )}
          </motion.g>
        </motion.g>

        {(st === "WARNING" || st === "CRITICAL") && (
          <g>
            <motion.circle
              cx="54"
              cy="30"
              r="2"
              fill="#fbbf24"
              animate={{ opacity: [0, 1, 0], cx: [54, 62, 68], cy: [30, 20, 26] }}
              transition={{ duration: 0.55, repeat: Infinity }}
            />
          </g>
        )}

        {st === "DOWN" && (
          <g transform="rotate(-10 65 48)">
            <rect x="28" y="36" width="74" height="20" rx="2" fill="#090a0d" stroke="#ef4444" strokeWidth="1.5" />
            <text x="65" y="50" textAnchor="middle" fill="#fca5a5" fontSize="10" fontWeight="600" letterSpacing="1.5">
              STOPPED
            </text>
          </g>
        )}
      </svg>

      <div className="mt-1 flex w-full items-center justify-between text-[10px]">
        <span className="font-mono-num font-medium text-zinc-300 truncate">{machine.machine_id}</span>
        <span className={`rounded border px-1.5 py-0.5 font-mono-num font-semibold ${palette.badge}`}>
          {Math.round(machine.probability * 100)}%
        </span>
      </div>

      {/* Hover Telemetry Readout */}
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
