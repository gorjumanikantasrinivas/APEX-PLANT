"""Phase 4: FastAPI + WebSocket server with simulated plant clock and L1->L2->L3 SLA escalation."""

from __future__ import annotations

import asyncio
import json
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.auth import (
    authenticate_user,
    create_access_token,
    init_auth_db,
    register_user,
    require_auth,
    verify_access_token,
)
from backend.data_gen import generate_all
from backend.llm_layer import answer_question, explain_alert, parse_operator_note
from backend.risk_engine import DB_PATH, MODEL_PATH, RiskEngineService, train_and_evaluate

ROOT_DIR = Path(__file__).resolve().parent.parent


class AskRequest(BaseModel):
    question: str
    role: str = "Manager"
    use_live_llm: bool = True


class WhatIfRequest(BaseModel):
    action_type: str
    line_id: str = "L3"
    target_line: str = "L2"
    order_id: str = "ORD-8803"


class AlertActionRequest(BaseModel):
    actor: str = "User"
    role: str = "Manager"
    assignee: str | None = None
    resolution_note: str | None = None


class ScenarioTriggerRequest(BaseModel):
    scenario: str | None = None  # NONE, A, B, C, D, E
    sim_step: int | None = None
    reset: bool = False


class ClockRequest(BaseModel):
    speed: int | None = None  # 1, 10, 60
    paused: bool | None = None
    step: int | None = None
    reset: bool = False


class NoteRequest(BaseModel):
    machine_id: str = "L3-ARM"
    line_id: str = "L3"
    note_text: str


class PredictRequest(BaseModel):
    machine_id: str = "L3-ARM"
    temperature: float = 56.0
    vibration_rms: float = 2.1
    motor_current: float = 14.5
    pressure: float = 92.0
    output_rate: float = 110.0
    temp_slope_6h: float = 0.0
    vib_slope_6h: float = 0.0
    operator_note: str = ""
    material_delay_h: float = 0.0
    stock_cover_hours: float = 12.0
    present_headcount: int = 5
    present_skilled: int = 3
    defect_rate_pct: float = 1.3
    tool_wear_index: float = 0.25
    role: str = "Manager"


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    password: str
    role: str = "Supervisor"
    display_name: str | None = None


class PlantSimulationManager:
    """Holds live plant clock, mitigations, scenario overrides, and alert escalation workflow."""

    def __init__(self, engine: RiskEngineService) -> None:
        self.engine = engine
        self.sim_index: int = 72  # Day 74 12:00 (early warning visible; step 0 is 06:00 all-green)
        self.speed: int = 10
        self.paused: bool = False
        self.forced_scenario: str | None = None
        self.mitigations: dict[str, bool] = {}
        self.role: str = "Manager"
        self.escalations: dict[str, dict[str, Any]] = {}
        self.resolved_outcomes: list[dict[str, Any]] = []
        self.clients: set[WebSocket] = set()
        self._init_db_tables()
        self._load_resolved_from_db()

    def _init_db_tables(self) -> None:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS alert_resolutions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    alert_id TEXT,
                    line_id TEXT,
                    machine_id TEXT,
                    status TEXT,
                    owner TEXT,
                    resolution_note TEXT,
                    rs_saved REAL,
                    resolved_at TEXT
                )
                """
            )
            conn.commit()

    def _load_resolved_from_db(self) -> None:
        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute(
                "SELECT alert_id, line_id, machine_id, status, owner, resolution_note, rs_saved, resolved_at "
                "FROM alert_resolutions ORDER BY id DESC LIMIT 12"
            ).fetchall()
        self.resolved_outcomes = [
            {
                "alert_id": r[0],
                "line_id": r[1],
                "machine_id": r[2],
                "status": r[3],
                "owner": r[4],
                "resolution_note": r[5],
                "rs_saved": r[6],
                "resolved_at": r[7],
            }
            for r in rows
        ]

    @property
    def current_ts(self):
        idx = max(0, min(self.sim_index, len(self.engine.sim_timestamps) - 1))
        return self.engine.sim_timestamps[idx]

    def _ensure_escalation_record(self, alert: dict[str, Any]) -> dict[str, Any]:
        aid = alert["id"]
        if aid not in self.escalations:
            self.escalations[aid] = {
                "alert_id": aid,
                "stage": "New",  # New -> Acknowledged -> Assigned -> In Progress -> Resolved
                "level": 1,
                "level_title": "L1 Shift Supervisor",
                "owner": "Shift Supervisor (Rajesh K.)",
                "sla_total_seconds": 600,  # 10 min L1 SLA
                "sla_remaining_seconds": 600,
                "auto_escalated": False,
                "history": [
                    {"ts": self.current_ts.strftime("%H:%M"), "event": "Alert triggered -> Assigned to L1 Shift Supervisor (10m SLA)"}
                ],
            }
        return self.escalations[aid]

    def tick(self, step_delta: int = 1, elapsed_sim_seconds: int = 0) -> dict[str, Any]:
        if not self.paused and step_delta > 0:
            self.sim_index = min(len(self.engine.sim_timestamps) - 1, self.sim_index + step_delta)
            if self.sim_index >= len(self.engine.sim_timestamps) - 1:
                self.sim_index = 0  # Loop smoothly if simulation reaches end

        # Advance SLA countdowns for unacknowledged/unresolved alerts
        if elapsed_sim_seconds > 0:
            for aid, esc in self.escalations.items():
                if esc["stage"] in {"New", "Acknowledged", "Assigned", "In Progress"} and esc["stage"] != "Resolved":
                    esc["sla_remaining_seconds"] = max(0, esc["sla_remaining_seconds"] - elapsed_sim_seconds)
                    if esc["sla_remaining_seconds"] == 0 and esc["level"] < 3:
                        esc["level"] += 1
                        esc["auto_escalated"] = True
                        if esc["level"] == 2:
                            esc["level_title"] = "L2 Maintenance Lead"
                            esc["owner"] = "Maintenance Lead (Vikram S.)"
                            esc["sla_total_seconds"] = 900
                            esc["sla_remaining_seconds"] = 900
                            esc["history"].append({"ts": self.current_ts.strftime("%H:%M"), "event": "SLA breached -> Auto-escalated to L2 Maintenance Lead (15m SLA)"})
                        elif esc["level"] == 3:
                            esc["level_title"] = "L3 Plant Manager"
                            esc["owner"] = "Plant Manager (Ananya R.)"
                            esc["sla_total_seconds"] = 1200
                            esc["sla_remaining_seconds"] = 1200
                            esc["history"].append({"ts": self.current_ts.strftime("%H:%M"), "event": "L2 SLA breached -> Auto-escalated to L3 Plant Manager (20m SLA)"})

        return self.get_state(role=self.role)

    def get_state(self, role: str = "Manager") -> dict[str, Any]:
        state = self.engine.evaluate_at_timestamp(
            self.current_ts,
            overrides={"forced_scenario": self.forced_scenario, "mitigations": self.mitigations},
            role=role,
        )
        # Attach escalation metadata to each alert
        for a in state["alerts"]:
            esc = self._ensure_escalation_record(a)
            a["escalation"] = esc
            a["status"] = esc["stage"]

        state["clock"] = {
            "sim_index": self.sim_index,
            "max_index": len(self.engine.sim_timestamps) - 1,
            "speed": self.speed,
            "paused": self.paused,
            "forced_scenario": self.forced_scenario,
            "mitigations": self.mitigations,
        }
        state["resolved_outcomes"] = self.resolved_outcomes
        return state

    def get_timeline_strip(self) -> list[dict[str, Any]]:
        """Return 24h scrubbable risk heat strip across Day 74..75 (hourly buckets)."""
        points = []
        total = len(self.engine.sim_timestamps)
        # Step by 12 (1 hour) across the 24h window
        for idx in range(0, total, 12):
            ts = self.engine.sim_timestamps[idx]
            st = self.engine.evaluate_at_timestamp(ts, overrides={"mitigations": self.mitigations}, role=self.role)
            points.append(
                {
                    "sim_index": idx,
                    "time": ts.strftime("%H:%M"),
                    "lines": {
                        l["line_id"]: {
                            "prob": l["compound_prob"],
                            "status": l["status"],
                            "impact_inr": l["impact_inr"],
                        }
                        for l in st["lines"]
                    },
                }
            )
        return points


engine_service: RiskEngineService | None = None
sim_manager: PlantSimulationManager | None = None
bg_task: asyncio.Task | None = None


async def _clock_loop() -> None:
    while True:
        await asyncio.sleep(1.2)
        if sim_manager is None:
            continue
        if not sim_manager.paused:
            # Speed 1x = +1 tick every ~5s, 10x = +1 tick/s, 60x = +3 ticks/s
            step = 1 if sim_manager.speed <= 10 else 3
            sla_el = 30 if sim_manager.speed == 1 else (120 if sim_manager.speed == 10 else 360)
            state = sim_manager.tick(step_delta=step, elapsed_sim_seconds=sla_el)
        else:
            state = sim_manager.get_state(role=sim_manager.role)

        if sim_manager.clients:
            payload = json.dumps({"type": "tick", "data": state})
            dead: list[WebSocket] = []
            for ws in list(sim_manager.clients):
                try:
                    await ws.send_text(payload)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                sim_manager.clients.discard(ws)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global engine_service, sim_manager, bg_task
    init_auth_db()
    if not DB_PATH.exists():
        generate_all(DB_PATH)
    if not MODEL_PATH.exists():
        train_and_evaluate(DB_PATH, force=True)
    engine_service = RiskEngineService()
    sim_manager = PlantSimulationManager(engine_service)
    bg_task = asyncio.create_task(_clock_loop())
    try:
        yield
    finally:
        if bg_task:
            bg_task.cancel()


app = FastAPI(title="AI Production Disruption Early Warning System", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PUBLIC_API_PATHS = {"/api/health", "/api/auth/login", "/api/auth/register"}


@app.middleware("http")
async def auth_middleware(request: Request, call_next):
    path = request.url.path
    if request.method == "OPTIONS" or not path.startswith("/api") or path in PUBLIC_API_PATHS:
        return await call_next(request)
    try:
        user = require_auth(request)
        request.state.user = user
    except HTTPException as exc:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
    return await call_next(request)


@app.post("/api/auth/login")
def login_endpoint(body: LoginRequest) -> dict[str, Any]:
    user = authenticate_user(body.username, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token(user["username"], user["role"], user["display_name"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/api/auth/register")
def register_endpoint(body: RegisterRequest) -> dict[str, Any]:
    try:
        user = register_user(body.username, body.password, body.role, body.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    token = create_access_token(user["username"], user["role"], user["display_name"])
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/auth/me")
def me_endpoint(user: dict[str, Any] = Depends(require_auth)) -> dict[str, Any]:
    return {"user": user}


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "early-warning-engine"}


@app.get("/api/state")
def get_state(role: str = "Manager", sim_index: int | None = None) -> dict[str, Any]:
    assert sim_manager is not None
    sim_manager.role = role
    if sim_index is not None:
        sim_manager.sim_index = max(0, min(sim_index, len(sim_manager.engine.sim_timestamps) - 1))
    return sim_manager.get_state(role=role)


@app.get("/api/timeline")
def get_timeline() -> dict[str, Any]:
    assert sim_manager is not None
    return {"timeline": sim_manager.get_timeline_strip()}


@app.get("/api/alerts")
def get_alerts(role: str = "Manager") -> dict[str, Any]:
    assert sim_manager is not None
    state = sim_manager.get_state(role=role)
    return {"alerts": state["alerts"], "resolved_outcomes": state["resolved_outcomes"]}


@app.get("/api/alerts/{alert_id}")
def get_alert_detail(alert_id: str, role: str = "Manager") -> dict[str, Any]:
    assert sim_manager is not None and engine_service is not None
    state = sim_manager.get_state(role=role)
    alert = next((a for a in state["alerts"] if a["id"] == alert_id), None)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    # Provide role-tailored LLM explanation
    alert["explanation"] = explain_alert(alert, role=role, use_live_llm=True)
    series = engine_service.get_sensor_series(alert["machine_id"], sim_manager.current_ts)
    return {"alert": alert, "sensor_chart": series}


def _update_escalation(alert_id: str, stage: str, event_msg: str, assignee: str | None = None, level_bump: bool = False) -> dict[str, Any]:
    assert sim_manager is not None
    state = sim_manager.get_state(role=sim_manager.role)
    alert = next((a for a in state["alerts"] if a["id"] == alert_id), None)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    esc = sim_manager._ensure_escalation_record(alert)
    esc["stage"] = stage
    if assignee:
        esc["owner"] = assignee
    if level_bump and esc["level"] < 3:
        esc["level"] += 1
        if esc["level"] == 2:
            esc["level_title"] = "L2 Maintenance Lead"
            esc["owner"] = assignee or "Maintenance Lead (Vikram S.)"
            esc["sla_total_seconds"] = 900
            esc["sla_remaining_seconds"] = 900
        elif esc["level"] == 3:
            esc["level_title"] = "L3 Plant Manager"
            esc["owner"] = assignee or "Plant Manager (Ananya R.)"
            esc["sla_total_seconds"] = 1200
            esc["sla_remaining_seconds"] = 1200
    esc["history"].append({"ts": sim_manager.current_ts.strftime("%H:%M"), "event": event_msg})
    return {"alert_id": alert_id, "escalation": esc}


@app.post("/api/alerts/{alert_id}/ack")
def ack_alert(alert_id: str, body: AlertActionRequest) -> dict[str, Any]:
    return _update_escalation(alert_id, "Acknowledged", f"Acknowledged by {body.actor} ({body.role})")


@app.post("/api/alerts/{alert_id}/assign")
def assign_alert(alert_id: str, body: AlertActionRequest) -> dict[str, Any]:
    target = body.assignee or "Maintenance Crew B"
    return _update_escalation(alert_id, "Assigned", f"Assigned to {target} by {body.actor}", assignee=target)


@app.post("/api/alerts/{alert_id}/escalate")
def escalate_alert(alert_id: str, body: AlertActionRequest) -> dict[str, Any]:
    return _update_escalation(alert_id, "In Progress", f"Manually escalated by {body.actor} ({body.role})", level_bump=True)


@app.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: str, body: AlertActionRequest) -> dict[str, Any]:
    assert sim_manager is not None
    state = sim_manager.get_state(role=sim_manager.role)
    alert = next((a for a in state["alerts"] if a["id"] == alert_id), None)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")

    # Resolving applies standby/mitigation on that line so twin returns healthy!
    lid = alert["line_id"]
    sim_manager.mitigations[f"{lid}_swap_standby"] = True
    sim_manager.mitigations[f"{lid}_expedite_material"] = True
    sim_manager.mitigations[f"{lid}_add_overtime"] = True
    res = _update_escalation(alert_id, "Resolved", f"Resolved by {body.actor}: {body.resolution_note or 'Mitigation applied'}")

    outcome = {
        "alert_id": alert_id,
        "line_id": lid,
        "machine_id": alert["machine_id"],
        "status": "Resolved",
        "owner": res["escalation"]["owner"],
        "resolution_note": body.resolution_note or "Mitigation applied & standby unit engaged",
        "rs_saved": round(float(alert["impact_inr"]) * 0.85, 0),
        "resolved_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO alert_resolutions (alert_id, line_id, machine_id, status, owner, resolution_note, rs_saved, resolved_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                outcome["alert_id"],
                outcome["line_id"],
                outcome["machine_id"],
                outcome["status"],
                outcome["owner"],
                outcome["resolution_note"],
                outcome["rs_saved"],
                outcome["resolved_at"],
            ),
        )
        conn.commit()
    sim_manager._load_resolved_from_db()
    return {"escalation": res["escalation"], "outcome": outcome, "state": sim_manager.get_state(role=sim_manager.role)}


@app.post("/api/ask")
def ask_ai(body: AskRequest) -> dict[str, Any]:
    assert sim_manager is not None
    state = sim_manager.get_state(role=body.role)
    answer = answer_question(body.question, state, use_live_llm=body.use_live_llm)
    return {"question": body.question, "answer": answer, "role": body.role}


@app.post("/api/whatif")
def run_whatif(body: WhatIfRequest) -> dict[str, Any]:
    assert sim_manager is not None and engine_service is not None
    result = engine_service.simulate_whatif(
        sim_manager.current_ts,
        action_type=body.action_type,
        line_id=body.line_id,
        target_line=body.target_line,
        order_id=body.order_id,
        current_mitigations=sim_manager.mitigations,
        forced_scenario=sim_manager.forced_scenario,
    )
    return result


@app.post("/api/whatif/apply")
def apply_whatif(body: WhatIfRequest) -> dict[str, Any]:
    assert sim_manager is not None and engine_service is not None
    result = engine_service.simulate_whatif(
        sim_manager.current_ts,
        action_type=body.action_type,
        line_id=body.line_id,
        target_line=body.target_line,
        order_id=body.order_id,
        current_mitigations=sim_manager.mitigations,
        forced_scenario=sim_manager.forced_scenario,
    )
    sim_manager.mitigations = result["mitigations"]
    return {"applied": True, "whatif": result, "state": sim_manager.get_state(role=sim_manager.role)}


@app.get("/api/metrics")
def get_metrics() -> dict[str, Any]:
    assert engine_service is not None
    return engine_service.get_backtest_metrics()


@app.post("/api/scenario/trigger")
def trigger_scenario(body: ScenarioTriggerRequest) -> dict[str, Any]:
    assert sim_manager is not None
    if body.reset:
        sim_manager.forced_scenario = None
        sim_manager.mitigations = {}
        sim_manager.escalations = {}
        sim_manager.sim_index = 0
    if body.scenario is not None:
        sc = body.scenario.upper()
        sim_manager.forced_scenario = None if sc == "NONE" else sc
        if sc in {"A", "B", "C", "D", "E"}:
            sim_manager.mitigations = {}
    if body.sim_step is not None:
        sim_manager.sim_index = max(0, min(body.sim_step, len(sim_manager.engine.sim_timestamps) - 1))
    return sim_manager.get_state(role=sim_manager.role)


@app.post("/api/clock")
def control_clock(body: ClockRequest) -> dict[str, Any]:
    assert sim_manager is not None
    if body.reset:
        sim_manager.sim_index = 0
        sim_manager.forced_scenario = None
        sim_manager.mitigations = {}
        sim_manager.escalations = {}
    if body.speed in {1, 10, 60}:
        sim_manager.speed = body.speed
    if body.paused is not None:
        sim_manager.paused = body.paused
    if body.step is not None:
        sim_manager.sim_index = max(0, min(body.step, len(sim_manager.engine.sim_timestamps) - 1))
    return sim_manager.get_state(role=sim_manager.role)


@app.post("/api/notes/parse")
def parse_note_endpoint(body: NoteRequest) -> dict[str, Any]:
    parsed = parse_operator_note(body.note_text)
    return {"machine_id": body.machine_id, "line_id": body.line_id, "parsed": parsed}


@app.get("/api/model/info")
def get_model_info() -> dict[str, Any]:
    assert engine_service is not None
    return engine_service.get_model_info()


@app.post("/api/model/train")
def retrain_model() -> dict[str, Any]:
    global engine_service, sim_manager
    metrics = train_and_evaluate(force=True)
    engine_service = RiskEngineService()
    if sim_manager is not None:
        sim_manager.engine = engine_service
    return {"trained": True, "metrics": metrics, "model_info": engine_service.get_model_info()}


@app.post("/api/predict")
def predict_custom_endpoint(body: PredictRequest) -> dict[str, Any]:
    assert engine_service is not None
    return engine_service.predict_custom(body.model_dump(), role=body.role)


@app.websocket("/ws/stream")
async def websocket_stream(ws: WebSocket) -> None:
    token = ws.query_params.get("token", "")
    if not verify_access_token(token):
        await ws.close(code=1008)
        return
    await ws.accept()
    assert sim_manager is not None
    sim_manager.clients.add(ws)
    try:
        await ws.send_text(json.dumps({"type": "tick", "data": sim_manager.get_state(role=sim_manager.role)}))
        while True:
            msg = await ws.receive_text()
            # Support lightweight client commands over WS
            try:
                cmd = json.loads(msg)
                if "role" in cmd:
                    sim_manager.role = cmd["role"]
                    await ws.send_text(json.dumps({"type": "tick", "data": sim_manager.get_state(role=sim_manager.role)}))
            except Exception:
                pass
    except WebSocketDisconnect:
        sim_manager.clients.discard(ws)
    except Exception:
        sim_manager.clients.discard(ws)


# Single-origin production SPA serving (when frontend/dist exists)
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
if (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/")
    def serve_root():
        return FileResponse(str(FRONTEND_DIST / "index.html"))

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
