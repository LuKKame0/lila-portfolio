@echo off
chcp 65001 >nul
title Lila - tu sitio en esta computadora
cd /d "%~dp0"
echo.
echo   Lila  -  abriendo tu sitio...
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo   Falta instalar Node.js, el programa gratuito que hace funcionar el sitio.
  echo   Se abre la pagina de descarga: instalalo con "Siguiente" y volve a hacer doble clic aca.
  echo.
  start "" "https://nodejs.org/es/download"
  pause
  exit /b
)
rem Llave del Atelier en esta computadora (despues la cambias desde Atelier - Perfil).
if not defined ATELIER_PASSWORD set ATELIER_PASSWORD=PIZARNIK
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:4999/"
echo   Tu sitio esta abierto en el navegador: http://127.0.0.1:4999/
echo   No cierres esta ventana mientras lo uses. Para apagarlo, cerrala.
echo.
node server.mjs
pause
