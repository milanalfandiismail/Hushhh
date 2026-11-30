@echo off
echo ========================================================
echo   Launching FigCraft with Live Control (Port 47800)
echo   Document: design/hushhh-noise-monitor.figcraft
echo ========================================================
start "" "I:\Artcraft\Figcraft\figcraft.exe" --control 47800 "C:\Project GIT\Hushhh\design\hushhh-noise-monitor.figcraft"
echo FigCraft desktop window opened!
echo Control socket listening at 127.0.0.1:47800
