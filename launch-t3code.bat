@echo off
title T3 Code + Quota Pulse HUD (Route 2A)
echo ============================================================
echo   T3 Quota Pulse - Desktop In-App Titlebar HUD (Route 2A)
echo   Zero app.asar patch - Safe across T3 Code auto-updates
echo ============================================================
echo.
node "%~dp0bin\cli.mjs" --launch-t3
if errorlevel 1 (
  echo.
  echo Press any key to close...
  pause >nul
)
