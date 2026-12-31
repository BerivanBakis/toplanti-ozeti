@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kur.ps1"
if errorlevel 1 goto hata
for /d %%d in ("%~dp0araclar\node\node-v*") do set "PATH=%%d;%PATH%"
set TARAYICI_AC=1
node sunucu.js
if not errorlevel 1 exit /b 0
:hata
pause
exit /b 1
