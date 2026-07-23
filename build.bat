@echo off
echo Building Flyff Universe Helper...
echo.

echo Building Chrome extension...
call npm run build-chrome
if %errorlevel% neq 0 (
    echo Chrome build failed!
    pause
    exit /b %errorlevel%
)

echo.
echo Building Firefox extension...
call npm run build-firefox
if %errorlevel% neq 0 (
    echo Firefox build failed!
    pause
    exit /b %errorlevel%
)

echo.
echo ===================================
echo Build completed successfully!
echo ===================================
pause
