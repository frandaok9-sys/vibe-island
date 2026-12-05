@echo off
rem Vibe Island: Jarvis, el asistente de voz. Sin argumentos queda escuchando, sin ventana.
rem Con --estado, --oir, --pregunta, --decir, --login o --salir muestra el resultado aca.
set "EXE=%~dp0bin\jarvis.exe"
if not exist "%EXE%" call "%~dp0build.cmd" || exit /b 1
if "%~1"=="" (
  start "" "%EXE%"
) else (
  for /f "tokens=2 delims=:." %%c in ('chcp') do set "CP=%%c"
  chcp 65001 >nul
  "%EXE%" %* | findstr "^"
  call chcp %%CP%% >nul
)
