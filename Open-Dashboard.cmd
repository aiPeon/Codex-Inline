@echo off
setlocal
set "option="
if /i "%~1"=="-NoBrowser" set "option=-NoBrowser"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Panel.ps1" Open %option%
if errorlevel 1 (
    pause
    exit /b 1
)
