@echo off
rem Dots junto a la isla: doble clic para arrancar todo. Con argumentos: dots estado, dots parar, dots conectar...
node "%~dp0cli.mjs" %*
if errorlevel 1 pause
