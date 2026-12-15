$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

$Py = "C:\Users\Manikanta\AppData\Local\Programs\Python\Python313\python.exe"
if (-not (Test-Path $Py)) {
    $Py = "python"
}

$env:PYTHONPATH = $RootDir

if (-not (Test-Path "$RootDir\data\plant.db")) {
    Write-Host "[1/3] Generating 75-day synthetic dataset..." -ForegroundColor Cyan
    & $Py -m backend.data_gen
}

if (-not (Test-Path "$RootDir\data\model_bundle.pkl")) {
    Write-Host "[2/3] Training ML Risk Engine & running backtest..." -ForegroundColor Cyan
    & $Py -m backend.risk_engine
}

Write-Host "[3/3] Launching FastAPI (:8000) and Vite (:5173)..." -ForegroundColor Green
$BackendProc = Start-Process -FilePath $Py -ArgumentList "-m", "uvicorn", "backend.api:app", "--host", "0.0.0.0", "--port", "8000" -PassThru -NoNewWindow

try {
    Set-Location "$RootDir\frontend"
    npm run dev -- --host 0.0.0.0 --port 5173
}
finally {
    if ($BackendProc -and -not $BackendProc.HasExited) {
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
