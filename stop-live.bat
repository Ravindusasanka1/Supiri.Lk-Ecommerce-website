@echo off
REM Supiri.Lk stop: ends the local API server + tunnel.
powershell -ExecutionPolicy Bypass -File "%~dp0stop-live.ps1"
pause
