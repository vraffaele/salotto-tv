@echo off
rem Doppio clic: crea solo il pacchetto firmato in dist\.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0salotto.ps1" build %*
echo.
pause
