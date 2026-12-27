@echo off
setlocal
cd /d "%~dp0"

if /i "%~1"=="start" goto start
if /i "%~1"=="stop" goto stop
if /i "%~1"=="restart" goto restart

:menu
echo.
echo Family Games Night
echo ==================
echo 1. Start the app
echo 2. Stop app servers on port 3000
echo 3. Restart the app
echo 4. Exit
echo.
choice /c 1234 /n /m "Choose an option: "
if errorlevel 4 goto done
if errorlevel 3 goto restart
if errorlevel 2 goto stop
if errorlevel 1 goto start

:start
powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue) { exit 2 }"
if errorlevel 2 goto done
echo Starting Family Games Night at http://localhost:3000/
echo If port 3000 is already in use, choose Stop or Restart first.
echo Press Ctrl+C to stop this server.
npm start
goto done

:stop
powershell -NoProfile -ExecutionPolicy Bypass -Command "$listeners = Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue; if (-not $listeners) { Write-Host 'No app server is listening on port 3000.'; exit 0 }; $stopped = 0; $blocked = $false; $processIds = $listeners | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($processId in $processIds) { $process = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $processId); if ($process.Name -ieq 'node.exe' -and $process.CommandLine -match 'src[\\/]+server\.js') { Stop-Process -Id $processId -Force; $stopped++ } else { Write-Host ('Leaving unrelated listener untouched (PID ' + $processId + ').'); $blocked = $true } }; if ($stopped -gt 0) { Write-Host ('Stopped ' + $stopped + ' Family Games Night server process(es).') }; if ($blocked) { exit 1 }"
goto done

:restart
call "%~f0" stop
if errorlevel 1 goto done
call "%~f0" start
goto done

:done
endlocal
