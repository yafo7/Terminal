@echo off
setlocal
cd /d "%~dp0"
where pythonw.exe >nul 2>nul
if not errorlevel 1 (
  start "" pythonw.exe -B -X utf8 "%~dp0app\server.py" --open
  exit /b
)
py -3 -B -X utf8 "%~dp0app\server.py" --open
if errorlevel 1 pause
