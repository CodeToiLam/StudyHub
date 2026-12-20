@echo off
chcp 65001 >nul
cd /d "%~dp0"
title StudyHub

where node >nul 2>nul
if errorlevel 1 (
    echo [StudyHub] Khong tim thay Node.js. Vui long cai Node.js LTS truoc.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [StudyHub] Dang cai dat thu vien lan dau...
    call npm.cmd install --legacy-peer-deps
    if errorlevel 1 (
        echo [StudyHub] Cai dat thu vien that bai.
        pause
        exit /b 1
    )
)

if not exist "dist\index.html" (
    echo [StudyHub] Dang build giao dien...
    call npm.cmd run build
    if errorlevel 1 (
        echo [StudyHub] Build that bai.
        pause
        exit /b 1
    )
)

set "NODE_ENV=production"
if "%PORT%"=="" set "PORT=3000"

echo [StudyHub] Dang khoi dong tai http://localhost:%PORT% ...
echo Giu cua so nay mo khi su dung. Nhan Ctrl+C de tat server.

start "" /b powershell -NoProfile -Command "for ($i=0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:%PORT%/api/health' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Process 'http://localhost:%PORT%'; break } } catch {} Start-Sleep -Milliseconds 300 }"

node server.ts
if errorlevel 1 (
    echo.
    echo [StudyHub] Server da dung voi ma loi %errorlevel%.
    pause
)
