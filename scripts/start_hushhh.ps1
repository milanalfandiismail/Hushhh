param(
  [ValidateSet("OFFLINE", "ONLINE", "HYBRID")]
  [string]$Mode = "HYBRID",
  [int]$Port = 5000
)
$env:DEPLOYMENT_MODE = $Mode
Write-Host "[Hushhh] Starting server in $Mode mode on port $Port..." -ForegroundColor Cyan
.\.venv\Scripts\python -m flask --app run.py run --host=0.0.0.0 --port=$Port
