@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo This will remove node_modules and package-lock.json, then run the desktop POC installer.
echo Folder: %CD%
echo.
choice /C YN /M "Continue"
if errorlevel 2 goto END

if exist node_modules (
  echo Removing node_modules...
  rmdir /s /q node_modules
)
if exist package-lock.json (
  echo Removing package-lock.json...
  del /f /q package-lock.json
)

call 03_RUN_ELECTRON_DESKTOP_POC.cmd

:END
pause
endlocal
