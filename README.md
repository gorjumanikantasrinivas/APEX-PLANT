# APEX TWIN — AI-Enabled Production Disruption Early Warning System

Predict what happens **NEXT** across manufacturing lines before breakdowns, material stockouts, quality drift, or shift staffing gaps impact output and customer SLAs.

## Architecture
- **Phase 1 — Synthetic Data (`backend/data_gen.py`)**: Seeded 75-day multi-modal manufacturing dataset (4 production lines × 3 machines = 12 machines, 259,200 5-min sensor ticks, hourly production logs, shifts, quality inspections, material arrivals, customer orders, operator notes, and 10 injected disruption scenarios A–E) stored in `data/plant.db`.
- **Phase 2 — Predictive Risk Engine (`backend/risk_engine.py`)**:
  - Rolling 1h/6h/24h features, slopes, and baseline z-scores + NLP operator note risk signal.
  - `IsolationForest` anomaly score + `GradientBoostingClassifier` predicting `P(failure in next 12h)` with time-based split and permutation importance explanations.
  - Compound Risk Formula:
    $$P_{\text{compound}} = \min\!\left(0.99,\; \left(1 - \prod_i (1 - p_i)\right) + \alpha \cdot \mathbb{I}(k \ge 2) \cdot \max_{i \ne j}(p_i p_j)\right)$$
  - Financial Exposure (`Rs`): `units_at_risk × margin + overtime + scrap_cost + late_penalties` from `backend/config.yaml`.
  - Historical 75-day backtest vs static thresholds (`data/metrics.json`).
- **Phase 3 — LLM Layer (`backend/llm_layer.py`)**: OpenRouter integration (`explain_alert`, `parse_operator_note`, `answer_question`) with deterministic JSON caching (`data/llm_cache.json`) and instant offline rule/template fallbacks.
- **Phase 4 — FastAPI + WebSocket (`backend/api.py`)**: REST API + `/ws/stream` simulated plant clock (`1x`/`10x`/`60x`) and L1 Supervisor (10m) → L2 Maintenance Lead (15m) → L3 Plant Manager (20m) SLA escalation.
- **Phase 5 & 6 — Mission-Control Digital Twin UI (`frontend/`)**: React + TypeScript + Tailwind + Framer Motion + Recharts + Zustand with animated SVG Robotic Arms, Conveyors, Process Machines, Alert Drawer, Draggable What-If Simulator, `Ctrl+K` Ask AI, Role Views, and scripted `"Play Demo Story"` mode.

## One-Command Startup
- **Windows PowerShell**:
  ```powershell
  .\run.ps1
  ```
- **Bash / Git Bash / Linux**:
  ```bash
  ./run.sh
  ```
Then open `http://localhost:5173`.

## Running Tests
```powershell
$env:PYTHONPATH="D:\tcs-hackathon"
python -m unittest discover -s backend/tests -v
```

## 3-Minute Demo Script ("Play Demo Story")
1. **Baseline Green**: All 4 lines nominal in cyan.
2. **Early Warning (6h ahead)**: Line 3 Robotic Arm (`L3-ARM`) develops subtle bearing jitter & thermal slope; AI raises `WATCH` long before static alarms trip.
3. **Compound Storm**: Monsoon busbar delay (`ETA +6.0h`) + night-shift staffing ghosts (`3/5`) hit Line 3 simultaneously -> Compound Risk jumps to `CRITICAL`.
4. **Explainable Alert Drawer**: Open alert to inspect Rs breakdown, role-adapted AI explanation, SHAP signal bars, and `AI warned here` vs `Static alarm` chart.
5. **Draggable What-If**: Drag `ORD-8803` from Line 3 to Line 2 and watch Rs at risk drop live.
6. **Escalation & Resolution**: Maintenance acknowledges and applies mitigation.
7. **Counterfactual Fast-Forward**: Show exact stoppage avoided without AI.
8. **Backtest Proof**: Highlight 100% caught, +5.2h lead time gained, and Rs 21.24L avoided.
