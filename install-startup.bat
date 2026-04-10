@echo off
setlocal enabledelayedexpansion

echo === Sentinel Proxy Installer ===
echo.

:: Get full path of this script's directory
set "SCRIPT_DIR=%~dp0"
set "PROXY_JS=%SCRIPT_DIR%sentinel-proxy.js"
set "VBS=%SCRIPT_DIR%run-hidden.vbs"

:: Check node is available
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found in PATH. Install it from https://nodejs.org
    pause
    exit /b 1
)

:: Get full path to node.exe (for startup script)
for /f "delims=" %%i in ('where node') do set "NODE_PATH=%%i"

:: Check proxy script exists
if not exist "%PROXY_JS%" (
    echo [ERROR] sentinel-proxy.js not found in %SCRIPT_DIR%
    pause
    exit /b 1
)

:: Check vbs launcher exists
if not exist "%VBS%" (
    echo [ERROR] run-hidden.vbs not found in %SCRIPT_DIR%
    pause
    exit /b 1
)

:: Remove old startup entry if it exists (avoid duplicates)
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=%STARTUP%\SentinelProxy.vbs"
if exist "%SHORTCUT%" del "%SHORTCUT%" >nul 2>&1

:: Write a new launcher VBS that runs node.exe directly (no PATH reliance)
(
echo Set WshShell = CreateObject^("WScript.Shell"^)
echo WshShell.Run """%NODE_PATH%"" ""%PROXY_JS%""", 0, False
) > "%SHORTCUT%"

echo [OK] Startup entry created:
echo      %SHORTCUT%
echo.

:: Start proxy right now (using run-hidden.vbs for a clean background start)
echo Starting proxy now...
wscript.exe "%VBS%" "%PROXY_JS%"
timeout /t 2 >nul

:: Quick health check (no auth required – only checks if proxy is listening)
echo Checking proxy is alive...
curl.exe -s -o nul http://localhost:42969/api/status
if errorlevel 1 (
    echo [WARN] Proxy not responding yet – give it a few seconds
) else (
    echo [OK] Proxy is running and responding!
)

echo.
echo === Done ===
echo.
echo The proxy will now start automatically with Windows.
echo Set your Vencord plugin URL to:  http://localhost:42969
echo.
pause