@echo off
title Automation Campaign
cd /d "%~dp0aplikasi"
set "NODE=node"
where node >nul 2>nul || set "NODE=C:\Program Files\nodejs\node.exe"
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:4870"
"%NODE%" jalankan.js
pause
