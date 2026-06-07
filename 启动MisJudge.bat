@echo off
title MisJudge
:: Launch the zero-dependency PowerShell static server next to this file.
:: -ExecutionPolicy Bypass lets it run even if PS scripts are normally blocked.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
