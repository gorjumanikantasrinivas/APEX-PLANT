#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN="/c/Users/Manikanta/AppData/Local/Programs/Python/Python313/python.exe"
fi

if [ ! -f "$ROOT_DIR/data/plant.db" ]; then
  echo "[1/3] Generating 75-day synthetic dataset..."
  "$PYTHON_BIN" -m backend.data_gen
fi

if [ ! -f "$ROOT_DIR/data/model_bundle.pkl" ]; then
  echo "[2/3] Training ML Risk Engine & running backtest..."
  PYTHONPATH="$ROOT_DIR" "$PYTHON_BIN" -m backend.risk_engine
fi

echo "[3/3] Starting FastAPI (:8000) + Vite Frontend (:5173)..."
PYTHONPATH="$ROOT_DIR" "$PYTHON_BIN" -m uvicorn backend.api:app --host 0.0.0.0 --port 8000 &
BACK_PID=$!

trap "kill $BACK_PID 2>/dev/null || true" EXIT

cd "$ROOT_DIR/frontend"
npm run dev -- --host 0.0.0.0 --port 5173
