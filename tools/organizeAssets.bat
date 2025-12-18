@echo off
chcp 65001 >nul
echo ========================================
echo    素材整理工具
echo ========================================
echo.

REM 检查是否存在临时素材文件夹
if not exist "temp_assets" (
    echo ❌ 错误: 找不到 temp_assets 文件夹
    echo.
    echo 请先：
    echo 1. 下载 Kenney 素材包
    echo 2. 解压到项目根目录的 temp_assets 文件夹
    echo.
    pause
    exit /b
)

echo ✅ 找到 temp_assets 文件夹
echo.

REM 创建目标目录
echo 📁 创建目录结构...
mkdir "public\assets\characters" 2>nul
mkdir "public\assets\beasts" 2>nul
mkdir "public\assets\maps" 2>nul
mkdir "public\assets\ui" 2>nul
mkdir "public\assets\effects" 2>nul
mkdir "public\assets\items" 2>nul
echo ✅ 目录创建完成
echo.

echo 📋 请手动完成以下步骤：
echo.
echo 1. 角色素材：
echo    从 temp_assets\micro-roguelike\Tilemap\Characters\
echo    复制合适的角色图片到 public\assets\characters\player.png
echo.
echo 2. 怪物素材：
echo    从 temp_assets\micro-roguelike\Tilemap\Characters\
echo    复制5个怪物图片到 public\assets\beasts\
echo    - fire_lizard.png (红色)
echo    - fire_slime.png (橙色)
echo    - water_snake.png (蓝色)
echo    - forest_wolf.png (绿色)
echo    - rock_turtle.png (棕色)
echo.
echo 3. UI素材：
echo    从 temp_assets\ui-pack-rpg-expansion\
echo    复制按钮图片到 public\assets\ui\
echo    - btn_attack.png (红色按钮)
echo    - btn_pickup.png (黄色按钮)
echo    - joystick_base.png
echo    - joystick_stick.png
echo.
echo 4. 物品素材：
echo    从素材包中复制图标到 public\assets\items\
echo    - soul_ring.png
echo    - soul_bone.png
echo    - meat.png
echo    - health_potion.png
echo.

echo ========================================
echo 💡 提示：
echo - 如果找不到完全匹配的文件，选择相似的即可
echo - 可以重命名文件以匹配需要的名称
echo - 确保所有文件都是 PNG 格式
echo ========================================
echo.

pause
