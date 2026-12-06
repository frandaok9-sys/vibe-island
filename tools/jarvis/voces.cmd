@echo off
rem Vibe Island: instala las voces Piper de Jarvis en tools\jarvis\voces (no se suben al repo).
rem Motor: piper-tts (OHF-Voice/piper1-gpl, GPL-3.0) en un entorno de Python propio.
rem Voces: huggingface.co/rhasspy/piper-voices (cada una con su MODEL_CARD y licencia).
rem Se puede correr de nuevo: solo baja lo que falta.
setlocal
set "V=%~dp0voces"
set "HF=https://huggingface.co/rhasspy/piper-voices/resolve/main/es"
if not exist "%V%\modelos" mkdir "%V%\modelos"
if not exist "%V%\piper\Scripts\python.exe" (
  python -m venv "%V%\piper" || exit /b 1
)
"%V%\piper\Scripts\python.exe" -m pip install --disable-pip-version-check -q piper-tts==1.9.0 || exit /b 1
call :voz es_AR daniela high || exit /b 1
call :voz es_MX ald medium || exit /b 1
call :voz es_ES davefx medium || exit /b 1
echo Listo. La voz se elige en jarvis.json, por ejemplo "voz": "piper:es_ES-davefx-medium".
exit /b 0

:voz
set "N=%1-%2-%3"
for %%x in (onnx.json onnx) do (
  if not exist "%V%\modelos\%N%.%%x" (
    curl -fsSL --retry 3 -o "%V%\modelos\%N%.%%x.part" "%HF%/%1/%2/%3/%N%.%%x" || exit /b 1
    move /y "%V%\modelos\%N%.%%x.part" "%V%\modelos\%N%.%%x" >nul || exit /b 1
  )
)
exit /b 0
