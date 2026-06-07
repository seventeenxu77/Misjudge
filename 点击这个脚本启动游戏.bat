@echo off
title MisJudge
cd /d "%~dp0game"

echo.
echo ============================================
echo   MisJudge - Starting local server...
echo ============================================
echo.

:: Try Python 3 first (most Windows 11 users have it)
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Python detected, starting server...
    start http://localhost:5173/
    python -m http.server 5173 -d dist
    goto end
)

:: Try npx (requires Node.js)
npx --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Node.js detected, starting server...
    start http://localhost:5173/
    npx serve dist -p 5173
    goto end
)

:: Nothing found
echo [ERROR] Python or Node.js not found.
echo Please install one of:
echo   - Python 3: https://www.python.org/downloads/
echo   - Node.js : https://nodejs.org/
echo.
pause

:end
