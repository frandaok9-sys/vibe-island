@echo off
rem Vibe Island: un solo comando para la isla, Jarvis, Dots y ventas. Doble clic prende todo.
rem Con argumentos: vibe estado, vibe parar, vibe reiniciar jarvis, vibe instalar, vibe quitar.
node "%~dp0vibe.mjs" %*
if "%~1"=="" pause
