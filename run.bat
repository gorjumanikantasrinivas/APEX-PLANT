@echo off
cd /d "%~dp0"
set "PYTHONPATH=%~dp0"
set "PY=C:\Users\Manikanta\AppData\Local\Programs\Python\Python313\python.exe"

echo Starting FastAPI backend on :8000...
start "APEX-Backend" cmd /k ""%PY%" -m uvicorn backend.api:app --host 0.0.0.0 --port 8000"

echo Starting Vite frontend on :5173...
cd /d "%~dp0frontend"
npm run dev
