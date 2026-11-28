@echo off
setlocal EnableExtensions
set "SCRIPT_DIR=%~dp0"
pushd "%SCRIPT_DIR%" >nul 2>&1 || goto :error

rem Prefer PowerShell 7 when installed, then fall back to Windows PowerShell.
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "%ProgramFiles%\PowerShell\7\pwsh.exe" set "PS_EXE=%ProgramFiles%\PowerShell\7\pwsh.exe"
if exist "%LOCALAPPDATA%\Programs\PowerShell\7\pwsh.exe" set "PS_EXE=%LOCALAPPDATA%\Programs\PowerShell\7\pwsh.exe"

if not exist "%PS_EXE%" goto :error
"%PS_EXE%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%scripts\start-traceforge.ps1"
if errorlevel 1 goto :error

set "URL_FILE=%SCRIPT_DIR%.traceforge\traceforge-url.txt"
if not exist "%URL_FILE%" goto :error
set "APP_URL="
set /p "APP_URL="<"%URL_FILE%"
if not defined APP_URL goto :error

rem The empty title argument is required by START when the target is a quoted URL.
start "" "%APP_URL%" >nul 2>&1
if errorlevel 1 explorer.exe "%APP_URL%"
popd >nul 2>&1
exit /b 0

:error
echo.
echo TraceForge could not start. Review the error above.
echo Project: %SCRIPT_DIR%
pause
popd >nul 2>&1
exit /b 1
