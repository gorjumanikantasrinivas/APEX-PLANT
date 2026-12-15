import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  ChevronDown,
  FastForward,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AlertDrawer } from "./components/AlertDrawer";
import { AlertFeed } from "./components/AlertFeed";
import { AskAI } from "./components/AskAI";
import { Hero3DPlant } from "./components/Hero3DPlant";
import { LoginGate } from "./components/LoginGate";
import { PredictDashboard } from "./components/PredictDashboard";
import { RoleViews } from "./components/RoleViews";
import { Twin } from "./components/Twin";
import { usePlantStore } from "./store";
import { UserRole } from "./types";

const DEMO_SCRIPT = [
  {
    step: 1,
    caption: "1/8 · Nominal Baseline: All 4 production lines and 12 machines running inside healthy telemetry envelopes.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      s.closeAlertDrawer();
      await s.setClock({ paused: true, speed: 10 });
      await s.triggerScenario("NONE", 0, true);
    },
  },
  {
    step: 2,
    caption: "2/8 · Early Mechanical Signal: Line 3 robotic arm exhibits bearing vibration drift ~6h before static limits.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      await s.setClock({ step: 54, speed: 10, paused: false });
    },
  },
  {
    step: 3,
    caption: "3/8 · Compound Convergence: Monsoon busbar delay (+6.0h) and shift staffing gap (3/5) elevate Line 3 to Critical.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      await s.setClock({ step: 80, speed: 10, paused: true });
    },
  },
  {
    step: 4,
    caption: "4/8 · Explainable Diagnostics: Inspect Rs exposure breakdown, permutation drivers, and AI vs static alarm lead time.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      const top = usePlantStore.getState().state?.alerts[0];
      if (top) await s.openAlertDrawer(top.id);
    },
  },
  {
    step: 5,
    caption: "5/8 · What-If Rebalance: Moving Order ORD-8803 from Line 3 to Line 2 cuts financial exposure immediately.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      await s.previewWhatIf("move_order", "L3", "L2", "ORD-8803");
    },
  },
  {
    step: 6,
    caption: "6/8 · Escalation & Mitigation: Maintenance acknowledges L2 alert and executes transfer + standby swap.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      const top = usePlantStore.getState().state?.alerts[0];
      if (top) {
        await s.alertAction(top.id, "ack");
        await s.applyWhatIf("move_order", "L3", "L2", "ORD-8803");
      }
    },
  },
  {
    step: 7,
    caption: "7/8 · Counterfactual Outcome: Unmitigated Line 3 halts at 16:00. Early action avoided Rs 4.2L in stoppage & penalties.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      s.closeAlertDrawer();
      await s.setClock({ step: 118, paused: true });
    },
  },
  {
    step: 8,
    caption: "8/8 · Backtest Verified: 100% fault capture, +5.2h mean lead time gained, Rs 21.24L avoided over 75 days.",
    run: async (s: ReturnType<typeof usePlantStore.getState>) => {
      s.setDemoState(true, 8, "8/8 · Backtest Verified: 100% fault capture, +5.2h mean lead time gained, Rs 21.24L avoided.", true);
      document.getElementById("backtest")?.scrollIntoView({ behavior: "smooth" });
    },
  },
];

function useCountUp(target: number, durationMs = 420): number {
  const [val, setVal] = useState(target);
  const prevRef = useRef(target);
  useEffect(() => {
    const start = prevRef.current;
    const diff = target - start;
    if (Math.abs(diff) < 0.01) {
      setVal(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      setVal(start + diff * p);
      if (p < 1) raf = requestAnimationFrame(step);
      else prevRef.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return val;
}

export default function App() {
  const {
    authToken,
    authUser,
    state,
    timeline,
    role,
    selectedAlertId,
    alertDetail,
    sensorChart,
    whatIfPreview,
    askOpen,
    soundEnabled,
    toasts,
    demoActive,
    demoStep,
    demoCaption,
    spotlightBacktest,
    wsConnected,
    loginSuccess,
    logout,
    setRole,
    setAskOpen,
    toggleSound,
    connectSocket,
    fetchState,
    fetchTimeline,
    openAlertDrawer,
    closeAlertDrawer,
    alertAction,
    previewWhatIf,
    applyWhatIf,
    setClock,
    triggerScenario,
    setDemoState,
  } = usePlantStore();

  const [scenarioMenuOpen, setScenarioMenuOpen] = useState(false);
  const demoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!authToken) return;
    void fetchState(72);
    void fetchTimeline();
    connectSocket();
  }, [authToken, connectSocket, fetchState, fetchTimeline]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAskOpen(!askOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [askOpen, setAskOpen]);

  const stopDemo = () => {
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setDemoState(false, 0, "", false);
  };

  const runDemoStep = async (index: number) => {
    if (index >= DEMO_SCRIPT.length) {
      stopDemo();
      return;
    }
    const item = DEMO_SCRIPT[index];
    setDemoState(true, item.step, item.caption, item.step === 8);
    await item.run(usePlantStore.getState());
    demoTimerRef.current = window.setTimeout(() => {
      void runDemoStep(index + 1);
    }, 11000);
  };

  const startDemo = () => {
    if (demoActive) {
      stopDemo();
      return;
    }
    void runDemoStep(0);
  };

  const kpis = state?.kpis;
  const animCont = useCountUp(kpis?.continuity_pct ?? 98.4);
  const animInr = useCountUp((kpis?.inr_at_risk_24h ?? 0) / 100000);
  const animAlerts = useCountUp(kpis?.active_alerts ?? 0);
  const animLead = useCountUp(kpis?.avg_lead_time_hours ?? 6.2);
  const hasCritical = state?.alerts.some((a) => a.severity === "Critical") ?? false;

  const handleLineSelect = (lineId: string) => {
    const found = state?.alerts.find((a) => a.line_id === lineId) || state?.alerts[0];
    if (found) {
      void openAlertDrawer(found.id);
    } else {
      document.getElementById("operations")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  if (!authToken) {
    return <LoginGate onAuthenticated={loginSuccess} />;
  }

  return (
    <div className={`min-h-screen bg-[#090a0d] text-zinc-100 ${hasCritical ? "critical-vignette" : ""}`}>
      {/* PRECISION NAVIGATION HEADER */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090a0d]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-6 py-3">
          {/* Brand + Live Clock */}
          <div className="flex items-center gap-5">
            <a href="#overview" className="flex items-center gap-2.5">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="shrink-0">
                <rect x="2" y="2" width="20" height="20" rx="4" stroke="#f4f4f5" strokeWidth="1.6" />
                <path d="M7 16L12 7L17 16H7Z" stroke="#10b981" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
              <div className="leading-none">
                <span className="font-display text-sm font-bold tracking-tight text-white">APEX</span>
                <span className="ml-1.5 text-[10px] font-mono-num uppercase tracking-[0.16em] text-zinc-500">PLANT OS</span>
              </div>
            </a>

            <nav className="hidden items-center gap-5 text-xs font-medium text-zinc-400 md:flex">
              <a href="#overview" className="hover:text-white transition">3D Overview</a>
              <a href="#operations" className="hover:text-white transition">Operations</a>
              <a href="#predictor" className="hover:text-white transition">ML Predictor</a>
              <a href="#backtest" className="hover:text-white transition">Backtest</a>
            </nav>
          </div>

          {/* Clock + Role + Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-[#101218] px-2.5 py-1 xl:flex">
              <span className={`h-1.5 w-1.5 rounded-full ${wsConnected ? "bg-emerald-400" : "bg-amber-400"}`} />
              <span className="font-mono-num text-[11px] text-zinc-300">{state?.sim_time || "2026-12-15 12:00:00"}</span>
              <button
                onClick={() => void setClock({ paused: !state?.clock.paused })}
                className="ml-1 rounded p-0.5 text-zinc-400 hover:text-white"
                title={state?.clock.paused ? "Resume" : "Pause"}
              >
                {state?.clock.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </button>
              {[1, 10, 60].map((spd) => (
                <button
                  key={spd}
                  onClick={() => void setClock({ speed: spd, paused: false })}
                  className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                    state?.clock.speed === spd ? "bg-white text-zinc-950" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Role Selector */}
            <div className="flex rounded-lg border border-white/[0.08] bg-[#101218] p-0.5">
              {(["Manager", "Supervisor", "Maintenance"] as UserRole[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    role === r ? "bg-white text-zinc-950 font-semibold" : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Scenarios dropdown */}
            <div className="relative">
              <button
                onClick={() => setScenarioMenuOpen((o) => !o)}
                className="flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#101218] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/25"
              >
                <span>Scenarios</span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
              </button>
              {scenarioMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-white/15 bg-[#0c0e13] p-1.5 shadow-2xl z-50">
                  {[
                    { code: "A", label: "A: Bearing Wear (L3-ARM)" },
                    { code: "B", label: "B: Rain Material Delay (L3)" },
                    { code: "C", label: "C: Holiday Shift Gap (L3)" },
                    { code: "D", label: "D: Tool Wear Quality (L2)" },
                    { code: "E", label: "E: Hero Compound (A+B+C)" },
                  ].map((sc) => (
                    <button
                      key={sc.code}
                      onClick={() => {
                        setScenarioMenuOpen(false);
                        void triggerScenario(sc.code);
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-white/[0.06]"
                    >
                      {sc.label}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setScenarioMenuOpen(false);
                      void triggerScenario("NONE", 0, true);
                    }}
                    className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t border-white/10 px-2.5 py-1.5 text-left text-xs text-emerald-300 hover:bg-white/[0.06]"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset All Nominal
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setAskOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101218] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/25"
            >
              <Search className="h-3.5 w-3.5 text-zinc-400" />
              <span className="hidden sm:inline">Query</span>
              <kbd className="rounded bg-white/[0.06] px-1 font-mono-num text-[10px] text-zinc-400">⌘K</kbd>
            </button>

            <button
              onClick={startDemo}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                demoActive
                  ? "bg-red-500 text-white hover:bg-red-400"
                  : "bg-white text-zinc-950 hover:bg-zinc-200"
              }`}
            >
              {demoActive ? "Stop Story" : "Play Story Demo"}
            </button>

            <button
              onClick={toggleSound}
              title="Toggle alert tone"
              className="rounded-lg border border-white/[0.08] bg-[#101218] p-1.5 text-zinc-400 hover:text-white"
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-zinc-100" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            <button
              onClick={() => {
                stopDemo();
                logout();
              }}
              title={`Signed in as ${authUser?.display_name || authUser?.username || "User"} — Sign out`}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101218] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-white/25 hover:text-white"
            >
              <span className="hidden xl:inline font-mono-num text-[11px] text-zinc-400">
                {authUser?.username}
              </span>
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* STORY CAPTION BAR */}
      <AnimatePresence>
        {demoActive && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="sticky top-[57px] z-30 border-b border-white/10 bg-[#101218]/95 px-6 py-2.5 backdrop-blur-md"
          >
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium text-zinc-100">{demoCaption}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
                    void runDemoStep(demoStep);
                  }}
                  className="flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                >
                  Next <FastForward className="h-3 w-3" />
                </button>
                <button
                  onClick={stopDemo}
                  className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
                >
                  Exit
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SECTION 1: 3D LANDING HERO */}
      <section id="overview" className="arch-grid relative border-b border-white/[0.07]">
        <div className="mx-auto max-w-[1600px] px-6 pb-12 pt-10 lg:pt-14">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Editorial Copy */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-mono-num uppercase tracking-[0.14em] text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Pune Plant #04 · Live Multi-Line Telemetry
              </div>

              <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl">
                Predict production disruptions hours before static alarms fire.
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-zinc-400">
                Unified telemetry across 12 industrial machines, inbound material transit, shift certifications, and tool-wear quality — prioritized by real-time rupee exposure.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#operations"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200"
                >
                  Inspect Live Floor <ArrowDownRight className="h-4 w-4" />
                </a>
                <a
                  href="#predictor"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-white/30 hover:bg-white/[0.08]"
                >
                  Open ML Predictor
                </a>
              </div>
            </div>

            {/* Interactive 3D WebGL Plant Scene */}
            <div className="lg:col-span-7">
              {state && (
                <Hero3DPlant
                  lines={state.lines}
                  machines={state.machines}
                  onSelectLine={handleLineSelect}
                />
              )}
            </div>
          </div>

          {/* Architectural Metric Strip */}
          <div className="mt-10 grid grid-cols-2 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.08] bg-[#0e1015]/90 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Plant Continuity</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-white">{animCont.toFixed(1)}%</div>
              <div className="mt-0.5 text-xs text-zinc-500">Across 4 active assembly lines</div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">24h Exposure</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-red-300">Rs {animInr.toFixed(2)}L</div>
              <div className="mt-0.5 text-xs text-zinc-500">Margin, overtime, scrap & SLA</div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Active Warnings</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-amber-300">{Math.round(animAlerts)}</div>
              <div className="mt-0.5 text-xs text-zinc-500">Ranked by expected rupee loss</div>
            </div>
            <div className="p-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Mean Lead Time</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-300">{animLead.toFixed(1)}h</div>
              <div className="mt-0.5 text-xs text-zinc-500">+5.2h ahead of static thresholds</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: OPERATIONS FLOOR & PRIORITIZED RISK FEED */}
      <section id="operations" className="mx-auto max-w-[1600px] px-6 py-12">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {state && (
              <>
                <Twin
                  lines={state.lines}
                  machines={state.machines}
                  alerts={state.alerts}
                  onSelectLineOrAlert={handleLineSelect}
                />
                <RoleViews
                  role={role}
                  lines={state.lines}
                  machines={state.machines}
                  orders={state.orders}
                  alerts={state.alerts}
                  onApproveMove={async (orderId, fromLine, toLine) => {
                    await applyWhatIf("move_order", fromLine, toLine, orderId);
                  }}
                  onOpenAlert={(aid) => void openAlertDrawer(aid)}
                />
              </>
            )}
          </div>

          <div className="lg:col-span-4 xl:col-span-3">
            {state && (
              <AlertFeed
                alerts={state.alerts}
                resolvedOutcomes={state.resolved_outcomes}
                selectedId={selectedAlertId}
                onSelect={(aid) => void openAlertDrawer(aid)}
              />
            )}
          </div>
        </div>
      </section>

      {/* SECTION 3: INTERACTIVE ML PREDICTION LAB */}
      <section id="predictor" className="border-t border-white/[0.07] bg-[#0b0c10]">
        <div className="mx-auto max-w-[1600px] px-6 py-12">
          <PredictDashboard role={role} />
        </div>
      </section>

      {/* SECTION 4: 24H RISK MATRIX & VERIFIED 75-DAY BACKTEST */}
      {state && (
        <section id="backtest" className="border-t border-white/[0.07] bg-[#090a0d]">
          <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 px-6 py-12 lg:grid-cols-12">
            <div className="surface-card rounded-2xl p-5 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Temporal Forecast</span>
                  <h3 className="font-display text-base font-semibold text-white">24-Hour Risk Matrix (Click to Scrub)</h3>
                </div>
                <span className="font-mono-num text-xs text-zinc-400">
                  Step {state.clock.sim_index} / {state.clock.max_index}
                </span>
              </div>
              <div className="space-y-2 overflow-x-auto">
                {["L1", "L2", "L3", "L4"].map((lid) => (
                  <div key={lid} className="flex items-center gap-2.5">
                    <span className="w-7 font-mono-num text-xs font-semibold text-zinc-300">{lid}</span>
                    <div
                      className="grid flex-1 gap-1"
                      style={{ gridTemplateColumns: `repeat(${Math.max(12, timeline.length)}, minmax(0, 1fr))` }}
                    >
                      {timeline.map((pt) => {
                        const p = pt.lines[lid]?.prob ?? 0;
                        const bg =
                          p >= 0.8
                            ? "bg-red-500"
                            : p >= 0.6
                            ? "bg-orange-400"
                            : p >= 0.3
                            ? "bg-amber-400"
                            : "bg-emerald-500/30";
                        const active = Math.abs(state.clock.sim_index - pt.sim_index) <= 6;
                        return (
                          <button
                            key={`${lid}-${pt.sim_index}`}
                            title={`${lid} @ ${pt.time}: ${Math.round(p * 100)}% risk`}
                            onClick={() => void setClock({ step: pt.sim_index, paused: true })}
                            className={`h-5 rounded-sm transition hover:brightness-125 ${bg} ${
                              active ? "ring-2 ring-white" : ""
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              className={`surface-card rounded-2xl p-5 lg:col-span-5 transition ${
                spotlightBacktest ? "ring-2 ring-emerald-400" : ""
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">Empirical Proof</span>
                  <h3 className="font-display text-base font-semibold text-white">75-Day Backtest vs Static Alarms</h3>
                </div>
                <span className="rounded-md border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 font-mono-num text-xs font-semibold text-emerald-300">
                  +{state.backtest.lead_time_gained_hours}h Lead Gained
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono-num">
                <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3">
                  <div className="text-[10px] text-zinc-500">Capture Rate</div>
                  <div className="mt-1 text-base font-semibold text-white">
                    {state.backtest.ai_caught_pct}%
                    <span className="ml-1 text-xs text-zinc-500">/ {state.backtest.static_caught_pct}%</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3">
                  <div className="text-[10px] text-zinc-500">Mean Lead</div>
                  <div className="mt-1 text-base font-semibold text-white">
                    {state.backtest.ai_mean_lead_time_hours}h
                    <span className="ml-1 text-xs text-zinc-500">vs {state.backtest.static_mean_lead_time_hours}h</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3">
                  <div className="text-[10px] text-zinc-500">False Alarms</div>
                  <div className="mt-1 text-base font-semibold text-amber-300">
                    {state.backtest.ai_false_alarms_per_week}/w
                    <span className="ml-1 text-xs text-zinc-500">vs {state.backtest.static_false_alarms_per_week}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
                  <div className="text-[10px] text-emerald-300">Value Avoided</div>
                  <div className="mt-1 text-base font-semibold text-emerald-200">{state.backtest.inr_avoided_display}</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SLIDE-OVER ALERT DRAWER */}
      <AnimatePresence>
        {alertDetail && (
          <AlertDrawer
            alert={alertDetail}
            sensorChart={sensorChart}
            role={role}
            whatIfPreview={whatIfPreview}
            onClose={closeAlertDrawer}
            onAction={alertAction}
            onPreviewWhatIf={previewWhatIf}
            onApplyWhatIf={applyWhatIf}
          />
        )}
      </AnimatePresence>

      {/* COMMAND QUERY MODAL */}
      <AskAI open={askOpen} role={role} onClose={() => setAskOpen(false)} />

      {/* TOASTS */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className={`w-72 rounded-xl border p-3 shadow-2xl backdrop-blur-md ${
                t.tone === "danger"
                  ? "border-red-500/45 bg-red-950/90 text-red-100"
                  : t.tone === "success"
                  ? "border-emerald-500/45 bg-emerald-950/90 text-emerald-100"
                  : "border-white/15 bg-[#101218]/95 text-zinc-100"
              }`}
            >
              <div className="text-xs font-semibold">{t.title}</div>
              <div className="text-[11px] opacity-85">{t.detail}</div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
