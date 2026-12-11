@echo off
title AMT Reviewer - Windows Launcher
echo ====================================================
echo   AMT Reviewer (Windows Prepware Edition)
echo ====================================================
if not exist node_modules (
  echo Installing dependencies first...
  call npm install
)
echo Building and launching AMT Reviewer desktop app...
call npm start
