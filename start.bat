@echo off
rem Starts the game and opens it in the browser (another port: start.bat 9000)
title Sky Bridge
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
if errorlevel 1 pause
