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
const { generateRandomSoulSpirit, WEAPON_SPIRITS, BEAST_SPIRITS } = require('../shared/config/soulSpirits.js');
const { MAP_AREAS, getAreaByPosition, isInSafeZone, calculateBoneDropChance } = require('../shared/config/maps.js');
const { 
    calculateAbsorbSuccessRate,
    calculateAbsorbPillBonus,
    isAtBottleneck,
    calculatePlayerStats,
    calculateExpRequired,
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

/* =========================
   武魂斗魂场系统
========================= */
// 竞技场房间 { roomId: { hostId, redTeam: [], blueTeam: [], state: 'waiting'|'fighting', invites: {} } }
let arenaRooms = {};
// 竞技场战绩记录 [{ winner, loser, winnerLevel, loserLevel, timestamp }]
let arenaRecords = [];
// 加载保存的战绩
const savedArenaRecords = playerDataManager.loadArenaRecords ? playerDataManager.loadArenaRecords() : [];
if (savedArenaRecords && savedArenaRecords.length > 0) {
    arenaRecords = savedArenaRecords;
    console.log('[INIT] 加载竞技场战绩:', arenaRecords.length, '条');
}

// 竞技场地图配置（地图下移1000，避免被城镇挡住）
const ARENA_MAP = {
    width: 2000,
    height: 2000,
    offsetY: 1000,  // Y轴偏移量
    tileSize: 3000, // 瓦片铺设范围
    redSpawn: { x: 300, y: 1000 + 1000 },   // 加上偏移
    blueSpawn: { x: 1700, y: 1000 + 1000 }  // 加上偏移
};
const readline = require('readline');
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

console.log('[GM] 控制台命令已启用，输入 help 查看命令列表');

rl.on('line', (input) => {
    const args = input.trim().split(' ');
    const cmd = args[0].toLowerCase();
    
    switch (cmd) {
        case 'help':
            console.log('=== GM命令列表 ===');
            console.log('help                    - 显示帮助');
            console.log('list                    - 列出在线玩家');
            console.log('reload <昵称>           - 重载玩家数据');
            console.log('gold <昵称> <数量>      - 设置金币');
            console.log('level <昵称> <等级>     - 设置等级');
            console.log('hp <昵称> <数值>        - 设置HP/MaxHP');
            console.log('mp <昵称> <数值>        - 设置MP/MaxMP');
            console.log('attack <昵称> <数值>    - 设置攻击力');
            console.log('exp <昵称> <数值>       - 增加经验');
            console.log('meat <昵称> <数量>      - 给予肉');
            console.log('potion <昵称> <数量>    - 给予药水');
            console.log('save                    - 手动保存所有数据');
            console.log('tp <昵称> <x> <y>       - 传送玩家');
            console.log('kick <昵称>             - 踢出玩家');
            console.log('fixskills <昵称>        - 修复玩家技能');
            console.log('==================');
            break;
            
        case 'list':
            console.log('=== 在线玩家 ===');
            for (let pid in players) {
                const p = players[pid];
                console.log(`  ${p.nickname || '未知'} - Lv${p.stats?.level || 1} HP:${p.stats?.hp || 0} 位置:(${Math.round(p.x)},${Math.round(p.y)})`);
            }
            console.log(`总计: ${Object.keys(players).length} 人`);
            break;
            
        case 'reload': {
            const nickname = args[1];
            if (!nickname) {
                console.log('[GM] 用法: reload <昵称>');
                break;
            }
            const reloaded = playerDataManager.hotReloadPlayer(nickname);
            if (reloaded) {
                // 找到在线玩家并更新
                for (let pid in players) {
                    if (players[pid].nickname === nickname) {
                        players[pid].stats = reloaded.stats || players[pid].stats;
                        players[pid].inventory = reloaded.inventory || players[pid].inventory;
                        syncPlayerData(pid);
                        console.log(`[GM] 已重载并同步: ${nickname}`);
                        break;
                    }
                }
            } else {
                console.log(`[GM] 找不到玩家: ${nickname}`);
            }
            break;
        }
        
        case 'gold': {
            const [, nickname, amount] = args;
            if (!nickname || !amount) {
                console.log('[GM] 用法: gold <昵称> <数量>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].inventory.gold = parseInt(amount);
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 金币设为 ${amount}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'level': {
            const [, nickname, level] = args;
            if (!nickname || !level) {
                console.log('[GM] 用法: level <昵称> <等级>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                const newLevel = parseInt(level);
                players[pid].stats.level = newLevel;
                players[pid].stats.maxHp = 100 + (newLevel - 1) * 20;
                players[pid].stats.maxMp = 100 + (newLevel - 1) * 10;
                players[pid].stats.hp = players[pid].stats.maxHp;
                players[pid].stats.mp = players[pid].stats.maxMp;
                players[pid].stats.maxExp = newLevel * 100;
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 等级设为 ${newLevel}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'hp': {
            const [, nickname, value] = args;
            if (!nickname || !value) {
                console.log('[GM] 用法: hp <昵称> <数值>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                const hp = parseInt(value);
                players[pid].stats.maxHp = hp;
                players[pid].stats.hp = hp;
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} HP设为 ${hp}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'mp': {
            const [, nickname, value] = args;
            if (!nickname || !value) {
                console.log('[GM] 用法: mp <昵称> <数值>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                const mp = parseInt(value);
                players[pid].stats.maxMp = mp;
                players[pid].stats.mp = mp;
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} MP设为 ${mp}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'attack': {
            const [, nickname, value] = args;
            if (!nickname || !value) {
                console.log('[GM] 用法: attack <昵称> <数值>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].stats.attack = parseInt(value);
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 攻击力设为 ${value}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'exp': {
            const [, nickname, value] = args;
            if (!nickname || !value) {
                console.log('[GM] 用法: exp <昵称> <数值>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].stats.exp += parseInt(value);
                // 检查升级
                while (players[pid].stats.exp >= players[pid].stats.maxExp) {
                    players[pid].stats.exp -= players[pid].stats.maxExp;
                    players[pid].stats.level++;
                    players[pid].stats.maxExp = players[pid].stats.level * 100;
                    players[pid].stats.maxHp = 100 + (players[pid].stats.level - 1) * 20;
                    players[pid].stats.maxMp = 100 + (players[pid].stats.level - 1) * 10;
                }
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 增加 ${value} 经验`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'meat': {
            const [, nickname, amount] = args;
            if (!nickname || !amount) {
                console.log('[GM] 用法: meat <昵称> <数量>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].inventory.meat = (players[pid].inventory.meat || 0) + parseInt(amount);
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 获得 ${amount} 块肉`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'potion': {
            const [, nickname, amount] = args;
            if (!nickname || !amount) {
                console.log('[GM] 用法: potion <昵称> <数量>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].inventory.potions = (players[pid].inventory.potions || 0) + parseInt(amount);
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 获得 ${amount} 瓶药水`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'tp': {
            const [, nickname, x, y] = args;
            if (!nickname || !x || !y) {
                console.log('[GM] 用法: tp <昵称> <x> <y>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                players[pid].x = parseInt(x);
                players[pid].y = parseInt(y);
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 传送到 (${x}, ${y})`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'kick': {
            const nickname = args[1];
            if (!nickname) {
                console.log('[GM] 用法: kick <昵称>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid] && players[pid].ws) {
                players[pid].ws.close();
                console.log(`[GM] 已踢出: ${nickname}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
        
        case 'save':
            console.log('[GM] 手动保存中...');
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
            playerDataManager.saveShopData(shopInventory);
            playerDataManager.saveMonstersData(monsters);
            console.log('[GM] 保存完成');
            break;
        
        case 'fixskills': {
            // 修复玩家技能：为每个魂环重新分配技能
            const nickname = args[1];
            if (!nickname) {
                console.log('[GM] 用法: fixskills <昵称>');
                break;
            }
            const pid = findPlayerByNickname(nickname);
            if (pid && players[pid]) {
                const player = players[pid];
                const oldSkillCount = player.stats.skills.length;
                
                // 清空现有技能
                player.stats.skills = [];
                
                // 为每个魂环重新分配技能
                player.stats.soulRings.forEach((ring, index) => {
                    const beastType = ring.beastId;
                    if (BEAST_SKILLS[beastType]) {
                        const beastSkills = BEAST_SKILLS[beastType].skills;
                        if (beastSkills && beastSkills.length > 0) {
                            // 找出该魂兽已解锁的技能数量
                            const unlockedFromThisBeast = player.stats.skills.filter(s => s.beastType === beastType).length;
                            
                            if (unlockedFromThisBeast < beastSkills.length) {
                                const newSkill = {
                                    ...beastSkills[unlockedFromThisBeast],
                                    ringIndex: index,
                                    beastType: beastType,
                                    element: ring.element
                                };
                                player.stats.skills.push(newSkill);
                            } else {
                                // 强化版技能
                                const randomSkill = beastSkills[Math.floor(Math.random() * beastSkills.length)];
                                const enhancedSkill = {
                                    ...randomSkill,
                                    id: randomSkill.id + '_' + (index + 1),
                                    name: randomSkill.name + '·强',
                                    damage: randomSkill.damage ? Math.floor(randomSkill.damage * 1.3) : undefined,
                                    ringIndex: index,
                                    beastType: beastType,
                                    element: ring.element
                                };
                                player.stats.skills.push(enhancedSkill);
                            }
                        }
                    } else {
                        // 通用技能
                        const genericSkill = {
                            id: 'soul_strike_' + (index + 1),
                            name: '魂力冲击',
                            type: 'attack',
                            damage: 20 + (index + 1) * 5,
                            range: 60,
                            cooldown: 3000,
                            visual: 'projectile',
                            ringIndex: index,
                            beastType: beastType,
                            element: ring.element,
                            description: '释放魂力攻击敌人'
                        };
                        player.stats.skills.push(genericSkill);
                    }
                });
                
                syncPlayerData(pid);
                console.log(`[GM] ${nickname} 技能已修复: ${oldSkillCount} -> ${player.stats.skills.length}`);
            } else {
                console.log(`[GM] 玩家不在线: ${nickname}`);
            }
            break;
        }
            
        default:
            if (cmd) {
                console.log(`[GM] 未知命令: ${cmd}，输入 help 查看帮助`);
            }
    }
});

// 根据昵称查找玩家ID
function findPlayerByNickname(nickname) {
    for (let pid in players) {
        if (players[pid].nickname === nickname) {
            return pid;
        }
    }
    return null;
}

// 同步玩家数据到客户端
function syncPlayerData(pid) {
    const player = players[pid];
    if (player && player.ws && player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(JSON.stringify({
            type: 'full_sync',
            stats: player.stats,
            inventory: player.inventory,
            x: player.x,
            y: player.y
        }));
    }
}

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
            
            // 更新武魂配置（确保使用最新的transformBonus等配置）
            if (soulSpirit && soulSpirit.id) {
                const allSpirits = { ...WEAPON_SPIRITS, ...BEAST_SPIRITS };
                const latestConfig = allSpirits[soulSpirit.id];
                if (latestConfig) {
                    // 更新transformBonus为最新配置
                    soulSpirit.transformBonus = latestConfig.transformBonus;
                    // 也可以更新其他可能变化的配置
                    soulSpirit.baseStats = latestConfig.baseStats;
                    console.log('[LOGIN] 更新武魂配置:', soulSpirit.id, 'transformBonus:', JSON.stringify(latestConfig.transformBonus));
                }
            }
            
            stats = savedData.stats;
            // 确保stats.soulSpirit也更新了
            stats.soulSpirit = soulSpirit;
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
            // 确保attack字段存在（兼容旧数据）
            if (stats.attack === undefined) {
                // 重新计算攻击力
                const calcStats = calculatePlayerStats(
                    stats.level,
                    stats.soulSpirit,
                    stats.soulRings,
                    stats.soulBones,
                    stats.training
                );
                stats.attack = calcStats.attack;
            }
            // 确保speed字段存在
            if (stats.speed === undefined) {
                stats.speed = stats.soulSpirit?.baseStats?.speed || 0;
            }
            inventory = savedData.inventory;
            position = savedData.position || { x: 0, y: 0 };
            // 加载技能
        } else {
            // 创建新玩家
            // 创建新玩家
            soulSpirit = generateRandomSoulSpirit();
            
            // 计算初始攻击力（基于武魂）
            const initialAttack = 10 + (soulSpirit.baseStats?.attack || 0);
            
            stats = {
                level: 1,
                exp: 0,
                maxExp: 100,
                hp: 100,
                maxHp: 100,
                mp: 100,
                maxMp: 100,
                attack: initialAttack,  // 初始攻击力
                defense: 0,
                speed: soulSpirit.baseStats?.speed || 0,  // 初始速度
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
                    soulRings: players[pid].stats.soulRings,
                    isTraining: players[pid].isTraining || false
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
            soulRings: players[id].stats.soulRings,
            isTraining: false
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

            // 使用区域广播，只通知附近玩家（优化性能）
            broadcastInRange({
                type: 'player_move',
                id: id,
                x: data.x,
                y: data.y
            }, data.x, data.y, id);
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
                // 通知自己
                player.ws.send(JSON.stringify({
                    type: 'training_status',
                    isTraining: player.isTraining
                }));
                // 广播给所有其他玩家
                broadcast({
                    type: 'player_training',
                    playerId: id,
                    isTraining: player.isTraining
                }, id);
            }
        }
        
        // 变身开关（仅兽武魂可用）
        if (data.type === 'toggle_transform') {
            const player = players[id];
            if (player && player.stats.soulSpirit && player.stats.soulSpirit.type === 'beast') {
                player.isTransformed = !player.isTransformed;
                
                // 先计算基础属性（不含变身加成）
                const baseStats = calculatePlayerStats(
                    player.stats.level,
                    player.stats.soulSpirit,
                    player.stats.soulRings,
                    player.stats.soulBones,
                    player.stats.training
                );
                
                // 计算变身加成（百分比）
                const transformBonus = player.stats.soulSpirit.transformBonus || {};
                console.log('[TRANSFORM DEBUG] transformBonus:', JSON.stringify(transformBonus));
                
                let newAttack = baseStats.attack;
                let newDefense = baseStats.defense;
                let newSpeed = player.stats.soulSpirit.baseStats.speed || 0;
                let newMaxHp = baseStats.maxHp;
                
                if (player.isTransformed) {
                    // 应用百分比变身加成
                    if (transformBonus.attackPercent) {
                        newAttack = Math.floor(baseStats.attack * (1 + transformBonus.attackPercent / 100));
                    }
                    if (transformBonus.defensePercent) {
                        newDefense = Math.floor(baseStats.defense * (1 + transformBonus.defensePercent / 100));
                    }
                    if (transformBonus.speedPercent) {
                        newSpeed = Math.floor(newSpeed * (1 + transformBonus.speedPercent / 100));
                    }
                    // 如果有HP百分比加成，增加最大HP并恢复该数值
                    if (transformBonus.hpPercent) {
                        const hpBonus = Math.floor(baseStats.maxHp * transformBonus.hpPercent / 100);
                        newMaxHp = baseStats.maxHp + hpBonus;
                        player.stats.maxHp = newMaxHp;
                        player.stats.hp = Math.min(player.stats.hp + hpBonus, newMaxHp);
                    }
                    console.log('[TRANSFORM]', player.nickname, '变身为', player.stats.soulSpirit.name, 
                        '攻击:', baseStats.attack, '->', newAttack,
                        '防御:', baseStats.defense, '->', newDefense);
                } else {
                    // 解除变身，恢复基础属性
                    player.stats.maxHp = baseStats.maxHp;
                    if (player.stats.hp > baseStats.maxHp) {
                        player.stats.hp = baseStats.maxHp;
                    }
                    console.log('[TRANSFORM]', player.nickname, '解除变身');
                }
                
                // 更新玩家属性
                player.stats.attack = newAttack;
                player.stats.defense = newDefense;
                player.stats.speed = newSpeed;
                
                // 通知自己
                player.ws.send(JSON.stringify({
                    type: 'transform_status',
                    isTransformed: player.isTransformed,
                    stats: {
                        attack: newAttack,
                        defense: newDefense,
                        speed: newSpeed,
                        hp: player.stats.hp,
                        maxHp: player.stats.maxHp
                    }
                }));
                
                // 广播给所有其他玩家
                broadcast({
                    type: 'player_transform',
                    playerId: id,
                    isTransformed: player.isTransformed,
                    spiritId: player.stats.soulSpirit.id
                }, id);
            }
        }
        
        // 翻滚闪避
        if (data.type === 'dodge_roll') {
            handleDodgeRoll(id, data.angle);
        }
        
        // 救援濒死玩家
        if (data.type === 'rescue_player') {
            handleRescuePlayer(id, data.dyingPlayerId);
        }
        
        // 请求SOS（濒死玩家点击求救按钮）
        if (data.type === 'request_sos') {
            const player = players[id];
            if (player && player.isDying) {
                console.log('[SOS] 玩家', player.nickname, '发送求救信号');
                // 再次广播SOS给所有玩家
                broadcastAll({
                    type: 'player_sos',
                    dyingPlayerId: id,
                    nickname: player.nickname || 'unknown',
                    x: player.x,
                    y: player.y,
                    killedBy: player.dyingKiller || 'unknown'
                });
            }
        }
        
        // 放弃濒死状态（直接死亡）
        if (data.type === 'give_up_dying') {
            const player = players[id];
            if (player && player.isDying) {
                console.log('[DYING] 玩家', player.nickname, '放弃挣扎');
                executeRealDeath(id, player.dyingKiller, player.dyingKillerLevel);
            }
        }

        // 吸收魂骨
        if (data.type === 'absorb_soul_bone') {
            handleAbsorbSoulBone(id, data.boneIndex);
        }
        
        // === 交易系统 ===
        
        // 发起交易请求
        if (data.type === 'trade_request') {
            handleTradeRequest(id, data.targetPlayerId);
        }
        
        // 响应交易请求
        if (data.type === 'trade_response') {
            handleTradeResponse(id, data.fromPlayerId, data.accepted);
        }
        
        // 更新交易内容
        if (data.type === 'trade_update') {
            handleTradeUpdate(id, data.offer);
        }
        
        // 确认交易
        if (data.type === 'trade_confirm') {
            handleTradeConfirm(id);
        }
        
        // 取消交易
        if (data.type === 'trade_cancel') {
            handleTradeCancel(id);
        }
        
        // === 竞技场系统 ===
        
        // 获取竞技场战绩
        if (data.type === 'arena_get_records') {
            ws.send(JSON.stringify({
                type: 'arena_records',
                records: arenaRecords.slice(-20).reverse() // 最近20条，倒序
            }));
        }
        
        // 创建竞技场房间
        if (data.type === 'arena_create') {
            handleArenaCreate(id);
        }
        
        // 邀请玩家进入竞技场
        if (data.type === 'arena_invite') {
            handleArenaInvite(id, data.targetPlayerId);
        }
        
        // 响应竞技场邀请
        if (data.type === 'arena_invite_response') {
            handleArenaInviteResponse(id, data.roomId, data.accepted);
        }
        
        // 切换队伍
        if (data.type === 'arena_switch_team') {
            handleArenaSwitchTeam(id, data.team);
        }
        
        // 开始竞技场战斗
        if (data.type === 'arena_start') {
            handleArenaStart(id);
        }
        
        // 离开竞技场
        if (data.type === 'arena_leave') {
            handleArenaLeave(id);
        }
        
        // 竞技场内移动
        if (data.type === 'arena_move') {
            handleArenaMove(id, data.x, data.y);
        }
        
        // 竞技场内攻击
        if (data.type === 'arena_attack') {
            handleArenaAttack(id, data.targetId);
        }
        
        // 竞技场内使用技能
        if (data.type === 'arena_skill') {
            handleArenaSkill(id, data.skillId, data.skillIndex, data.angle);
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

        // 取消进行中的交易
        if (players[id] && players[id].currentTradeId) {
            cancelTradeById(players[id].currentTradeId, '对方已离线');
        }
        
        // 离开竞技场
        if (players[id] && players[id].arenaRoomId) {
            handleArenaLeave(id);
        }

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
   区域广播函数（只发给指定范围内的玩家）
   用于移动、攻击等高频消息，减少网络负载
========================= */
const BROADCAST_RANGE = 1500; // 广播范围（像素）

function broadcastInRange(data, x, y, exceptId) {
    const rangeSquared = BROADCAST_RANGE * BROADCAST_RANGE;
    
    for (let pid in players) {
        if (pid === exceptId) continue;
        
        const player = players[pid];
        if (!player || !player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
        
        // 计算距离（使用平方避免开方运算）
        const dx = player.x - x;
        const dy = player.y - y;
        const distSquared = dx * dx + dy * dy;
        
        if (distSquared <= rangeSquared) {
            player.ws.send(JSON.stringify(data));
        }
    }
}

/* =========================
   广播给所有玩家（包括自己，用于全局消息）
========================= */
function broadcastAll(data) {
    for (let pid in players) {
        const player = players[pid];
        if (player && player.ws && player.ws.readyState === WebSocket.OPEN) {
            player.ws.send(JSON.stringify(data));
        }
    }
}

/* =========================
   检查指定位置附近是否有玩家
========================= */
const MONSTER_ACTIVE_RANGE = 1200; // 怪物激活范围

function hasNearbyPlayers(x, y) {
    const rangeSquared = MONSTER_ACTIVE_RANGE * MONSTER_ACTIVE_RANGE;
    
    for (let pid in players) {
        const player = players[pid];
        if (!player || player.isDead || player.isDying) continue;
        
        const dx = player.x - x;
        const dy = player.y - y;
        const distSquared = dx * dx + dy * dy;
        
        if (distSquared <= rangeSquared) {
            return true;
        }
    }
    return false;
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
   优化：只更新附近有玩家的怪物
========================= */
setInterval(() => {
    try {
    for (let mid in monsters) {
        const monster = monsters[mid];

        // 优化：检查附近是否有玩家，没有则跳过AI更新
        if (!hasNearbyPlayers(monster.x, monster.y)) {
            // 没有玩家在附近，重置目标并跳过
            monster.targetId = null;
            continue;
        }

        // 检查眩晕状态 - 如果被眩晕则跳过所有AI行为
        if (monster.isStunned) {
            const now = Date.now();
            if (now >= monster.stunEndTime) {
                // 眩晕结束
                monster.isStunned = false;
                monster.stunEndTime = 0;
                // 重置前摇状态，防止卡住
                monster.isWindingUp = false;
            } else {
                // 仍在眩晕中，跳过所有AI行为
                continue;
            }
        }

        // 寻找最近的玩家
        let nearestPlayer = null;
        let minDist = MONSTER_CHASE_RANGE;

        for (let pid in players) {
            const player = players[pid];
            // 跳过已死亡或无效的玩家
            if (!player || player.isDead) continue;
            // 跳过竞技场内的玩家
            if (player.arenaRoomId) continue;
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
                                    // 保存目标位置（AOE落点固定）
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: targetX,
                                        targetY: targetY,
                                        aoeRadius: skill.aoeRadius || 100,
                                        windupTime: windupTime
                                    });
                                    
                                    // 延迟后检测并造成伤害（使用固定的目标位置）
                                    setTimeout(() => {
                                        applyAoeSkillDamage(mid, targetX, targetY, skill);
                                    }, windupTime);
                                } else {
                                    // 远程单体技能：先蓄力再发射弹丸
                                    const chargeTime = 600; // 蓄力时间600ms
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    const projectileSpeed = 400; // 弹丸速度
                                    
                                    // 保存目标位置
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    const startX = monster.x;
                                    const startY = monster.y;
                                    
                                    // 广播蓄力开始
                                    broadcastAll({
                                        type: 'monster_charge',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        chargeTime: chargeTime,
                                        targetX: targetX,
                                        targetY: targetY
                                    });
                                    
                                    // 蓄力完成后发射弹丸
                                    setTimeout(() => {
                                        if (!monsters[mid]) return; // 怪物可能已死亡
                                        broadcastAll({
                                            type: 'monster_projectile',
                                            projectileId: projectileId,
                                            monsterId: mid,
                                            skill: skillWithElement,
                                            startX: monsters[mid].x, // 使用当前位置
                                            startY: monsters[mid].y,
                                            targetX: targetX,
                                            targetY: targetY,
                                            speed: projectileSpeed
                                        });
                                        
                                        // 服务器端模拟弹丸飞行和碰撞检测
                                        simulateProjectile(projectileId, mid, monsters[mid].x, monsters[mid].y, targetX, targetY, projectileSpeed, skill);
                                    }, chargeTime);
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
                                    // 保存目标位置（AOE落点固定）
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: targetX,
                                        targetY: targetY,
                                        aoeRadius: skill.aoeRadius || 100,
                                        windupTime: windupTime
                                    });
                                    
                                    setTimeout(() => {
                                        applyAoeSkillDamage(mid, targetX, targetY, skill);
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
                                    // 远程单体技能：先蓄力再发射弹丸
                                    const chargeTime = 500; // 蓄力时间
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    const projectileSpeed = 350;
                                    
                                    // 保存目标位置
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    
                                    // 广播蓄力开始
                                    broadcastAll({
                                        type: 'monster_charge',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        chargeTime: chargeTime,
                                        targetX: targetX,
                                        targetY: targetY
                                    });
                                    
                                    // 蓄力完成后发射弹丸
                                    setTimeout(() => {
                                        if (!monsters[mid]) return;
                                        broadcastAll({
                                            type: 'monster_projectile',
                                            projectileId: projectileId,
                                            monsterId: mid,
                                            skill: skillWithElement,
                                            startX: monsters[mid].x,
                                            startY: monsters[mid].y,
                                            targetX: targetX,
                                            targetY: targetY,
                                            speed: projectileSpeed
                                        });
                                        
                                        simulateProjectile(projectileId, mid, monsters[mid].x, monsters[mid].y, targetX, targetY, projectileSpeed, skill);
                                    }, chargeTime);
                                }
                            } else if (skill.type === 'control') {
                                // 控制技能：发射弹丸或AOE
                                if (skill.aoe) {
                                    const windupTime = 600;
                                    // 保存目标位置
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    broadcastAll({
                                        type: 'monster_aoe_windup',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        targetX: targetX,
                                        targetY: targetY,
                                        aoeRadius: skill.aoeRadius || 80,
                                        windupTime: windupTime
                                    });
                                    setTimeout(() => {
                                        applyAoeControlEffect(mid, targetX, targetY, skill);
                                    }, windupTime);
                                } else {
                                    // 单体控制：先蓄力再发射弹丸
                                    const chargeTime = 500;
                                    const projectileId = `proj_${mid}_${Date.now()}`;
                                    const targetX = player.x;
                                    const targetY = player.y;
                                    
                                    // 广播蓄力开始
                                    broadcastAll({
                                        type: 'monster_charge',
                                        monsterId: mid,
                                        skill: skillWithElement,
                                        chargeTime: chargeTime,
                                        targetX: targetX,
                                        targetY: targetY
                                    });
                                    
                                    setTimeout(() => {
                                        if (!monsters[mid]) return;
                                        broadcastAll({
                                            type: 'monster_projectile',
                                            projectileId: projectileId,
                                            monsterId: mid,
                                            skill: skillWithElement,
                                            startX: monsters[mid].x,
                                            startY: monsters[mid].y,
                                            targetX: targetX,
                                            targetY: targetY,
                                            speed: 300
                                        });
                                        simulateProjectile(projectileId, mid, monsters[mid].x, monsters[mid].y, targetX, targetY, 300, skill);
                                    }, chargeTime);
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
                            
                            // 竞技场内的玩家不受怪物攻击
                            if (targetPlayer.arenaRoomId) continue;
                            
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

    // 优化：为每个玩家只发送附近的怪物数据
    const MONSTER_SYNC_RANGE = 1500; // 怪物同步范围
    const MONSTER_SYNC_RANGE_SQ = MONSTER_SYNC_RANGE * MONSTER_SYNC_RANGE;
    
    for (let pid in players) {
        const player = players[pid];
        if (!player || !player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
        
        const nearbyMonsters = {};
        for (let mid in monsters) {
            const m = monsters[mid];
            const dx = m.x - player.x;
            const dy = m.y - player.y;
            const distSq = dx * dx + dy * dy;
            
            if (distSq <= MONSTER_SYNC_RANGE_SQ) {
                nearbyMonsters[mid] = {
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
        }
        
        player.ws.send(JSON.stringify({
            type: 'monsters_update',
            monsters: nearbyMonsters
        }));
    }
    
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
   变身MP消耗系统（每秒扣最大MP的2%）
========================= */
setInterval(() => {
    try {
        for (let pid in players) {
            const player = players[pid];
            if (!player || !player.stats || player.isDead) continue;
            
            // 检查是否处于变身状态
            if (player.isTransformed) {
                // 每秒扣最大MP的2%（与MP恢复1%形成消耗差）
                const mpDrain = Math.ceil(player.stats.maxMp * 0.02);
                player.stats.mp -= mpDrain;
                
                // MP耗尽时自动解除变身
                if (player.stats.mp <= 0) {
                    player.stats.mp = 0;
                    player.isTransformed = false;
                    
                    // 重新计算基础属性（移除变身加成）
                    const baseStats = calculatePlayerStats(
                        player.stats.level,
                        player.stats.soulSpirit,
                        player.stats.soulRings,
                        player.stats.soulBones,
                        player.stats.training
                    );
                    player.stats.attack = baseStats.attack;
                    player.stats.defense = baseStats.defense;
                    player.stats.speed = player.stats.soulSpirit?.baseStats?.speed || 0;
                    player.stats.maxHp = baseStats.maxHp;
                    if (player.stats.hp > baseStats.maxHp) {
                        player.stats.hp = baseStats.maxHp;
                    }
                    
                    console.log('[TRANSFORM]', player.nickname, 'MP耗尽，自动解除变身');
                    
                    // 通知玩家变身解除
                    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                        player.ws.send(JSON.stringify({
                            type: 'transform_status',
                            isTransformed: false,
                            stats: {
                                attack: player.stats.attack,
                                defense: player.stats.defense,
                                speed: player.stats.speed,
                                hp: player.stats.hp,
                                mp: player.stats.mp,
                                maxHp: player.stats.maxHp
                            },
                            reason: 'mp_depleted'
                        }));
                    }
                    
                    // 广播给其他玩家
                    broadcast({
                        type: 'player_transform',
                        playerId: pid,
                        isTransformed: false,
                        spiritId: player.stats.soulSpirit?.id
                    }, pid);
                } else {
                    // 通知客户端MP变化
                    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                        player.ws.send(JSON.stringify({
                            type: 'transform_mp_drain',
                            mp: player.stats.mp,
                            maxMp: player.stats.maxMp
                        }));
                    }
                }
            }
        }
    } catch (e) {
        console.error('[TRANSFORM_DRAIN] 错误:', e.message);
    }
}, 1000); // 每秒执行一次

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

    // 计算伤害（使用玩家当前攻击力，包含变身加成）
    const damage = player.stats.attack || (10 + player.stats.level * 2);
    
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
        
        // 掉落魂骨（基于等级：50级以下1%，50-99级10%-40%，Boss 50%）
        const boneDropChance = calculateBoneDropChance(beastLevel, monster.isBoss);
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
    
    // 计算吸收成功率（包含凝魂丹加成）
    const pillCount = player.absorbPillCount || 0;
    const successRate = calculateAbsorbSuccessRate(player.stats.level, ring.level, pillCount);
    const success = Math.random() < successRate;
    
    // 吸收后清除凝魂丹效果（无论成功失败）
    player.absorbPillCount = 0;
    
    if (success) {
        // 解锁技能：每个魂环解锁该魂兽的一个技能
        const ringCount = player.stats.soulRings.length + 1; // 加上即将添加的这个
        const beastType = ring.beastId; // 例如：fire_lizard
        
        let unlockedSkill = null;
        let skillName = '基础攻击';
        
        // 获取该魂兽的技能列表
        if (BEAST_SKILLS[beastType]) {
            const beastSkills = BEAST_SKILLS[beastType].skills;
            
            if (beastSkills && beastSkills.length > 0) {
                // 找出该魂兽已解锁的技能数量
                const unlockedFromThisBeast = player.stats.skills.filter(s => s.beastType === beastType).length;
                
                // 如果该魂兽还有未解锁的技能，解锁下一个
                if (unlockedFromThisBeast < beastSkills.length) {
                    const newSkill = {
                        ...beastSkills[unlockedFromThisBeast],
                        ringIndex: ringCount - 1,
                        ringLevel: ring.level, // 保存魂环等级用于伤害计算
                        beastType: beastType,
                        element: ring.element
                    };
                    player.stats.skills.push(newSkill);
                    unlockedSkill = newSkill;
                    skillName = newSkill.name;
                } else {
                    // 该魂兽的技能已全部解锁，随机选一个作为强化版
                    const randomSkill = beastSkills[Math.floor(Math.random() * beastSkills.length)];
                    const enhancedSkill = {
                        ...randomSkill,
                        id: randomSkill.id + '_' + ringCount,
                        name: randomSkill.name + '·强',
                        damage: randomSkill.damage ? Math.floor(randomSkill.damage * 1.3) : undefined,
                        ringIndex: ringCount - 1,
                        ringLevel: ring.level,
                        beastType: beastType,
                        element: ring.element
                    };
                    player.stats.skills.push(enhancedSkill);
                    unlockedSkill = enhancedSkill;
                    skillName = enhancedSkill.name;
                }
            }
        } else {
            // 未找到技能配置，给一个通用技能
            const genericSkill = {
                id: 'soul_strike_' + ringCount,
                name: '魂力冲击',
                type: 'attack',
                damage: 20 + ringCount * 5,
                range: 60,
                cooldown: 3000,
                visual: 'projectile',
                ringIndex: ringCount - 1,
                ringLevel: ring.level,
                beastType: beastType,
                element: ring.element,
                description: '释放魂力攻击敌人'
            };
            player.stats.skills.push(genericSkill);
            unlockedSkill = genericSkill;
            skillName = genericSkill.name;
        }
        
        // 吸收成功，保存魂环信息（包含技能名称）
        player.stats.soulRings.push({
            level: ring.level,
            element: ring.element,
            beastId: ring.beastId,
            skillName: skillName // 保存技能名称用于显示
        });
        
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
        
        // 重置经验值为0，并重新计算升级所需经验
        player.stats.exp = 0;
        player.stats.maxExp = calculateExpRequired(penalty.newLevel);
        
        // 清除吸收丹药效果
        player.absorbPillCount = 0;
        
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
            exp: player.stats.exp,
            maxExp: player.stats.maxExp,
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
        
        // 添加到玩家背包（保存完整信息）
        player.inventory.soulBones.push({
            part: soulBone.part,
            boneType: soulBone.boneType,
            boneName: soulBone.boneName,
            rarity: soulBone.rarity || 'common',
            passive: soulBone.passive,
            level: soulBone.level || 10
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
    } else if (itemId === 'absorb_pill') {
        // 购买凝魂丹
        player.absorbPillCount = (player.absorbPillCount || 0) + 1;
        const pillBonus = calculateAbsorbPillBonus(player.absorbPillCount);
        
        // 扣除金币
        player.inventory.gold -= item.price;
        
        // 通知玩家
        player.ws.send(JSON.stringify({
            type: 'shop_result',
            success: true,
            action: 'buy',
            itemName: item.name,
            price: item.price,
            inventory: player.inventory,
            absorbPillCount: player.absorbPillCount,
            absorbBonus: Math.round(pillBonus * 100),
            message: `服用凝魂丹，当前吸收成功率+${Math.round(pillBonus * 100)}%`
        }));
        return;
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
                            hitY: currentY,
                            monsterHp: monster.hp,
                            monsterMaxHp: monster.maxHp
                        });
                        
                        // 检查怪物是否死亡
                        if (monster.hp <= 0) {
                            handleMonsterDeath(playerId, mid);
                        }
                        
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
   交易系统
========================= */

// 存储进行中的交易
const activeTrades = {}; // { tradeId: { player1Id, player2Id, offer1, offer2, confirmed1, confirmed2 } }
const pendingTradeRequests = {}; // { targetPlayerId: { fromPlayerId, timestamp } }

// 发起交易请求
function handleTradeRequest(fromPlayerId, targetPlayerId) {
    const fromPlayer = players[fromPlayerId];
    const targetPlayer = players[targetPlayerId];
    
    if (!fromPlayer || !targetPlayer) {
        if (fromPlayer) {
            fromPlayer.ws.send(JSON.stringify({
                type: 'trade_error',
                message: '目标玩家不存在'
            }));
        }
        return;
    }
    
    // 检查距离
    const dx = fromPlayer.x - targetPlayer.x;
    const dy = fromPlayer.y - targetPlayer.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    if (dist > 150) {
        fromPlayer.ws.send(JSON.stringify({
            type: 'trade_error',
            message: '距离太远，无法交易'
        }));
        return;
    }
    
    // 检查是否已经在交易中
    if (fromPlayer.currentTradeId || targetPlayer.currentTradeId) {
        fromPlayer.ws.send(JSON.stringify({
            type: 'trade_error',
            message: '对方正在交易中'
        }));
        return;
    }
    
    // 存储待处理的交易请求
    pendingTradeRequests[targetPlayerId] = {
        fromPlayerId: fromPlayerId,
        timestamp: Date.now()
    };
    
    // 发送交易请求给目标玩家
    targetPlayer.ws.send(JSON.stringify({
        type: 'trade_request',
        fromPlayerId: fromPlayerId,
        fromNickname: fromPlayer.nickname || '玩家'
    }));
    
    console.log('[TRADE] 交易请求:', fromPlayer.nickname, '->', targetPlayer.nickname);
    
    // 15秒后自动取消请求
    setTimeout(() => {
        if (pendingTradeRequests[targetPlayerId] && 
            pendingTradeRequests[targetPlayerId].fromPlayerId === fromPlayerId) {
            delete pendingTradeRequests[targetPlayerId];
            
            if (players[fromPlayerId]) {
                players[fromPlayerId].ws.send(JSON.stringify({
                    type: 'trade_timeout'
                }));
            }
        }
    }, 15000);
}

// 响应交易请求
function handleTradeResponse(responderId, fromPlayerId, accepted) {
    const request = pendingTradeRequests[responderId];
    
    if (!request || request.fromPlayerId !== fromPlayerId) {
        return; // 请求不存在或不匹配
    }
    
    delete pendingTradeRequests[responderId];
    
    const fromPlayer = players[fromPlayerId];
    const responder = players[responderId];
    
    if (!fromPlayer || !responder) return;
    
    if (!accepted) {
        // 拒绝交易
        fromPlayer.ws.send(JSON.stringify({
            type: 'trade_rejected',
            targetNickname: responder.nickname || '玩家'
        }));
        console.log('[TRADE] 交易被拒绝:', responder.nickname);
        return;
    }
    
    // 接受交易，创建交易会话
    const tradeId = `trade_${Date.now()}_${fromPlayerId}_${responderId}`;
    
    activeTrades[tradeId] = {
        player1Id: fromPlayerId,
        player2Id: responderId,
        offer1: { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] },
        offer2: { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] },
        confirmed1: false,
        confirmed2: false
    };
    
    fromPlayer.currentTradeId = tradeId;
    responder.currentTradeId = tradeId;
    
    // 通知双方交易开始
    fromPlayer.ws.send(JSON.stringify({
        type: 'trade_start',
        targetPlayerId: responderId,
        targetNickname: responder.nickname || '玩家'
    }));
    
    responder.ws.send(JSON.stringify({
        type: 'trade_start',
        targetPlayerId: fromPlayerId,
        targetNickname: fromPlayer.nickname || '玩家'
    }));
    
    console.log('[TRADE] 交易开始:', fromPlayer.nickname, '<->', responder.nickname);
}

// 更新交易内容
function handleTradeUpdate(playerId, offer) {
    const player = players[playerId];
    if (!player || !player.currentTradeId) return;
    
    const trade = activeTrades[player.currentTradeId];
    if (!trade) return;
    
    // 验证物品数量
    const inventory = player.inventory;
    
    if (offer.gold > inventory.gold) offer.gold = inventory.gold;
    if (offer.meat > inventory.meat) offer.meat = inventory.meat;
    if (offer.healthPotion > (inventory.potions?.health || 0)) {
        offer.healthPotion = inventory.potions?.health || 0;
    }
    if (offer.manaPotion > (inventory.potions?.mana || 0)) {
        offer.manaPotion = inventory.potions?.mana || 0;
    }
    
    // 验证魂骨
    if (offer.soulBones && offer.soulBones.length > 0) {
        offer.soulBones = offer.soulBones.filter(b => {
            return b.index >= 0 && b.index < (inventory.soulBones?.length || 0);
        });
    }
    
    // 更新交易内容
    if (playerId === trade.player1Id) {
        trade.offer1 = offer;
        trade.confirmed1 = false;
        trade.confirmed2 = false;
    } else {
        trade.offer2 = offer;
        trade.confirmed1 = false;
        trade.confirmed2 = false;
    }
    
    // 通知对方
    const otherId = playerId === trade.player1Id ? trade.player2Id : trade.player1Id;
    const otherPlayer = players[otherId];
    
    if (otherPlayer) {
        otherPlayer.ws.send(JSON.stringify({
            type: 'trade_update',
            offer: offer
        }));
    }
}

// 确认交易
function handleTradeConfirm(playerId) {
    const player = players[playerId];
    if (!player || !player.currentTradeId) return;
    
    const trade = activeTrades[player.currentTradeId];
    if (!trade) return;
    
    // 设置确认状态
    if (playerId === trade.player1Id) {
        trade.confirmed1 = true;
    } else {
        trade.confirmed2 = true;
    }
    
    const player1 = players[trade.player1Id];
    const player2 = players[trade.player2Id];
    
    // 通知双方确认状态
    if (player1) {
        player1.ws.send(JSON.stringify({
            type: 'trade_confirm_status',
            myConfirmed: trade.confirmed1,
            theirConfirmed: trade.confirmed2
        }));
    }
    
    if (player2) {
        player2.ws.send(JSON.stringify({
            type: 'trade_confirm_status',
            myConfirmed: trade.confirmed2,
            theirConfirmed: trade.confirmed1
        }));
    }
    
    // 如果双方都确认，执行交易
    if (trade.confirmed1 && trade.confirmed2) {
        executeTrade(player.currentTradeId);
    }
}

// 执行交易
function executeTrade(tradeId) {
    const trade = activeTrades[tradeId];
    if (!trade) return;
    
    const player1 = players[trade.player1Id];
    const player2 = players[trade.player2Id];
    
    if (!player1 || !player2) {
        cancelTradeById(tradeId, '对方已离线');
        return;
    }
    
    const inv1 = player1.inventory;
    const inv2 = player2.inventory;
    const offer1 = trade.offer1;
    const offer2 = trade.offer2;
    
    // 最终验证物品数量
    if (offer1.gold > inv1.gold || offer2.gold > inv2.gold ||
        offer1.meat > inv1.meat || offer2.meat > inv2.meat ||
        offer1.healthPotion > (inv1.potions?.health || 0) ||
        offer2.healthPotion > (inv2.potions?.health || 0) ||
        offer1.manaPotion > (inv1.potions?.mana || 0) ||
        offer2.manaPotion > (inv2.potions?.mana || 0)) {
        cancelTradeById(tradeId, '物品数量不足');
        return;
    }
    
    // 执行物品转移
    // 玩家1 -> 玩家2
    inv1.gold -= offer1.gold;
    inv2.gold += offer1.gold;
    
    inv1.meat -= offer1.meat;
    inv2.meat += offer1.meat;
    
    if (!inv1.potions) inv1.potions = { health: 0, mana: 0 };
    if (!inv2.potions) inv2.potions = { health: 0, mana: 0 };
    
    inv1.potions.health -= offer1.healthPotion;
    inv2.potions.health += offer1.healthPotion;
    
    inv1.potions.mana -= offer1.manaPotion;
    inv2.potions.mana += offer1.manaPotion;
    
    // 玩家2 -> 玩家1
    inv2.gold -= offer2.gold;
    inv1.gold += offer2.gold;
    
    inv2.meat -= offer2.meat;
    inv1.meat += offer2.meat;
    
    inv2.potions.health -= offer2.healthPotion;
    inv1.potions.health += offer2.healthPotion;
    
    inv2.potions.mana -= offer2.manaPotion;
    inv1.potions.mana += offer2.manaPotion;
    
    // 魂骨转移（从高索引开始删除，避免索引错乱）
    if (offer1.soulBones && offer1.soulBones.length > 0) {
        const sortedBones = [...offer1.soulBones].sort((a, b) => b.index - a.index);
        for (const boneInfo of sortedBones) {
            if (boneInfo.index < inv1.soulBones.length) {
                const bone = inv1.soulBones.splice(boneInfo.index, 1)[0];
                if (!inv2.soulBones) inv2.soulBones = [];
                inv2.soulBones.push(bone);
            }
        }
    }
    
    if (offer2.soulBones && offer2.soulBones.length > 0) {
        const sortedBones = [...offer2.soulBones].sort((a, b) => b.index - a.index);
        for (const boneInfo of sortedBones) {
            if (boneInfo.index < inv2.soulBones.length) {
                const bone = inv2.soulBones.splice(boneInfo.index, 1)[0];
                if (!inv1.soulBones) inv1.soulBones = [];
                inv1.soulBones.push(bone);
            }
        }
    }
    
    // 清理交易状态
    delete player1.currentTradeId;
    delete player2.currentTradeId;
    delete activeTrades[tradeId];
    
    // 通知双方交易完成
    player1.ws.send(JSON.stringify({
        type: 'trade_complete',
        inventory: inv1
    }));
    
    player2.ws.send(JSON.stringify({
        type: 'trade_complete',
        inventory: inv2
    }));
    
    console.log('[TRADE] 交易完成:', player1.nickname, '<->', player2.nickname);
}

// 取消交易
function handleTradeCancel(playerId) {
    const player = players[playerId];
    if (!player || !player.currentTradeId) return;
    
    cancelTradeById(player.currentTradeId, '对方取消了交易');
}

// 通过ID取消交易
function cancelTradeById(tradeId, reason) {
    const trade = activeTrades[tradeId];
    if (!trade) return;
    
    const player1 = players[trade.player1Id];
    const player2 = players[trade.player2Id];
    
    if (player1) {
        delete player1.currentTradeId;
        player1.ws.send(JSON.stringify({
            type: 'trade_cancelled',
            reason: reason
        }));
    }
    
    if (player2) {
        delete player2.currentTradeId;
        player2.ws.send(JSON.stringify({
            type: 'trade_cancelled',
            reason: reason
        }));
    }
    
    delete activeTrades[tradeId];
    console.log('[TRADE] 交易取消:', reason);
}

/* =========================
   竞技场系统
========================= */

// 创建竞技场房间
function handleArenaCreate(playerId) {
    const player = players[playerId];
    if (!player) return;
    
    // 检查是否已在竞技场
    if (player.arenaRoomId) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '你已经在竞技场中'
        }));
        return;
    }
    
    // 创建房间
    const roomId = 'arena_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    arenaRooms[roomId] = {
        id: roomId,
        hostId: playerId,
        redTeam: [playerId],
        blueTeam: [],
        state: 'waiting',
        invites: {},
        arenaPlayers: {} // 竞技场内玩家状态
    };
    
    // 保存玩家原始位置
    player.originalPosition = { x: player.x, y: player.y };
    player.arenaRoomId = roomId;
    
    // 初始化竞技场内玩家状态
    arenaRooms[roomId].arenaPlayers[playerId] = {
        x: ARENA_MAP.redSpawn.x,
        y: ARENA_MAP.redSpawn.y,
        hp: player.stats.hp,
        maxHp: player.stats.maxHp,
        team: 'red'
    };
    
    // 获取在线玩家列表（排除自己和已在竞技场的玩家）
    const onlinePlayers = [];
    for (let pid in players) {
        if (pid !== playerId && !players[pid].arenaRoomId) {
            onlinePlayers.push({
                id: pid,
                nickname: players[pid].nickname,
                level: players[pid].stats.level
            });
        }
    }
    
    player.ws.send(JSON.stringify({
        type: 'arena_created',
        roomId: roomId,
        team: 'red',
        arenaMap: ARENA_MAP,
        onlinePlayers: onlinePlayers,
        redTeam: [{ id: playerId, nickname: player.nickname, level: player.stats.level }],
        blueTeam: []
    }));
    
    console.log('[ARENA] 房间创建:', roomId, '房主:', player.nickname);
}

// 邀请玩家
function handleArenaInvite(playerId, targetPlayerId) {
    const player = players[playerId];
    const target = players[targetPlayerId];
    
    if (!player || !target) return;
    
    const roomId = player.arenaRoomId;
    const room = arenaRooms[roomId];
    
    if (!room || room.hostId !== playerId) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '只有房主可以邀请玩家'
        }));
        return;
    }
    
    if (room.state !== 'waiting') {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '战斗已开始，无法邀请'
        }));
        return;
    }
    
    if (target.arenaRoomId) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '该玩家已在竞技场中'
        }));
        return;
    }
    
    // 记录邀请
    room.invites[targetPlayerId] = Date.now();
    
    // 发送邀请给目标玩家
    target.ws.send(JSON.stringify({
        type: 'arena_invite',
        roomId: roomId,
        hostName: player.nickname,
        hostLevel: player.stats.level
    }));
    
    player.ws.send(JSON.stringify({
        type: 'arena_invite_sent',
        targetName: target.nickname
    }));
    
    console.log('[ARENA] 邀请发送:', player.nickname, '->', target.nickname);
}

// 响应邀请
function handleArenaInviteResponse(playerId, roomId, accepted) {
    const player = players[playerId];
    if (!player) return;
    
    const room = arenaRooms[roomId];
    if (!room) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '房间已不存在'
        }));
        return;
    }
    
    if (!accepted) {
        // 通知房主
        const host = players[room.hostId];
        if (host) {
            host.ws.send(JSON.stringify({
                type: 'arena_invite_declined',
                playerName: player.nickname
            }));
        }
        return;
    }
    
    // 检查是否已在竞技场
    if (player.arenaRoomId) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '你已经在竞技场中'
        }));
        return;
    }
    
    // 加入房间（默认加入蓝队）
    player.originalPosition = { x: player.x, y: player.y };
    player.arenaRoomId = roomId;
    room.blueTeam.push(playerId);
    
    // 初始化竞技场内玩家状态
    room.arenaPlayers[playerId] = {
        x: ARENA_MAP.blueSpawn.x,
        y: ARENA_MAP.blueSpawn.y,
        hp: player.stats.hp,
        maxHp: player.stats.maxHp,
        team: 'blue'
    };
    
    // 构建队伍信息
    const redTeamInfo = room.redTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    const blueTeamInfo = room.blueTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    
    // 获取在线玩家列表
    const onlinePlayers = [];
    for (let pid in players) {
        if (!players[pid].arenaRoomId) {
            onlinePlayers.push({
                id: pid,
                nickname: players[pid].nickname,
                level: players[pid].stats.level
            });
        }
    }
    
    // 通知新玩家
    player.ws.send(JSON.stringify({
        type: 'arena_joined',
        roomId: roomId,
        team: 'blue',
        arenaMap: ARENA_MAP,
        onlinePlayers: onlinePlayers,
        redTeam: redTeamInfo,
        blueTeam: blueTeamInfo,
        isHost: false
    }));
    
    // 通知房间内所有玩家
    broadcastToArenaRoom(roomId, {
        type: 'arena_player_joined',
        playerId: playerId,
        playerName: player.nickname,
        playerLevel: player.stats.level,
        team: 'blue',
        redTeam: redTeamInfo,
        blueTeam: blueTeamInfo
    }, playerId);
    
    console.log('[ARENA] 玩家加入:', player.nickname, '-> 房间', roomId);
}

// 切换队伍
function handleArenaSwitchTeam(playerId, newTeam) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const room = arenaRooms[player.arenaRoomId];
    if (!room || room.state !== 'waiting') return;
    
    const arenaPlayer = room.arenaPlayers[playerId];
    if (!arenaPlayer || arenaPlayer.team === newTeam) return;
    
    // 从原队伍移除
    if (arenaPlayer.team === 'red') {
        room.redTeam = room.redTeam.filter(id => id !== playerId);
    } else {
        room.blueTeam = room.blueTeam.filter(id => id !== playerId);
    }
    
    // 加入新队伍
    if (newTeam === 'red') {
        room.redTeam.push(playerId);
        arenaPlayer.x = ARENA_MAP.redSpawn.x;
        arenaPlayer.y = ARENA_MAP.redSpawn.y;
    } else {
        room.blueTeam.push(playerId);
        arenaPlayer.x = ARENA_MAP.blueSpawn.x;
        arenaPlayer.y = ARENA_MAP.blueSpawn.y;
    }
    arenaPlayer.team = newTeam;
    
    // 构建队伍信息
    const redTeamInfo = room.redTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    const blueTeamInfo = room.blueTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    
    // 通知房间内所有玩家
    broadcastToArenaRoom(player.arenaRoomId, {
        type: 'arena_team_changed',
        playerId: playerId,
        playerName: player.nickname,
        newTeam: newTeam,
        redTeam: redTeamInfo,
        blueTeam: blueTeamInfo
    });
    
    console.log('[ARENA] 切换队伍:', player.nickname, '->', newTeam);
}

// 开始战斗
function handleArenaStart(playerId) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const room = arenaRooms[player.arenaRoomId];
    if (!room || room.hostId !== playerId) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '只有房主可以开始战斗'
        }));
        return;
    }
    
    if (room.redTeam.length === 0 || room.blueTeam.length === 0) {
        player.ws.send(JSON.stringify({
            type: 'arena_error',
            message: '两队都需要有玩家才能开始'
        }));
        return;
    }
    
    room.state = 'fighting';
    
    // 重置所有玩家状态
    // 红队玩家
    for (let i = 0; i < room.redTeam.length; i++) {
        const pid = room.redTeam[i];
        const p = players[pid];
        if (p && room.arenaPlayers[pid]) {
            room.arenaPlayers[pid].hp = p.stats.maxHp;
            room.arenaPlayers[pid].maxHp = p.stats.maxHp;
            // 设置出生点（红队左侧，分散排列）
            room.arenaPlayers[pid].x = ARENA_MAP.redSpawn.x;
            room.arenaPlayers[pid].y = ARENA_MAP.redSpawn.y + (i - room.redTeam.length / 2) * 100;
            room.arenaPlayers[pid].team = 'red';
        }
    }
    
    // 蓝队玩家
    for (let i = 0; i < room.blueTeam.length; i++) {
        const pid = room.blueTeam[i];
        const p = players[pid];
        if (p && room.arenaPlayers[pid]) {
            room.arenaPlayers[pid].hp = p.stats.maxHp;
            room.arenaPlayers[pid].maxHp = p.stats.maxHp;
            // 设置出生点（蓝队右侧，分散排列）
            room.arenaPlayers[pid].x = ARENA_MAP.blueSpawn.x;
            room.arenaPlayers[pid].y = ARENA_MAP.blueSpawn.y + (i - room.blueTeam.length / 2) * 100;
            room.arenaPlayers[pid].team = 'blue';
        }
    }
    
    // 通知所有玩家战斗开始
    broadcastToArenaRoom(player.arenaRoomId, {
        type: 'arena_fight_start',
        arenaPlayers: room.arenaPlayers
    });
    
    console.log('[ARENA] 战斗开始:', player.arenaRoomId, '红队:', room.redTeam.length, '蓝队:', room.blueTeam.length);
}

// 离开竞技场
function handleArenaLeave(playerId) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const roomId = player.arenaRoomId;
    const room = arenaRooms[roomId];
    
    if (!room) {
        delete player.arenaRoomId;
        return;
    }
    
    // 从队伍中移除
    room.redTeam = room.redTeam.filter(id => id !== playerId);
    room.blueTeam = room.blueTeam.filter(id => id !== playerId);
    delete room.arenaPlayers[playerId];
    
    // 恢复原始位置
    if (player.originalPosition) {
        player.x = player.originalPosition.x;
        player.y = player.originalPosition.y;
        delete player.originalPosition;
    }
    delete player.arenaRoomId;
    
    // 通知玩家离开
    player.ws.send(JSON.stringify({
        type: 'arena_left'
    }));
    
    // 如果房间空了，删除房间
    if (room.redTeam.length === 0 && room.blueTeam.length === 0) {
        delete arenaRooms[roomId];
        console.log('[ARENA] 房间解散:', roomId);
        return;
    }
    
    // 如果房主离开，转移房主
    if (room.hostId === playerId) {
        room.hostId = room.redTeam[0] || room.blueTeam[0];
        const newHost = players[room.hostId];
        if (newHost) {
            newHost.ws.send(JSON.stringify({
                type: 'arena_host_changed',
                isHost: true
            }));
        }
    }
    
    // 构建队伍信息
    const redTeamInfo = room.redTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    const blueTeamInfo = room.blueTeam.map(pid => ({
        id: pid,
        nickname: players[pid]?.nickname || 'unknown',
        level: players[pid]?.stats?.level || 1
    }));
    
    // 通知房间内其他玩家
    broadcastToArenaRoom(roomId, {
        type: 'arena_player_left',
        playerId: playerId,
        playerName: player.nickname,
        redTeam: redTeamInfo,
        blueTeam: blueTeamInfo,
        newHostId: room.hostId
    });
    
    console.log('[ARENA] 玩家离开:', player.nickname);
}

// 竞技场内移动
function handleArenaMove(playerId, x, y) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const room = arenaRooms[player.arenaRoomId];
    if (!room || room.state !== 'fighting') return;
    
    const arenaPlayer = room.arenaPlayers[playerId];
    if (!arenaPlayer || arenaPlayer.hp <= 0) return;
    
    // 限制在竞技场范围内（考虑Y轴偏移）
    const offsetY = ARENA_MAP.offsetY || 0;
    arenaPlayer.x = Math.max(0, Math.min(ARENA_MAP.width, x));
    arenaPlayer.y = Math.max(offsetY, Math.min(ARENA_MAP.height + offsetY, y));
    
    // 同时更新玩家主位置（用于攻击距离计算）
    player.x = arenaPlayer.x;
    player.y = arenaPlayer.y;
    
    // 广播移动
    broadcastToArenaRoom(player.arenaRoomId, {
        type: 'arena_player_move',
        playerId: playerId,
        x: arenaPlayer.x,
        y: arenaPlayer.y
    }, playerId);
}

// 竞技场内攻击
function handleArenaAttack(playerId, targetId) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const room = arenaRooms[player.arenaRoomId];
    if (!room || room.state !== 'fighting') return;
    
    const attacker = room.arenaPlayers[playerId];
    const target = room.arenaPlayers[targetId];
    
    if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return;
    if (attacker.team === target.team) return; // 不能攻击队友
    
    // 计算距离（使用arenaPlayers中的位置）
    const dx = attacker.x - target.x;
    const dy = attacker.y - target.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    const attackRange = player.stats.soulSpirit?.attackRange || 50;
    if (dist > attackRange + 50) {
        console.log('[ARENA] 攻击距离过远:', dist, '范围:', attackRange + 50);
        return;
    }
    
    // 计算伤害
    const attackerStats = players[playerId].stats;
    const targetPlayer = players[targetId];
    const targetStats = targetPlayer ? targetPlayer.stats : { defense: 0 };
    
    let damage = attackerStats.attack || 10;
    const defense = targetStats.defense || 0;
    damage = Math.max(1, damage - defense);
    
    // 应用伤害
    target.hp -= damage;
    
    console.log('[ARENA] 攻击:', player.nickname, '->', targetPlayer?.nickname, '伤害:', damage, '剩余HP:', target.hp);
    
    // 广播攻击
    broadcastToArenaRoom(player.arenaRoomId, {
        type: 'arena_attack',
        attackerId: playerId,
        targetId: targetId,
        damage: damage,
        targetHp: target.hp
    });
    
    // 检查是否击败
    if (target.hp <= 0) {
        handleArenaPlayerDefeated(player.arenaRoomId, targetId, playerId);
    }
}

// 竞技场内使用技能
function handleArenaSkill(playerId, skillId, skillIndex, angle) {
    const player = players[playerId];
    if (!player || !player.arenaRoomId) return;
    
    const room = arenaRooms[player.arenaRoomId];
    if (!room || room.state !== 'fighting') return;
    
    const arenaPlayer = room.arenaPlayers[playerId];
    if (!arenaPlayer || arenaPlayer.hp <= 0) return;
    
    // 获取技能
    const skill = player.stats.skills[skillIndex];
    if (!skill) return;
    
    // 检查MP
    const SKILL_SLOT_MP_COSTS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    const mpCost = SKILL_SLOT_MP_COSTS[skillIndex] || 20;
    if (player.stats.mp < mpCost) return;
    
    player.stats.mp -= mpCost;
    
    // 计算技能伤害
    const baseDamage = skill.damage || 30;
    const attackBonus = player.stats.attack || 10;
    const skillDamage = baseDamage + Math.floor(attackBonus * 0.5);
    
    // 技能范围（远程技能范围更大）
    const skillRange = skill.range || 100;
    const isProjectile = skill.visual === 'projectile' || skillRange > 100;
    
    const hitTargets = [];
    
    // 如果是弹丸技能，检查弹丸路径上的敌人
    if (isProjectile && angle !== undefined) {
        const projectileRange = skillRange * 3; // 弹丸飞行距离
        const projectileWidth = 40; // 弹丸宽度（命中判定）
        
        for (let pid in room.arenaPlayers) {
            if (pid === playerId) continue;
            const target = room.arenaPlayers[pid];
            if (target.team === arenaPlayer.team || target.hp <= 0) continue;
            
            // 计算目标是否在弹丸路径上
            const dx = target.x - arenaPlayer.x;
            const dy = target.y - arenaPlayer.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist > projectileRange) continue;
            
            // 计算目标相对于弹丸方向的角度差
            const targetAngle = Math.atan2(dy, dx);
            let angleDiff = Math.abs(targetAngle - angle);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            
            // 计算垂直距离（目标到弹丸路径的距离）
            const perpDist = dist * Math.sin(angleDiff);
            
            if (perpDist <= projectileWidth && angleDiff < Math.PI / 3) {
                // 命中
                const defense = players[pid]?.stats?.defense || 0;
                const finalDamage = Math.max(1, skillDamage - defense);
                target.hp -= finalDamage;
                
                hitTargets.push({
                    targetId: pid,
                    damage: finalDamage,
                    targetHp: target.hp
                });
                
                if (target.hp <= 0) {
                    handleArenaPlayerDefeated(player.arenaRoomId, pid, playerId);
                }
            }
        }
    } else {
        // 范围技能，检查范围内的敌人
        for (let pid in room.arenaPlayers) {
            if (pid === playerId) continue;
            const target = room.arenaPlayers[pid];
            if (target.team === arenaPlayer.team || target.hp <= 0) continue;
            
            const dx = target.x - arenaPlayer.x;
            const dy = target.y - arenaPlayer.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist <= skillRange) {
                const defense = players[pid]?.stats?.defense || 0;
                const finalDamage = Math.max(1, skillDamage - defense);
                target.hp -= finalDamage;
                
                hitTargets.push({
                    targetId: pid,
                    damage: finalDamage,
                    targetHp: target.hp
                });
                
                if (target.hp <= 0) {
                    handleArenaPlayerDefeated(player.arenaRoomId, pid, playerId);
                }
            }
        }
    }
    
    // 广播技能使用（包含技能信息用于客户端显示弹丸）
    broadcastToArenaRoom(player.arenaRoomId, {
        type: 'arena_skill',
        playerId: playerId,
        skillId: skillId,
        skillIndex: skillIndex,
        angle: angle,
        skill: {
            name: skill.name,
            visual: skill.visual,
            element: skill.element,
            range: skill.range
        },
        casterX: arenaPlayer.x,
        casterY: arenaPlayer.y,
        hitTargets: hitTargets
    });
}

// 玩家被击败
function handleArenaPlayerDefeated(roomId, defeatedId, killerId) {
    const room = arenaRooms[roomId];
    if (!room) return;
    
    const defeated = players[defeatedId];
    const killer = players[killerId];
    
    if (!defeated || !killer) return;
    
    // 记录战绩
    const record = {
        winner: killer.nickname,
        winnerLevel: killer.stats.level,
        loser: defeated.nickname,
        loserLevel: defeated.stats.level,
        timestamp: new Date().toISOString()
    };
    arenaRecords.push(record);
    playerDataManager.saveArenaRecords(arenaRecords);
    
    // 广播击败消息
    broadcastToArenaRoom(roomId, {
        type: 'arena_player_defeated',
        defeatedId: defeatedId,
        defeatedName: defeated.nickname,
        killerId: killerId,
        killerName: killer.nickname
    });
    
    // 检查是否有队伍全灭
    const defeatedTeam = room.arenaPlayers[defeatedId].team;
    let teamAlive = false;
    
    const teamMembers = defeatedTeam === 'red' ? room.redTeam : room.blueTeam;
    for (let pid of teamMembers) {
        if (room.arenaPlayers[pid] && room.arenaPlayers[pid].hp > 0) {
            teamAlive = true;
            break;
        }
    }
    
    if (!teamAlive) {
        // 对方队伍获胜
        const winningTeam = defeatedTeam === 'red' ? 'blue' : 'red';
        handleArenaMatchEnd(roomId, winningTeam);
    }
}

// 比赛结束
function handleArenaMatchEnd(roomId, winningTeam) {
    const room = arenaRooms[roomId];
    if (!room) return;
    
    room.state = 'ended';
    
    // 广播比赛结果
    broadcastToArenaRoom(roomId, {
        type: 'arena_match_end',
        winningTeam: winningTeam
    });
    
    // 5秒后将所有玩家送回主世界
    setTimeout(() => {
        const allPlayers = [...room.redTeam, ...room.blueTeam];
        for (let pid of allPlayers) {
            const p = players[pid];
            if (p) {
                // 恢复原始位置
                if (p.originalPosition) {
                    p.x = p.originalPosition.x;
                    p.y = p.originalPosition.y;
                    delete p.originalPosition;
                }
                delete p.arenaRoomId;
                
                // 恢复HP
                p.stats.hp = p.stats.maxHp;
                
                p.ws.send(JSON.stringify({
                    type: 'arena_return_world',
                    x: p.x,
                    y: p.y,
                    stats: p.stats
                }));
            }
        }
        
        // 删除房间
        delete arenaRooms[roomId];
        console.log('[ARENA] 比赛结束，房间解散:', roomId);
    }, 5000);
    
    console.log('[ARENA] 比赛结束:', roomId, '获胜队伍:', winningTeam);
}

// 广播给竞技场房间内所有玩家
function broadcastToArenaRoom(roomId, data, exceptId) {
    const room = arenaRooms[roomId];
    if (!room) return;
    
    const allPlayers = [...room.redTeam, ...room.blueTeam];
    for (let pid of allPlayers) {
        if (pid === exceptId) continue;
        const p = players[pid];
        if (p && p.ws && p.ws.readyState === WebSocket.OPEN) {
            p.ws.send(JSON.stringify(data));
        }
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
            // 重新计算maxHp，保留所有加成
            const baseStats = calculatePlayerStats(
                player.stats.level,
                player.stats.soulSpirit,
                player.stats.soulRings,
                player.stats.soulBones,
                player.stats.training
            );
            player.stats.maxHp = baseStats.maxHp;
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
            // 重新计算defense
            const baseStats = calculatePlayerStats(
                player.stats.level,
                player.stats.soulSpirit,
                player.stats.soulRings,
                player.stats.soulBones,
                player.stats.training
            );
            player.stats.defense = baseStats.defense;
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
            // 重新计算maxMp，保留所有加成
            const baseStats = calculatePlayerStats(
                player.stats.level,
                player.stats.soulSpirit,
                player.stats.soulRings,
                player.stats.soulBones,
                player.stats.training
            );
            player.stats.maxMp = baseStats.maxMp;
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
        // 降低魂环系数，避免伤害过高
        // 每个魂环贡献: 基础0.05 + 每20级额外+0.02
        // 1-19级: +5%, 20-39级: +7%, 40-59级: +9%, ..., 100级: +15%
        totalLevelBonus += 0.05 + Math.floor(ringLevel / 20) * 0.02;
    }
    
    // 10个100级魂环: 1 + 10 * 0.15 = 2.5（之前是7.0）
    return 1 + totalLevelBonus;
}

// 计算玩家技能伤害
// 新公式设计目标:
// - 1级玩家(0魂环): 约30-50伤害
// - 50级玩家(5魂环): 约150-300伤害
// - 100级玩家(10魂环): 约500-800伤害
// - 同等级同技能，18级魂环比11级魂环伤害高
function calculatePlayerSkillDamage(player, skill) {
    const baseDamage = skill.damage || 30;
    const level = player.stats.level || 1;
    const spiritAttack = player.stats.soulSpirit ? player.stats.soulSpirit.baseStats.attack : 0;
    const soulRings = player.stats.soulRings || [];
    const playerAttack = player.stats.attack || 10; // 玩家总攻击力
    
    // 简化伤害公式，避免多重乘数导致伤害爆炸
    // 最终伤害 = 基础伤害 + 攻击力加成 + 等级加成 + 魂环加成
    
    // 攻击力加成: 攻击力的30%
    const attackBonus = playerAttack * 0.3;
    
    // 等级加成: 每级+2伤害
    const levelBonus = level * 2;
    
    // 魂环加成: 根据魂环数量和等级
    let ringBonus = 0;
    for (const ring of soulRings) {
        const ringLevel = ring.level || 1;
        // 每个魂环贡献: 基础10 + 等级/5
        ringBonus += 10 + Math.floor(ringLevel / 5);
    }
    
    // 武魂系数: 1.0 ~ 1.3
    const spiritMult = 1 + spiritAttack / 100;
    
    // 技能魂环等级系数: 根据该技能对应的魂环等级
    const skillRingLevel = skill.ringLevel || 10;
    const skillRingMult = 1 + (skillRingLevel - 10) * 0.005; // 每级+0.5%
    
    const finalDamage = Math.floor((baseDamage + attackBonus + levelBonus + ringBonus) * spiritMult * skillRingMult);
    
    // 调试日志
    // console.log(`[技能伤害] Lv${level}, 基础${baseDamage}, 攻击加成${attackBonus.toFixed(0)}, 等级加成${levelBonus}, 魂环加成${ringBonus}, 武魂系数${spiritMult.toFixed(2)}, 最终${finalDamage}`);
    
    return finalDamage;
}

// 计算魂兽技能伤害
// 设计目标:
// - 10级魂兽: 约30-50伤害
// - 50级魂兽: 约100-200伤害
// - 100级Boss: 约300-600伤害
function calculateMonsterSkillDamage(monster, skill) {
    const baseDamage = skill.damage || 20;
    const level = monster.level || 10;
    const monsterAttack = monster.attack || 10;
    
    // 伤害公式: (基础伤害 + 攻击力×0.3) × 等级系数
    const levelMult = 1 + level / 50; // 等级系数更高: 1级=1.02, 50级=2.0, 100级=3.0
    const attackBonus = monsterAttack * 0.3;
    
    const finalDamage = Math.floor((baseDamage + attackBonus) * levelMult);
    
    return finalDamage;
}

// 计算玩家治疗量
function calculatePlayerHealAmount(player, skill) {
    const baseHeal = skill.heal || skill.damage || 50;
    const level = player.stats.level || 1;
    const soulRings = player.stats.soulRings || [];
    const maxHp = player.stats.maxHp || 100;
    
    // 治疗公式: (基础治疗 + 最大生命值的5%) × 等级系数 × 魂环系数
    const levelMult = 1 + level / 100;
    const ringMult = calculateRingLevelMultiplier(soulRings);
    const hpBonus = maxHp * 0.05; // 最大生命值的5%加入治疗
    
    return Math.floor((baseHeal + hpBonus) * levelMult * ringMult);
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
    
    // 根据技能槽位计算MP消耗（越高级消耗越多）
    // 1技能: 10MP, 2技能: 15MP, ..., 10技能: 55MP
    const SKILL_SLOT_MP_COSTS = [30, 50, 70, 90, 120, 140, 170, 200, 250, 350];
    let mpCost = SKILL_SLOT_MP_COSTS[skillIndex] || 20;
    
    // 头骨减少20%MP消耗
    if (player.stats.soulBones && player.stats.soulBones.head) {
        mpCost = Math.floor(mpCost * 0.8);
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
                const projectileRange = range * 3; // 弹丸飞行距离（增加到3倍）
                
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
                        
                        // 如果技能有眩晕效果，应用到怪物
                        if (skill.stun || skill.controlType) {
                            const stunDuration = skill.stun || 2000;
                            monster.isStunned = true;
                            monster.stunEndTime = Date.now() + stunDuration;
                            monster.targetId = null; // 清除目标
                            
                            // 定时解除眩晕
                            setTimeout(() => {
                                if (monsters[mid]) {
                                    monsters[mid].isStunned = false;
                                    monsters[mid].stunEndTime = 0;
                                }
                            }, stunDuration);
                        }
                        
                        // 如果技能有持续伤害（DOT）
                        if (skill.dot) {
                            const dotDamage = skill.dot.damage || 10;
                            const dotDuration = skill.dot.duration || 5000;
                            const dotInterval = 1000; // 每秒一次
                            let dotTicks = Math.floor(dotDuration / dotInterval);
                            
                            const dotTimer = setInterval(() => {
                                if (monsters[mid] && dotTicks > 0) {
                                    monsters[mid].hp -= dotDamage;
                                    dotTicks--;
                                    
                                    // 广播DOT伤害
                                    broadcastAll({
                                        type: 'dot_damage',
                                        targetId: mid,
                                        damage: dotDamage,
                                        hp: monsters[mid].hp,
                                        maxHp: monsters[mid].maxHp
                                    });
                                    
                                    // 检查怪物死亡
                                    if (monsters[mid].hp <= 0) {
                                        clearInterval(dotTimer);
                                        handleMonsterDeath(playerId, mid);
                                    }
                                } else {
                                    clearInterval(dotTimer);
                                }
                            }, dotInterval);
                        }
                        
                        // 如果不是AOE，只攻击一个目标
                        if (!aoe) break;
                    }
                }
                
                // 广播技能效果（包含怪物血量信息）
                const targetsWithHp = targets.map(t => ({
                    id: t.id,
                    damage: t.damage,
                    hp: monsters[t.id]?.hp || 0,
                    maxHp: monsters[t.id]?.maxHp || 1
                }));
                
                broadcastAll({
                    type: 'skill_effect',
                    playerId: playerId,
                    skillId: skillId,
                    skillType: skill.type,
                    visual: visual,
                    targets: targetsWithHp,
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
                // 计算增益值（根据等级放大效果）
                const buffMult = 1 + (player.stats.level || 1) / 100;
                const attackBonus = skill.effect.attack ? Math.floor(skill.effect.attack * buffMult) : 0;
                const defenseBonus = skill.effect.defense ? Math.floor(skill.effect.defense * buffMult) : 0;
                const speedBonus = skill.effect.speed ? Math.floor(skill.effect.speed * buffMult) : 0;
                
                // 应用增益
                player.stats.attack = (player.stats.attack || 0) + attackBonus;
                player.stats.defense = (player.stats.defense || 0) + defenseBonus;
                player.stats.speed = (player.stats.speed || 0) + speedBonus;
                
                // 通知玩家buff开始
                if (player.ws && player.ws.readyState === WebSocket.OPEN) {
                    player.ws.send(JSON.stringify({
                        type: 'buff_applied',
                        skillName: skill.name,
                        attackBonus: attackBonus,
                        defenseBonus: defenseBonus,
                        speedBonus: speedBonus,
                        duration: skill.duration || 5000
                    }));
                }
                
                // 持续时间后移除增益
                const duration = skill.duration || 5000;
                setTimeout(() => {
                    if (players[playerId]) {
                        // 移除增益值（而不是恢复到原始值）
                        player.stats.attack = Math.max(0, (player.stats.attack || 0) - attackBonus);
                        player.stats.defense = Math.max(0, (player.stats.defense || 0) - defenseBonus);
                        player.stats.speed = Math.max(0, (player.stats.speed || 0) - speedBonus);
                        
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
    for (let target of targets) {
        const mid = target.id;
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
    
    // 掉落魂骨（基于等级：50级以下1%，50-99级10%-40%，Boss 50%）
    const boneDropChance = calculateBoneDropChance(beastLevel, monster.isBoss);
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
   玩家死亡处理 - 先进入濒死状态
========================= */
function handlePlayerDeath(playerId, killerType, killerLevel) {
    try {
        const player = players[playerId];
        if (!player) return;
        
        // 防止重复处理
        if (player.isDead || player.isDying) return;
        
        const nickname = player.nickname || 'unknown';
        const playerX = player.x || 0;
        const playerY = player.y || 0;
        
        console.log('[DYING] 玩家', nickname, '被', killerType, 'Lv', killerLevel, '击倒 - 进入濒死状态');
        
        // 设置濒死状态
        player.isDying = true;
        player.dyingTime = Date.now();
        player.dyingKiller = killerType;
        player.dyingKillerLevel = killerLevel;
        player.stats.hp = 0;
        
        // 通知濒死玩家
        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
            player.ws.send(JSON.stringify({
                type: 'player_dying',
                killedBy: killerType || 'unknown',
                killerLevel: killerLevel || 0,
                timeLimit: 30 * 60 * 1000 // 30分钟
            }));
        }
        
        // 广播给所有玩家（显示SOS标记）
        broadcastAll({
            type: 'player_sos',
            dyingPlayerId: playerId,
            nickname: nickname,
            x: playerX,
            y: playerY,
            killedBy: killerType || 'unknown'
        });
        
        // 30分钟后如果还没被救，执行真正死亡
        player.dyingTimer = setTimeout(() => {
            if (player.isDying) {
                console.log('[DYING] 玩家', nickname, '濒死超时，执行永久死亡');
                executeRealDeath(playerId, killerType, killerLevel);
            }
        }, 30 * 60 * 1000); // 30分钟
        
    } catch (error) {
        console.error('[DYING] 处理濒死时发生错误:', error.message, error.stack);
    }
}

/* =========================
   执行真正的永久死亡 - 销户存档
========================= */
function executeRealDeath(playerId, killerType, killerLevel) {
    try {
        const player = players[playerId];
        if (!player) return;
        
        // 清除濒死计时器
        if (player.dyingTimer) {
            clearTimeout(player.dyingTimer);
            player.dyingTimer = null;
        }
        
        player.isDead = true;
        player.isDying = false;
        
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
        
        // 4. 广播玩家离开和SOS取消
        try {
            broadcastAll({
                type: 'player_sos_cancel',
                dyingPlayerId: playerId
            });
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
   救援濒死玩家
========================= */
function handleRescuePlayer(rescuerId, dyingPlayerId) {
    try {
        const rescuer = players[rescuerId];
        const dyingPlayer = players[dyingPlayerId];
        
        if (!rescuer || !dyingPlayer) {
            console.log('[RESCUE] 救援失败：玩家不存在');
            return;
        }
        
        if (!dyingPlayer.isDying) {
            console.log('[RESCUE] 救援失败：目标不在濒死状态');
            return;
        }
        
        // 检查距离（100像素内才能救援）
        const dx = rescuer.x - dyingPlayer.x;
        const dy = rescuer.y - dyingPlayer.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 100) {
            if (rescuer.ws && rescuer.ws.readyState === WebSocket.OPEN) {
                rescuer.ws.send(JSON.stringify({
                    type: 'rescue_failed',
                    reason: '距离太远，请靠近濒死玩家'
                }));
            }
            return;
        }
        
        // 清除濒死计时器
        if (dyingPlayer.dyingTimer) {
            clearTimeout(dyingPlayer.dyingTimer);
            dyingPlayer.dyingTimer = null;
        }
        
        // 复活濒死玩家
        dyingPlayer.isDying = false;
        dyingPlayer.dyingTime = null;
        dyingPlayer.dyingKiller = null;
        dyingPlayer.dyingKillerLevel = null;
        
        // 恢复10%生命值
        const maxHp = dyingPlayer.stats.maxHp || 100;
        dyingPlayer.stats.hp = Math.floor(maxHp * 0.1);
        
        // 金币转移（濒死玩家扣200给救援者，可以为负）
        const rescueReward = 200;
        dyingPlayer.inventory.gold = (dyingPlayer.inventory.gold || 0) - rescueReward;
        rescuer.inventory.gold = (rescuer.inventory.gold || 0) + rescueReward;
        
        const dyingNickname = dyingPlayer.nickname || 'unknown';
        const rescuerNickname = rescuer.nickname || 'unknown';
        
        console.log('[RESCUE] 玩家', rescuerNickname, '救援了', dyingNickname, '，获得', rescueReward, '金币');
        
        // 通知被救玩家
        if (dyingPlayer.ws && dyingPlayer.ws.readyState === WebSocket.OPEN) {
            dyingPlayer.ws.send(JSON.stringify({
                type: 'player_rescued',
                rescuerName: rescuerNickname,
                newHp: dyingPlayer.stats.hp,
                goldPaid: rescueReward,
                newGold: dyingPlayer.inventory.gold
            }));
        }
        
        // 通知救援者
        if (rescuer.ws && rescuer.ws.readyState === WebSocket.OPEN) {
            rescuer.ws.send(JSON.stringify({
                type: 'rescue_success',
                rescuedName: dyingNickname,
                goldReceived: rescueReward,
                newGold: rescuer.inventory.gold
            }));
        }
        
        // 广播取消SOS标记
        broadcastAll({
            type: 'player_sos_cancel',
            dyingPlayerId: dyingPlayerId
        });
        
        // 广播玩家状态更新
        broadcast({
            type: 'player_revived',
            playerId: dyingPlayerId,
            hp: dyingPlayer.stats.hp
        });
        
    } catch (error) {
        console.error('[RESCUE] 救援时发生错误:', error.message, error.stack);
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
