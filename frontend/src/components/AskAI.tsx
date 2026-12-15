import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Mic, Send, Terminal, X } from "lucide-react";
import { authFetch } from "../apiClient";
import { UserRole } from "../types";

interface Props {
  open: boolean;
  role: UserRole;
  onClose: () => void;
}

const PROMPT_CHIPS = [
  "What should I do first this shift?",
  "Why is Line 3 flagged?",
  "Which orders are in danger?",
  "How much value did AI backtest save?",
];

export const AskAI: React.FC<Props> = ({ open, role, onClose }) => {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [typed, setTyped] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  useEffect(() => {
    if (!answer) {
      setTyped("");
      return;
    }
    let idx = 0;
    const t = window.setInterval(() => {
      idx += 4;
      setTyped(answer.slice(0, idx));
      if (idx >= answer.length) window.clearInterval(t);
    }, 14);
    return () => window.clearInterval(t);
  }, [answer]);

  if (!open) return null;

  const submitQuestion = async (qText: string) => {
    const clean = qText.trim();
    if (!clean) return;
    setQuestion(clean);
    setLoading(true);
    setAnswer("");
    try {
      const res = await authFetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: clean, role, use_live_llm: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setAnswer(data.answer || "No answer returned.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVoice = () => {
    const SR = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SR) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SR as any)();
    rec.lang = "en-US";
    setListening(true);
    rec.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const txt = e.results[0]?.[0]?.transcript || "";
      setListening(false);
      if (txt) void submitQuestion(txt);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-24 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0c0e13] p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-200">
            <Terminal className="h-4 w-4 text-zinc-400" />
            Operations Command Query · {role}
          </div>
          <button onClick={onClose} className="rounded p-1 text-zinc-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={inputRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Query line risks, endangered orders, or optimal mitigation..."
            className="flex-1 rounded-xl border border-white/10 bg-[#090a0d] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/30"
          />
          <button
            type="button"
            onClick={handleVoice}
            title="Voice input"
            className={`rounded-xl border p-2.5 ${
              listening ? "border-red-400 bg-red-950 text-red-200" : "border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25"
            }`}
          >
            <Mic className="h-4 w-4" />
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Run
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {PROMPT_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => void submitQuestion(chip)}
              className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              {chip}
            </button>
          ))}
        </div>

        {(loading || typed) && (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#090a0d] p-4">
            {loading ? (
              <div className="text-xs text-zinc-400">Querying live plant state & exposure...</div>
            ) : (
              <p className="text-sm leading-relaxed text-zinc-200">{typed}</p>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};
