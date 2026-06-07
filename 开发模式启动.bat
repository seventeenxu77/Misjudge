@echo off
title MisJudge - Dev Mode (Hot Reload)
cd /d "%~dp0game"

echo.
echo ============================================
echo   MisJudge - DEV MODE (Vite, hot reload)
echo ============================================
echo   - Edits to src/ apply instantly (no build)
echo   - Browser opens automatically
echo   - Press Ctrl+C in this window to stop
echo ============================================
echo.

:: Need pnpm (comes with Node.js corepack, or: npm i -g pnpm)
pnpm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] pnpm not found.
    echo Install Node.js from https://nodejs.org/ then run: npm i -g pnpm
    echo.
    pause
    exit /b
)

:: First run only - install dependencies
if not exist node_modules (
    echo [SETUP] First run - installing dependencies, please wait...
    call pnpm install
)

echo [START] Launching Vite dev server...
echo.
call pnpm exec vite --open
