@echo off
rem Doppio clic: crea il pacchetto e installa Salotto sul TV.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0salotto.ps1" install %*
echo.
pause
