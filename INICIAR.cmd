@echo off
cd /d "%~dp0"
echo Abre http://127.0.0.1:5190 en tu navegador cuando aparezca Taller Express.
call npm run dev
pause
