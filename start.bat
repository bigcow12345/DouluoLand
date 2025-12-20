@echo off
title MyOpenWorldGame - Server Launcher

start "GameBackend" cmd /k "cd /d "%~dp0" && echo Game Server on port 3001... && node server/server.js"


timeout /t 2 /nobreak >nul

start "GameFrontend" cmd /k "cd /d "%~dp0public" && echo Static Server on http://localhost:8080... && npx http-server -p 8080"


pause