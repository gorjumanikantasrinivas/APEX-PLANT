export type UserRole = "Manager" | "Supervisor" | "Maintenance";
export type SeverityStatus = "NORMAL" | "WATCH" | "WARNING" | "CRITICAL" | "DOWN";

export interface MachineState {
  machine_id: string;
  line_id: string;
  name: string;
  machine_type: "robotic_arm" | "conveyor" | "process_machine";
  status: SeverityStatus;
  probability: number;
  temperature: number;
  vibration_rms: number;
  motor_current: number;
  pressure: number;
  rpm: number;
  output_rate: number;
}

export interface LineState {
  line_id: string;
  name: string;
  product: string;
  status: SeverityStatus;
  compound_prob: number;
  compound_detail: {
    compound_prob: number;
    base_prob: number;
    uplift: number;
    active_factors: number;
    formula?: string;
  };
  p_machine: number;
  p_material: number;
  p_workforce: number;
  p_quality: number;
  material_eta_delay_h: number;
  stock_cover_hours: number;
  rain_flag: number;
  present_headcount: number;
  required_headcount: number;
  present_skilled: number;
  required_skilled: number;
  defect_rate: number;
  impact_inr: number;
  throughput_pct: number;
}

export interface ContributingSignal {
  feature: string;
  label: string;
  score: number;
  value: number;
  pct: number;
}

export interface PlaybookAction {
  id: string;
  title: string;
  owner_role: UserRole;
  cost_inr: number;
  rs_saved: number;
  description: string;
}

export interface EscalationState {
  alert_id: string;
  stage: "New" | "Acknowledged" | "Assigned" | "In Progress" | "Resolved";
  level: number;
  level_title: string;
  owner: string;
  sla_total_seconds: number;
  sla_remaining_seconds: number;
  auto_escalated: boolean;
  history: Array<{ ts: string; event: string }>;
}

export interface AlertItem {
  id: string;
  line_id: string;
  machine_id: string;
  risk_type: string;
  severity: "Watch" | "Warning" | "Critical";
  probability: number;
  hours_ahead: number;
  impact_inr: number;
  impact_breakdown: {
    total_inr: number;
    lost_production_inr: number;
    overtime_inr: number;
    scrap_inr: number;
    late_penalty_inr: number;
    endangered_orders: string[];
  };
  risk_score: number;
  order: string;
  drivers: string[];
  contributing_signals: ContributingSignal[];
  recommended_action: string;
  playbook: PlaybookAction[];
  explanation: string;
  escalation: EscalationState;
  status: string;
  timestamp: string;
}

export interface OrderItem {
  order_id: string;
  customer: string;
  product: string;
  line_id: string;
  qty: number;
  completed_qty: number;
  due_date: string;
  priority: string;
  margin_per_unit_inr: number;
  late_penalty_per_day_inr: number;
  status: string;
}

export interface BacktestMetrics {
  events_evaluated: number;
  ai_caught_count: number;
  ai_caught_pct: number;
  static_caught_count: number;
  static_caught_pct: number;
  ai_mean_lead_time_hours: number;
  static_mean_lead_time_hours: number;
  lead_time_gained_hours: number;
  ai_false_alarms_per_week: number;
  static_false_alarms_per_week: number;
  downtime_hours_avoided: number;
  inr_avoided: number;
  inr_avoided_display: string;
}

export interface PlantState {
  plant_name: string;
  sim_time: string;
  kpis: {
    continuity_pct: number;
    inr_at_risk_24h: number;
    active_alerts: number;
    avg_lead_time_hours: number;
  };
  lines: LineState[];
  machines: MachineState[];
  alerts: AlertItem[];
  orders: OrderItem[];
  backtest: BacktestMetrics;
  clock: {
    sim_index: number;
    max_index: number;
    speed: number;
    paused: boolean;
    forced_scenario: string | null;
    mitigations: Record<string, boolean>;
  };
  resolved_outcomes: Array<{
    alert_id: string;
    line_id: string;
    machine_id: string;
    status: string;
    owner: string;
    resolution_note: string;
    rs_saved: number;
    resolved_at: string;
  }>;
}

export interface SensorChartData {
  machine_id: string;
  static_threshold_vib: number;
  ai_warned_at: string;
  static_alarm_at: string;
  points: Array<{
    time: string;
    vibration?: number;
    forecast_vib?: number;
    forecast_high?: number;
    forecast_low?: number;
    temperature?: number;
    risk_pct?: number;
    anomaly?: number;
    is_forecast: boolean;
  }>;
}

export interface TimelinePoint {
  sim_index: number;
  time: string;
  lines: Record<string, { prob: number; status: string; impact_inr: number }>;
}

export interface WhatIfResult {
  action_type: string;
  line_id: string;
  target_line: string;
  order_id: string;
  before: { probability: number; impact_inr: number; status: string };
  after: { probability: number; impact_inr: number; status: string };
  delta_inr_saved: number;
  delta_prob_pct: number;
}

export interface ToastMsg {
  id: string;
  title: string;
  detail: string;
  tone: "info" | "warn" | "danger" | "success";
}
