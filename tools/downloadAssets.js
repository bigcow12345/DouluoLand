// 素材自动下载脚本（Node.js）
// 使用方法: node tools/downloadAssets.js

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// 确保目录存在
function ensureDir(dir) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        console.log(`✅ 创建目录: ${dir}`);
    }
}

// 下载文件
function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        const protocol = url.startsWith('https') ? https : http;
        const file = fs.createWriteStream(dest);
        
        console.log(`📥 下载: ${url}`);
        
        protocol.get(url, (response) => {
            if (response.statusCode === 302 || response.statusCode === 301) {
                // 处理重定向
                file.close();
                fs.unlinkSync(dest);
                return downloadFile(response.headers.location, dest)
                    .then(resolve)
                    .catch(reject);
            }
            
            response.pipe(file);
            
            file.on('finish', () => {
                file.close();
                console.log(`✅ 完成: ${path.basename(dest)}`);
                resolve();
            });
        }).on('error', (err) => {
            fs.unlink(dest, () => {});
            console.error(`❌ 错误: ${err.message}`);
            reject(err);
        });
    });
}

// 免费素材直链（示例）
const ASSETS = {
    // 注意：这些是示例链接，实际使用时需要替换为真实的直链
    // 大多数网站需要手动下载
    
    placeholder: {
        // 占位符图片生成器
        info: '请使用 tools/generatePlaceholders.html 生成占位符'
    },
    
    kenney: {
        info: '请访问 https://kenney.nl/assets 手动下载以下素材包:',
        packs: [
            'Tiny Town',
            'Tiny Dungeon',
            'RPG Urban Pack',
            'UI Pack - RPG Expansion',
            'Particle Pack'
        ]
    },
    
    opengameart: {
        info: '请访问 https://opengameart.org 搜索并下载素材'
    }
};

// 创建目录结构
function setupDirectories() {
    const dirs = [
        'public/assets',
        'public/assets/maps',
        'public/assets/characters',
        'public/assets/beasts',
        'public/assets/ui',
        'public/assets/effects',
        'public/assets/items'
    ];
    
    dirs.forEach(dir => ensureDir(dir));
}

// 主函数
async function main() {
    console.log('🎨 素材下载工具\n');
    
    // 创建目录
    setupDirectories();
    
    console.log('\n📋 素材获取指南:\n');
    console.log('由于大多数素材网站需要手动下载，请按以下步骤操作:\n');
    
    console.log('1️⃣ 快速测试（推荐）:');
    console.log('   - 在浏览器中打开: tools/generatePlaceholders.html');
    console.log('   - 下载生成的占位符图片');
    console.log('   - 保存到 public/assets/ 对应文件夹\n');
    
    console.log('2️⃣ 使用 Kenney 素材包:');
    console.log('   - 访问: https://kenney.nl/assets');
    console.log('   - 下载推荐的素材包（见 DOWNLOAD_ASSETS.md）');
    console.log('   - 解压并复制到 public/assets/\n');
    
    console.log('3️⃣ 使用 OpenGameArt:');
    console.log('   - 访问: https://opengameart.org');
    console.log('   - 搜索需要的素材');
    console.log('   - 下载并整理到 public/assets/\n');
    
    console.log('📚 详细指南请查看: DOWNLOAD_ASSETS.md\n');
    
    console.log('✅ 目录结构已创建完成！');
    console.log('📁 素材目录: public/assets/\n');
}

// 运行
main().catch(console.error);
