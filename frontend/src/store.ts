import { create } from "zustand";
import {
  AuthUser,
  authFetch,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  registerUnauthorizedHandler,
  setAuthSession,
} from "./apiClient";
import {
  AlertItem,
  PlantState,
  SensorChartData,
  TimelinePoint,
  ToastMsg,
  UserRole,
  WhatIfResult,
} from "./types";

interface AppStore {
  authToken: string | null;
  authUser: AuthUser | null;
  state: PlantState | null;
  timeline: TimelinePoint[];
  role: UserRole;
  selectedAlertId: string | null;
  alertDetail: AlertItem | null;
  sensorChart: SensorChartData | null;
  whatIfPreview: WhatIfResult | null;
  askOpen: boolean;
  soundEnabled: boolean;
  toasts: ToastMsg[];
  demoActive: boolean;
  demoStep: number;
  demoCaption: string;
  spotlightBacktest: boolean;
  wsConnected: boolean;

  loginSuccess: (token: string, user: AuthUser) => void;
  logout: () => void;
  setRole: (role: UserRole) => void;
  setAskOpen: (open: boolean) => void;
  toggleSound: () => void;
  pushToast: (title: string, detail: string, tone?: ToastMsg["tone"]) => void;
  dismissToast: (id: string) => void;
  connectSocket: () => void;
  fetchState: (simIndex?: number) => Promise<void>;
  fetchTimeline: () => Promise<void>;
  openAlertDrawer: (alertId: string) => Promise<void>;
  closeAlertDrawer: () => void;
  alertAction: (alertId: string, action: "ack" | "assign" | "escalate" | "resolve", payload?: Record<string, unknown>) => Promise<void>;
  previewWhatIf: (actionType: string, lineId?: string, targetLine?: string, orderId?: string) => Promise<void>;
  applyWhatIf: (actionType: string, lineId?: string, targetLine?: string, orderId?: string) => Promise<void>;
  setClock: (opts: { speed?: number; paused?: boolean; step?: number; reset?: boolean }) => Promise<void>;
  triggerScenario: (scenario: string | null, simStep?: number, reset?: boolean) => Promise<void>;
  setDemoState: (active: boolean, step: number, caption: string, spotlightBacktest?: boolean) => void;
}

let wsInstance: WebSocket | null = null;

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  } catch {
    // ignore audio block
  }
}

export const usePlantStore = create<AppStore>((set, get) => {
  registerUnauthorizedHandler(() => {
    if (wsInstance) {
      wsInstance.close();
      wsInstance = null;
    }
    set({ authToken: null, authUser: null, state: null, wsConnected: false });
  });

  const initialUser = getStoredUser();
  return {
  authToken: getAuthToken(),
  authUser: initialUser,
  state: null,
  timeline: [],
  role: initialUser?.role || "Manager",
  selectedAlertId: null,
  alertDetail: null,
  sensorChart: null,
  whatIfPreview: null,
  askOpen: false,
  soundEnabled: false,
  toasts: [],
  demoActive: false,
  demoStep: 0,
  demoCaption: "",
  spotlightBacktest: false,
  wsConnected: false,

  loginSuccess: (token, user) => {
    setAuthSession(token, user);
    set({ authToken: token, authUser: user, role: user.role });
  },

  logout: () => {
    clearAuthSession();
    if (wsInstance) {
      wsInstance.close();
      wsInstance = null;
    }
    set({
      authToken: null,
      authUser: null,
      state: null,
      selectedAlertId: null,
      alertDetail: null,
      wsConnected: false,
    });
  },

  setRole: (role) => {
    set({ role });
    if (wsInstance && wsInstance.readyState === WebSocket.OPEN) {
      wsInstance.send(JSON.stringify({ role }));
    }
    const sel = get().selectedAlertId;
    if (sel) {
      void get().openAlertDrawer(sel);
    } else {
      void get().fetchState();
    }
  },

  setAskOpen: (askOpen) => set({ askOpen }),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  pushToast: (title, detail, tone = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, detail, tone }] }));
    setTimeout(() => get().dismissToast(id), 5000);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  connectSocket: () => {
    const token = get().authToken;
    if (!token) return;
    if (wsInstance && wsInstance.readyState <= WebSocket.OPEN) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${window.location.host}/ws/stream?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    wsInstance = ws;

    ws.onopen = () => {
      set({ wsConnected: true });
      ws.send(JSON.stringify({ role: get().role }));
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "tick" && msg.data) {
          const prevAlerts = get().state?.alerts ?? [];
          const nextState = msg.data as PlantState;
          const prevIds = new Set(prevAlerts.map((a) => a.id));
          for (const a of nextState.alerts) {
            if (!prevIds.has(a.id) && a.probability >= 0.55) {
              get().pushToast(
                `${a.line_id} ${a.severity.toUpperCase()} Alert`,
                `${a.machine_id}: ${Math.round(a.probability * 100)}% risk in ${a.hours_ahead.toFixed(1)}h`,
                a.severity === "Critical" ? "danger" : "warn"
              );
              if (get().soundEnabled) playBeep();
            }
          }
          set({ state: nextState });
          // Keep open drawer alert synchronized
          const sel = get().selectedAlertId;
          if (sel) {
            const updated = nextState.alerts.find((a) => a.id === sel);
            if (updated) {
              set((s) => ({
                alertDetail: s.alertDetail ? { ...updated, explanation: s.alertDetail.explanation } : updated,
              }));
            }
          }
        }
      } catch {
        // ignore parse errors
      }
    };

    ws.onclose = () => {
      set({ wsConnected: false });
      wsInstance = null;
      setTimeout(() => get().connectSocket(), 2500);
    };
  },

  fetchState: async (simIndex) => {
    const q = new URLSearchParams({ role: get().role });
    if (simIndex !== undefined) q.set("sim_index", String(simIndex));
    const res = await authFetch(`/api/state?${q.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as PlantState;
      set({ state: data });
    }
  },

  fetchTimeline: async () => {
    const res = await authFetch("/api/timeline");
    if (res.ok) {
      const data = await res.json();
      set({ timeline: data.timeline || [] });
    }
  },

  openAlertDrawer: async (alertId) => {
    set({ selectedAlertId: alertId, whatIfPreview: null });
    const res = await authFetch(`/api/alerts/${encodeURIComponent(alertId)}?role=${encodeURIComponent(get().role)}`);
    if (res.ok) {
      const data = await res.json();
      set({ alertDetail: data.alert, sensorChart: data.sensor_chart });
    }
  },

  closeAlertDrawer: () => set({ selectedAlertId: null, alertDetail: null, sensorChart: null, whatIfPreview: null }),

  alertAction: async (alertId, action, payload = {}) => {
    const res = await authFetch(`/api/alerts/${encodeURIComponent(alertId)}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: get().role, role: get().role, ...payload }),
    });
    if (res.ok) {
      const data = await res.json();
      get().pushToast(
        `Escalation ${action.toUpperCase()}`,
        `Alert ${alertId} -> ${data.escalation?.stage || action}`,
        action === "resolve" ? "success" : "info"
      );
      await get().fetchState();
      if (action === "resolve") {
        set({ selectedAlertId: null, alertDetail: null });
      } else {
        await get().openAlertDrawer(alertId);
      }
    }
  },

  previewWhatIf: async (actionType, lineId = "L3", targetLine = "L2", orderId = "ORD-8803") => {
    const res = await authFetch("/api/whatif", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action_type: actionType, line_id: lineId, target_line: targetLine, order_id: orderId }),
    });
    if (res.ok) {
      const data = (await res.json()) as WhatIfResult;
      set({ whatIfPreview: data });
    }
  },

  applyWhatIf: async (actionType, lineId = "L3", targetLine = "L2", orderId = "ORD-8803") => {
    const res = await authFetch("/api/whatif/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action_type: actionType, line_id: lineId, target_line: targetLine, order_id: orderId }),
    });
    if (res.ok) {
      const data = await res.json();
      set({ state: data.state, whatIfPreview: data.whatif });
      get().pushToast(
        "Mitigation Applied",
        `Saved Rs ${Math.round(data.whatif.delta_inr_saved).toLocaleString("en-IN")} exposure on ${lineId}`,
        "success"
      );
      const sel = get().selectedAlertId;
      if (sel) {
        const stillExists = data.state?.alerts?.some((a: AlertItem) => a.id === sel);
        if (stillExists) await get().openAlertDrawer(sel);
        else set({ selectedAlertId: null, alertDetail: null });
      }
    }
  },

  setClock: async (opts) => {
    const res = await authFetch("/api/clock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(opts),
    });
    if (res.ok) {
      const data = (await res.json()) as PlantState;
      set({ state: data });
    }
  },

  triggerScenario: async (scenario, simStep, reset = false) => {
    const res = await authFetch("/api/scenario/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario, sim_step: simStep, reset }),
    });
    if (res.ok) {
      const data = (await res.json()) as PlantState;
      set({ state: data });
      get().pushToast(
        reset ? "Plant Reset" : `Scenario ${scenario} Triggered`,
        reset ? "All lines restored to nominal baseline" : `Injected disruption scenario ${scenario}`,
        reset ? "info" : "warn"
      );
    }
  },

  setDemoState: (demoActive, demoStep, demoCaption, spotlightBacktest = false) =>
    set({ demoActive, demoStep, demoCaption, spotlightBacktest }),
};
});
