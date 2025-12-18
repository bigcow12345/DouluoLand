# 工具说明

## 📁 工具列表

### 1. generatePlaceholders.html
**占位符素材生成器**

#### 用途
快速生成简单的占位符图片，让你可以立即测试游戏，无需等待下载真实素材。

#### 使用方法
1. 在浏览器中打开 `tools/generatePlaceholders.html`
2. 页面会自动生成所有占位符图片
3. 点击每个图片下方的"下载"按钮保存
4. 将下载的图片放入 `public/assets/` 对应文件夹

#### 生成的素材
- 玩家角色（绿色方块）
- 5种魂兽（不同颜色）
- UI按钮（攻击、拾取）
- 摇杆元素
- 物品图标（魂环、魂骨、肉、药水）

---

### 2. downloadAssets.js
**素材下载辅助脚本**

#### 用途
创建素材目录结构，并提供下载指南。

#### 使用方法
```bash
node tools/downloadAssets.js
```

#### 功能
- 自动创建 `public/assets/` 目录结构
- 显示素材获取指南
- 提供推荐网站链接

---

## 🚀 快速开始流程

### 方案 A：使用占位符（最快）

1. **生成占位符**
   ```bash
   # 在浏览器中打开
   tools/generatePlaceholders.html
   ```

2. **下载图片**
   - 点击每个"下载"按钮
   - 保存到对应文件夹

3. **开始测试**
   - 运行游戏服务器
   - 测试游戏功能

### 方案 B：下载真实素材

1. **创建目录**
   ```bash
   node tools/downloadAssets.js
   ```

2. **访问推荐网站**
   - Kenney: https://kenney.nl/assets
   - OpenGameArt: https://opengameart.org
   - itch.io: https://itch.io/game-assets/free

3. **下载并整理**
   - 下载素材包
   - 解压到临时文件夹
   - 复制需要的文件到 `public/assets/`

4. **修改代码**
   - 告诉我你下载了哪些素材
   - 我会帮你修改代码加载它们

---

## 📂 目标目录结构

```
public/assets/
├── maps/
│   ├── town_tiles.png
│   ├── forest_tiles.png
│   ├── desert_tiles.png
│   ├── water_tiles.png
│   └── ground_tiles.png
│
├── characters/
│   └── player.png
│
├── beasts/
│   ├── fire_lizard.png
│   ├── fire_slime.png
│   ├── water_snake.png
│   ├── forest_wolf.png
│   └── rock_turtle.png
│
├── ui/
│   ├── btn_attack.png
│   ├── btn_pickup.png
│   ├── joystick_base.png
│   └── joystick_stick.png
│
├── effects/
│   └── (特效图片)
│
└── items/
    ├── soul_ring.png
    ├── soul_bone.png
    ├── meat.png
    └── health_potion.png
```

---

## 💡 提示

1. **占位符足够测试**
   - 先用占位符测试游戏逻辑
   - 确保功能正常后再替换真实素材

2. **素材尺寸**
   - 角色/怪物：32x32 或 48x48 像素
   - UI元素：根据需要调整
   - 保持一致的像素风格

3. **文件命名**
   - 使用小写字母
   - 用下划线分隔单词
   - 描述性名称

4. **批量下载**
   - 使用浏览器扩展（如 DownThemAll）
   - 或手动逐个下载

---

## ❓ 常见问题

### Q: 必须下载所有素材吗？
A: 不需要。可以先用占位符测试，逐步替换。

### Q: 素材尺寸不对怎么办？
A: 使用图像编辑器（GIMP、Photoshop）调整大小。

### Q: 找不到合适的素材？
A: 使用占位符，或在 OpenGameArt 搜索关键词。

### Q: 如何加载素材到游戏？
A: 下载完成后告诉我，我会帮你修改代码。

---

## 📞 需要帮助？

如果遇到问题，随时告诉我！
