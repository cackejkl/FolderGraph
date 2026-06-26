@echo off
chcp 65001 >nul
cd /d %~dp0
title FolderGraph Desktop Mode

echo.
echo Starting FolderGraph desktop mode...
echo Please wait 5-15 seconds. First launch may be slower.
echo.

set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
set NO_COLOR=1

if not exist requirements.txt (
  echo ERROR: requirements.txt is missing.
  echo Please unzip the full package again.
  pause
  exit /b 1
)

if not exist .venv\Scripts\python.exe (
  echo Creating virtual environment...
  python -m venv .venv
)

call .venv\Scripts\activate
python -m pip install -r requirements.txt

if errorlevel 1 (
  echo.
  echo ERROR: Failed to install dependencies.
  echo Please check your network or Python installation.
  pause
  exit /b 1
)

python launcher.py
pause
