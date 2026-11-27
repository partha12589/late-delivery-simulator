Write-Host "Starting Late-Delivery Predictor & What-If Simulator..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\backend'; if (Test-Path .venv\Scripts\Activate.ps1) { . .venv\Scripts\Activate.ps1 }; uvicorn app.main:app --reload --port 8002"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\frontend'; npm run dev"

Write-Host "Backend:  http://localhost:8002/docs" -ForegroundColor Green
Write-Host "Frontend: http://localhost:3002" -ForegroundColor Green
