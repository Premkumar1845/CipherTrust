@echo off
setlocal
cd /d "%~dp0"
if not exist "backend\venv\Scripts\python.exe" goto missing
if not exist "frontend\node_modules\next\dist\bin\next" goto missing
where node.exe >nul 2>&1 || goto missing
if /i "%~1"=="--check" (
  echo CipherTrust dependencies found.
  exit /b 0
)
set NEXT_TELEMETRY_DISABLED=1
set NEXT_PUBLIC_API_URL=http://localhost:8000
echo Starting CipherTrust. Keep the two server windows open while using the app.
start "CipherTrust API - 8000" /D "%~dp0backend" cmd.exe /k "venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
start "CipherTrust Web - 3000" /D "%~dp0frontend" cmd.exe /k "node node_modules\next\dist\bin\next dev -H 127.0.0.1 -p 3000"
powershell.exe -NoProfile -Command "$end=(Get-Date).AddSeconds(100); do { try { $api=Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health' -TimeoutSec 3; $web=Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:3000/' -TimeoutSec 20; if ($api.service -eq 'CipherTrust API' -and $api.status -eq 'ok' -and $web.Content -match 'CipherTrust') { exit 0 } } catch { }; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $end); exit 1"
if errorlevel 1 (
  echo Could not verify both services. Check the API and Web windows for errors.
  pause
  exit /b 1
)
echo CipherTrust is ready at http://localhost:3000/
start "" "http://localhost:3000/"
exit /b 0
:missing
echo Missing Node.js, frontend dependencies, or the backend virtual environment.
pause
exit /b 1
