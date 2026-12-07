@echo off
rem Vibe Island: instala las voces Piper de Jarvis en tools\jarvis\voces (no se suben al repo).
rem Motor: piper-tts (OHF-Voice/piper1-gpl, GPL-3.0) en un entorno de Python propio.
rem Voces: huggingface.co/rhasspy/piper-voices (cada una con su MODEL_CARD y licencia).
rem Dictado: faster-whisper (SYSTRAN, MIT) en el mismo entorno y el modelo "small" de
rem huggingface.co/Systran/faster-whisper-small (unos 480 MB, MIT) en voces\whisper\small.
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
"%V%\piper\Scripts\python.exe" -m pip install --disable-pip-version-check -q --only-binary=:all: faster-whisper==1.2.1 || exit /b 1
set "W=https://huggingface.co/Systran/faster-whisper-small/resolve/main"
if not exist "%V%\whisper\small" mkdir "%V%\whisper\small"
for %%f in (config.json tokenizer.json vocabulary.txt model.bin) do (
  if not exist "%V%\whisper\small\%%f" (
    curl -fsSL --retry 3 -o "%V%\whisper\small\%%f.part" "%W%/%%f" || exit /b 1
    move /y "%V%\whisper\small\%%f.part" "%V%\whisper\small\%%f" >nul || exit /b 1
  )
)
echo Listo. El dictado ya usa Whisper. La voz se elige en jarvis.json, por ejemplo "voz": "piper:es_ES-davefx-medium".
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
