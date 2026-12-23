@echo off
title Siapkan untuk PC lain
cd /d "%~dp0aplikasi"
set "NODE=node"
where node >nul 2>nul || set "NODE=C:\Program Files\nodejs\node.exe"
"%NODE%" siapkan.js
pause
