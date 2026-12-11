@echo off
title AMT Reviewer - Build Windows Installer (.exe)
echo ====================================================
echo   Building AMT Reviewer for Windows (x64 NSIS + Portable)
echo ====================================================
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
call npm run dist:win
echo.
echo Build complete! Check the "release" folder for the Windows .exe files.
pause
