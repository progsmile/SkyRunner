@echo off
rem Connects the game to a TikTok live stream: tiktok.bat NAME, or tiktok.bat --test for made-up viewers
title Sky Bridge TikTok
cd /d "%~dp0tiktok"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed: install it from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
set "NAME=%~1"
if not defined NAME set /p "NAME=TikTok name without @: "
if "%NAME%"=="--test" goto run
if exist node_modules\tiktok-live-connector goto run
echo Installing the TikTok library, only needed once ...
call npm ci --ignore-scripts --no-audit --no-fund
if errorlevel 1 (
  pause
  exit /b 1
)
:run
set "PORT=8090"
set "OPEN=1"
node bridge.js "%NAME%"
pause
