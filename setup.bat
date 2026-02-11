@echo off
echo MechaSpare Setup Script
echo ======================

echo.
echo Installing backend dependencies...
cd mechaspare-backend
call npm install
if %errorlevel% neq 0 (
    echo Error installing backend dependencies
    pause
    exit /b 1
)

echo.
echo Installing frontend dependencies...
cd ..\mechaspare-frontend
call npm install
if %errorlevel% neq 0 (
    echo Error installing frontend dependencies
    pause
    exit /b 1
)

echo.
echo Setup completed successfully!
echo.
echo To start the backend server:
echo   cd mechaspare-backend
echo   npm run dev
echo.
echo To start the frontend:
echo   cd mechaspare-frontend
echo   npm start
echo.
pause

