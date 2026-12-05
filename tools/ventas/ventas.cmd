@echo off
rem Vibe Island: vigila tus ventas de Mercado Libre y Tienda Nube y te avisa en la isla.
rem Sin argumentos arranca sin ventana; con --prueba, --una-vez o --estado muestra el resultado aca.
if "%~1"=="" (
  start "" pythonw "%~dp0ventas.py"
) else (
  python "%~dp0ventas.py" %*
)
