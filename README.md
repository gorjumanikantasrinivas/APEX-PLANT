# APEX TWIN — AI-Enabled Production Disruption Early Warning System

> **🏆 1st Prize Hackathon Winner** · Predict manufacturing disruptions **hours before static alarms trip**, quantify business exposure in **Rupees (`Rs`)**, explain root causes per operational role, and mitigate risk via live **3D Digital Twin** & **What-If simulation**.

🌐 **Live Deployed App**: **https://apex-plant-ews.onrender.com/**  
🔐 **Demo Sign-In**: `manager` / `supervisor` / `maintenance` · Password: `Apex@2026` *(or create a new account on the login screen)*

---

## Screenshots

> Add your screenshots inside [`docs/screenshots/`](docs/screenshots/) using the filenames below and push to GitHub—they will render automatically here.

### 1. Secure Role-Based Login & 3D WebGL Digital Twin Hero
| Sign-In Gate | Interactive 3D Plant Hero (Three.js) |
|---|---|
| ![Login Gate](docs/screenshots/01-login.png) | ![3D WebGL Plant Hero](docs/screenshots/02-3d-twin-hero.png) |

### 2. Live 4-Line Operations Floor & Explainable Alert Drawer
| 4-Line Cell Grid & Prioritized Risk Feed | Alert Drawer, Forecast Cone & Drag What-If |
|---|---|
| ![Operations Floor](docs/screenshots/03-operations-floor.png) | ![Alert Drawer and What-If](docs/screenshots/04-alert-drawer-whatif.png) |

### 3. Live ML Predictor Lab & Verified 75-Day Backtest
| Interactive ML Predictor Sandbox | 24h Risk Matrix & Backtest Proof |
|---|---|
| ![ML Predictor Dashboard](docs/screenshots/05-ml-predictor.png) | ![Backtest Metrics](docs/screenshots/06-backtest-metrics.png) |

---

## Why APEX TWIN?

Traditional plant dashboards are **reactive**—they report breakdowns *after* production stops, orders miss SLAs, and scrap piles up. **APEX TWIN** shifts plant operations from reactive firefighting to proactive protection:

1. **Predicts What Happens NEXT**: Forecasts machine, material, workforce, and quality disruptions up to **12 hours ahead**.
2. **Every Alert Has Business Context**: Probability, ETA countdown, **Rs** financial exposure (`lost production + overtime + scrap + late penalties`), top SHAP/permutation drivers, recommended playbook, and owner role.
3. **Proves Value Empirically**: Verified **75-day backtest** against static threshold alarms.
4. **Role-Specific Explainability + Escalation**: Tailored views and OpenRouter LLM explanations for **Plant Manager**, **Shift Supervisor**, and **Maintenance Lead**, backed by an `L1 (10m) → L2 (15m) → L3 (20m)` SLA auto-escalation engine.
5. **Resilient by Design**: Pre-cached LLM responses (`data/llm_cache.json`) and deterministic rule/template fallbacks ensure 100% uptime even without external API access.

---

## Architecture

```mermaid
flowchart LR
    DB[(SQLite plant.db<br/>75 Days · 12 Machines)] --> ENG[ML Risk Engine<br/>IsolationForest + GradientBoosting]
    NOTES[Operator Notes NLP] --> ENG
    ENG --> API[FastAPI + WebSocket /ws/stream<br/>Auth + SLA Escalation + What-If]
    LLM[OpenRouter LLM + Offline Cache] --> API
    API --> UI[React + TypeScript + Three.js 3D Twin<br/>Alert Drawer + ML Predictor]
```

---

## Verified ML & 75-Day Backtest Results

Trained on a strict **time-based split** (first `55` days / `31,680` rows train; days `55–73` / `10,800` rows held-out test) across `259,200` 5-minute sensor readings:

| Metric | AI Risk Engine | Static Threshold Baseline | Delta / Gain |
|---|---:|---:|---:|
| **Disruptions Caught** | **100.0%** (`9/9`) | `88.9%` (`8/9`) | **+11.1%** |
| **Mean Warning Lead Time** | **13.3 hours** | `8.1 hours` | **+5.2 hours earlier** |
| **False Alarms / Week** | **0.6 / week** | `4.5 / week` | **7.5× fewer** |
| **Downtime Avoided** | **21.2 hours** | — | — |
| **Operational Value Avoided** | **Rs 21.24L** | — | — |

**Held-Out Classification Metrics (`GradientBoostingClassifier + IsolationForest`):**
- **ROC-AUC**: `0.9375` | **Accuracy**: `99.88%` | **Precision**: `100.0%` | **Recall**: `72.92%` | **F1**: `0.8434`

---

## Core Formulas

### Compound Disruption Risk
When multiple independent risks (`machine`, `material`, `workforce`, `quality`) strike the same line simultaneously, recovery complexity compounds non-linearly:

$$P_{\text{compound}} = \min\!\left(0.99,\; \left(1 - \prod_i (1 - p_i)\right) + \alpha \cdot \mathbb{I}(k \ge 2) \cdot \max_{i \ne j}(p_i p_j)\right)$$

where $k$ is the number of active risk factors ($p_i \ge 0.25$) on the line and $\alpha = 0.24$.

### Business Financial Exposure (`Rs`)

$$\text{Impact (Rs)} = (\text{Units at Risk} \times \text{Margin}) + \text{Overtime Cost} + \text{Scrap Cost} + \sum \text{Endangered Order Late Penalties}$$

---

## Tech Stack

- **Backend & ML**: Python 3.12, FastAPI, WebSockets, SQLite, pandas, NumPy, scikit-learn (`GradientBoostingClassifier`, `IsolationForest`, `permutation_importance`), PyYAML, httpx
- **AI / NLP**: OpenRouter API (`openai/gpt-4o-mini`) with deterministic JSON caching and offline template/regex fallbacks
- **Frontend & 3D**: React 18, TypeScript, Vite, Tailwind CSS, **Three.js** (real-time WebGL 3D plant floor), Framer Motion, Recharts, Zustand, Lucide Icons
- **Security & Deploy**: Salted `PBKDF2-HMAC-SHA256` password hashing, `HMAC-SHA256` bearer tokens, multi-stage `Dockerfile`, `render.yaml`

---

## Project Structure

```text
├── backend/
│   ├── api.py              # FastAPI REST + /ws/stream + auth middleware + SPA serving
│   ├── auth.py             # PBKDF2 password hashing & HMAC-SHA256 bearer tokens
│   ├── config.yaml         # Plant topology, risk thresholds, financial & SLA constants
│   ├── data_gen.py         # Seeded 75-day synthetic generator (Scenarios A–E)
│   ├── llm_layer.py        # OpenRouter explain/parse/ask + offline cache & fallbacks
│   ├── risk_engine.py      # ML training, inference, compound risk, What-If, backtest
│   └── tests/              # Unit & API integration tests
├── frontend/
│   └── src/
│       ├── components/     # Hero3DPlant, Twin, RobotArm, Conveyor, ProcessMachine,
│       │                   # AlertFeed, AlertDrawer, WhatIf, Escalation, PredictDashboard,
│       │                   # RoleViews, AskAI, LoginGate
│       ├── apiClient.ts    # Authenticated fetch wrapper
│       ├── store.ts        # Zustand store + WebSocket client
│       └── App.tsx         # 3D landing layout + Story Demo controller
├── data/                   # Pre-trained model bundle, backtest metrics, LLM cache
├── Dockerfile              # Multi-stage Node + Python single-container production build
├── render.yaml             # One-click Render free-tier Blueprint
├── run.bat / run.ps1 / run.sh
└── README.md
```

---

## Run Locally

### Windows (`cmd.exe`)
```bat
D:\tcs-hackathon\run.bat
```

### Windows PowerShell
```powershell
cd D:\tcs-hackathon
.\run.ps1
```

### Linux / macOS / Git Bash
```bash
./run.sh
```

Then open **http://localhost:5173** (or **http://localhost:8000** for production build) and sign in with `manager` / `Apex@2026`.

### Run Tests
```powershell
$env:PYTHONPATH="D:\tcs-hackathon"
python -m unittest discover -s backend/tests -v
```

---

## Deploy on Render (Free Tier)

1. Click: **https://render.com/deploy?repo=https://github.com/gorjumanikantasrinivas/APEX-PLANT**
2. Set **`OPENROUTER_API_KEY`** in Render's environment prompt (`AUTH_SECRET` is auto-generated).
3. Render builds [Dockerfile](Dockerfile) and serves both frontend and backend at **`https://apex-plant-ews.onrender.com/`**.

---

## 3-Minute Demo Walkthrough ("Play Story Demo")

1. **Nominal Baseline**: All 4 lines and 12 machines operating smoothly in the 3D WebGL floor.
2. **Early Machine Signal (~6h ahead)**: Line 3 Robotic Arm (`L3-ARM`) develops bearing jitter & thermal slope—AI raises `WATCH` long before static thresholds trip.
3. **Compound Storm**: Monsoon busbar delay (`ETA +6.0h`) + holiday shift staffing gap (`3/5`) converge on Line 3 → Compound Risk jumps to `CRITICAL`.
4. **Explainable Alert Drawer**: Inspect rupee breakdown, role-adapted AI explanation, top feature drivers, and `Early Signal` vs `Static Alarm` chart.
5. **Draggable What-If**: Rebalance Order `ORD-8803` from Line 3 to Line 2 and watch financial exposure drop live.
6. **Escalation & Mitigation**: Acknowledge alert and apply mitigation across the `New → Acknowledged → Assigned → In Progress → Resolved` stepper.
7. **Counterfactual Outcome**: Fast-forward to see the exact Line 3 stoppage avoided.
8. **Backtest & ML Predictor**: Review the 75-day backtest ROI (`Rs 21.24L` avoided) and test custom sensor inputs in the **ML Predictor** lab.
