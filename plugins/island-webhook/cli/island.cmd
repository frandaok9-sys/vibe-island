@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0island.ps1" %*
exit /b %ERRORLEVEL%
