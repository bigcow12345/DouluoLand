// server/server.js

const WebSocket = require('ws');
const path = require('path');

// 全局错误处理 - 防止服务器崩溃
process.on('uncaughtException', (error) => {
    console.error('[FATAL] 未捕获的异常:', error.message);
    console.error(error.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] 未处理的Promise拒绝:', reason);
});

// 加载玩家数据管理
const playerDataManager = require('./playerData.js');

// 加载共享配置
const { generateRandomSoulSpirit } = require('../shared/config/soulSpirits.js');
const { MAP_AREAS, getAreaByPosition, isInSafeZone } = require('../shared/config/maps.js');
const { 
    calculateAbsorbSuccessRate, 
    isAtBottleneck,
    calculatePlayerStats,
    applyAbsorbFailurePenalty,
    generateSoulRingDrop
} = require('../shared/utils/gameLogic.js');
const { SHOP_ITEMS, calculateSoulBonePrice, calculateSoulBoneSellPrice, calculateSoulBoneBuyPrice, shopInventory, POTION_LIMITS } = require('../shared/config/shop.js');
const { BEAST_SKILLS, getAvailableSkills, getRandomSkill } = require('../shared/config/skills.js');
const { SOUL_BEASTS } = require('../shared/config/soulBeasts.js');
const { SOUL_BONES, getRandomBoneForPart, calculateBoneBonus, getBonePassive } = require('../shared/config/soulBones.js');

// 端口配置（Render 会提供 PORT 环境变量）
const PORT = process.env.PORT || 3001;

// 生产环境需要 HTTP 服务器来托管静态文件和 WebSocket
const http = require('http');
const fs = require('fs');

// 创建 HTTP 服务器
const server = http.createServer((req, res) => {
    // 静态文件服务
    let filePath = req.url === '/' ? '/index.html' : req.url;
    
    // 移除查询参数
    filePath = filePath.split('?')[0];
    
    const fullPath = path.join(__dirname, '../public', filePath);
    const ext = path.extname(fullPath);
    
    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.json': 'application/json'
    };
    
    fs.readFile(fullPath, (err, data) => {
        if (err) {
            res.writeHead(404);
            res.end('Not Found');
            return;
        }
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/plain' });
        res.end(data);
    });
});

// WebSocket 服务器绑定到 HTTP 服务器
const wss = new WebSocket.Server({ server });

// 启动服务器
server.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] 游戏服务器运行在端口 ${PORT}`);
    console.log(`[SERVER] 环境: ${process.env.NODE_ENV || 'development'}`);
});

// 加载持久化的商店数据
const savedShopData = playerDataManager.loadShopData();
if (savedShopData.soulBones && savedShopData.soulBones.length > 0) {
    shopInventory.soulBones = savedShopData.soulBones;
    console.log('[INIT] 加载商店魂骨库存:', shopInventory.soulBones.length, '个');
}

// 自动保存（每5分钟）
setInterval(() => {
    console.log('[AUTO_SAVE] 开始自动保存...');
    for (let pid in players) {
        const player = players[pid];
        if (player.nickname) {
            playerDataManager.updatePlayer(player.nickname, {
                position: { x: player.x, y: player.y },
                stats: player.stats,
                inventory: player.inventory
            });
        }
    }
    playerDataManager.saveAllPlayers();
    // 保存商店数据
    playerDataManager.saveShopData(shopInventory);
    // 保存魂兽数据
    playerDataManager.saveMonstersData(monsters);
    console.log('[AUTO_SAVE] 保存完成，在线玩家:', Object.keys(players).length, '魂兽:', Object.keys(monsters).length);
}, 5 * 60 * 1000);

// 服务器关闭时保存
process.on('SIGINT', () => {
    console.log('\n[SHUTDOWN] 服务器正在关闭，保存数据...');
    for (let pid in players) {
        const player = players[pid];
        if (player.nickname) {
            playerDataManager.updatePlayer(player.nickname, {
                position: { x: player.x, y: player.y },
                stats: player.stats,
                inventory: player.inventory
            });
        }
    }
    playerDataManager.saveAllPlayers();
    // 保存商店数据
    playerDataManager.saveShopData(shopInventory);
    // 保存魂兽数据
    playerDataManager.saveMonstersData(monsters);
    console.log('[SHUTDOWN] 数据保存完成');
    process.exit(0);
});

// 在线玩家列表
// players = { id: { ws, x, y, stats: { level, exp, maxExp, hp, maxHp } } }
let players = {};

// 怪物列表
// monsters = { id: { x, y, hp, maxHp, targetId } }
let monsters = {};

// 加载持久化的魂兽数据
const savedMonstersData = playerDataManager.loadMonstersData();
if (Object.keys(savedMonstersData).length > 0) {
    // 恢复魂兽数据，添加运行时需要的字段
    for (const mid in savedMonstersData) {
        const m = savedMonstersData[mid];
        monsters[mid] = {
            ...m,
            targetId: null,
            lastAttackTime: 0,
            skillCooldowns: {},
            wanderTarget: null,
            wanderCooldown: 0
        };
    }
    console.log('[INIT] 加载魂兽数据:', Object.keys(monsters).length, '只');
}

// 掉落物品
let dropItems = {};

// 游戏常量
const MONSTER_SPAWN_INTERVAL = 1000; // 1秒检查一次生成
const MONSTERS_PER_AREA = { min: 20, max: 30 }; // 每个区域20-30只魂兽
const MAX_LEVEL_MONSTERS_PER_AREA = 5; // 每个区域最多5只最高等级魂兽
const MONSTER_MOVE_SPEED = 50;  
const MONSTER_ATTACK_RANGE = 30; 
const MONSTER_CHASE_RANGE = 200; //追击范围

// 脱战恢复配置
const OUT_OF_COMBAT_CONFIG = {
    combatTimeout: 5000,    // 5秒无战斗视为脱战
    regenInterval: 2000,    // 每2秒恢复一次
    hpRegenPercent: 0.01,   // 每次恢复最大HP的2%
    mpRegenPercent: 0.01    // 每次恢复最大MP的3%
};

// 修炼挂机配置
const TRAINING_AFK_CONFIG = {
    expPerTick: 1,          // 每次获得1点经验
    tickInterval: 3000,     // 每3秒获得一次
    maxLevel: 100           // 最高等级限制
};

// 正态分布随机数生成（Box-Muller变换）
function normalRandom(mean, stdDev) {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * stdDev;
}

// 获取区域内的魂兽数量
function getAreaMonsterCount(areaId) {
    let count = 0;
    for (const mid in monsters) {
        if (monsters[mid].areaId === areaId) count++;
    }
    return count;
}

// 获取区域内最高等级魂兽数量
function getAreaMaxLevelMonsterCount(areaId, maxLevel) {
    let count = 0;
    for (const mid in monsters) {
        if (monsters[mid].areaId === areaId && monsters[mid].level === maxLevel) count++;
    }
    return count;
}

wss.on('connection', (ws) => {
    console.log("A player connected!");

    let id = null;
    let playerNickname = null;
    let isLoggedIn = false;

    // 处理登录消息
    function handleLogin(nickname) {
        playerNickname = nickname;
        
        // 检查是否已有相同昵称的玩家在线（踢掉旧连接）
        for (let pid in players) {
            if (players[pid].nickname === nickname) {
                // 踢掉旧连接
                // 通知旧客户端被踢
                try {
                    if (players[pid].ws && players[pid].ws.readyState === WebSocket.OPEN) {
                        players[pid].ws.send(JSON.stringify({
                            type: 'kicked',
                            reason: '账号在其他设备登录'
                        }));
                        players[pid].ws.close();
                    }
                } catch (e) {
                    console.error('[LOGIN] 踢掉旧连接失败:', e.message);
                }
                // 广播旧玩家离开
                broadcast({
                    type: 'player_leave',
                    id: pid
                }, ws);
                // 删除旧玩家
                delete players[pid];
                break;
            }
        }
        
        id = Date.now().toString() + Math.floor(Math.random() * 1000);
        
        // 检查是否有保存的玩家数据
        let savedData = playerDataManager.getPlayer(nickname);
        let soulSpirit, stats, inventory, position;
        
        if (savedData) {
            // 加载已有数据
            // 加载玩家数据
            soulSpirit = savedData.stats.soulSpirit;
            stats = savedData.stats;
            // 确保skills字段存在（兼容旧数据）
            if (!stats.skills) {
                stats.skills = [];
            }
            // 确保soulBones字段存在
            if (!stats.soulBones) {
                stats.soulBones = {
                    head: null,
                    torso: null,
                    leftArm: null,
                    rightArm: null,
                    leftLeg: null,
                    rightLeg: null
                };
            }
            // 确保training字段存在（兼容旧数据）
            if (!stats.training) {
                stats.training = {
                    hpDamageAccum: 0,
                    hpHealAccum: 0,
                    mpUsedAccum: 0,
                    mpRegenAccum: 0,
                    hpBonus: 0,
                    mpBonus: 0,
                    defenseBonus: 0
                };
            }
            // 确保defense字段存在
            if (stats.defense === undefined) {
                stats.defense = 0;
            }
            inventory = savedData.inventory;
            position = savedData.position || { x: 0, y: 0 };
            // 加载技能
        } else {
            // 创建新玩家
            // 创建新玩家
            soulSpirit = generateRandomSoulSpirit();
            stats = {
                level: 10,
                exp: 0,
                maxExp: 1000,
                hp: 1000,
                maxHp: 100,
                mp: 100,
                maxMp: 100,
                defense: 0,
                soulSpirit: soulSpirit,
                soulRings: [],
                soulBones: {
                    head: null,
                    torso: null,
                    leftArm: null,
                    rightArm: null,
                    leftLeg: null,
                    rightLeg: null
                },
                skills: [],
                // 修炼系统 - 通过战斗锻炼提升属性上限
                training: {
                    hpDamageAccum: 0,      // 累计受到的伤害
                    hpHealAccum: 0,        // 累计恢复的HP
                    mpUsedAccum: 0,        // 累计消耗的MP
                    mpRegenAccum: 0,       // 累计恢复的MP
                    hpBonus: 0,            // HP上限加成
                    mpBonus: 0,            // MP上限加成
                    defenseBonus: 0        // 防御加成
                }
            };
            inventory = {
                gold: 100,
                meat: 0,
                soulBones: [],
                potions: { health: 0, mana: 0 },
                potionLimits: {
                    health: POTION_LIMITS.health.base,
                    mana: POTION_LIMITS.mana.base
                }
            };
            position = { x: 0, y: 0 };
            
            // 保存新玩家
            playerDataManager.createPlayer(nickname, {
                stats: stats,
                inventory: inventory,
                position: position
            });
        }
        
        // 初始化玩家
        players[id] = {
            ws: ws,
            nickname: nickname,
            x: position.x,
            y: position.y,
            stats: stats,
            currentArea: 'town',
            inventory: inventory,
            ringsDisplayed: false
        };
        
        isLoggedIn = true;

        /* =========================
           1️⃣ 把【已有玩家】发给新玩家
        ========================= */
        for (let pid in players) {
            if (pid !== id) {
                ws.send(JSON.stringify({
                    type: 'player_join',
                    id: pid,
                    x: players[pid].x,
                    y: players[pid].y,
                    nickname: players[pid].nickname,
                    ringsDisplayed: players[pid].ringsDisplayed,
                    soulRings: players[pid].stats.soulRings
                }));
            }
        }
        
        /* =========================
           5. 把【已有掉落物】发给新玩家
        ========================= */
        // 发送现有掉落物
        for (let itemId in dropItems) {
            ws.send(JSON.stringify({
                type: 'item_drop',
                item: dropItems[itemId]
            }));
        }

        /* =========================
           2️⃣ 告诉新玩家自己的 ID 和状态
        ========================= */
        ws.send(JSON.stringify({
            type: 'welcome',
            id: id,
            nickname: nickname,
            x: players[id].x,
            y: players[id].y,
            stats: players[id].stats,
            inventory: players[id].inventory
        }));

        /* =========================
           3️⃣ 通知其他玩家：新玩家加入
        ========================= */
        broadcast({
            type: 'player_join',
            id: id,
            x: players[id].x,
            y: players[id].y,
            nickname: nickname,
            ringsDisplayed: false,
            soulRings: players[id].stats.soulRings
        }, ws);
    }

    /* =========================
       4️⃣ 接收消息
    ========================= */
    ws.on('message', (msg) => {
        let data;

        try {
            data = JSON.parse(msg);
        } catch (e) {
            return;
        }

        // 登录消息
        if (data.type === 'login') {
            handleLogin(data.nickname);
            return;
        }
        
        // 未登录时忽略其他消息
        if (!isLoggedIn || !id) return;
        
        // 魂环外显切换
        if (data.type === 'rings_toggle') {
            players[id].ringsDisplayed = data.ringsDisplayed;
            
            // 广播给其他玩家
            broadcast({
                type: 'player_rings_toggle',
                playerId: id,
                ringsDisplayed: data.ringsDisplayed,
                soulRings: players[id].stats.soulRings
            }, ws);
            
            // 魂环外显状态更新
            return;
        }

        // 移动
        if (data.type === 'move') {
            // 检查玩家是否存在（可能已死亡）
            if (!players[id]) return;
            
            const oldArea = players[id].currentArea;
            players[id].x = data.x;
            players[id].y = data.y;
            
            // 检查区域变化
            const newArea = getAreaByPosition(data.x, data.y);
            if (newArea && newArea.id !== oldArea) {
                players[id].currentArea = newArea.id;
                ws.send(JSON.stringify({
                    type: 'area_change',
                    areaId: newArea.id,
                    areaName: newArea.name
                }));
            }

            broadcast({
                type: 'player_move',
                id: id,
                x: data.x,
                y: data.y
            }, ws);
        }

        // 攻击
        if (data.type === 'attack') {
            handleAttack(id, data.targetId);
        }

        // 拾取物品
        if (data.type === 'pickup') {
            handlePickup(id, data.itemId);
        }
        
        // 吸收魂环
        if (data.type === 'absorb_ring') {
            handleAbsorbRing(id, data.ringId);
        }
        
        // 商店：出售物品
        if (data.type === 'shop_sell') {
            handleShopSell(id, data.itemType, data.itemIndex);
        }
        
        // 商店：购买物品
        if (data.type === 'shop_buy') {
            handleShopBuy(id, data.itemId);
        }
        
        // 商店：请求魂骨库存
        if (data.type === 'shop_get_bones') {
            ws.send(JSON.stringify({
                type: 'shop_bones_list',
                bones: shopInventory.soulBones
            }));
        }
        
        // 使用药水
        if (data.type === 'use_potion') {
            handleUsePotion(id, data.potionType);
        }
        
        // 食用肉
        if (data.type === 'eat_meat') {
            handleEatMeat(id);
        }
        
        // 修炼挂机开关
        if (data.type === 'toggle_training') {
            const player = players[id];
            if (player) {
                player.isTraining = !player.isTraining;
                player.ws.send(JSON.stringify({
                    type: 'training_status',
                    isTraining: player.isTraining
                }));
            }
        }
        
        // 翻滚闪避
        if (data.type === 'dodge_roll') {
            handleDodgeRoll(id, data.angle);
        }

        // 吸收魂骨
        if (data.type === 'absorb_soul_bone') {
            handleAbsorbSoulBone(id, data.boneIndex);
        }
        
        // 使用技能
        if (data.type === 'use_skill') {
            handleUseSkill(id, data.skillId, data.skillIndex, data.angle);
        }

        // 断线重连
        if (data.type === 'reconnect') {
            if (players[data.id]) {
                // 恢复玩家状态
                ws.send(JSON.stringify({
                    type: 'state_restore',
                    x: players[data.id].x,
                    y: players[data.id].y,
                    stats: players[data.id].stats
                }));
            }
        }
    });

    /* =========================
       5️⃣ 玩家断线
    ========================= */
    ws.on('close', () => {
        console.log("Player left:", id, playerNickname);

        // 保存玩家数据
        if (playerNickname && players[id]) {
            playerDataManager.updatePlayer(playerNickname, {
                position: { x: players[id].x, y: players[id].y },
                stats: players[id].stats,
                inventory: players[id].inventory
            });
            playerDataManager.saveAllPlayers();
            // 保存玩家数据
        }

        // 保留玩家数据 30 秒，用于断线重连
        setTimeout(() => {
            if (players[id] && players[id].ws.readyState !== WebSocket.OPEN) {
                delete players[id];
                broadcast({
                    type: 'player_leave',
                    id: id
                });
            }
        }, 30000);
    });
});

/* =========================
   广播函数（排除自己）
========================= */
function broadcast(data, except) {
    wss.clients.forEach(client => {
        if (client !== except && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

/* =========================
   Boss区域与Boss魂兽映射
========================= */
const BOSS_AREA_MAPPING = {
    'ocean_A1': 'deep_whale',   // 北海深渊 -> 深海巨鲸
    'ocean_F1': 'hydra_king',   // 西南深渊 -> 九头蛇王
    'ocean_F6': 'sea_dragon'    // 东南深渊 -> 海龙皇
};

/* =========================
   根据元素获取可生成的魂兽列表
========================= */
function getBeastsByElement(element) {
    const beasts = [];
    for (const [id, config] of Object.entries(SOUL_BEASTS)) {
        if (config.element === element && !config.isBoss) {
            beasts.push(id);
        }
    }
    return beasts;
}

/* =========================
   在栖息地内生成随机位置
========================= */
function getSpawnPositionInHabitat(area, habitat) {
    // habitat使用相对坐标 (0-1)
    const centerX = area.bounds.x + habitat.offsetX * area.bounds.width;
    const centerY = area.bounds.y + habitat.offsetY * area.bounds.height;
    const radius = habitat.radius * Math.min(area.bounds.width, area.bounds.height);
    
    // 在圆形区域内随机生成
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const x = centerX + Math.cos(angle) * r;
    const y = centerY + Math.sin(angle) * r;
    
    return { x, y, centerX, centerY, radius };
}

/* =========================
   怪物生成（优化版：每区域限制数量+正态分布等级）
========================= */
setInterval(() => {
    // 遍历所有非安全区域，检查是否需要补充魂兽
    const areaIds = Object.keys(MAP_AREAS).filter(id => !MAP_AREAS[id].safeZone);
    
    for (const areaId of areaIds) {
        const area = MAP_AREAS[areaId];
        const currentCount = getAreaMonsterCount(areaId);
        
        // 每个区域目标数量：10-20只
        const targetCount = MONSTERS_PER_AREA.min + Math.floor(Math.random() * (MONSTERS_PER_AREA.max - MONSTERS_PER_AREA.min + 1));
        
        // 如果当前数量已达到目标，跳过
        if (currentCount >= targetCount) continue;
        
        // 每次最多生成1只，避免卡顿
        const areaLevel = area.level || 1;
        const levelRanges = {
            1: { min: 1, max: 19 },
            2: { min: 20, max: 29 },
            3: { min: 30, max: 59 },
            4: { min: 60, max: 79 },
            5: { min: 80, max: 99 },
            6: { min: 100, max: 100 }
        };
        const range = levelRanges[areaLevel] || { min: 1, max: 19 };
        
        let level;
        let monsterType, maxHp, attack, defense, speed, x, y, homeX, homeY, habitatRadius;
        
        // Boss区域特殊处理
        if (area.isBoss && BOSS_AREA_MAPPING[areaId]) {
            // 检查是否已有Boss
            const existingBoss = Object.values(monsters).find(m => m.areaId === areaId && m.isBoss);
            if (existingBoss) continue;
            
            monsterType = BOSS_AREA_MAPPING[areaId];
            const bossConfig = SOUL_BEASTS[monsterType];
            level = 100;
            
            if (bossConfig) {
                maxHp = bossConfig.baseStats.hp;
                attack = bossConfig.baseStats.attack;
                defense = bossConfig.baseStats.defense;
                speed = bossConfig.baseStats.speed;
                
                if (bossConfig.habitats && bossConfig.habitats.length > 0) {
                    const habitat = bossConfig.habitats[0];
                    const pos = getSpawnPositionInHabitat(area, habitat);
                    x = pos.x; y = pos.y;
                    homeX = pos.centerX; homeY = pos.centerY;
                    habitatRadius = pos.radius;
                } else {
                    x = area.bounds.x + area.bounds.width / 2;
                    y = area.bounds.y + area.bounds.height / 2;
                    homeX = x; homeY = y; habitatRadius = 1000;
                }
            } else {
                maxHp = 5000; attack = 300; defense = 200; speed = 100;
                x = area.bounds.x + area.bounds.width / 2;
                y = area.bounds.y + area.bounds.height / 2;
                homeX = x; homeY = y; habitatRadius = 1000;
            }
            
            // Boss生成
        } else {
            // 普通区域：正态分布生成等级
            const availableBeasts = getBeastsByElement(area.element);
            if (availableBeasts.length === 0) continue;
            
            // 检查是否需要生成最高等级魂兽（每区域最多5只，优先生成）
            const maxLevelCount = getAreaMaxLevelMonsterCount(areaId, range.max);
            const shouldSpawnMaxLevel = maxLevelCount < MAX_LEVEL_MONSTERS_PER_AREA; // 100%优先生成最高等级
            
            if (shouldSpawnMaxLevel) {
                // 生成最高等级魂兽
                level = range.max;
            } else {
                // 正态分布生成等级（均值在范围中间偏下，标准差为范围的1/4）
                const mean = range.min + (range.max - range.min) * 0.4; // 均值偏向低等级
                const stdDev = (range.max - range.min) / 4;
                level = Math.round(normalRandom(mean, stdDev));
                level = Math.max(range.min, Math.min(range.max - 1, level)); // 限制在范围内，排除最高级
            }
            
            monsterType = availableBeasts[Math.floor(Math.random() * availableBeasts.length)];
            const beastConfig = SOUL_BEASTS[monsterType];
            
            if (!beastConfig || !beastConfig.habitats || beastConfig.habitats.length === 0) {
                x = area.bounds.x + Math.random() * area.bounds.width;
                y = area.bounds.y + Math.random() * area.bounds.height;
                homeX = x; homeY = y; habitatRadius = 500;
            } else {
                const habitat = beastConfig.habitats[Math.floor(Math.random() * beastConfig.habitats.length)];
                const pos = getSpawnPositionInHabitat(area, habitat);
                x = pos.x; y = pos.y;
                homeX = pos.centerX; homeY = pos.centerY;
                habitatRadius = pos.radius;
            }
            
            if (beastConfig && beastConfig.baseStats) {
                const levelMult = 1 + (level - 1) * 0.15;
                maxHp = Math.floor(beastConfig.baseStats.hp * levelMult);
                attack = Math.floor(beastConfig.baseStats.attack * levelMult);
                defense = Math.floor(beastConfig.baseStats.defense * levelMult);
                speed = beastConfig.baseStats.speed;
            } else {
                maxHp = 100 + level * 10;
                attack = 5 + level * 2;
                defense = level;
                speed = 50;
            }
        }
        
        const mid = monsterType + '_' + Date.now() + Math.floor(Math.random() * 1000);
        
        monsters[mid] = {
            x, y, hp: maxHp, maxHp, level, type: monsterType,
            element: area.element, areaId,
            homeX, homeY, habitatRadius,
            targetId: null, lastAttackTime: 0, skillCooldowns: {},
            isBoss: area.isBoss || false,
            attack, defense, speed
        };
        
        // 每次循环只生成一只，避免卡顿
        break;
    }
}, MONSTER_SPAWN_INTERVAL);

/* =========================
   怪物 AI 更新（每 100ms）
========================= */
setInterval(() => {
    try {
    for (let mid in monsters) {
        const monster = monsters[mid];

        // 寻找最近的玩家
        let nearestPlayer = null;
        let minDist = MONSTER_CHASE_RANGE;

        for (let pid in players) {
            const player = players[pid];
            // 跳过已死亡或无效的玩家
            if (!player || player.isDead) continue;
            const dist = Math.hypot(player.x - monster.x, player.y - monster.y);
            if (dist < minDist) {
                minDist = dist;
                nearestPlayer = pid;
            }
        }

        // 追击玩家
        if (nearestPlayer) {
            const player = players[nearestPlayer];
            // 再次检查玩家是否有效
            if (!player || player.isDead) {
                monster.targetId = null;
                continue;
            }
            const dx = player.x - monster.x;
            const dy = player.y - monster.y;
            const dist = Math.hypot(dx, dy);

            if (dist > MONSTER_ATTACK_RANGE) {
                // 移动向玩家
                monster.x += (dx / dist) * MONSTER_MOVE_SPEED * 0.1;
                monster.y += (dy / dist) * MONSTER_MOVE_SPEED * 0.1;
                
                // 追击时尝试使用远程技能（如果有）
                const now = Date.now();
                if (Math.random() < 0.5) { // 50%概率尝试远程技能
                    const availableSkills = getAvailableSkills(monster.type, monster.level);
                    if (availableSkills && availableSkills.length > 0) {
                        // 筛选真正的远程技能（排除近战技能）
                        const rangedSkills = availableSkills.filter(skill => {
                            const skillRange = skill.range || 50;
                            const lastUse = monster.skillCooldowns[skill.id] || 0;
                            const isReady = now - lastUse >= skill.cooldown;
                            // 必须是攻击技能，范围足够，且不是近战技能
                            const isMelee = skill.visual === 'melee' || skillRange <= 60;
                            const isRanged = skillRange >= dist && skill.type === 'attack' && !isMelee;
                            return isReady && isRanged;
                        });
                        
                        if (rangedSkills.length > 0) {
                            // 随机选择一个远程技能
                            const skill = rangedSkills[Math.floor(Math.random() * rangedSkills.length)];
                            monster.skillCooldowns[skill.id] = now;
                            
                            // 根据技能类型处理
                            const skillWithElement = { ...skill, element: monster.element };
                            
                            if (skill.type === 'attack') {
                                if (skill.aoe) {
                                    // AOE技能：发送预警，延迟后检测伤害
                                    const windupTime = 800; // AOE预警时间
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: player.x,
                                        targetY: player.y,
                                        aoeRadius: skill.aoeRadius || 100,
                                        windupTime: windupTime
                                    });
                                    
                                    // 延迟后检测并造成伤害
                                    setTimeout(() => {
                                        applyAoeSkillDamage(mid, player.x, player.y, skill);
                                    }, windupTime);
                                } else {
                                    // 远程单体技能：发射弹丸
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    const projectileSpeed = 400; // 弹丸速度
                                    
                                    broadcastAll({
                                        type: 'monster_projectile',
                                        projectileId: projectileId,
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        startX: monster.x,
                                        startY: monster.y,
                                        targetX: player.x,
                                        targetY: player.y,
                                        speed: projectileSpeed
                                    });
                                    
                                    // 服务器端模拟弹丸飞行和碰撞检测
                                    simulateProjectile(projectileId, mid, monster.x, monster.y, player.x, player.y, projectileSpeed, skill);
                                }
                            } else {
                                // 非攻击技能（buff/heal等）直接生效
                                broadcastAll({
                                    type: 'monster_skill',
                                    monsterId: mid,
                                    skill: skillWithElement,
                                    monsterX: monster.x,
                                    monsterY: monster.y,
                                    targetId: nearestPlayer,
                                    targetX: player.x,
                                    targetY: player.y
                                });
                                applyMonsterSkillEffect(mid, nearestPlayer, skill);
                            }
                            
                            // 魂兽释放远程技能
                        }
                    }
                }
            } else {
                // 在攻击范围内，尝试释放技能或普通攻击
                const now = Date.now();
                
                // 30%概率尝试释放技能
                if (Math.random() < 0.3) {
                    const availableSkills = getAvailableSkills(monster.type, monster.level);
                    if (availableSkills && availableSkills.length > 0) {
                        // 找到冷却完成的技能
                        const readySkills = availableSkills.filter(skill => {
                            const lastUse = monster.skillCooldowns[skill.id] || 0;
                            return now - lastUse >= skill.cooldown;
                        });
                        
                        if (readySkills.length > 0) {
                            // 随机选择一个技能
                            const skill = readySkills[Math.floor(Math.random() * readySkills.length)];
                            monster.skillCooldowns[skill.id] = now;
                            
                            // 根据技能类型处理
                            const skillWithElement = { ...skill, element: monster.element };
                            
                            if (skill.type === 'attack') {
                                if (skill.aoe) {
                                    // AOE技能：发送预警，延迟后检测伤害
                                    const windupTime = 800;
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: player.x,
                                        targetY: player.y,
                                        aoeRadius: skill.aoeRadius || 100,
                                        windupTime: windupTime
                                    });
                                    
                                    setTimeout(() => {
                                        applyAoeSkillDamage(mid, player.x, player.y, skill);
                                    }, windupTime);
                                } else if (skill.visual === 'melee' || skill.range <= 60) {
                                    // 近战技能：使用扇形攻击（带前摇）
                                    const windupTime = 500;
                                    const attackDir = Math.atan2(player.y - monster.y, player.x - monster.x);
                                    const attackAngle = 90;
                                    const attackRange = skill.range || 60;
                                    
                                    broadcastAll({
                                        type: 'monster_melee_windup',
                                        monsterId: mid,
                                        monsterX: monster.x,
                                        monsterY: monster.y,
                                        direction: attackDir,
                                        angle: attackAngle,
                                        range: attackRange,
                                        windupTime: windupTime,
                                        skillName: skill.name
                                    });
                                    
                                    // 延迟后检测扇形范围内的玩家
                                    setTimeout(() => {
                                        applyMeleeSkillDamage(mid, monster.x, monster.y, attackDir, attackAngle, attackRange, skill);
                                    }, windupTime);
                                } else {
                                    // 远程单体技能：发射弹丸
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    const projectileSpeed = 350;
                                    
                                    broadcastAll({
                                        type: 'monster_projectile',
                                        projectileId: projectileId,
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        startX: monster.x,
                                        startY: monster.y,
                                        targetX: player.x,
                                        targetY: player.y,
                                        speed: projectileSpeed
                                    });
                                    
                                    simulateProjectile(projectileId, mid, monster.x, monster.y, player.x, player.y, projectileSpeed, skill);
                                }
                            } else if (skill.type === 'control') {
                                // 控制技能：发射弹丸或AOE
                                if (skill.aoe) {
                                    const windupTime = 600;
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: player.x,
                                        targetY: player.y,
                                        aoeRadius: skill.aoeRadius || 80,
                                        windupTime: windupTime
                                    });
                                    setTimeout(() => {
                                        applyAoeControlEffect(mid, player.x, player.y, skill);
                                    }, windupTime);
                                } else {
                                    // 单体控制：发射弹丸
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    broadcastAll({
                                        type: 'monster_projectile',
                                        projectileId: projectileId,
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        startX: monster.x,
                                        startY: monster.y,
                                        targetX: player.x,
                                        targetY: player.y,
                                        speed: 300
                                    });
                                    simulateProjectile(projectileId, mid, monster.x, monster.y, player.x, player.y, 300, skill);
                                }
                            } else if (skill.type === 'debuff') {
                                // 减益技能：直接对目标生效
                                broadcastAll({
                                    type: 'monster_skill',
                                    monsterId: mid,
                                    skill: skillWithElement,
                                    monsterX: monster.x,
                                    monsterY: monster.y,
                                    targetId: nearestPlayer,
                                    targetX: player.x,
                                    targetY: player.y
                                });
                                applyMonsterSkillEffect(mid, nearestPlayer, skill);
                            } else {
                                // buff/heal等：直接生效
                                broadcastAll({
                                    type: 'monster_skill',
                                    monsterId: mid,
                                    skill: skillWithElement,
                                    monsterX: monster.x,
                                    monsterY: monster.y,
                                    targetId: nearestPlayer,
                                    targetX: player.x,
                                    targetY: player.y
                                });
                                applyMonsterSkillEffect(mid, nearestPlayer, skill);
                            }
                            
                            // 魂兽释放技能
                        }
                    }
                }
                
                // 普通攻击（带前摇机制 - 扇形攻击）
                const attackCooldown = 1500; // 攻击间隔1.5秒
                const windupTime = 600;      // 前摇时间600ms（更明显）
                const attackAngle = 90;      // 扇形角度（度）
                const attackRange = MONSTER_ATTACK_RANGE + 15; // 攻击范围
                
                if (!monster.lastAttackTime || now - monster.lastAttackTime > attackCooldown) {
                    // 检查是否正在前摇
                    if (!monster.isWindingUp) {
                        // 开始前摇，发送预警（包含攻击方向）
                        monster.isWindingUp = true;
                        monster.windupStartTime = now;
                        
                        // 计算攻击方向（朝向玩家）
                        const attackDir = Math.atan2(player.y - monster.y, player.x - monster.x);
                        monster.attackDirection = attackDir;
                        
                        // 广播给所有玩家显示扇形预警
                        broadcastAll({
                            type: 'monster_melee_windup',
                            monsterId: mid,
                            monsterX: monster.x,
                            monsterY: monster.y,
                            direction: attackDir,
                            angle: attackAngle,
                            range: attackRange,
                            windupTime: windupTime
                        });
                    } else if (now - monster.windupStartTime >= windupTime) {
                        // 前摇结束，执行攻击
                        monster.isWindingUp = false;
                        monster.lastAttackTime = now;
                        
                        // 广播攻击执行（显示攻击动画）
                        broadcastAll({
                            type: 'monster_melee_attack',
                            monsterId: mid,
                            monsterX: monster.x,
                            monsterY: monster.y,
                            direction: monster.attackDirection,
                            angle: attackAngle,
                            range: attackRange
                        });
                        
                        // 检测所有玩家是否在扇形范围内
                        for (let pid in players) {
                            const targetPlayer = players[pid];
                            if (!targetPlayer || targetPlayer.isDead) continue;
                            
                            // 计算玩家相对于魂兽的位置
                            const dx = targetPlayer.x - monster.x;
                            const dy = targetPlayer.y - monster.y;
                            const dist = Math.hypot(dx, dy);
                            
                            // 检查距离
                            if (dist > attackRange) continue;
                            
                            // 检查角度（是否在扇形内）
                            const playerAngle = Math.atan2(dy, dx);
                            let angleDiff = Math.abs(playerAngle - monster.attackDirection);
                            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
                            
                            const halfAngle = (attackAngle / 2) * Math.PI / 180;
                            if (angleDiff > halfAngle) continue;
                            
                            // 玩家在扇形内，造成伤害
                            const monsterLevel = monster.level || 10;
                            const monsterAttack = monster.attack || (5 + monsterLevel * 2);
                            const playerDefense = targetPlayer.stats.defense || 0;
                            const damage = Math.max(1, monsterAttack - Math.floor(playerDefense * 0.5));
                            
                            targetPlayer.stats.hp -= damage;
                            if (targetPlayer.stats.hp < 0) targetPlayer.stats.hp = 0;
                            
                            // 记录战斗时间
                            targetPlayer.lastCombatTime = Date.now();
                            
                            // 修炼系统
                            if (targetPlayer.stats.training) {
                                targetPlayer.stats.training.hpDamageAccum += damage;
                            }
                            
                            // 通知玩家被攻击
                            if (targetPlayer.ws && targetPlayer.ws.readyState === WebSocket.OPEN) {
                                targetPlayer.ws.send(JSON.stringify({
                                    type: 'monster_attack',
                                    damage: damage,
                                    hp: targetPlayer.stats.hp,
                                    maxHp: targetPlayer.stats.maxHp,
                                    monsterId: mid,
                                    monsterLevel: monsterLevel
                                }));
                            }
                            
                            // 检查玩家死亡
                            if (targetPlayer.stats.hp <= 0) {
                                handlePlayerDeath(pid, monster.type, monsterLevel);
                            }
                        }
                    }
                }
            }

            monster.targetId = nearestPlayer;
        } else {
            // 没有追击目标时，在栖息地范围内随机游荡
            monster.targetId = null;
            
            // 初始化游荡目标点
            if (!monster.wanderTarget || monster.wanderCooldown <= 0) {
                // 使用栖息地范围（如果有），否则使用区域范围
                const homeX = monster.homeX || monster.x;
                const homeY = monster.homeY || monster.y;
                const radius = monster.habitatRadius || 500;
                
                // 在栖息地圆形范围内随机选择一个目标点
                const angle = Math.random() * Math.PI * 2;
                const r = Math.random() * radius * 0.8; // 不要太靠近边缘
                monster.wanderTarget = {
                    x: homeX + Math.cos(angle) * r,
                    y: homeY + Math.sin(angle) * r
                };
                // 设置到达目标后的等待时间（2-5秒）
                monster.wanderCooldown = 20 + Math.floor(Math.random() * 30); // 100ms为单位
            }
            
            // 向目标点移动
            if (monster.wanderTarget) {
                const dx = monster.wanderTarget.x - monster.x;
                const dy = monster.wanderTarget.y - monster.y;
                const dist = Math.hypot(dx, dy);
                
                if (dist > 20) {
                    // 游荡速度为追击速度的一半
                    const wanderSpeed = (monster.speed || MONSTER_MOVE_SPEED) * 0.5;
                    monster.x += (dx / dist) * wanderSpeed * 0.1;
                    monster.y += (dy / dist) * wanderSpeed * 0.1;
                } else {
                    // 到达目标点，开始冷却
                    monster.wanderCooldown--;
                    if (monster.wanderCooldown <= 0) {
                        monster.wanderTarget = null; // 清除目标，下次循环会生成新目标
                    }
                }
            }
        }
    }

    // 广播怪物状态（只发送可序列化的数据）
    const monstersData = {};
    for (let mid in monsters) {
        const m = monsters[mid];
        monstersData[mid] = {
            x: m.x,
            y: m.y,
            hp: m.hp,
            maxHp: m.maxHp,
            level: m.level,
            type: m.type,
            element: m.element,
            isBoss: m.isBoss,
            targetId: m.targetId
        };
    }
    broadcastAll({
        type: 'monsters_update',
        monsters: monstersData
    });
    // 城镇防御塔系统 - 击杀靠近城镇的魂兽
    const TOWN_CENTER = { x: 0, y: 0 };
    const TOWN_RADIUS = 500;           // 城镇半径
    const DEFENSE_RANGE = 600;         // 防御塔攻击范围（城镇边缘外100像素）
    const DEFENSE_DAMAGE = 9999;       // 防御塔伤害（秒杀）
    
    for (let mid in monsters) {
        const monster = monsters[mid];
        const distToTown = Math.hypot(monster.x - TOWN_CENTER.x, monster.y - TOWN_CENTER.y);
        
        // 如果魂兽进入防御范围
        if (distToTown < DEFENSE_RANGE) {
            // 击杀魂兽
            // 城镇防御塔击杀魂兽
            
            // 广播防御塔攻击效果
            broadcastAll({
                type: 'tower_attack',
                monsterId: mid,
                monsterX: monster.x,
                monsterY: monster.y,
                damage: DEFENSE_DAMAGE
            });
            
            // 删除魂兽
            delete monsters[mid];
            broadcastAll({
                type: 'monster_died',
                monsterId: mid
            });
        }
    }
    
    } catch (e) {
        console.error('[MONSTER_AI] 怪物AI循环错误:', e.message, e.stack);
    }
}, 100);

/* =========================
   脱战恢复系统（HP/MP）
========================= */
setInterval(() => {
    try {
        const now = Date.now();
        for (let pid in players) {
            const player = players[pid];
            if (!player || !player.stats || player.isDead) continue;
            
            // 检查是否脱战（5秒无战斗）
            const isOutOfCombat = !player.lastCombatTime || 
                (now - player.lastCombatTime > OUT_OF_COMBAT_CONFIG.combatTimeout);
            
            // MP自然恢复（始终生效，每秒1%）
            if (player.stats.mp < player.stats.maxMp) {
                const mpRegen = Math.ceil(player.stats.maxMp * 0.01);
                player.stats.mp = Math.min(player.stats.maxMp, player.stats.mp + mpRegen);
            }
            
            // 脱战后额外恢复
            if (isOutOfCombat) {
                let hpChanged = false;
                let mpChanged = false;
                
                // HP恢复（脱战后每2秒恢复2%）
                if (player.stats.hp < player.stats.maxHp) {
                    const hpRegen = Math.ceil(player.stats.maxHp * OUT_OF_COMBAT_CONFIG.hpRegenPercent);
                    player.stats.hp = Math.min(player.stats.maxHp, player.stats.hp + hpRegen);
                    hpChanged = true;
                    
                    // 修炼系统
                    if (player.stats.training) {
                        player.stats.training.hpHealAccum += hpRegen;
                    }
                }
                
                // MP额外恢复（脱战后每2秒额外恢复3%）
                if (player.stats.mp < player.stats.maxMp) {
                    const mpRegen = Math.ceil(player.stats.maxMp * OUT_OF_COMBAT_CONFIG.mpRegenPercent);
                    player.stats.mp = Math.min(player.stats.maxMp, player.stats.mp + mpRegen);
                    mpChanged = true;
                    
                    // 修炼系统
                    if (player.stats.training) {
                        player.stats.training.mpRegenAccum += mpRegen;
                    }
                }
                
                // 通知客户端恢复
                if ((hpChanged || mpChanged) && player.ws && player.ws.readyState === WebSocket.OPEN) {
                    player.ws.send(JSON.stringify({
                        type: 'out_of_combat_regen',
                        hp: player.stats.hp,
                        maxHp: player.stats.maxHp,
                        mp: player.stats.mp,
                        maxMp: player.stats.maxMp
                    }));
                }
            }
            
            // 修炼挂机系统
            if (player.isTraining && !player.isDead) {
                // 每3秒获得1点经验
                if (!player.lastTrainingTick || now - player.lastTrainingTick >= TRAINING_AFK_CONFIG.tickInterval) {
                    player.lastTrainingTick = now;
                    
                    // 检查等级上限
                    if (player.stats.level < TRAINING_AFK_CONFIG.maxLevel) {
                        player.stats.exp += TRAINING_AFK_CONFIG.expPerTick;
                        
                        // 检查升级
                        const expRequired = 100 + player.stats.level * 50;
                        if (player.stats.exp >= expRequired) {
                            player.stats.exp -= expRequired;
                            player.stats.level += 1;
                            player.stats.maxHp = 100 + player.stats.level * 10;
                            player.stats.maxMp = 100 + player.stats.level * 10;
                            player.stats.hp = player.stats.maxHp;
                            player.stats.mp = player.stats.maxMp;
                            
                            // 通知升级
                            if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                                player.ws.send(JSON.stringify({
                                    type: 'training_level_up',
                                    level: player.stats.level,
                                    exp: player.stats.exp,
                                    maxExp: 100 + player.stats.level * 50,
                                    maxHp: player.stats.maxHp,
                                    maxMp: player.stats.maxMp
                                }));
                            }
                        }
                        
                        // 通知经验获得
                        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                            player.ws.send(JSON.stringify({
                                type: 'training_exp',
                                exp: player.stats.exp,
                                maxExp: 100 + player.stats.level * 50,
                                expGained: TRAINING_AFK_CONFIG.expPerTick
                            }));
                        }
                    }
                }
            }
        }
    } catch (e) {
        console.error('[REGEN] 错误:', e.message);
    }
}, OUT_OF_COMBAT_CONFIG.regenInterval);

/* =========================
   翻滚闪避
========================= */
function handleDodgeRoll(playerId, angle) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查冷却（1.5秒）
    const now = Date.now();
    if (player.lastDodgeTime && now - player.lastDodgeTime < 1500) {
        return; // 冷却中
    }
    
    // 翻滚距离
    const rollDistance = 150;
    
    // 计算目标位置
    const targetX = player.x + Math.cos(angle) * rollDistance;
    const targetY = player.y + Math.sin(angle) * rollDistance;
    
    // 边界检查
    const MAP_HALF = 15000;
    const finalX = Math.max(-MAP_HALF, Math.min(MAP_HALF, targetX));
    const finalY = Math.max(-MAP_HALF, Math.min(MAP_HALF, targetY));
    
    // 更新位置
    player.x = finalX;
    player.y = finalY;
    player.lastDodgeTime = now;
    
    // 广播翻滚动作
    broadcastAll({
        type: 'player_dodge',
        playerId: playerId,
        x: finalX,
        y: finalY,
        angle: angle
    });
}

/* =========================
   攻击处理
========================= */
function handleAttack(playerId, targetId) {
    const player = players[playerId];
    const monster = monsters[targetId];

    if (!player || !monster) return;

    // 获取玩家武魂的攻击范围
    const attackRange = player.stats.soulSpirit ? player.stats.soulSpirit.attackRange : 80;
    
    // 计算距离
    const dist = Math.hypot(player.x - monster.x, player.y - monster.y);
    if (dist > attackRange) {
        return; // 超出攻击范围
    }

    // 计算伤害（基于等级和武魂攻击力）
    const baseDamage = 10 + player.stats.level * 2;
    const spiritAttack = player.stats.soulSpirit ? player.stats.soulSpirit.baseStats.attack : 0;
    const damage = baseDamage + spiritAttack;
    
    monster.hp -= damage;

    // 攻击反馈
    broadcastAll({
        type: 'attack_result',
        hit: true,
        damage: damage,
        x: monster.x,
        y: monster.y,
        targetId: targetId  // 添加目标ID用于客户端播放受击动画
    });

    // 怪物死亡
    if (monster.hp <= 0) {
        // 检查是否在瓶颈期
        const isBottleneck = (player.stats.level % 10 === 0 && player.stats.level > 0);
        const ringCount = player.stats.soulRings ? player.stats.soulRings.length : 0;
        const expectedRings = player.stats.level / 10;
        
        // 如果在瓶颈期且魂环数量不足，不给经验
        if (isBottleneck && ringCount < expectedRings) {
            player.ws.send(JSON.stringify({
                type: 'exp_gain',
                gained: 0,
                exp: player.stats.exp,
                level: player.stats.level,
                maxExp: player.stats.maxExp,
                levelUp: false,
                bottleneck: true,
                message: '瓶颈期！需要吸收魂环才能继续升级'
            }));
        } else {
            // 经验奖励
            const expGain = 200 + Math.floor(Math.random() * 10);
            player.stats.exp += expGain;

            let levelUp = false;
            while (player.stats.exp >= player.stats.maxExp) {
                player.stats.level++;
                player.stats.exp -= player.stats.maxExp;
                player.stats.maxExp = Math.floor(player.stats.maxExp * 1.5);
                player.stats.maxHp += 20;
                player.stats.hp = player.stats.maxHp;
                player.stats.maxMp += 10; // 每级增加10点MP
                player.stats.mp = player.stats.maxMp; // 满MP
                levelUp = true;
            }

            // 发送经验更新
            player.ws.send(JSON.stringify({
                type: 'exp_gain',
                gained: expGain,
                exp: player.stats.exp,
                level: player.stats.level,
                maxExp: player.stats.maxExp,
                levelUp: levelUp
            }));
        }

        // 必定掉落魂环
        const ringId = 'ring_' + Date.now();
        const beastLevel = monster.level || 10;
        const beastType = monster.type; // 直接使用怪物对象中存储的类型
        
        // 获取魂兽配置以获取元素属性
        const beastConfig = SOUL_BEASTS[beastType];
        const beastElement = beastConfig ? beastConfig.element : (monster.element || 'fire');
        
        // 魂环掉落
        
        const ring = generateSoulRingDrop(beastType, beastLevel, beastElement);
        ring.id = ringId;
        ring.x = monster.x;
        ring.y = monster.y;
        
        // 随机选择技能
        const randomSkill = getRandomSkill(beastType, beastLevel);
        ring.skill = randomSkill ? randomSkill.name : '基础攻击';
        ring.skillData = randomSkill; // 保存完整技能数据
        
        ring.spawnTime = Date.now(); // 7. 记录生成时间
        dropItems[ringId] = ring;
        
        broadcastAll({
            type: 'item_drop',
            item: ring
        });
        
        // 7. 60秒后自动删除魂环
        setTimeout(() => {
            if (dropItems[ringId]) {
                delete dropItems[ringId];
                broadcastAll({
                    type: 'item_remove',
                    itemId: ringId
                });
            }
        }, 60000);
        
        // 掉落肉（100% 概率，数量根据等级随机）
        // 公式：基础1块 + 每20级额外+1块 + 随机0-1块
        const monsterLevel = monster.level || 1;
        const baseMeat = 1;
        const levelBonus = Math.floor(monsterLevel / 20);  // 每20级+1
        const randomBonus = Math.random() < 0.5 ? 1 : 0;   // 50%概率额外+1
        const meatAmount = baseMeat + levelBonus + randomBonus;
        
        // 为每块肉创建掉落物
        for (let i = 0; i < meatAmount; i++) {
            const meatId = 'meat_' + Date.now() + '_' + i;
            const meat = {
                id: meatId,
                x: monster.x + 20 + (i * 15),  // 稍微分散位置
                y: monster.y + (i % 2 === 0 ? -10 : 10),
                type: 'meat',
                value: 5,
                spawnTime: Date.now()
            };
            dropItems[meatId] = meat;
            
            broadcastAll({
                type: 'item_drop',
                item: meat
            });
            
            // 3分钟后自动删除肉
            setTimeout(() => {
                if (dropItems[meatId]) {
                    delete dropItems[meatId];
                    broadcastAll({
                        type: 'item_remove',
                        itemId: meatId
                    });
                }
            }, 180000);
        }
        
        // 掉落魂骨（5% 概率，Boss 50%概率）
        const boneDropChance = monster.isBoss ? 0.5 : 0.01;
        if (Math.random() < boneDropChance) {
            const boneId = 'bone_' + Date.now();
            const part = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'][Math.floor(Math.random() * 6)];
            const boneConfig = getRandomBoneForPart(part);
            const beastLevel = monster.level || 10;
            
            const bone = {
                id: boneId,
                x: monster.x - 20,
                y: monster.y,
                type: 'soulBone',
                part: part,
                boneType: boneConfig ? boneConfig.id : null,
                boneName: boneConfig ? boneConfig.name : SOUL_BONES[part].name,
                rarity: boneConfig ? boneConfig.rarity : 'common',
                passive: boneConfig ? boneConfig.passive : null,
                level: beastLevel,
                spawnTime: Date.now()
            };
            dropItems[boneId] = bone;
            
            broadcastAll({
                type: 'item_drop',
                item: bone
            });
            
            // 魂骨掉落
            
            // 3分钟后自动删除魂骨
            setTimeout(() => {
                if (dropItems[boneId]) {
                    delete dropItems[boneId];
                    broadcastAll({
                        type: 'item_remove',
                        itemId: boneId
                    });
                }
            }, 180000);
        }

        // 删除怪物
        delete monsters[targetId];
        broadcastAll({
            type: 'monster_died',
            monsterId: targetId
        });
    }
}

/* =========================
   拾取物品
========================= */
function handlePickup(playerId, itemId) {
    // 拾取物品
    
    const item = dropItems[itemId];
    if (!item) {
        // 物品不存在
        return;
    }

    const player = players[playerId];
    if (!player) {
        // 玩家不存在
        return;
    }

    // 检查距离
    const dist = Math.hypot(player.x - item.x, player.y - item.y);
    if (dist > 50) {
        // 距离太远
        return;
    }

    // 根据物品类型给予奖励
    if (item.type === 'meat') {
        // 肉：增加背包数量
        player.inventory.meat += 1;
        // 拾取肉
    } else if (item.type === 'soulBone') {
        // 魂骨：添加到背包（保存完整信息）
        player.inventory.soulBones.push({
            part: item.part,
            boneType: item.boneType,
            boneName: item.boneName,
            rarity: item.rarity || 'common',
            passive: item.passive,
            level: item.level || 10
        });
        // 拾取魂骨
    } else {
        // 其他物品：给经验
        player.stats.exp += item.value || 0;
    }
    
    // 通知玩家背包更新
    player.ws.send(JSON.stringify({
        type: 'inventory_update',
        inventory: player.inventory
    }));
    
    // 拾取成功

    // 6. 删除物品并通知所有玩家
    delete dropItems[itemId];
    const removeMsg = {
        type: 'item_remove',
        itemId: itemId
    };
    // 广播删除物品
    broadcastAll(removeMsg);
    // 广播完成
}

/* =========================
   魂环吸收处理
========================= */
function handleAbsorbRing(playerId, ringId) {
    const player = players[playerId];
    const ring = dropItems[ringId];
    
    if (!player || !ring) return;
    
    // 检查距离
    const dist = Math.hypot(player.x - ring.x, player.y - ring.y);
    if (dist > 60) return;
    
    // 检查是否在瓶颈期
    if (player.stats.level % 10 !== 0 || player.stats.level === 0) {
        player.ws.send(JSON.stringify({
            type: 'absorb_result',
            success: false,
            message: '未到瓶颈期'
        }));
        return;
    }
    
    // 检查魂环数量
    if (player.stats.soulRings.length >= 10) {
        player.ws.send(JSON.stringify({
            type: 'absorb_result',
            success: false,
            message: '魂环已满'
        }));
        return;
    }
    
    // 计算吸收成功率
    const successRate = calculateAbsorbSuccessRate(player.stats.level, ring.level);
    const success = Math.random() < successRate;
    
    if (success) {
        // 吸收成功
        player.stats.soulRings.push({
            level: ring.level,
            element: ring.element,
            beastId: ring.beastId,
            skill: ring.skill || '基础攻击'
        });
        
        // 解锁技能：根据魂环数量解锁对应的技能
        const ringCount = player.stats.soulRings.length;
        const beastType = ring.beastId; // 例如：fire_lizard
        
        // 尝试解锁技能
        
        let unlockedSkill = null;
        
        // 获取该魂兽的技能列表
        if (BEAST_SKILLS[beastType]) {
            const beastSkills = BEAST_SKILLS[beastType].skills;
            // 获取技能
            
            // 解锁第N个技能（ringCount从1开始）
            if (beastSkills && beastSkills[ringCount - 1]) {
                const newSkill = {
                    ...beastSkills[ringCount - 1],
                    ringIndex: ringCount - 1,
                    beastType: beastType,
                    element: ring.element
                };
                player.stats.skills.push(newSkill);
                unlockedSkill = newSkill;
                // 解锁技能
            } else {
                // 技能不存在或索引越界
            }
        } else {
            // 未找到技能配置
        }
        
        // 吸收成功后立即升1级（突破瓶颈）
        const oldLevel = player.stats.level;
        player.stats.level += 1;
        player.stats.exp = 0; // 重置经验
        player.stats.maxExp = Math.floor(player.stats.maxExp * 1.5); // 提升经验上限
        
        // 6. 删除魂环并通知所有玩家
        delete dropItems[ringId];
        broadcastAll({
            type: 'item_remove',
            itemId: ringId
        });
        
        // 重新计算属性
        const newStats = calculatePlayerStats(
            player.stats.level,
            player.stats.soulSpirit,
            player.stats.soulRings,
            player.stats.soulBones
        );
        player.stats.maxHp = newStats.maxHp;
        player.stats.hp = newStats.maxHp; // 满血
        player.stats.maxMp = newStats.maxMp + player.stats.soulRings.length * 20; // 基础MP + 每个魂环10点
        player.stats.mp = player.stats.maxMp; // 满MP
        
        const responseData = {
            type: 'absorb_result',
            success: true,
            soulRings: player.stats.soulRings,
            level: player.stats.level,
            oldLevel: oldLevel,
            levelUp: true,
            exp: player.stats.exp,
            maxExp: player.stats.maxExp,
            stats: player.stats,
            newSkill: unlockedSkill // 使用保存的解锁技能
        };
        
        // 发送吸收结果
        player.ws.send(JSON.stringify(responseData));
    } else {
        // 吸收失败
        const penalty = applyAbsorbFailurePenalty(player.stats.level);
        player.stats.level = penalty.newLevel;
        player.stats.hp = Math.floor(player.stats.maxHp * penalty.hpPercent);
        
        // 6. 删除魂环并通知所有玩家
        delete dropItems[ringId];
        broadcastAll({
            type: 'item_remove',
            itemId: ringId
        });
        
        player.ws.send(JSON.stringify({
            type: 'absorb_result',
            success: false,
            penalty: true,
            newLevel: penalty.newLevel,
            hp: player.stats.hp,
            message: `吸收失败！等级降至 ${penalty.newLevel}`
        }));
    }
}

/* =========================
   商店：出售物品
========================= */
function handleShopSell(playerId, itemType, itemIndex) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查是否在城镇
    if (player.currentArea !== 'town') {
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: false,
            message: '只能在城镇交易'
        }));
        return;
    }
    
    let price = 0;
    let itemName = '';
    
    if (itemType === 'meat') {
        // 出售肉
        if (player.inventory.meat <= 0) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: '没有肉可以出售'
            }));
            return;
        }
        
        price = SHOP_ITEMS.sellable.meat.price;
        itemName = '魂兽肉';
        player.inventory.meat -= 1;
        player.inventory.gold += price;
        
    } else if (itemType === 'soulBone') {
        // 出售魂骨
        if (!player.inventory.soulBones[itemIndex]) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: '魂骨不存在'
            }));
            return;
        }
        
        const soulBone = player.inventory.soulBones[itemIndex];
        price = calculateSoulBoneSellPrice(soulBone);  // 使用卖出价格
        itemName = `魂骨(${soulBone.part})`;
        
        // 添加到商店库存
        shopInventory.soulBones.push({
            ...soulBone,
            sellerId: playerId,
            sellTime: Date.now()
        });
        
        // 移除魂骨
        player.inventory.soulBones.splice(itemIndex, 1);
        player.inventory.gold += price;
    }
    
    // 通知玩家
    player.ws.send(JSON.stringify({
        type: 'shop_result',
        success: true,
        action: 'sell',
        itemName: itemName,
        price: price,
        inventory: player.inventory
    }));
    
    // 出售物品
}

/* =========================
   商店：购买物品
========================= */
function handleShopBuy(playerId, itemId) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查是否在城镇
    if (player.currentArea !== 'town') {
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: false,
            message: '只能在城镇交易'
        }));
        return;
    }
    
    // 特殊处理：魂骨购买（动态ID，不在SHOP_ITEMS中）
    if (itemId.startsWith('soul_bone_')) {
        // 从商店库存购买特定魂骨
        const boneIndex = parseInt(itemId.split('_')[2]);
        
        // 购买魂骨
        
        if (boneIndex < 0 || boneIndex >= shopInventory.soulBones.length || !shopInventory.soulBones[boneIndex]) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: '该魂骨不存在或已被购买'
            }));
            return;
        }
        
        const soulBone = shopInventory.soulBones[boneIndex];
        const bonePrice = calculateSoulBoneBuyPrice(soulBone);  // 使用购买价格（卖出价格的1.5倍）
        
        // 魂骨价格
        
        // 检查金币
        if (player.inventory.gold < bonePrice) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: '金币不足'
            }));
            return;
        }
        
        // 从库存中移除魂骨
        shopInventory.soulBones.splice(boneIndex, 1);
        
        // 扣除金币
        player.inventory.gold -= bonePrice;
        
        // 添加到玩家背包
        player.inventory.soulBones.push({
            part: soulBone.part,
            skill: soulBone.skill,
            level: soulBone.level
        });
        
        // 通知玩家
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: true,
            action: 'buy',
            itemName: `魂骨(${soulBone.part})`,
            price: bonePrice,
            inventory: player.inventory
        }));
        
        // 购买魂骨完成
        return;
    }
    
    // 常规物品检查
    const item = SHOP_ITEMS.buyable[itemId];
    if (!item) {
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: false,
            message: '物品不存在'
        }));
        return;
    }
    
    // 检查金币
    if (player.inventory.gold < item.price) {
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: false,
            message: '金币不足'
        }));
        return;
    }
    
    // 给予物品
    if (itemId === 'health_potion') {
        // 检查上限
        if (player.inventory.potions.health >= player.inventory.potionLimits.health) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: `回血药已达上限 (${player.inventory.potionLimits.health})`
            }));
            return;
        }
        player.inventory.potions.health += 1;
    } else if (itemId === 'mana_potion') {
        // 检查上限
        if (player.inventory.potions.mana >= player.inventory.potionLimits.mana) {
            player.ws.send(JSON.stringify({
                type: 'shop_result',
                success: false,
                message: `回蓝药已达上限 (${player.inventory.potionLimits.mana})`
            }));
            return;
        }
        player.inventory.potions.mana += 1;
    } else if (itemId === 'expand_health_potion') {
        // 扩充回血药上限
        player.inventory.potionLimits.health += POTION_LIMITS.health.expandAmount;
    } else if (itemId === 'expand_mana_potion') {
        // 扩充回蓝药上限
        player.inventory.potionLimits.mana += POTION_LIMITS.mana.expandAmount;
    }
    
    // 扣除金币
    player.inventory.gold -= item.price;
    
    // 通知玩家
    player.ws.send(JSON.stringify({
        type: 'shop_result',
        success: true,
        action: 'buy',
        itemName: item.name,
        price: item.price,
        inventory: player.inventory
    }));
    
    // 购买物品
}

/* =========================
   使用药水
========================= */
function handleUsePotion(playerId, potionType) {
    const player = players[playerId];
    if (!player) return;
    
    if (potionType === 'health') {
        // 使用回血药
        if (player.inventory.potions.health <= 0) {
            player.ws.send(JSON.stringify({
                type: 'potion_result',
                success: false,
                message: '没有回血药'
            }));
            return;
        }
        
        // 检查是否满血
        // 使用药水
        if (player.stats.hp >= player.stats.maxHp) {
            player.ws.send(JSON.stringify({
                type: 'potion_result',
                success: false,
                message: '生命值已满',
                currentHp: player.stats.hp,
                maxHp: player.stats.maxHp
            }));
            return;
        }
        
        // 使用药水
        player.inventory.potions.health -= 1;
        const healAmount = Math.min(50, player.stats.maxHp - player.stats.hp);
        player.stats.hp = Math.min(player.stats.maxHp, player.stats.hp + 50);
        
        // 修炼系统：累计恢复的HP
        if (player.stats.training && healAmount > 0) {
            player.stats.training.hpHealAccum += healAmount;
            checkTrainingProgress(player, 'hp');
        }
        
        player.ws.send(JSON.stringify({
            type: 'potion_result',
            success: true,
            potionType: 'health',
            hp: player.stats.hp,
            maxHp: player.stats.maxHp,
            inventory: player.inventory,
            training: player.stats.training
        }));
        
        // 回血药使用完成
        
    } else if (potionType === 'mana') {
        // 使用回蓝药
        if (player.inventory.potions.mana <= 0) {
            player.ws.send(JSON.stringify({
                type: 'potion_result',
                success: false,
                message: '没有回蓝药'
            }));
            return;
        }
        
        // 检查是否满蓝
        if (player.stats.mp >= player.stats.maxMp) {
            player.ws.send(JSON.stringify({
                type: 'potion_result',
                success: false,
                message: '法力值已满'
            }));
            return;
        }
        
        // 使用药水
        player.inventory.potions.mana -= 1;
        const regenAmount = Math.min(50, player.stats.maxMp - player.stats.mp);
        player.stats.mp = Math.min(player.stats.maxMp, player.stats.mp + 50);
        
        // 修炼系统：累计恢复的MP
        if (player.stats.training && regenAmount > 0) {
            player.stats.training.mpRegenAccum += regenAmount;
            checkTrainingProgress(player, 'mp');
        }
        
        player.ws.send(JSON.stringify({
            type: 'potion_result',
            success: true,
            potionType: 'mana',
            mp: player.stats.mp,
            inventory: player.inventory,
            training: player.stats.training
        }));
        
        // 回蓝药使用完成
    }
}

/* =========================
   食用肉 - 持续恢复HP和MP
========================= */
function handleEatMeat(playerId) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查是否有肉
    if (!player.inventory.meat || player.inventory.meat <= 0) {
        player.ws.send(JSON.stringify({
            type: 'eat_meat_result',
            success: false,
            message: '没有肉可以食用'
        }));
        return;
    }
    
    // 检查是否已满状态
    if (player.stats.hp >= player.stats.maxHp && player.stats.mp >= player.stats.maxMp) {
        player.ws.send(JSON.stringify({
            type: 'eat_meat_result',
            success: false,
            message: '生命值和法力值已满'
        }));
        return;
    }
    
    // 消耗1块肉
    player.inventory.meat -= 1;
    
    // 通知客户端开始恢复
    player.ws.send(JSON.stringify({
        type: 'eat_meat_result',
        success: true,
        message: '开始食用肉，持续恢复中...',
        inventory: player.inventory
    }));
    
    // 持续恢复：10秒内恢复30HP和15MP（每秒恢复3HP和1.5MP）
    const totalTicks = 10;
    const hpPerTick = 3;
    const mpPerTick = 1.5;
    let tickCount = 0;
    
    const regenInterval = setInterval(() => {
        // 检查玩家是否还在线
        if (!players[playerId]) {
            clearInterval(regenInterval);
            return;
        }
        
        tickCount++;
        
        // 恢复HP
        const actualHpRegen = Math.min(hpPerTick, player.stats.maxHp - player.stats.hp);
        if (actualHpRegen > 0) {
            player.stats.hp += actualHpRegen;
            
            // 修炼系统
            if (player.stats.training) {
                player.stats.training.hpHealAccum += actualHpRegen;
                checkTrainingProgress(player, 'hp');
            }
        }
        
        // 恢复MP
        const actualMpRegen = Math.min(mpPerTick, player.stats.maxMp - player.stats.mp);
        if (actualMpRegen > 0) {
            player.stats.mp += actualMpRegen;
            
            // 修炼系统
            if (player.stats.training) {
                player.stats.training.mpRegenAccum += actualMpRegen;
                checkTrainingProgress(player, 'mp');
            }
        }
        
        // 发送恢复进度
        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
            player.ws.send(JSON.stringify({
                type: 'meat_regen_tick',
                hp: player.stats.hp,
                maxHp: player.stats.maxHp,
                mp: player.stats.mp,
                maxMp: player.stats.maxMp,
                tick: tickCount,
                totalTicks: totalTicks
            }));
        }
        
        // 恢复完成
        if (tickCount >= totalTicks) {
            clearInterval(regenInterval);
            if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                player.ws.send(JSON.stringify({
                    type: 'meat_regen_complete',
                    message: '肉食用完毕',
                    hp: player.stats.hp,
                    maxHp: player.stats.maxHp,
                    mp: player.stats.mp,
                    maxMp: player.stats.maxMp
                }));
            }
        }
    }, 1000);
}

/* =========================
   弹丸模拟（简化版 - 延迟命中检测）
========================= */
function simulateProjectile(projectileId, monsterId, startX, startY, targetX, targetY, speed, skill) {
    try {
        const monster = monsters[monsterId];
        if (!monster) return;
        
        const dx = targetX - startX;
        const dy = targetY - startY;
        const dist = Math.hypot(dx, dy);
        
        // 防止除以0
        if (dist < 1) {
            // 距离太近，直接命中最近的玩家
            for (let pid in players) {
                const player = players[pid];
                if (!player || player.isDead) continue;
                const playerDist = Math.hypot(player.x - startX, player.y - startY);
                if (playerDist < 40) {
                    applyMonsterSkillEffect(monsterId, pid, skill);
                    return;
                }
            }
            return;
        }
        
        // 计算飞行时间
        const flightTime = Math.min((dist / speed) * 1000, 2000); // 最多2秒
        
        // 延迟后检测命中（简化版，不用setInterval）
        setTimeout(() => {
            try {
                // 检查魂兽是否还存在
                if (!monsters[monsterId]) {
                    broadcastAll({ type: 'projectile_miss', projectileId: projectileId });
                    return;
                }
                
                // 检测目标位置附近的玩家
                const hitRadius = 35;
                let hitPlayer = null;
                let minDist = hitRadius;
                
                for (let pid in players) {
                    const player = players[pid];
                    if (!player || player.isDead) continue;
                    
                    const playerDist = Math.hypot(player.x - targetX, player.y - targetY);
                    if (playerDist < minDist) {
                        minDist = playerDist;
                        hitPlayer = pid;
                    }
                }
                
                if (hitPlayer && players[hitPlayer]) {
                    // 命中玩家
                    broadcastAll({
                        type: 'projectile_hit',
                        projectileId: projectileId,
                        hitX: targetX,
                        hitY: targetY,
                        targetId: hitPlayer
                    });
                    
                    // 应用技能效果
                    applyMonsterSkillEffect(monsterId, hitPlayer, skill);
                } else {
                    // 未命中
                    broadcastAll({ type: 'projectile_miss', projectileId: projectileId });
                }
            } catch (e) {
                console.error('[PROJECTILE] 弹丸命中检测错误:', e.message);
                broadcastAll({ type: 'projectile_miss', projectileId: projectileId });
            }
        }, flightTime);
    } catch (e) {
        console.error('[PROJECTILE] 弹丸模拟错误:', e.message);
    }
}

/* =========================
   玩家弹丸模拟（飞行并检测碰撞）
========================= */
function simulatePlayerProjectile(projectileId, playerId, startX, startY, targetX, targetY, speed, skill, damage) {
    try {
        const player = players[playerId];
        if (!player) return;
        
        const dx = targetX - startX;
        const dy = targetY - startY;
        const dist = Math.hypot(dx, dy);
        
        if (dist < 1) return;
        
        // 方向向量
        const dirX = dx / dist;
        const dirY = dy / dist;
        
        // 弹丸碰撞检测半径
        const hitRadius = 30;
        
        // 每50ms检测一次碰撞
        let currentX = startX;
        let currentY = startY;
        let traveledDist = 0;
        const stepDist = speed * 0.05; // 每50ms移动的距离
        
        const checkInterval = setInterval(() => {
            try {
                // 移动弹丸
                currentX += dirX * stepDist;
                currentY += dirY * stepDist;
                traveledDist += stepDist;
                
                // 检测是否碰撞到怪物
                for (let mid in monsters) {
                    const monster = monsters[mid];
                    if (!monster) continue;
                    
                    const monsterDist = Math.hypot(monster.x - currentX, monster.y - currentY);
                    if (monsterDist < hitRadius) {
                        // 命中怪物
                        clearInterval(checkInterval);
                        
                        // 计算伤害
                        const monsterDef = monster.defense || 0;
                        const actualDamage = Math.max(1, damage - Math.floor(monsterDef * 0.3));
                        monster.hp -= actualDamage;
                        
                        broadcastAll({
                            type: 'player_projectile_hit',
                            projectileId: projectileId,
                            targetId: mid,
                            damage: actualDamage,
                            hitX: currentX,
                            hitY: currentY
                        });
                        
                        // 弹丸命中
                        return;
                    }
                }
                
                // 检测是否超出范围
                if (traveledDist >= dist) {
                    clearInterval(checkInterval);
                    broadcastAll({
                        type: 'player_projectile_miss',
                        projectileId: projectileId
                    });
                }
            } catch (e) {
                clearInterval(checkInterval);
                console.error('[SKILL] 玩家弹丸检测错误:', e.message);
            }
        }, 50);
        
        // 最多2秒后强制结束
        setTimeout(() => {
            clearInterval(checkInterval);
        }, 2000);
        
    } catch (e) {
        console.error('[SKILL] 玩家弹丸模拟错误:', e.message);
    }
}

/* =========================
   近战技能伤害检测（扇形范围）
========================= */
function applyMeleeSkillDamage(monsterId, x, y, direction, angle, range, skill) {
    try {
        const monster = monsters[monsterId];
        if (!monster) return;
        
        // 广播攻击执行
        broadcastAll({
            type: 'monster_melee_attack',
            monsterId: monsterId,
            monsterX: x,
            monsterY: y,
            direction: direction,
            angle: angle,
            range: range,
            skillName: skill.name
        });
        
        const halfAngle = (angle / 2) * Math.PI / 180;
        
        // 检测扇形范围内的所有玩家
        for (let pid in players) {
            const player = players[pid];
            if (!player || player.isDead) continue;
            
            const dx = player.x - x;
            const dy = player.y - y;
            const dist = Math.hypot(dx, dy);
            
            // 检查距离
            if (dist > range) continue;
            
            // 检查角度
            const playerAngle = Math.atan2(dy, dx);
            let angleDiff = Math.abs(playerAngle - direction);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            
            if (angleDiff > halfAngle) continue;
            
            // 玩家在扇形内，造成伤害
            applyMonsterSkillEffect(monsterId, pid, skill);
        }
    } catch (e) {
        console.error('[MELEE_SKILL] 近战技能伤害检测错误:', e.message);
    }
}

/* =========================
   AOE技能伤害检测
========================= */
function applyAoeSkillDamage(monsterId, centerX, centerY, skill) {
    try {
        const monster = monsters[monsterId];
        if (!monster) return;
        
        const aoeRadius = skill.aoeRadius || 100;
        
        // 广播AOE爆发
        broadcastAll({
            type: 'aoe_explode',
            monsterId: monsterId,
            centerX: centerX,
            centerY: centerY,
            radius: aoeRadius,
            element: monster.element,
            skillName: skill.name
        });
        
        // 检测范围内的所有玩家（复制玩家ID列表避免迭代时修改）
        const playerIds = Object.keys(players);
        for (const pid of playerIds) {
            const player = players[pid];
            if (!player || player.isDead) continue;
            
            const dist = Math.hypot(player.x - centerX, player.y - centerY);
            if (dist <= aoeRadius) {
                // 玩家在AOE范围内，造成伤害
                applyMonsterSkillEffect(monsterId, pid, skill);
            }
        }
    } catch (e) {
        console.error('[AOE_SKILL] AOE技能伤害检测错误:', e.message);
    }
}

/* =========================
   AOE控制效果检测
========================= */
function applyAoeControlEffect(monsterId, centerX, centerY, skill) {
    try {
        const monster = monsters[monsterId];
        if (!monster) return;
        
        const aoeRadius = skill.aoeRadius || 80;
        
        // 广播AOE爆发
        broadcastAll({
            type: 'aoe_explode',
            monsterId: monsterId,
            centerX: centerX,
            centerY: centerY,
            radius: aoeRadius,
            element: monster.element,
            skillName: skill.name,
            isControl: true
        });
        
        // 检测范围内的所有玩家（复制玩家ID列表避免迭代时修改）
        const playerIds = Object.keys(players);
        for (const pid of playerIds) {
            const player = players[pid];
            if (!player || player.isDead) continue;
            
            const dist = Math.hypot(player.x - centerX, player.y - centerY);
            if (dist <= aoeRadius) {
                // 应用控制效果
                applyMonsterSkillEffect(monsterId, pid, skill);
            }
        }
    } catch (e) {
        console.error('[AOE_CONTROL] AOE控制效果检测错误:', e.message);
    }
}

/* =========================
   应用魂兽技能效果
========================= */
function applyMonsterSkillEffect(monsterId, targetPlayerId, skill) {
    try {
        const monster = monsters[monsterId];
        const player = players[targetPlayerId];
        
        // 安全检查
        if (!monster) {
            // 魂兽不存在
            return;
        }
        if (!player) {
            // 玩家不存在
            return;
        }
        if (player.isDead) {
            // 玩家已死亡
            return;
        }
        if (!skill) {
            // 技能不存在
            return;
        }
        
        switch (skill.type) {
            case 'attack':
            // 攻击技能：使用新的伤害计算公式
            const skillDamage = calculateMonsterSkillDamage(monster, skill);
            const playerDef = player.stats?.defense || 0;
            const actualDamage = Math.max(1, skillDamage - Math.floor(playerDef * 0.3));
            
            // 实际扣除玩家HP
            player.stats.hp -= actualDamage;
            if (player.stats.hp < 0) player.stats.hp = 0;
            
            if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                player.ws.send(JSON.stringify({
                    type: 'skill_damage',
                    damage: actualDamage,
                    hp: player.stats.hp,
                    maxHp: player.stats.maxHp,
                    skillName: skill.name,
                    monsterId: monsterId,
                    hasDoT: !!skill.dot,
                    dotDamage: skill.dot ? skill.dot.damage : 0,
                    dotDuration: skill.dot ? skill.dot.duration : 0
                }));
            }
            
            // 检查玩家死亡
            if (player.stats.hp <= 0) {
                handlePlayerDeath(targetPlayerId, monster.type, monster.level);
                return; // 停止后续处理
            }
            
            // 如果攻击技能带有控制效果（如地震的眩晕）
            if (skill.stun || skill.controlType) {
                const atkControlType = skill.controlType || 'stun';
                const atkControlDuration = skill.stun || skill.duration || 2000;
                
                player.isControlled = true;
                player.controlEndTime = Date.now() + atkControlDuration;
                player.controlType = atkControlType;
                
                if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                    player.ws.send(JSON.stringify({
                        type: 'control_applied',
                        skillName: skill.name,
                        controlType: atkControlType,
                        duration: atkControlDuration
                    }));
                }
                
                // 控制结束后清除状态
                setTimeout(() => {
                    if (players[targetPlayerId]) {
                        players[targetPlayerId].isControlled = false;
                        players[targetPlayerId].controlEndTime = 0;
                        players[targetPlayerId].controlType = null;
                        
                        if (players[targetPlayerId].ws && players[targetPlayerId].ws.readyState === WebSocket.OPEN) {
                            players[targetPlayerId].ws.send(JSON.stringify({
                                type: 'control_ended',
                                skillName: skill.name
                            }));
                        }
                    }
                }, atkControlDuration);
            }
            
            // 如果有持续伤害效果
            if (skill.dot) {
                const dotInterval = 1000; // 每秒造成伤害
                const ticks = Math.floor(skill.dot.duration / dotInterval);
                let currentTick = 0;
                // 计算DOT伤害（也使用新公式）
                const baseDotDmg = calculateMonsterSkillDamage(monster, { damage: skill.dot.damage });
                
                const dotTimer = setInterval(() => {
                    currentTick++;
                    const currentPlayer = players[targetPlayerId];
                    if (currentTick > ticks || !currentPlayer || currentPlayer.isDead || currentPlayer.stats.hp <= 0) {
                        clearInterval(dotTimer);
                        return;
                    }
                    
                    // 持续伤害 - 实际扣血
                    const dotDmg = Math.max(1, baseDotDmg - Math.floor((currentPlayer.stats.defense || 0) * 0.2));
                    currentPlayer.stats.hp -= dotDmg;
                    if (currentPlayer.stats.hp < 0) currentPlayer.stats.hp = 0;
                    
                    if (currentPlayer.ws && currentPlayer.ws.readyState === WebSocket.OPEN) {
                        currentPlayer.ws.send(JSON.stringify({
                            type: 'dot_damage',
                            damage: dotDmg,
                            hp: currentPlayer.stats.hp,
                            maxHp: currentPlayer.stats.maxHp,
                            skillName: skill.name
                        }));
                    }
                    
                    // 检查DOT致死
                    if (currentPlayer.stats.hp <= 0) {
                        handlePlayerDeath(targetPlayerId, monster.type, monster.level);
                        clearInterval(dotTimer);
                    }
                }, dotInterval);
            }
            break;
            
        case 'buff':
            // 增益技能：提升魂兽属性
            if (skill.effect) {
                // 临时保存原始属性
                if (!monster.originalStats) {
                    monster.originalStats = {
                        attack: monster.attack || 0,
                        defense: monster.defense || 0,
                        speed: monster.speed || 0
                    };
                }
                
                // 应用增益
                if (skill.effect.attack) {
                    monster.attack = (monster.attack || 0) + skill.effect.attack;
                }
                if (skill.effect.defense) {
                    monster.defense = (monster.defense || 0) + skill.effect.defense;
                }
                if (skill.effect.speed) {
                    monster.speed = (monster.speed || 0) + skill.effect.speed;
                }
                
                // 持续时间后恢复
                setTimeout(() => {
                    if (monster && monster.originalStats) {
                        monster.attack = monster.originalStats.attack;
                        monster.defense = monster.originalStats.defense;
                        monster.speed = monster.originalStats.speed;
                    }
                }, skill.duration || 5000);
            }
            break;
            
        case 'heal':
            // 治疗技能：恢复魂兽生命
            const healAmount = skill.heal || 50;
            monster.hp = Math.min(monster.maxHp, monster.hp + healAmount);
            
            // 如果有持续回血效果
            if (skill.effect && skill.effect.regen) {
                const regenInterval = 1000;
                const ticks = Math.floor((skill.duration || 5000) / regenInterval);
                let currentTick = 0;
                
                const regenTimer = setInterval(() => {
                    currentTick++;
                    if (currentTick > ticks || !monsters[monsterId]) {
                        clearInterval(regenTimer);
                        return;
                    }
                    
                    monster.hp = Math.min(monster.maxHp, monster.hp + skill.effect.regen);
                }, regenInterval);
            }
            break;
            
        case 'debuff':
            // 减益技能：降低玩家属性
            if (skill.effect && player.ws && player.ws.readyState === WebSocket.OPEN) {
                player.ws.send(JSON.stringify({
                    type: 'debuff_applied',
                    skillName: skill.name,
                    effect: skill.effect,
                    duration: skill.duration || 5000
                }));
            }
            break;
            
        case 'control':
            // 控制技能：眩晕、定身、禁锢等
            const controlType = skill.controlType || (skill.stun ? 'stun' : 'root');
            const controlDuration = skill.duration || skill.stun || 2000;
            
            // 设置玩家控制状态
            player.isControlled = true;
            player.controlEndTime = Date.now() + controlDuration;
            player.controlType = controlType;
            
            if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                player.ws.send(JSON.stringify({
                    type: 'control_applied',
                    skillName: skill.name,
                    controlType: controlType,
                    duration: controlDuration
                }));
            }
            
            // 控制结束后清除状态
            setTimeout(() => {
                if (players[targetPlayerId]) {
                    players[targetPlayerId].isControlled = false;
                    players[targetPlayerId].controlEndTime = 0;
                    players[targetPlayerId].controlType = null;
                    
                    if (players[targetPlayerId].ws && players[targetPlayerId].ws.readyState === WebSocket.OPEN) {
                        players[targetPlayerId].ws.send(JSON.stringify({
                            type: 'control_ended',
                            skillName: skill.name
                        }));
                    }
                }
            }, controlDuration);
            
            // 如果控制技能带伤害
            if (skill.damage) {
                const ctrlDamage = calculateMonsterSkillDamage(monster, skill);
                const ctrlActualDmg = Math.max(1, ctrlDamage - Math.floor((player.stats.defense || 0) * 0.3));
                player.stats.hp -= ctrlActualDmg;
                if (player.stats.hp < 0) player.stats.hp = 0;
                
                if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                    player.ws.send(JSON.stringify({
                        type: 'skill_damage',
                        damage: ctrlActualDmg,
                        hp: player.stats.hp,
                        maxHp: player.stats.maxHp,
                        skillName: skill.name,
                        monsterId: monsterId
                    }));
                }
                
                if (player.stats.hp <= 0) {
                    handlePlayerDeath(targetPlayerId, monster.type, monster.level);
                }
            }
            break;
            
        case 'summon':
            // 召唤技能：召唤小怪协助战斗
            // 暂时不实现，预留接口
            // 召唤技能
            break;
        }
    } catch (e) {
        console.error('[SKILL_EFFECT] 应用技能效果错误:', e.message, e.stack);
    }
}

/* =========================
   吸收魂骨
========================= */
function handleAbsorbSoulBone(playerId, boneIndex) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查索引是否有效
    if (boneIndex < 0 || boneIndex >= player.inventory.soulBones.length) {
        player.ws.send(JSON.stringify({
            type: 'absorb_result',
            success: false,
            message: '魂骨不存在'
        }));
        return;
    }
    
    const bone = player.inventory.soulBones[boneIndex];
    const part = bone.part;
    
    // 检查该部位是否已装备魂骨
    if (player.stats.soulBones[part]) {
        player.ws.send(JSON.stringify({
            type: 'absorb_result',
            success: false,
            message: `${part}部位已装备魂骨，无法再次吸收！`
        }));
        return;
    }
    
    // 计算魂骨属性加成
    const boneBonus = calculateBoneBonus(part, bone.boneType, bone.level || 1);
    const passive = getBonePassive(part, bone.boneType);
    
    // 吸收魂骨 - 保存完整信息
    player.stats.soulBones[part] = {
        level: bone.level || 1,
        boneType: bone.boneType,
        boneName: bone.boneName,
        rarity: bone.rarity || 'common',
        bonus: boneBonus,
        passive: passive,
        passiveCooldown: 0  // 被动技能冷却时间戳
    };
    
    // 应用属性加成到玩家
    if (boneBonus.maxHp) player.stats.maxHp += boneBonus.maxHp;
    if (boneBonus.maxMp) player.stats.maxMp += boneBonus.maxMp;
    if (boneBonus.attack) player.stats.attack = (player.stats.attack || 0) + boneBonus.attack;
    if (boneBonus.speed) player.stats.speed = (player.stats.speed || 0) + boneBonus.speed;
    
    // 从背包中移除
    player.inventory.soulBones.splice(boneIndex, 1);
    
    // 构建消息
    const partNames = {
        head: '头骨', torso: '躯干骨', leftArm: '左臂骨', 
        rightArm: '右臂骨', leftLeg: '左腿骨', rightLeg: '右腿骨'
    };
    const bonusText = Object.entries(boneBonus)
        .map(([k, v]) => `${k}+${v}`)
        .join(', ');
    const passiveName = passive ? passive.name : '无';
    
    // 通知玩家
    player.ws.send(JSON.stringify({
        type: 'absorb_result',
        success: true,
        message: `成功吸收${bone.boneName || partNames[part]}！\n属性加成: ${bonusText}\n被动技能: ${passiveName}`,
        part: part,
        bone: player.stats.soulBones[part],
        stats: player.stats,
        inventory: player.inventory
    }));
    
    // 吸收魂骨
}

/* =========================
   修炼系统 - 检查锻炼进度
========================= */
const TRAINING_CONFIG = {
    // HP锻炼：累计受伤+恢复达到阈值后，增加HP上限
    hpThreshold: 300,      // 每累计300点伤害+恢复
    hpBonusPerLevel: 5,    // 每次增加5点HP上限
    hpMaxBonus: 1000,       // 最大HP加成500
    
    // MP锻炼：累计消耗+恢复达到阈值后，增加MP上限
    mpThreshold: 200,      // 每累计200点MP消耗+恢复
    mpBonusPerLevel: 5,    // 每次增加5点MP上限
    mpMaxBonus: 1000,       // 最大MP加成300
    
    // 防御锻炼：累计受伤达到阈值后，增加防御
    defThreshold: 500,    // 每累计1000点伤害
    defBonusPerLevel: 1,   // 每次增加1点防御
    defMaxBonus: 100        // 最大防御加成50
};

function checkTrainingProgress(player, type) {
    if (!player.stats.training) return;
    
    const training = player.stats.training;
    let upgraded = false;
    let message = '';
    
    if (type === 'hp') {
        // HP锻炼：受伤+恢复的较小值作为有效锻炼量
        const effectiveTraining = Math.min(training.hpDamageAccum, training.hpHealAccum);
        const levelsEarned = Math.floor(effectiveTraining / TRAINING_CONFIG.hpThreshold);
        const newBonus = Math.min(levelsEarned * TRAINING_CONFIG.hpBonusPerLevel, TRAINING_CONFIG.hpMaxBonus);
        
        if (newBonus > training.hpBonus) {
            const gained = newBonus - training.hpBonus;
            training.hpBonus = newBonus;
            player.stats.maxHp = 100 + player.stats.level * 10 + training.hpBonus;
            upgraded = true;
            message = `体魄锻炼！HP上限+${gained}，当前加成:${training.hpBonus}/${TRAINING_CONFIG.hpMaxBonus}`;
            console.log('[TRAINING]', player.nickname, message);
        }
        
        // 防御锻炼：基于累计受伤
        const defLevels = Math.floor(training.hpDamageAccum / TRAINING_CONFIG.defThreshold);
        const newDefBonus = Math.min(defLevels * TRAINING_CONFIG.defBonusPerLevel, TRAINING_CONFIG.defMaxBonus);
        
        if (newDefBonus > training.defenseBonus) {
            const defGained = newDefBonus - training.defenseBonus;
            training.defenseBonus = newDefBonus;
            player.stats.defense = (player.stats.defense || 0) + defGained;
            message += ` 防御锻炼！防御+${defGained}，当前加成:${training.defenseBonus}/${TRAINING_CONFIG.defMaxBonus}`;
            // 防御锻炼
        }
    }
    
    if (type === 'mp') {
        // MP锻炼：消耗+恢复的较小值作为有效锻炼量
        const effectiveTraining = Math.min(training.mpUsedAccum, training.mpRegenAccum);
        const levelsEarned = Math.floor(effectiveTraining / TRAINING_CONFIG.mpThreshold);
        const newBonus = Math.min(levelsEarned * TRAINING_CONFIG.mpBonusPerLevel, TRAINING_CONFIG.mpMaxBonus);
        
        if (newBonus > training.mpBonus) {
            const gained = newBonus - training.mpBonus;
            training.mpBonus = newBonus;
            player.stats.maxMp = 100 + player.stats.level * 10 + training.mpBonus;
            upgraded = true;
            message = `精神锻炼！MP上限+${gained}，当前加成:${training.mpBonus}/${TRAINING_CONFIG.mpMaxBonus}`;
        }
    }
    
    // 通知玩家锻炼进度
    if (upgraded && player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(JSON.stringify({
            type: 'training_progress',
            message: message,
            training: training,
            maxHp: player.stats.maxHp,
            maxMp: player.stats.maxMp,
            defense: player.stats.defense
        }));
    }
}

/* =========================
   使用技能
========================= */

// 计算魂环等级加成系数
function calculateRingLevelMultiplier(soulRings) {
    if (!soulRings || soulRings.length === 0) return 1;
    
    let totalLevelBonus = 0;
    for (const ring of soulRings) {
        const ringLevel = ring.level || 1;
        // 每个魂环贡献: 基础0.06 + 
        // 修改为：基础0.06 + 每级0.002
        totalLevelBonus += 0.06 + (ringLevel - 1) * 0.003;
    }
    
    return 1 + totalLevelBonus;
}

// 计算玩家技能伤害
function calculatePlayerSkillDamage(player, skill) {
    const baseDamage = skill.damage || 50;
    const level = player.stats.level || 1;
    const spiritAttack = player.stats.soulSpirit ? player.stats.soulSpirit.baseStats.attack : 0;
    const soulRings = player.stats.soulRings || [];
    const boneAttack = player.stats.attack || 0; // 魂骨加成的攻击力
    
    // 伤害公式: 基础伤害 × (1 + 等级/100) × (1 + 武魂攻击/50) × 魂环等级系数 × (1 + 魂骨攻击/100)
    const levelMult = 1 + level / 100;
    const spiritMult = 1 + spiritAttack / 50;
    const ringMult = calculateRingLevelMultiplier(soulRings); // 根据魂环等级计算
    const boneMult = 1 + boneAttack / 100;
    
    const finalDamage = Math.floor(baseDamage * levelMult * spiritMult * ringMult * boneMult);
    
    // 伤害计算完成
    
    return finalDamage;
}

// 计算魂兽技能伤害
function calculateMonsterSkillDamage(monster, skill) {
    const baseDamage = skill.damage || 20;
    const level = monster.level || 10;
    const monsterAttack = monster.attack || 10;
    
    // 伤害公式: 基础伤害 × (1 + 等级/100) × (攻击力/40)
    const levelMult = 1 + level / 100;
    const attackMult = monsterAttack / 40; // 提高魂兽伤害系数（从50改为40）
    
    const finalDamage = Math.floor(baseDamage * levelMult * Math.max(1, attackMult));
    
    return finalDamage;
}

// 计算玩家治疗量
function calculatePlayerHealAmount(player, skill) {
    const baseHeal = skill.heal || skill.damage || 50;
    const level = player.stats.level || 1;
    const soulRings = player.stats.soulRings || [];
    
    // 治疗公式: 基础治疗 × (1 + 等级/100) × 魂环等级系数
    const levelMult = 1 + level / 100;
    const ringMult = calculateRingLevelMultiplier(soulRings); // 根据魂环等级计算
    
    return Math.floor(baseHeal * levelMult * ringMult);
}

function handleUseSkill(playerId, skillId, skillIndex, angle) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查技能是否存在
    if (!player.stats.skills || skillIndex >= player.stats.skills.length) {
        // 技能不存在
        return;
    }
    
    const skill = player.stats.skills[skillIndex];
    if (skill.id !== skillId) {
        // 技能ID不匹配
        return;
    }
    
    // 检查MP（头骨可能减少MP消耗）
    let mpCost = skill.mpCost || 20;
    if (player.stats.soulBones && player.stats.soulBones.head) {
        mpCost = Math.floor(mpCost * 0.8); // 头骨减少20%MP消耗
    }
    
    if (player.stats.mp < mpCost) {
        player.ws.send(JSON.stringify({
            type: 'skill_result',
            success: false,
            message: 'MP不足'
        }));
        return;
    }
    
    // 扣除MP
    player.stats.mp -= mpCost;
    
    // 修炼系统：累计消耗的MP
    if (player.stats.training) {
        player.stats.training.mpUsedAccum += mpCost;
    }
    
    // 根据技能类型执行效果
    let targets = [];
    let damage = 0;
    
    switch (skill.type) {
        case 'attack':
            // 攻击技能：计算实际伤害
            damage = calculatePlayerSkillDamage(player, skill);
            const range = skill.range || 100;
            const aoe = skill.aoe || false;
            const visual = skill.visual || 'melee';
            
            // 如果是远程弹丸技能，向指定方向发射弹丸
            if (visual === 'projectile' && range > 60) {
                // 发射弹丸（向指定方向）
                const projectileId = `player_proj_${playerId}_${Date.now()}`;
                const projectileSpeed = 500;
                const projectileRange = range * 1.5; // 弹丸飞行距离
                
                // 计算目标位置（基于角度和范围），如果没有角度则使用玩家朝向
                const shootAngle = (angle !== undefined && angle !== null) ? angle : (player.direction || 0);
                const targetX = player.x + Math.cos(shootAngle) * projectileRange;
                const targetY = player.y + Math.sin(shootAngle) * projectileRange;
                
                broadcastAll({
                    type: 'player_projectile',
                    playerId: playerId,
                    projectileId: projectileId,
                    skill: { name: skill.name, element: skill.element, visual: visual, damage: damage },
                    startX: player.x,
                    startY: player.y,
                    targetX: targetX,
                    targetY: targetY,
                    speed: projectileSpeed
                });
                
                // 模拟弹丸飞行并检测碰撞
                simulatePlayerProjectile(projectileId, playerId, player.x, player.y, targetX, targetY, projectileSpeed, skill, damage);
                
                // 发射远程技能
            } else {
                // 近战或AOE技能：直接造成伤害
                for (let mid in monsters) {
                    const monster = monsters[mid];
                    const dist = Math.hypot(player.x - monster.x, player.y - monster.y);
                    
                    if (dist <= range) {
                        // 考虑怪物防御
                        const monsterDef = monster.defense || 0;
                        const actualDamage = Math.max(1, damage - Math.floor(monsterDef * 0.3));
                        monster.hp -= actualDamage;
                        targets.push({ id: mid, damage: actualDamage });
                        
                        // 如果不是AOE，只攻击一个目标
                        if (!aoe) break;
                    }
                }
                
                // 广播技能效果
                broadcastAll({
                    type: 'skill_effect',
                    playerId: playerId,
                    skillId: skillId,
                    skillType: skill.type,
                    visual: visual,
                    targets: targets.map(t => t.id),
                    damage: damage,
                    x: player.x,
                    y: player.y,
                    range: range,
                    aoe: aoe,
                    aoeRadius: skill.aoeRadius,
                    element: skill.element
                });
                
                // 使用攻击技能
            }
            break;
            
        case 'buff':
            // 增益技能：暂时提升属性
            if (skill.effect) {
                // 保存原始属性
                if (!player.originalStats) {
                    player.originalStats = {
                        attack: player.stats.attack || 0,
                        defense: player.stats.defense || 0,
                        speed: player.stats.speed || 0
                    };
                }
                
                // 应用增益（根据等级放大效果）
                const buffMult = 1 + (player.stats.level || 1) / 100;
                if (skill.effect.attack) {
                    player.stats.attack = (player.stats.attack || 0) + Math.floor(skill.effect.attack * buffMult);
                }
                if (skill.effect.defense) {
                    player.stats.defense = (player.stats.defense || 0) + Math.floor(skill.effect.defense * buffMult);
                }
                if (skill.effect.speed) {
                    player.stats.speed = (player.stats.speed || 0) + Math.floor(skill.effect.speed * buffMult);
                }
                
                // 持续时间后恢复
                const duration = skill.duration || 5000;
                setTimeout(() => {
                    if (players[playerId] && player.originalStats) {
                        player.stats.attack = player.originalStats.attack;
                        player.stats.defense = player.originalStats.defense;
                        player.stats.speed = player.originalStats.speed;
                        player.originalStats = null;
                        
                        // 通知玩家buff结束
                        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                            player.ws.send(JSON.stringify({
                                type: 'buff_ended',
                                skillName: skill.name
                            }));
                        }
                    }
                }, duration);
            }
            
            broadcastAll({
                type: 'skill_effect',
                playerId: playerId,
                skillId: skillId,
                skillType: skill.type,
                duration: skill.duration || 5000,
                x: player.x,
                y: player.y,
                element: skill.element
            });
            // 使用增益技能
            break;
            
        case 'heal':
            // 治疗技能：计算实际治疗量
            const healAmount = calculatePlayerHealAmount(player, skill);
            player.stats.hp = Math.min(player.stats.hp + healAmount, player.stats.maxHp);
            
            broadcastAll({
                type: 'skill_effect',
                playerId: playerId,
                skillId: skillId,
                skillType: skill.type,
                healAmount: healAmount,
                x: player.x,
                y: player.y,
                element: skill.element
            });
            // 使用治疗技能
            break;
            
        default:
            // 其他技能类型
            broadcastAll({
                type: 'skill_effect',
                playerId: playerId,
                skillId: skillId,
                skillType: skill.type,
                x: player.x,
                y: player.y,
                element: skill.element
            });
            // 使用技能
            break;
    }
    
    // 发送结果给玩家
    player.ws.send(JSON.stringify({
        type: 'skill_result',
        success: true,
        mp: player.stats.mp,
        hp: player.stats.hp
    }));
    
    // 检查怪物是否死亡
    for (let mid of targets) {
        if (monsters[mid] && monsters[mid].hp <= 0) {
            handleMonsterDeath(playerId, mid);
        }
    }
}

/* =========================
   怪物死亡处理
========================= */
function handleMonsterDeath(playerId, targetId) {
    const player = players[playerId];
    const monster = monsters[targetId];
    
    if (!player || !monster) return;
    
    // 检查是否在瓶颈期
    const isBottleneck = (player.stats.level % 10 === 0 && player.stats.level > 0);
    const ringCount = player.stats.soulRings ? player.stats.soulRings.length : 0;
    const expectedRings = player.stats.level / 10;
    
    // 如果在瓶颈期且魂环数量不足，不给经验
    if (isBottleneck && ringCount < expectedRings) {
        player.ws.send(JSON.stringify({
            type: 'exp_gain',
            gained: 0,
            exp: player.stats.exp,
            level: player.stats.level,
            maxExp: player.stats.maxExp,
            levelUp: false,
            bottleneck: true,
            message: '瓶颈期！需要吸收魂环才能继续升级'
        }));
    } else {
        // 经验奖励
        const expGain = 200 + Math.floor(Math.random() * 10);
        player.stats.exp += expGain;

        let levelUp = false;
        while (player.stats.exp >= player.stats.maxExp) {
            player.stats.level++;
            player.stats.exp -= player.stats.maxExp;
            player.stats.maxExp = Math.floor(player.stats.maxExp * 1.5);
            player.stats.maxHp += 20;
            player.stats.hp = player.stats.maxHp;
            player.stats.maxMp += 10;
            player.stats.mp = player.stats.maxMp;
            levelUp = true;
        }

        // 发送经验更新
        player.ws.send(JSON.stringify({
            type: 'exp_gain',
            gained: expGain,
            exp: player.stats.exp,
            level: player.stats.level,
            maxExp: player.stats.maxExp,
            levelUp: levelUp
        }));
    }

    // 必定掉落魂环
    const ringId = 'ring_' + Date.now();
    const beastLevel = monster.level || 10;
    const beastType = targetId.split('_')[0] + '_' + targetId.split('_')[1];
    
    const beastConfig = SOUL_BEASTS[beastType];
    const beastElement = beastConfig ? beastConfig.element : 'fire';
    
    const ring = generateSoulRingDrop(beastType, beastLevel, beastElement);
    ring.id = ringId;
    ring.x = monster.x;
    ring.y = monster.y;
    
    const randomSkill = getRandomSkill(beastType, beastLevel);
    ring.skill = randomSkill ? randomSkill.name : '基础攻击';
    ring.skillData = randomSkill;
    
    ring.spawnTime = Date.now();
    dropItems[ringId] = ring;
    
    broadcastAll({
        type: 'item_drop',
        item: ring
    });
    
    setTimeout(() => {
        if (dropItems[ringId]) {
            delete dropItems[ringId];
            broadcastAll({
                type: 'item_remove',
                itemId: ringId
            });
        }
    }, 60000);
    
    // 掉落肉（数量根据等级随机）
    const monsterLevel = monster.level || 1;
    const baseMeat = 1;
    const levelBonus = Math.floor(monsterLevel / 20);
    const randomBonus = Math.random() < 0.5 ? 1 : 0;
    const meatAmount = baseMeat + levelBonus + randomBonus;
    
    for (let i = 0; i < meatAmount; i++) {
        const meatId = 'meat_' + Date.now() + '_' + i;
        const meat = {
            id: meatId,
            x: monster.x + 20 + (i * 15),
            y: monster.y + (i % 2 === 0 ? -10 : 10),
            type: 'meat',
            value: 5,
            spawnTime: Date.now()
        };
        dropItems[meatId] = meat;
        
        broadcastAll({
            type: 'item_drop',
            item: meat
        });
        
        setTimeout(() => {
            if (dropItems[meatId]) {
                delete dropItems[meatId];
                broadcastAll({
                    type: 'item_remove',
                    itemId: meatId
                });
            }
        }, 180000);
    }
    
    // 掉落魂骨（5%概率，Boss 50%概率）
    const boneDropChance = monster.isBoss ? 0.5 : 0.01;
    if (Math.random() < boneDropChance) {
        const boneId = 'bone_' + Date.now();
        const part = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'][Math.floor(Math.random() * 6)];
        const boneConfig = getRandomBoneForPart(part);
        
        const bone = {
            id: boneId,
            x: monster.x - 20,
            y: monster.y,
            type: 'soulBone',
            part: part,
            boneType: boneConfig ? boneConfig.id : null,
            boneName: boneConfig ? boneConfig.name : SOUL_BONES[part].name,
            rarity: boneConfig ? boneConfig.rarity : 'common',
            passive: boneConfig ? boneConfig.passive : null,
            level: beastLevel,
            spawnTime: Date.now()
        };
        dropItems[boneId] = bone;
        
        broadcastAll({
            type: 'item_drop',
            item: bone
        });
        
        // 掉落魂骨
        
        setTimeout(() => {
            if (dropItems[boneId]) {
                delete dropItems[boneId];
                broadcastAll({
                    type: 'item_remove',
                    itemId: boneId
                });
            }
        }, 180000);
    }

    // 删除怪物
    delete monsters[targetId];
    broadcastAll({
        type: 'monster_died',
        monsterId: targetId
    });
}

/* =========================
   玩家死亡处理 - 永久死亡，销户存档
========================= */
function handlePlayerDeath(playerId, killerType, killerLevel) {
    try {
        const player = players[playerId];
        if (!player) return;
        
        // 防止重复处理
        if (player.isDead) return;
        player.isDead = true;
        
        const nickname = player.nickname || 'unknown';
        const playerWs = player.ws;
        const playerX = player.x || 0;
        const playerY = player.y || 0;
        const playerStats = player.stats || {};
        const playerInventory = player.inventory || {};
        
        console.log('[DEATH] 玩家', nickname, '被', killerType, 'Lv', killerLevel, '击杀 - 永久死亡');
        
        // 1. 更新玩家数据到最新状态
        try {
            playerDataManager.updatePlayer(nickname, {
                position: { x: playerX, y: playerY },
                stats: playerStats,
                inventory: playerInventory
            });
        } catch (e) {
            console.error('[DEATH] 更新玩家数据失败:', e.message);
        }
        
        // 2. 存档到死亡玩家文件
        let archiveId = 'none';
        try {
            const archiveResult = playerDataManager.archiveDeadPlayer(nickname, {
                killedBy: killerType || 'unknown',
                killerLevel: killerLevel || 0,
                location: { x: playerX, y: playerY }
            });
            if (archiveResult) {
                archiveId = archiveResult;
                console.log('[DEATH] 玩家', nickname, '已存档，ID:', archiveId);
            }
        } catch (e) {
            console.error('[DEATH] 存档失败:', e.message);
        }
        
        // 3. 发送永久死亡消息
        try {
            if (playerWs && playerWs.readyState === WebSocket.OPEN) {
                playerWs.send(JSON.stringify({
                    type: 'player_permanent_death',
                    killedBy: killerType || 'unknown',
                    killerLevel: killerLevel || 0,
                    archiveId: archiveId
                }));
            }
        } catch (e) {
            console.error('[DEATH] 发送消息失败:', e.message);
        }
        
        // 4. 广播玩家离开
        try {
            broadcast({
                type: 'player_leave',
                id: playerId
            }, playerWs);
        } catch (e) {
            console.error('[DEATH] 广播失败:', e.message);
        }
        
        // 5. 从在线玩家列表中移除
        delete players[playerId];
        
        console.log('[DEATH] 玩家', nickname, '已从游戏中移除');
    } catch (error) {
        console.error('[DEATH] 处理死亡时发生错误:', error.message, error.stack);
    }
}

/* =========================
   广播给所有人
========================= */
function broadcastAll(data) {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}
