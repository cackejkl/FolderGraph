@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "LOG=%CD%\desktop_poc_debug.log"
echo ================================================== > "%LOG%"
echo FolderGraph Desktop POC Debug Log >> "%LOG%"
echo Time: %DATE% %TIME% >> "%LOG%"
echo Folder: %CD% >> "%LOG%"
echo ================================================== >> "%LOG%"

echo.
echo FolderGraph v0.0.1
echo.
echo Folder:
echo %CD%
echo.
echo Log file:
echo %LOG%
echo.

if not exist "package.json" (
  echo ERROR: package.json not found.
  echo Please extract the zip file completely, then run this file in the extracted folder.
  echo package.json missing >> "%LOG%"
  goto END
)

if not exist "app.py" (
  echo ERROR: app.py not found.
  echo Please extract the zip file completely, then run this file in the extracted folder.
  echo app.py missing >> "%LOG%"
  goto END
)

if not exist "requirements.txt" (
  echo ERROR: requirements.txt not found.
  echo requirements.txt missing >> "%LOG%"
  goto END
)

echo Checking Python virtual environment...
if not exist ".venv\Scripts\python.exe" (
  echo Creating Python virtual environment...
  echo python venv start >> "%LOG%"
  python -m venv .venv >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo ERROR: failed to create Python venv.
    echo Please check Python installation.
    goto END
  )
)

echo Installing Python dependencies...
echo pip install start >> "%LOG%"
call .venv\Scripts\python.exe -m pip install -r requirements.txt >> "%LOG%" 2>&1
if errorlevel 1 (
  echo ERROR: failed to install Python dependencies.
  echo Please send desktop_poc_debug.log.
  goto END
)

echo Checking Node.js...
where node >> "%LOG%" 2>&1
if errorlevel 1 (
  echo ERROR: Node.js was not found.
  echo Please install Node.js LTS, then open a new CMD window and try again.
  echo node missing >> "%LOG%"
  goto END
)

echo Checking npm...
where npm >> "%LOG%" 2>&1
if errorlevel 1 (
  echo ERROR: npm was not found.
  echo Please reinstall Node.js LTS with npm enabled.
  echo npm missing >> "%LOG%"
  goto END
)

echo Node version:
node -v
node -v >> "%LOG%" 2>&1

echo npm version:
call npm -v
call npm -v >> "%LOG%" 2>&1
echo.

echo Applying mirror environment variables...
set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
set "npm_config_registry=https://registry.npmmirror.com"
call npm config set registry https://registry.npmmirror.com >> "%LOG%" 2>&1
call npm config set audit false >> "%LOG%" 2>&1
call npm config set fund false >> "%LOG%" 2>&1

if exist "node_modules\electron" (
  if not exist "node_modules\electron\dist\electron.exe" (
    echo Incomplete Electron install detected. Cleaning node_modules\electron...
    echo incomplete electron folder detected, removing >> "%LOG%"
    rmdir /s /q "node_modules\electron" >> "%LOG%" 2>&1
  )
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing Electron dependencies from mirror...
  echo Please do not close this window during installation.
  echo This needs internet access and may take several minutes.
  echo.
  echo npm install start >> "%LOG%"
  call npm install --no-audit --no-fund --foreground-scripts >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo.
    echo ERROR: npm install failed.
    echo Please send desktop_poc_debug.log.
    goto END
  )
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo.
  echo ERROR: electron.exe still not found after npm install.
  echo Please send desktop_poc_debug.log.
  goto END
)

echo Checking package script...
node -e "const p=require('./package.json'); if(!p.scripts||p.scripts.electron!=='electron desktop/electron/main.cjs'){ console.error('Invalid npm script:', p.scripts&&p.scripts.electron); process.exit(1) }"
if errorlevel 1 (
  echo ERROR: package.json script is invalid.
  echo Please send package.json and desktop_poc_debug.log.
  goto END
)

echo.
echo Starting Electron...
echo npm run electron start >> "%LOG%"
call npm run electron >> "%LOG%" 2>&1
set "ERR=%ERRORLEVEL%"
echo npm run electron exit code: %ERR% >> "%LOG%"

if not "%ERR%"=="0" (
  echo.
  echo ERROR: Electron failed. Exit code: %ERR%
  echo Please send desktop_poc_debug.log.
) else (
  echo.
  echo Electron exited normally.
)

:END
echo.
echo ==================================================
echo Finished. This window will stay open.
echo Send desktop_poc_debug.log or a screenshot if there is an error.
echo ==================================================
pause
endlocal
