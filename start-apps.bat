@echo off
echo Starting MechaSpare Applications...
echo.

echo Starting Backend Server...
start "MechaSpare Backend" cmd /k "cd /d D:\My Work\MechaSpare\mechaspare-backend && npm start"

echo.
echo Starting Frontend Application...
start "MechaSpare Frontend" cmd /k "cd /d D:\My Work\MechaSpare\mechaspare-frontend && npm start"

echo.
echo Both applications are starting...
echo Backend: http://localhost:5000/api/health
echo Frontend: http://localhost:3000
echo.
pause

