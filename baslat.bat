@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kur.ps1"
if errorlevel 1 goto hata
if exist "%~dp0araclar\node\node.exe" set "PATH=%~dp0araclar\node;%PATH%"
set TARAYICI_AC=1
node sunucu.js
if not errorlevel 1 exit /b 0
:hata
pause
exit /b 1
