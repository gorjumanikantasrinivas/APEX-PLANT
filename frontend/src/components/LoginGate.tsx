import React, { useState } from "react";
import { Lock, ShieldCheck, User } from "lucide-react";
import { AuthUser } from "../apiClient";
import { UserRole } from "../types";

interface Props {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export const LoginGate: React.FC<Props> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("Manager");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (u = username, p = password) => {
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { username: u, password: p }
          : { username: u, password: p, role, display_name: displayName || u };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Authentication failed");
        return;
      }
      onAuthenticated(data.access_token, data.user);
    } catch {
      setError("Unable to reach authentication server");
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (u: string) => {
    setMode("login");
    setUsername(u);
    setPassword("Apex@2026");
    setError("");
  };

  return (
    <div className="arch-grid flex min-h-screen items-center justify-center bg-[#090a0d] p-6 text-zinc-100">
      <div className="surface-card w-full max-w-md rounded-2xl p-7">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <rect x="2" y="2" width="20" height="20" rx="4" stroke="#f4f4f5" strokeWidth="1.6" />
              <path d="M7 16L12 7L17 16H7Z" stroke="#10b981" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">APEX PLANT OS</div>
              <div className="font-mono-num text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Pune Plant #04 · Secure Access
              </div>
            </div>
          </div>
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
        </div>

        <div className="mb-5 flex rounded-lg border border-white/[0.08] bg-[#0b0c10] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition ${
              mode === "login" ? "bg-white text-zinc-950" : "text-zinc-400 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition ${
              mode === "register" ? "bg-white text-zinc-950" : "text-zinc-400 hover:text-white"
            }`}
          >
            Create Account
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="space-y-3.5"
        >
          <label className="block text-xs">
            <span className="text-zinc-400">Username</span>
            <div className="mt-1 flex items-center rounded-xl border border-white/10 bg-[#0b0c10] px-3 focus-within:border-white/30">
              <User className="mr-2 h-4 w-4 text-zinc-500" />
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="manager / supervisor / maintenance"
                className="w-full bg-transparent py-2.5 text-sm text-zinc-100 outline-none placeholder-zinc-600"
              />
            </div>
          </label>

          <label className="block text-xs">
            <span className="text-zinc-400">Password</span>
            <div className="mt-1 flex items-center rounded-xl border border-white/10 bg-[#0b0c10] px-3 focus-within:border-white/30">
              <Lock className="mr-2 h-4 w-4 text-zinc-500" />
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent py-2.5 text-sm text-zinc-100 outline-none placeholder-zinc-600"
              />
            </div>
          </label>

          {mode === "register" && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                <span className="text-zinc-400">Display Name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0c10] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-white/30"
                />
              </label>
              <label className="block text-xs">
                <span className="text-zinc-400">Operational Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0c10] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-white/30"
                >
                  <option value="Manager">Manager</option>
                  <option value="Supervisor">Supervisor</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-white py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
          >
            {loading ? "Authenticating..." : mode === "login" ? "Sign In to Plant OS" : "Register & Sign In"}
          </button>
        </form>

        {/* Quick demo credentials for reviewers */}
        <div className="mt-5 border-t border-white/[0.08] pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-500">
            <span>Seeded Demo Credentials</span>
            <span className="font-mono-num text-zinc-400">Pass: Apex@2026</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {["manager", "supervisor", "maintenance"].map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => fillDemo(u)}
                className="rounded-lg border border-white/[0.08] bg-[#0b0c10] py-1.5 font-mono-num text-[11px] text-zinc-300 hover:border-white/25 hover:text-white"
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
