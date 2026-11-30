Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Launching FigCraft with Live Control (Port 47800)" -ForegroundColor Green
Write-Host "  Document: design/hushhh-noise-monitor.figcraft" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan

Start-Process "I:\Artcraft\Figcraft\figcraft.exe" -ArgumentList @("--control", "47800", "C:\Project GIT\Hushhh\design\hushhh-noise-monitor.figcraft")
Write-Host "FigCraft desktop window opened!" -ForegroundColor Green
Write-Host "Control socket active at 127.0.0.1:47800" -ForegroundColor Cyan
