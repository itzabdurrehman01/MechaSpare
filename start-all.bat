@echo off
echo Starting MechaSpare System...
echo.

echo Starting MongoDB...
start "MongoDB" "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe" --dbpath "D:\My Work\MechaSpare\data\db" --bind_ip 127.0.0.1

echo Waiting for MongoDB to initialize...
timeout /t 5

echo Starting Backend Server...
start "MechaSpare Backend" cmd /k "cd /d D:\My Work\MechaSpare\mechaspare-backend && npm start"

echo.
echo Starting Frontend Application...
start "MechaSpare Frontend" cmd /k "cd /d D:\My Work\MechaSpare\mechaspare-frontend && npm start"

echo.
echo All systems are starting...
echo Backend: http://localhost:5000/api/health
echo Frontend: http://localhost:3000
echo.
pause