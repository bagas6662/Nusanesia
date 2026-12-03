@echo off
cd /d "%~dp0"
node server.cjs --wifi
if errorlevel 1 pause
