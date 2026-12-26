@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0codex-dashboard\manage.ps1" Open -PanelOnly
if errorlevel 1 pause
