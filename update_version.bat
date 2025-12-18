@echo off
echo ========================================
echo  游戏版本更新工具
echo ========================================
echo.

set /p NEW_VERSION="请输入新版本号 (例如: 0.8.0): "

echo.
echo 正在更新版本号到 v%NEW_VERSION%...
echo.

REM 这里需要手动修改文件
echo [提示] 请手动修改以下文件中的版本号:
echo.
echo 1. public/game.js
echo    找到: const v = '?v=0.7.0'
echo    改为: const v = '?v=%NEW_VERSION%'
echo.
echo 2. public/index.html
echo    找到: ^<script src="game.js?v=0.7.0"^>
echo    改为: ^<script src="game.js?v=%NEW_VERSION%"^>
echo.
echo 3. VERSION_CONTROL.md
echo    添加新版本记录
echo.
echo ========================================
echo  完成后按任意键重启服务器...
echo ========================================
pause >nul

echo.
echo 正在重启服务器...
echo.

REM 这里可以添加自动重启服务器的命令
echo 请手动重启服务器: node server/server.js
echo.

pause
