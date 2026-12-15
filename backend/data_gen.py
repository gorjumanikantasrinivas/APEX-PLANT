"""Phase 1: Seeded, reproducible synthetic manufacturing plant data generator.

Generates 75 days of multi-modal industrial telemetry, shifts, quality inspections,
material arrivals, customer orders, messy operator notes, and ground-truth downtime
events across 4 lines x 3 machines (12 machines) into SQLite (data/plant.db).
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import pandas as pd
import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = Path(__file__).resolve().parent / "config.yaml"
DATA_DIR = ROOT_DIR / "data"
DB_PATH = DATA_DIR / "plant.db"
EXT_CACHE_PATH = DATA_DIR / "external_context.json"


def load_config() -> dict[str, Any]:
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def fetch_or_build_external_context(
    start_date: datetime, days: int, lat: float, lon: float, seed: int
) -> dict[str, Any]:
    """Fetch Open-Meteo weather and IN public holidays, cached to JSON with synthetic fallback."""
    if EXT_CACHE_PATH.exists():
        try:
            with open(EXT_CACHE_PATH, "r", encoding="utf-8") as f:
                cached = json.load(f)
            if cached.get("days") == days and len(cached.get("daily_weather", {})) >= days:
                return cached
        except Exception:
            pass

    rng = np.random.default_rng(seed + 101)
    daily_weather: dict[str, dict[str, Any]] = {}
    holidays: dict[str, str] = {}

    # Synthetic deterministic baseline (always works offline)
    for d in range(days):
        dt = (start_date + timedelta(days=d)).strftime("%Y-%m-%d")
        is_rain = int(d in {17, 18, 46, 47, 73, 74} or rng.random() < 0.11)
        precip_mm = round(float(rng.uniform(14.0, 48.0) if is_rain else rng.uniform(0.0, 1.5)), 1)
        ambient_c = round(float(27.5 + 3.0 * np.sin(2 * np.pi * d / 30.0) - (2.5 if is_rain else 0.0)), 1)
        daily_weather[dt] = {
            "precip_mm": precip_mm,
            "rain_flag": is_rain,
            "ambient_c": ambient_c,
            "source": "synthetic_fallback",
        }

    # Inject regional/public holidays matching workforce scenarios
    holiday_days = {24: "Regional Industrial Day", 25: "Factory Foundation Holiday", 53: "Diwali Observance", 54: "Post-Festival Shift", 74: "Regional Holiday Eve"}
    for d, name in holiday_days.items():
        if d < days:
            holidays[(start_date + timedelta(days=d)).strftime("%Y-%m-%d")] = name

    # Optional online enrichment (non-blocking, short timeout)
    try:
        end_dt = (start_date + timedelta(days=days - 1)).strftime("%Y-%m-%d")
        start_str = start_date.strftime("%Y-%m-%d")
        with httpx.Client(timeout=2.0) as client:
            w_url = (
                f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
                f"&daily=precipitation_sum,temperature_2m_mean&timezone=Asia%2FKolkata"
                f"&start_date={start_str}&end_date={end_dt}"
            )
            resp = client.get(w_url)
            if resp.status_code == 200:
                payload = resp.json().get("daily", {})
                dates = payload.get("time", [])
                precips = payload.get("precipitation_sum", [])
                temps = payload.get("temperature_2m_mean", [])
                for i, dt_str in enumerate(dates):
                    if dt_str in daily_weather and i < len(precips) and precips[i] is not None:
                        p = float(precips[i])
                        # Preserve injected scenario rain days so demo scenarios stay reliable
                        keep_rain = daily_weather[dt_str]["rain_flag"] and dt_str in {
                            (start_date + timedelta(days=x)).strftime("%Y-%m-%d") for x in (17, 18, 46, 47, 73, 74)
                        }
                        daily_weather[dt_str]["precip_mm"] = round(max(p, 22.0 if keep_rain else p), 1)
                        daily_weather[dt_str]["rain_flag"] = int(p >= 5.0 or keep_rain)
                        if i < len(temps) and temps[i] is not None:
                            daily_weather[dt_str]["ambient_c"] = round(float(temps[i]), 1)
                        daily_weather[dt_str]["source"] = "open-meteo"

            h_url = f"https://date.nager.at/api/v3/PublicHolidays/{start_date.year}/IN"
            h_resp = client.get(h_url)
            if h_resp.status_code == 200:
                for item in h_resp.json():
                    dt_str = item.get("date")
                    if dt_str in daily_weather:
                        holidays[dt_str] = item.get("localName") or item.get("name") or "Public Holiday"
    except Exception:
        pass

    context = {
        "days": days,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "daily_weather": daily_weather,
        "holidays": holidays,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(EXT_CACHE_PATH, "w", encoding="utf-8") as f:
        json.dump(context, f, indent=2)
    return context


def build_machines(cfg: dict[str, Any]) -> pd.DataFrame:
    rows = []
    for line in cfg["plant"]["lines"]:
        lid = line["id"]
        target = float(line["target_units_per_hour"])
        specs = [
            (f"{lid}-ARM", f"{lid} Robotic Pick-Place Arm", "robotic_arm", "6-Axis Gripper Arm", 56.0, 2.1, 14.5, 92.0, 1450.0, target, 1),
            (f"{lid}-CNV", f"{lid} Precision Conveyor", "conveyor", "Servo Belt Conveyor", 44.0, 1.6, 10.2, 75.0, 920.0, target, 1),
            (f"{lid}-PRC", f"{lid} {line['process_type']}", "process_machine", line["process_type"], 68.0, 2.8, 19.4, 112.0, 1850.0, target, 1 if lid != "L3" else 1),
        ]
        for mid, name, mtype, subtype, temp, vib, curr, press, rpm, out_rate, standby in specs:
            rows.append(
                {
                    "machine_id": mid,
                    "line_id": lid,
                    "name": name,
                    "machine_type": mtype,
                    "process_subtype": subtype,
                    "baseline_temp": temp,
                    "baseline_vib": vib,
                    "baseline_current": curr,
                    "baseline_pressure": press,
                    "baseline_rpm": rpm,
                    "baseline_output_rate": out_rate,
                    "standby_available": standby,
                    "installed_date": "2024-04-15",
                }
            )
    return pd.DataFrame(rows)


def generate_all(db_path: Path = DB_PATH) -> dict[str, Any]:
    """Generate the full 75-day synthetic manufacturing dataset and save to SQLite."""
    cfg = load_config()
    seed = int(cfg["plant"]["seed"])
    rng = np.random.default_rng(seed)
    days = int(cfg["plant"]["days_history"])
    interval_min = int(cfg["plant"]["sensor_interval_minutes"])
    steps_per_hour = 60 // interval_min
    steps_per_day = 24 * steps_per_hour
    total_steps = days * steps_per_day

    # Anchor end of 75-day dataset so Day 74 06:00 -> Day 75 06:00 is the live demo window
    start_dt = datetime(2026, 10, 2, 6, 0, 0)
    timestamps = [start_dt + timedelta(minutes=interval_min * i) for i in range(total_steps)]
    ts_str = [t.strftime("%Y-%m-%d %H:%M:%S") for t in timestamps]
    date_keys = [t.strftime("%Y-%m-%d") for t in timestamps]

    ext_ctx = fetch_or_build_external_context(
        start_dt, days, float(cfg["plant"]["latitude"]), float(cfg["plant"]["longitude"]), seed
    )
    daily_weather = ext_ctx["daily_weather"]
    holidays = ext_ctx["holidays"]

    rain_vec = np.array([daily_weather.get(d, {}).get("rain_flag", 0) for d in date_keys], dtype=np.int8)
    ambient_vec = np.array([daily_weather.get(d, {}).get("ambient_c", 28.0) for d in date_keys], dtype=np.float32)
    holiday_vec = np.array([1 if d in holidays else 0 for d in date_keys], dtype=np.int8)

    machines_df = build_machines(cfg)
    lines_cfg = {l["id"]: l for l in cfg["plant"]["lines"]}

    # Define 10 injected disruption scenarios across the 75-day window
    # Step index helper: day d, hour h -> d * steps_per_day + h * steps_per_hour
    def idx(day: int, hour: float) -> int:
        return int(day * steps_per_day + round(hour * steps_per_hour))

    # Ground-truth events list
    # Scenarios:
    # A: Bearing wear (vibration + temp + current ramp 18-30h prior to breakdown)
    # B: Material delay (rain_flag=1, ETA slip, stock cover exhaustion)
    # C: Workforce gap (holiday night-shift absenteeism, skilled shortfall)
    # D: Quality drift (tool wear -> rising defect rate -> recalibration stop)
    # E: Hero Compound Event on Line 3 at Day 74 (A + B + C together)
    scenarios = [
        {"tag": "A1_BEARING", "type": "A", "category": "MECHANICAL", "line_id": "L1", "machine_id": "L1-ARM", "ramp_start": idx(9, 10), "fail_start": idx(10, 10), "dur_h": 3.5, "reason": "Bearing wear seizure on L1 robotic arm wrist"},
        {"tag": "B1_MATERIAL", "type": "B", "category": "MATERIAL", "line_id": "L2", "machine_id": "L2-CNV", "ramp_start": idx(17, 14), "fail_start": idx(18, 6), "dur_h": 2.5, "reason": "Cast aluminum billet stockout due to monsoon transit delay"},
        {"tag": "C1_WORKFORCE", "type": "C", "category": "WORKFORCE", "line_id": "L3", "machine_id": "L3-PRC", "ramp_start": idx(24, 22), "fail_start": idx(25, 4), "dur_h": 2.0, "reason": "Night shift skilled operator shortfall causing line hold"},
        {"tag": "A2_BEARING", "type": "A", "category": "MECHANICAL", "line_id": "L2", "machine_id": "L2-PRC", "ramp_start": idx(32, 8), "fail_start": idx(33, 12), "dur_h": 4.0, "reason": "Spindle bearing fatigue and thermal runaway on 5-Axis CNC"},
        {"tag": "D1_QUALITY", "type": "D", "category": "QUALITY", "line_id": "L2", "machine_id": "L2-PRC", "ramp_start": idx(39, 14), "fail_start": idx(40, 10), "dur_h": 2.5, "reason": "CNC insert wear causing >8% dimensional defect spike"},
        {"tag": "B2_MATERIAL", "type": "B", "category": "MATERIAL", "line_id": "L1", "machine_id": "L1-CNV", "ramp_start": idx(46, 12), "fail_start": idx(47, 5), "dur_h": 3.0, "reason": "Stamped blank coil delivery delayed 6.5h in heavy rain"},
        {"tag": "C2_WORKFORCE", "type": "C", "category": "WORKFORCE", "line_id": "L4", "machine_id": "L4-PRC", "ramp_start": idx(53, 22), "fail_start": idx(54, 4), "dur_h": 2.0, "reason": "Holiday night-shift absenteeism left oven uncertified"},
        {"tag": "A3_BEARING", "type": "A", "category": "MECHANICAL", "line_id": "L4", "machine_id": "L4-ARM", "ramp_start": idx(60, 12), "fail_start": idx(61, 8), "dur_h": 3.0, "reason": "Pick-place arm shoulder bearing degradation"},
        {"tag": "D2_QUALITY", "type": "D", "category": "QUALITY", "line_id": "L1", "machine_id": "L1-PRC", "ramp_start": idx(66, 10), "fail_start": idx(67, 6), "dur_h": 2.5, "reason": "Hydraulic press die wear causing flange burr scrap"},
        # HERO COMPOUND EVENT ON LINE 3 (Day 74): live anchor is Day 74 06:00; ramp starts 07:30, static threshold crossed ~14:30, breakdown 16:00
        {"tag": "E_HERO_COMPOUND", "type": "E", "category": "MECHANICAL", "line_id": "L3", "machine_id": "L3-ARM", "ramp_start": idx(74, 1.5), "fail_start": idx(74, 10.0), "dur_h": 4.5, "reason": "Compound failure: L3-ARM bearing seizure + busbar stockout + skilled night-shift gap"},
    ]

    # Precompute hourly & step arrays for sensors
    hour_of_day = np.array([(i % steps_per_day) / steps_per_hour for i in range(total_steps)], dtype=np.float32)
    diurnal = np.sin(2 * np.pi * (hour_of_day - 9.0) / 24.0)

    sensor_chunks: list[pd.DataFrame] = []
    downtime_rows: list[dict[str, Any]] = []
    operator_note_rows: list[dict[str, Any]] = []
    maintenance_rows: list[dict[str, Any]] = []

    # Build sensor matrix per machine
    for _, m in machines_df.iterrows():
        mid = m["machine_id"]
        lid = m["line_id"]
        n = total_steps

        temp = m["baseline_temp"] + 1.8 * diurnal + 0.15 * (ambient_vec - 28.0) + rng.normal(0, 0.85, n)
        vib = m["baseline_vib"] + rng.normal(0, 0.14, n)
        curr = m["baseline_current"] + 0.35 * diurnal + rng.normal(0, 0.45, n)
        press = m["baseline_pressure"] + rng.normal(0, 1.4, n)
        rpm = m["baseline_rpm"] + rng.normal(0, 12.0, n)
        out_rate = m["baseline_output_rate"] + rng.normal(0, 2.2, n)

        # Inject scenarios targeting this machine or line
        for sc in scenarios:
            dur_steps = int(round(sc["dur_h"] * steps_per_hour))
            rs = sc["ramp_start"]
            fs = sc["fail_start"]
            fe = min(n, fs + dur_steps)

            # Machine degradation ramp for A and E (on target machine)
            if sc["machine_id"] == mid and sc["type"] in {"A", "E"}:
                ramp_len = max(1, fs - rs)
                prog = np.linspace(0.0, 1.0, ramp_len) ** 1.35
                # Keep early ramp subtle so static threshold isn't tripped until near fs, while ML detects slope/z-score early!
                vib[rs:fs] += 3.9 * prog + rng.normal(0, 0.12, ramp_len)
                temp[rs:fs] += 26.0 * prog + rng.normal(0, 0.4, ramp_len)
                curr[rs:fs] += 8.5 * prog + rng.normal(0, 0.25, ramp_len)
                rpm[rs:fs] -= 110.0 * (prog ** 1.5)
                out_rate[rs:fs] -= 14.0 * (prog ** 2)

            # Quality drift subtle pressure/current ripple for D
            if sc["machine_id"] == mid and sc["type"] == "D":
                ramp_len = max(1, fs - rs)
                prog = np.linspace(0.0, 1.0, ramp_len)
                press[rs:fs] += 14.0 * prog + rng.normal(0, 0.8, ramp_len)
                curr[rs:fs] += 3.6 * prog
                vib[rs:fs] += 1.1 * prog

            # Line-wide stoppage during [fs, fe)
            if sc["line_id"] == lid:
                out_rate[fs:fe] = 0.0
                rpm[fs:fe] = 0.0
                curr[fs:fe] = 1.2 + rng.normal(0, 0.1, fe - fs)
                temp[fs:fe] = np.maximum(m["baseline_temp"] - 8.0, temp[fs:fe] - np.linspace(0, 14, fe - fs))
                vib[fs:fe] = 0.2 + rng.normal(0, 0.03, fe - fs)

        # Clamp physical bounds
        vib = np.clip(vib, 0.1, 15.0)
        temp = np.clip(temp, 22.0, 125.0)
        curr = np.clip(curr, 0.5, 45.0)
        press = np.clip(press, 20.0, 180.0)
        rpm = np.clip(rpm, 0.0, 3000.0)
        out_rate = np.clip(out_rate, 0.0, 160.0)

        df_m = pd.DataFrame(
            {
                "timestamp": ts_str,
                "machine_id": mid,
                "line_id": lid,
                "temperature": np.round(temp, 2),
                "vibration_rms": np.round(vib, 3),
                "motor_current": np.round(curr, 2),
                "pressure": np.round(press, 2),
                "rpm": np.round(rpm, 1),
                "output_rate": np.round(out_rate, 1),
                "rain_flag": rain_vec,
                "holiday_flag": holiday_vec,
            }
        )
        sensor_chunks.append(df_m)

    sensor_df = pd.concat(sensor_chunks, ignore_index=True)

    # Downtime events, maintenance records, and operator notes from scenarios
    note_templates = {
        "A": [
            "strange grinding noise motor 3, bearing housing feels warm",
            "intermittent high-pitch whine on wrist joint during lift cycle",
            "slight vibration felt on base plate near drive bearing",
        ],
        "D": [
            "surface finish showing micro-burrs on edge, check tool insert",
            "die clearance seems off, operators rejecting extra units",
        ],
        "E": [
            "strange grinding noise motor 3 on L3 robotic arm, housing hot to touch; also waiting on copper busbar truck",
        ],
    }

    for idx_sc, sc in enumerate(scenarios):
        lid = sc["line_id"]
        mid = sc["machine_id"]
        fs_dt = timestamps[sc["fail_start"]]
        fe_dt = fs_dt + timedelta(hours=sc["dur_h"])
        target_hr = lines_cfg[lid]["target_units_per_hour"]
        units_lost = int(round(target_hr * sc["dur_h"]))
        margin = float(cfg["financials"]["default_margin_per_unit_inr"])
        restart_cost = float(cfg["financials"]["downtime_restart_cost_inr"])
        cost_inr = round(units_lost * margin + restart_cost, 2)

        downtime_rows.append(
            {
                "start_time": fs_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "end_time": fe_dt.strftime("%Y-%m-%d %H:%M:%S"),
                "duration_hours": sc["dur_h"],
                "machine_id": mid,
                "line_id": lid,
                "reason_raw": sc["reason"],
                "reason_category": sc["category"],
                "scenario_tag": sc["tag"],
                "units_lost": units_lost,
                "cost_inr": cost_inr,
            }
        )

        # Operator note 4-14h before breakdown
        if sc["type"] in note_templates:
            lead_steps = int(6 * steps_per_hour) if sc["type"] == "E" else int(rng.integers(6, 15) * steps_per_hour)
            note_idx = max(0, sc["fail_start"] - lead_steps)
            note_txt = note_templates[sc["type"]][idx_sc % len(note_templates[sc["type"]])]
            operator_note_rows.append(
                {
                    "timestamp": ts_str[note_idx],
                    "machine_id": mid,
                    "line_id": lid,
                    "shift_name": "Shift A" if 6 <= timestamps[note_idx].hour < 14 else ("Shift B" if 14 <= timestamps[note_idx].hour < 22 else "Night Shift"),
                    "author": f"Op-{104 + idx_sc}",
                    "note_text": note_txt,
                }
            )

        # Corrective maintenance record after non-hero past breakdowns
        if sc["type"] in {"A", "D"}:
            maintenance_rows.append(
                {
                    "timestamp": fe_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    "machine_id": mid,
                    "line_id": lid,
                    "maintenance_type": "Corrective",
                    "reason": sc["reason"],
                    "duration_hours": sc["dur_h"],
                    "cost_inr": round(14000 + sc["dur_h"] * 3500, 2),
                    "spare_part": "6206-2RS Bearing Assembly" if sc["type"] == "A" else "Carbide Tool Insert Kit",
                    "notes": "Replaced worn component post-stoppage; calibrated baseline.",
                }
            )

    # Add benign routine operator notes & preventive maintenance logs for realism
    benign_notes = [
        "routine lubrication completed, belt tension nominal",
        "shift handover clean, zero backlog on conveyor",
        "ambient shop floor warm near curing oven, airflow checked",
        "repacked palletizer guide rail, running smooth",
    ]
    for d in range(2, days, 4):
        n_idx = idx(d, 9.5)
        lid = f"L{(d % 4) + 1}"
        operator_note_rows.append(
            {
                "timestamp": ts_str[n_idx],
                "machine_id": f"{lid}-CNV",
                "line_id": lid,
                "shift_name": "Shift A",
                "author": f"Op-{201 + (d % 9)}",
                "note_text": benign_notes[d % len(benign_notes)],
            }
        )
        if d % 8 == 2:
            maintenance_rows.append(
                {
                    "timestamp": ts_str[n_idx],
                    "machine_id": f"{lid}-PRC",
                    "line_id": lid,
                    "maintenance_type": "Preventive",
                    "reason": "Scheduled 200h PM inspection",
                    "duration_hours": 0.5,
                    "cost_inr": 4500.0,
                    "spare_part": "Filter & Seal Kit",
                    "notes": "Completed within planned window.",
                }
            )

    # Shifts table: 3 shifts/day x 4 lines x 75 days
    shift_defs = [("Shift A", 6, 8), ("Shift B", 14, 8), ("Night Shift", 22, 8)]
    shift_rows: list[dict[str, Any]] = []
    for d in range(days):
        for s_name, s_hr, s_len in shift_defs:
            s_dt = start_dt + timedelta(days=d, hours=s_hr - 6)
            e_dt = s_dt + timedelta(hours=s_len)
            d_key = s_dt.strftime("%Y-%m-%d")
            is_hol = 1 if d_key in holidays else 0
            for lid, lcfg in lines_cfg.items():
                req_head = int(lcfg["required_headcount"])
                req_skill = int(lcfg["required_skilled"])
                pres_head = req_head
                pres_skill = req_skill
                abs_reason = "None"
                # Inject workforce gaps for Scenario C & Hero Scenario E
                if (d == 24 and lid == "L3" and s_name == "Night Shift") or (d == 53 and lid == "L4" and s_name == "Night Shift"):
                    pres_head = max(2, req_head - 2)
                    pres_skill = max(1, req_skill - 2)
                    abs_reason = "Holiday eve night-shift absenteeism"
                elif d == 74 and lid == "L3" and s_name in {"Shift B", "Night Shift"}:
                    pres_head = 3
                    pres_skill = 1
                    abs_reason = "Regional holiday eve absenteeism (2 certified operators absent)"
                elif is_hol and s_name == "Night Shift" and rng.random() < 0.35:
                    pres_head = max(req_head - 1, 3)
                    pres_skill = max(req_skill - 1, 2)
                    abs_reason = "Minor holiday leave"

                shift_rows.append(
                    {
                        "shift_start": s_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        "shift_end": e_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        "shift_name": s_name,
                        "line_id": lid,
                        "planned_headcount": req_head,
                        "present_headcount": pres_head,
                        "required_skilled": req_skill,
                        "present_skilled": pres_skill,
                        "holiday_flag": is_hol,
                        "absenteeism_reason": abs_reason,
                    }
                )

    # Material arrivals: every 12h per line
    mat_names = {
        "L1": ("DP600 Steel Coil", "Tata Steel Downstream"),
        "L2": ("AlSi10Mg Cast Billet", "Hindalco Precision"),
        "L3": ("Copper Busbar & IGBT Kit", "Bajaj ElectroComponents"),
        "L4": ("Epoxy Resin & Copper Wire", "Sumitomo Industrial"),
    }
    material_rows: list[dict[str, Any]] = []
    for d in range(days):
        for h_off in (2, 14):
            ts_dt = start_dt + timedelta(days=d, hours=h_off)
            d_key = ts_dt.strftime("%Y-%m-%d")
            rain_f = int(daily_weather.get(d_key, {}).get("rain_flag", 0))
            for lid in lines_cfg:
                m_name, supplier = mat_names[lid]
                delay_h = float(round(rng.uniform(0.0, 0.8), 1))
                stock_cover = float(round(rng.uniform(11.5, 18.0), 1))
                status = "On Time"

                # Scenario B1 (Day 17-18 L2), B2 (Day 46-47 L1), E (Day 74 L3)
                if (d in {17, 18} and lid == "L2") or (d in {46, 47} and lid == "L1"):
                    delay_h = 6.8 if d in {17, 46} else 7.2
                    stock_cover = 3.2 if h_off == 2 else 1.4
                    status = "Delayed (Weather Transit)"
                    rain_f = 1
                elif d == 74 and lid == "L3":
                    delay_h = 6.0
                    stock_cover = 3.8 if h_off == 2 else 1.6
                    status = "Delayed (Monsoon Highway Bottleneck)"
                    rain_f = 1
                elif rain_f == 1 and rng.random() < 0.35:
                    delay_h = float(round(rng.uniform(1.5, 3.0), 1))
                    stock_cover = float(round(rng.uniform(7.5, 11.0), 1))
                    status = "Minor Rain Delay"

                exp_eta = ts_dt + timedelta(hours=2)
                rev_eta = exp_eta + timedelta(hours=delay_h)
                material_rows.append(
                    {
                        "timestamp": ts_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        "line_id": lid,
                        "material_name": m_name,
                        "supplier": supplier,
                        "expected_eta": exp_eta.strftime("%Y-%m-%d %H:%M:%S"),
                        "revised_eta": rev_eta.strftime("%Y-%m-%d %H:%M:%S"),
                        "delay_hours": delay_h,
                        "stock_cover_hours": stock_cover,
                        "weather_rain_flag": rain_f,
                        "status": status,
                    }
                )

    # Quality inspections: every 4 hours per line
    quality_rows: list[dict[str, Any]] = []
    for d in range(days):
        for h_off in range(0, 24, 4):
            ts_dt = start_dt + timedelta(days=d, hours=h_off)
            step_i = idx(d, h_off)
            for lid in lines_cfg:
                tool_wear = float(np.clip(0.22 + 0.08 * ((d % 10) / 10.0) + rng.normal(0, 0.03), 0.1, 0.55))
                defect_rate = float(np.clip(0.011 + 0.01 * tool_wear + rng.normal(0, 0.003), 0.003, 0.035))

                # Inject Scenario D (Quality drift)
                for sc in scenarios:
                    if sc["type"] == "D" and sc["line_id"] == lid and sc["ramp_start"] <= step_i <= sc["fail_start"] + 12:
                        prog = min(1.0, (step_i - sc["ramp_start"]) / max(1, sc["fail_start"] - sc["ramp_start"]))
                        tool_wear = round(0.42 + 0.52 * prog, 3)
                        defect_rate = round(0.018 + 0.078 * (prog ** 1.2), 4)
                    elif sc["type"] == "E" and sc["line_id"] == lid and sc["ramp_start"] <= step_i:
                        prog = min(1.0, (step_i - sc["ramp_start"]) / max(1, sc["fail_start"] - sc["ramp_start"]))
                        tool_wear = round(0.35 + 0.25 * prog, 3)
                        defect_rate = round(0.015 + 0.028 * prog, 4)

                sample_sz = 100
                defect_cnt = int(round(sample_sz * defect_rate))
                quality_rows.append(
                    {
                        "timestamp": ts_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        "line_id": lid,
                        "machine_id": f"{lid}-PRC",
                        "batch_id": f"B-{lid}-{d:02d}{h_off:02d}",
                        "sample_size": sample_sz,
                        "defect_count": defect_cnt,
                        "defect_rate": round(defect_cnt / sample_sz, 4),
                        "tool_wear_index": round(tool_wear, 3),
                        "rework_units": int(round(defect_cnt * 0.65)),
                    }
                )

    # Orders table (active orders near Day 74-75 + completed historical orders)
    orders_rows = [
        {"order_id": "ORD-8801", "customer": "Tata EV Powertrain", "product": "EV Battery Tray", "line_id": "L1", "qty": 1400, "completed_qty": 960, "due_date": (start_dt + timedelta(days=74, hours=18)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "High", "margin_per_unit_inr": 920.0, "late_penalty_per_day_inr": 65000.0, "status": "In Progress"},
        {"order_id": "ORD-8802", "customer": "Mahindra Electric", "product": "Motor Housing", "line_id": "L2", "qty": 1100, "completed_qty": 810, "due_date": (start_dt + timedelta(days=75, hours=6)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "Normal", "margin_per_unit_inr": 860.0, "late_penalty_per_day_inr": 45000.0, "status": "In Progress"},
        {"order_id": "ORD-8803", "customer": "Ather Energy OEM", "product": "Power Inverter Module", "line_id": "L3", "qty": 950, "completed_qty": 510, "due_date": (start_dt + timedelta(days=74, hours=16)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "Critical", "margin_per_unit_inr": 940.0, "late_penalty_per_day_inr": 85000.0, "status": "At Risk"},
        {"order_id": "ORD-8804", "customer": "Bosch Mobility IN", "product": "Power Inverter Module", "line_id": "L3", "qty": 600, "completed_qty": 120, "due_date": (start_dt + timedelta(days=75, hours=10)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "High", "margin_per_unit_inr": 890.0, "late_penalty_per_day_inr": 55000.0, "status": "Queued"},
        {"order_id": "ORD-8805", "customer": "Ola Electric Drive", "product": "Stator Core Pack", "line_id": "L4", "qty": 1200, "completed_qty": 880, "due_date": (start_dt + timedelta(days=75, hours=8)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "Normal", "margin_per_unit_inr": 830.0, "late_penalty_per_day_inr": 48000.0, "status": "In Progress"},
        {"order_id": "ORD-8806", "customer": "TVS iQube Systems", "product": "EV Battery Tray", "line_id": "L1", "qty": 800, "completed_qty": 200, "due_date": (start_dt + timedelta(days=75, hours=18)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "Normal", "margin_per_unit_inr": 840.0, "late_penalty_per_day_inr": 42000.0, "status": "Queued"},
        {"order_id": "ORD-8807", "customer": "Valeo India", "product": "Motor Housing", "line_id": "L2", "qty": 750, "completed_qty": 310, "due_date": (start_dt + timedelta(days=75, hours=14)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "High", "margin_per_unit_inr": 910.0, "late_penalty_per_day_inr": 52000.0, "status": "In Progress"},
        {"order_id": "ORD-8790", "customer": "Bajaj Auto EV", "product": "Power Inverter Module", "line_id": "L3", "qty": 1800, "completed_qty": 1800, "due_date": (start_dt + timedelta(days=68)).strftime("%Y-%m-%d %H:%M:%S"), "priority": "High", "margin_per_unit_inr": 900.0, "late_penalty_per_day_inr": 60000.0, "status": "Completed"},
    ]

    # Production logs: hourly aggregation per line using process machine output_rate
    prc_df = sensor_df[sensor_df["machine_id"].str.endswith("-PRC")].copy()
    prc_df["hour_ts"] = pd.to_datetime(prc_df["timestamp"]).dt.floor("h")
    hourly_prc = prc_df.groupby(["hour_ts", "line_id"], as_index=False)["output_rate"].mean()

    qual_df = pd.DataFrame(quality_rows)
    qual_df["hour_ts"] = pd.to_datetime(qual_df["timestamp"]).dt.floor("h")

    prod_rows: list[dict[str, Any]] = []
    # Quick lookup for defect rate by (line, 4h bucket)
    def_lookup = {(r["line_id"], r["timestamp"][:13]): r["defect_rate"] for r in quality_rows}
    active_orders_by_line = {"L1": "ORD-8801", "L2": "ORD-8802", "L3": "ORD-8803", "L4": "ORD-8805"}

    for _, row in hourly_prc.iterrows():
        lid = row["line_id"]
        target = int(lines_cfg[lid]["target_units_per_hour"])
        actual = int(round(row["output_rate"]))
        h_str = row["hour_ts"].strftime("%Y-%m-%d %H:%M:%S")
        # Find nearest 4h quality inspection
        h4 = (row["hour_ts"].hour // 4) * 4
        q_key = (lid, f"{row['hour_ts'].strftime('%Y-%m-%d')} {h4:02d}")
        d_rate = def_lookup.get(q_key, 0.014)
        scrap = int(round(actual * d_rate))
        prod_rows.append(
            {
                "timestamp": h_str,
                "line_id": lid,
                "target_units": target,
                "actual_units": actual,
                "scrap_units": scrap,
                "order_id": active_orders_by_line[lid],
            }
        )

    # Persist all 10 tables into SQLite atomically
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()

    with sqlite3.connect(db_path) as conn:
        machines_df.to_sql("machines", conn, index=False)
        sensor_df.to_sql("sensor_readings", conn, index=False, chunksize=25000)
        pd.DataFrame(prod_rows).to_sql("production_logs", conn, index=False)
        pd.DataFrame(maintenance_rows).to_sql("maintenance_records", conn, index=False)
        pd.DataFrame(shift_rows).to_sql("shifts", conn, index=False)
        pd.DataFrame(quality_rows).to_sql("quality_inspections", conn, index=False)
        pd.DataFrame(material_rows).to_sql("material_arrivals", conn, index=False)
        pd.DataFrame(orders_rows).to_sql("orders", conn, index=False)
        pd.DataFrame(operator_note_rows).to_sql("operator_notes", conn, index=False)
        pd.DataFrame(downtime_rows).to_sql("downtime_events", conn, index=False)

        conn.execute("CREATE INDEX idx_sensor_mach_ts ON sensor_readings(machine_id, timestamp)")
        conn.execute("CREATE INDEX idx_sensor_line_ts ON sensor_readings(line_id, timestamp)")
        conn.execute("CREATE INDEX idx_prod_line_ts ON production_logs(line_id, timestamp)")
        conn.commit()

    summary = {
        "db_path": str(db_path),
        "machines": len(machines_df),
        "sensor_readings": len(sensor_df),
        "production_logs": len(prod_rows),
        "maintenance_records": len(maintenance_rows),
        "shifts": len(shift_rows),
        "quality_inspections": len(quality_rows),
        "material_arrivals": len(material_rows),
        "orders": len(orders_rows),
        "operator_notes": len(operator_note_rows),
        "downtime_events": len(downtime_rows),
        "scenarios": [s["tag"] for s in scenarios],
    }
    return summary


if __name__ == "__main__":
    info = generate_all()
    print(json.dumps(info, indent=2))
