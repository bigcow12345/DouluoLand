@echo off
title MyOpenWorldGame - Server Launcher

:: 启动后端游戏服务器
start "GameBackend" cmd /c "cd /d "%~dp0" && echo Game Server (API) on port 3000... && node server/server.js"

:: 等待后端服务器初始化
timeout /t 2 /nobreak >nul

:: 启动前端HTTP服务器
start "GameFrontend" cmd /c "cd /d "E:\MyOpenWorldGame\public" && echo Static Server on http://localhost:8080... && npx http-server"

exit