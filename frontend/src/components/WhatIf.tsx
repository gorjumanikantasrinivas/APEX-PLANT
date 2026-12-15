import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRightLeft, Check, GripVertical } from "lucide-react";
import { WhatIfResult } from "../types";

interface Props {
  lineId: string;
  orderId: string;
  preview: WhatIfResult | null;
  onPreview: (actionType: string, lineId: string, targetLine: string, orderId: string) => Promise<void>;
  onApply: (actionType: string, lineId: string, targetLine: string, orderId: string) => Promise<void>;
}

export const WhatIf: React.FC<Props> = ({ lineId, orderId, preview, onPreview, onApply }) => {
  const [dragging, setDragging] = useState(false);
  const [targetLine, setTargetLine] = useState("L2");

  const handleDropOnLine = (destLine: string) => {
    setDragging(false);
    setTargetLine(destLine);
    void onPreview("move_order", lineId, destLine, orderId);
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#101218] p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-zinc-200">
          <ArrowRightLeft className="h-3.5 w-3.5 text-zinc-400" />
          What-If Rebalance Simulator
        </div>
        <span className="text-[10px] text-zinc-500">Drag order or select scenario</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div
          draggable
          onDragStart={() => setDragging(true)}
          onDragEnd={() => setDragging(false)}
          className={`flex cursor-grab items-center justify-between rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 active:cursor-grabbing ${
            dragging ? "opacity-60 ring-1 ring-white" : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <GripVertical className="h-4 w-4 text-amber-300" />
            <div>
              <div className="font-mono-num text-xs font-semibold text-zinc-100">{orderId}</div>
              <div className="text-[10px] text-zinc-400">On {lineId} · Drag to L2 or L4</div>
            </div>
          </div>
          <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-300">EXPOSED</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {["L2", "L4"].map((dest) => (
            <div
              key={dest}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOnLine(dest)}
              onClick={() => handleDropOnLine(dest)}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-2 text-center transition ${
                dragging
                  ? "border-white/60 bg-white/10"
                  : targetLine === dest && preview?.action_type === "move_order"
                  ? "border-emerald-400 bg-emerald-950/30"
                  : "border-zinc-700 bg-zinc-900/60 hover:border-zinc-500"
              }`}
            >
              <span className="font-mono-num text-xs font-semibold text-zinc-100">Move → {dest}</span>
              <span className="text-[10px] text-zinc-500">Drop or click</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button
          onClick={() => void onPreview("move_order", lineId, "L2", orderId)}
          className="rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10"
        >
          Move {orderId} → L2
        </button>
        <button
          onClick={() => void onPreview("swap_standby", lineId, "L2", orderId)}
          className="rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/25"
        >
          Swap Standby Unit
        </button>
        <button
          onClick={() => void onPreview("expedite_material", lineId, "L2", orderId)}
          className="rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/25"
        >
          Expedite Material
        </button>
        <button
          onClick={() => void onPreview("add_overtime", lineId, "L2", orderId)}
          className="rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/25"
        >
          Add Skilled OT
        </button>
      </div>

      {preview && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/25 p-2.5"
        >
          <div className="flex items-center gap-4 font-mono-num text-xs">
            <div>
              <div className="text-[10px] text-zinc-400">BEFORE</div>
              <div className="font-semibold text-red-300">
                Rs {(preview.before.impact_inr / 100000).toFixed(2)}L ({Math.round(preview.before.probability * 100)}%)
              </div>
            </div>
            <span className="text-zinc-500">→</span>
            <div>
              <div className="text-[10px] text-zinc-400">AFTER</div>
              <div className="font-semibold text-emerald-300">
                Rs {(preview.after.impact_inr / 100000).toFixed(2)}L ({Math.round(preview.after.probability * 100)}%)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded bg-emerald-500/15 px-2 py-1 font-mono-num text-xs font-semibold text-emerald-300">
              -Rs {(preview.delta_inr_saved / 100000).toFixed(2)}L Saved
            </span>
            <button
              onClick={() => void onApply(preview.action_type, preview.line_id, preview.target_line, preview.order_id)}
              className="flex items-center gap-1 rounded-md bg-white px-3 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
            >
              <Check className="h-3.5 w-3.5" />
              Apply
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};
