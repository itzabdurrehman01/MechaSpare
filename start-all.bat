@echo off
rem Starts MechaSpare: database (Docker), backend and frontend.
rem Run from anywhere; paths are relative to this file.
set ROOT=%~dp0
echo Starting MechaSpare...
echo.

echo Starting the database (Docker Desktop must be running)...
docker compose -f "%ROOT%docker-compose.yml" up -d
if errorlevel 1 (
  echo Could not start the database. Open Docker Desktop and try again.
  pause
  exit /b 1
)

echo Starting backend...
start "MechaSpare Backend" cmd /k "cd /d %ROOT%mechaspare-backend && npm start"

echo Starting frontend...
start "MechaSpare Frontend" cmd /k "cd /d %ROOT%mechaspare-frontend && npm start"

echo.
echo Backend:  http://localhost:5000/api/health
echo Frontend: http://localhost:3000
echo Database: mongodb://localhost:27018/mechaspare
echo.
pause
