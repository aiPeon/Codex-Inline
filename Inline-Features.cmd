@echo off
node "%~dp0src\features.mjs"
if errorlevel 1 pause
