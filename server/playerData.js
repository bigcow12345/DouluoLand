const fs = require('fs');
const path = require('path');

// 数据目录
const DATA_DIR = path.join(__dirname, 'data');
const PLAYERS_FILE = path.join(DATA_DIR, 'players.json');
const DEAD_PLAYERS_FILE = path.join(DATA_DIR, 'dead_players.json');
const SHOP_FILE = path.join(DATA_DIR, 'shop.json');
const MONSTERS_FILE = path.join(DATA_DIR, 'monsters.json');
const ARENA_RECORDS_FILE = path.join(DATA_DIR, 'arena_records.json');

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

class PlayerDataManager {
    constructor() {
        this.players = this.loadAllPlayers();
    }
    
    loadAllPlayers() {
        try {
            if (fs.existsSync(PLAYERS_FILE)) {
                const data = fs.readFileSync(PLAYERS_FILE, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('[PlayerData] 加载失败:', error);
        }
        return {};
    }
    
    saveAllPlayers() {
        try {
            fs.writeFileSync(
                PLAYERS_FILE, 
                JSON.stringify(this.players, null, 2),
                'utf8'
            );
            console.log('[PlayerData] 保存成功，玩家数量:', Object.keys(this.players).length);
            return true;
        } catch (error) {
            console.error('[PlayerData] 保存失败:', error);
            return false;
        }
    }
    
    getPlayer(nickname) {
        return this.players[nickname] || null;
    }
    
    createPlayer(nickname, initialData) {
        this.players[nickname] = {
            nickname: nickname,
            createdAt: new Date().toISOString(),
            lastLogin: new Date().toISOString(),
            ...initialData
        };
        this.saveAllPlayers();
        return this.players[nickname];
    }
    
    updatePlayer(nickname, data) {
        if (!this.players[nickname]) {
            return false;
        }
        this.players[nickname] = {
            ...this.players[nickname],
            ...data,
            lastLogin: new Date().toISOString()
        };
        return true;
    }
    
    deletePlayer(nickname) {
        if (this.players[nickname]) {
            delete this.players[nickname];
            this.saveAllPlayers();
            return true;
        }
        return false;
    }
    
    // 将玩家存档到已死亡玩家文件，然后从活跃玩家中删除
    archiveDeadPlayer(nickname, deathInfo) {
        const playerData = this.players[nickname];
        if (!playerData) {
            return false;
        }
        
        // 加载已死亡玩家数据
        let deadPlayers = {};
        try {
            if (fs.existsSync(DEAD_PLAYERS_FILE)) {
                const data = fs.readFileSync(DEAD_PLAYERS_FILE, 'utf8');
                deadPlayers = JSON.parse(data);
            }
        } catch (error) {
            console.error('[PlayerData] 加载死亡玩家数据失败:', error);
        }
        
        // 生成唯一的存档ID（昵称_时间戳）
        const archiveId = `${nickname}_${Date.now()}`;
        
        // 存档玩家数据
        deadPlayers[archiveId] = {
            ...playerData,
            deathInfo: {
                killedBy: deathInfo.killedBy,
                killerLevel: deathInfo.killerLevel,
                deathTime: new Date().toISOString(),
                deathLocation: deathInfo.location || { x: 0, y: 0 }
            },
            archived: true
        };
        
        // 保存死亡玩家文件
        try {
            fs.writeFileSync(
                DEAD_PLAYERS_FILE,
                JSON.stringify(deadPlayers, null, 2),
                'utf8'
            );
            console.log('[PlayerData] 死亡玩家存档成功:', archiveId);
        } catch (error) {
            console.error('[PlayerData] 保存死亡玩家失败:', error);
            return false;
        }
        
        // 从活跃玩家中删除
        delete this.players[nickname];
        this.saveAllPlayers();
        
        console.log('[PlayerData] 玩家', nickname, '已销户并存档');
        return archiveId;
    }
    
    // 获取所有死亡玩家存档
    getDeadPlayers() {
        try {
            if (fs.existsSync(DEAD_PLAYERS_FILE)) {
                const data = fs.readFileSync(DEAD_PLAYERS_FILE, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('[PlayerData] 加载死亡玩家数据失败:', error);
        }
        return {};
    }
    
    // ============ 商店数据持久化 ============
    
    loadShopData() {
        try {
            if (fs.existsSync(SHOP_FILE)) {
                const data = fs.readFileSync(SHOP_FILE, 'utf8');
                console.log('[ShopData] 加载商店数据成功');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('[ShopData] 加载失败:', error);
        }
        return { soulBones: [] };
    }
    
    saveShopData(shopInventory) {
        try {
            fs.writeFileSync(
                SHOP_FILE,
                JSON.stringify(shopInventory, null, 2),
                'utf8'
            );
            console.log('[ShopData] 保存成功，魂骨数量:', shopInventory.soulBones?.length || 0);
            return true;
        } catch (error) {
            console.error('[ShopData] 保存失败:', error);
            return false;
        }
    }
    
    // ============ 魂兽数据持久化 ============
    
    loadMonstersData() {
        try {
            if (fs.existsSync(MONSTERS_FILE)) {
                const data = fs.readFileSync(MONSTERS_FILE, 'utf8');
                const parsed = JSON.parse(data);
                console.log('[MonstersData] 加载魂兽数据成功，数量:', Object.keys(parsed).length);
                return parsed;
            }
        } catch (error) {
            console.error('[MonstersData] 加载失败:', error);
        }
        return {};
    }
    
    saveMonstersData(monsters) {
        try {
            // 只保存必要的魂兽数据（排除ws等不可序列化的字段）
            const saveData = {};
            for (const mid in monsters) {
                const m = monsters[mid];
                saveData[mid] = {
                    x: m.x,
                    y: m.y,
                    hp: m.hp,
                    maxHp: m.maxHp,
                    level: m.level,
                    type: m.type,
                    element: m.element,
                    areaId: m.areaId,
                    homeX: m.homeX,
                    homeY: m.homeY,
                    habitatRadius: m.habitatRadius,
                    isBoss: m.isBoss,
                    attack: m.attack,
                    defense: m.defense,
                    speed: m.speed
                };
            }
            
            fs.writeFileSync(
                MONSTERS_FILE,
                JSON.stringify(saveData, null, 2),
                'utf8'
            );
            console.log('[MonstersData] 保存成功，魂兽数量:', Object.keys(saveData).length);
            return true;
        } catch (error) {
            console.error('[MonstersData] 保存失败:', error);
            return false;
        }
    }
    
    // ============ 竞技场战绩持久化 ============
    
    loadArenaRecords() {
        try {
            if (fs.existsSync(ARENA_RECORDS_FILE)) {
                const data = fs.readFileSync(ARENA_RECORDS_FILE, 'utf8');
                console.log('[ArenaData] 加载竞技场战绩成功');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('[ArenaData] 加载失败:', error);
        }
        return [];
    }
    
    saveArenaRecords(records) {
        try {
            // 只保留最近100条记录
            const recentRecords = records.slice(-100);
            fs.writeFileSync(
                ARENA_RECORDS_FILE,
                JSON.stringify(recentRecords, null, 2),
                'utf8'
            );
            console.log('[ArenaData] 保存成功，战绩数量:', recentRecords.length);
            return true;
        } catch (error) {
            console.error('[ArenaData] 保存失败:', error);
            return false;
        }
    }
}

module.exports = new PlayerDataManager();
