@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo FolderGraph Desktop Environment Check
echo.
echo Folder: %CD%
echo.
if exist package.json (echo package.json: OK) else (echo package.json: MISSING)
if exist app.py (echo app.py: OK) else (echo app.py: MISSING)
if exist desktop\electron\main.cjs (echo Electron main: OK) else (echo Electron main: MISSING)
echo.
echo Node:
where node
node -v
echo.
echo npm:
where npm
call npm -v
echo.
echo Python:
where python
python --version
echo.
pause
endlocal
