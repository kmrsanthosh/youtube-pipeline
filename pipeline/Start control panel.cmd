@echo off
rem Starts the pipeline control panel and opens it in your browser.
rem Keep this window open while you use the panel; close it to stop.
cd /d "%~dp0"
title Halfpenny control panel
call npm run ui
pause
