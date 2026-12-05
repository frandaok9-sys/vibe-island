@echo off
rem Vibe Island: compila Jarvis con el C# que ya trae Windows (.NET Framework 4). No descarga nada.
setlocal
set "F=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319"
set "W=%WINDIR%\System32\WinMetadata"
set "S=%WINDIR%\Microsoft.NET\assembly\GAC_MSIL\System.Speech\v4.0_4.0.0.0__31bf3856ad364e35\System.Speech.dll"
if not exist "%~dp0bin" mkdir "%~dp0bin"
"%F%\csc.exe" -nologo -optimize -target:winexe -codepage:65001 -out:"%~dp0bin\jarvis.exe" ^
  -r:"%F%\System.Runtime.WindowsRuntime.dll" -r:"%F%\System.Runtime.dll" ^
  -r:"%F%\System.Runtime.InteropServices.WindowsRuntime.dll" -r:"%F%\System.Threading.Tasks.dll" ^
  -r:"%F%\System.ObjectModel.dll" -r:"%S%" -r:System.Drawing.dll -r:System.Windows.Forms.dll ^
  -r:System.Web.Extensions.dll -r:"%W%\Windows.Foundation.winmd" -r:"%W%\Windows.Globalization.winmd" ^
  -r:"%W%\Windows.Media.winmd" -r:"%W%\Windows.Graphics.winmd" -r:"%W%\Windows.Storage.winmd" ^
  "%~dp0*.cs"
