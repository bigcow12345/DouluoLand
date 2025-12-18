// 素材检查工具
// 使用方法: node tools/checkAssets.js

const fs = require('fs');
const path = require('path');

// 需要的素材列表
const REQUIRED_ASSETS = {
    'characters': [
        'player.png'
    ],
    'beasts': [
        'fire_lizard.png',
        'fire_slime.png',
        'water_snake.png',
        'forest_wolf.png',
        'rock_turtle.png'
    ],
    'ui': [
        'btn_attack.png',
        'btn_pickup.png',
        'joystick_base.png',
        'joystick_stick.png'
    ],
    'items': [
        'soul_ring.png',
        'soul_bone.png',
        'meat.png',
        'health_potion.png'
    ]
};

const OPTIONAL_ASSETS = {
    'maps': [],
    'effects': []
};

console.log('🔍 检查素材文件...\n');

let missingCount = 0;
let foundCount = 0;

// 检查必需素材
console.log('📋 必需素材：\n');

for (let folder in REQUIRED_ASSETS) {
    const files = REQUIRED_ASSETS[folder];
    console.log(`📁 ${folder}/`);
    
    files.forEach(file => {
        const filePath = path.join('public', 'assets', folder, file);
        const exists = fs.existsSync(filePath);
        
        if (exists) {
            const stats = fs.statSync(filePath);
            const sizeKB = (stats.size / 1024).toFixed(2);
            console.log(`  ✅ ${file} (${sizeKB} KB)`);
            foundCount++;
        } else {
            console.log(`  ❌ ${file} - 缺失`);
            missingCount++;
        }
    });
    
    console.log('');
}

// 检查可选素材
console.log('📋 可选素材：\n');

for (let folder in OPTIONAL_ASSETS) {
    const folderPath = path.join('public', 'assets', folder);
    
    if (fs.existsSync(folderPath)) {
        const files = fs.readdirSync(folderPath).filter(f => f.endsWith('.png'));
        console.log(`📁 ${folder}/ - ${files.length} 个文件`);
        
        if (files.length > 0) {
            files.forEach(file => {
                const stats = fs.statSync(path.join(folderPath, file));
                const sizeKB = (stats.size / 1024).toFixed(2);
                console.log(`  ℹ️  ${file} (${sizeKB} KB)`);
            });
        }
    } else {
        console.log(`📁 ${folder}/ - 文件夹不存在`);
    }
    
    console.log('');
}

// 总结
console.log('========================================');
console.log(`✅ 找到: ${foundCount} 个文件`);
console.log(`❌ 缺失: ${missingCount} 个文件`);
console.log('========================================\n');

if (missingCount === 0) {
    console.log('🎉 太棒了！所有必需素材都已就位！');
    console.log('现在可以启动游戏测试了。\n');
} else {
    console.log('⚠️  还有素材缺失，请按照以下步骤操作：\n');
    console.log('1. 查看 REAL_ASSETS_GUIDE.md 下载素材');
    console.log('2. 将素材复制到对应文件夹');
    console.log('3. 再次运行此脚本检查\n');
}

// 检查素材尺寸
console.log('📏 素材尺寸检查：\n');

const PNG = require('pngjs').PNG;

function checkImageSize(filePath, expectedSize) {
    if (!fs.existsSync(filePath)) return;
    
    try {
        const data = fs.readFileSync(filePath);
        const png = PNG.sync.read(data);
        
        const fileName = path.basename(filePath);
        const size = `${png.width}x${png.height}`;
        
        if (png.width === expectedSize && png.height === expectedSize) {
            console.log(`  ✅ ${fileName}: ${size}`);
        } else {
            console.log(`  ⚠️  ${fileName}: ${size} (建议: ${expectedSize}x${expectedSize})`);
        }
    } catch (err) {
        console.log(`  ❌ ${path.basename(filePath)}: 无法读取`);
    }
}

// 注意：需要安装 pngjs 才能检查尺寸
// npm install pngjs

console.log('💡 提示: 安装 pngjs 可以检查图片尺寸');
console.log('   运行: npm install pngjs\n');
