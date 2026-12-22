@echo off
cd /d "%~dp0"
if not exist node_modules (echo Instalando... & call npm install --omit=dev)
:loop
node ponte.js
echo A ponte parou. Reiniciando em 5 segundos...
timeout /t 5 >nul
goto loop
