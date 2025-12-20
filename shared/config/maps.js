// 地图配置文件
// 地图大小：30000x30000（-15000到+15000）
// 地块大小：5000x5000
// 布局：6x6网格

const GRID_SIZE = 5000;
const MAP_SIZE = 30000;
const MAP_HALF = MAP_SIZE / 2; // 15000

// 计算地块坐标（从左上角A1开始）
// col: 1-6, row: 0-5 (A-F)
function getGridCoords(col, row) {
    const x = -MAP_HALF + (col - 1) * GRID_SIZE;
    const y = -MAP_HALF + row * GRID_SIZE;
    return { x, y, width: GRID_SIZE, height: GRID_SIZE };
}

const MAP_AREAS = {
    // 城镇（C3中心，1000x1000）
    town: {
        id: "town",
        name: "城镇",
        bounds: { x: -500, y: -500, width: 1000, height: 1000 },
        safeZone: true,
        spawnPoint: { x: 0, y: 0 },
        features: ["trade", "respawn", "noPVP"],
        bgColor: 0x8b7355,
        element: null,
        level: 0
    },
    
    // 武魂斗魂场入口（城镇右上角，200x200）
    arena_entrance: {
        id: "arena_entrance",
        name: "武魂斗魂场",
        bounds: { x: 500, y: -700, width: 200, height: 200 },
        safeZone: true,
        features: ["arena", "noPVP"],
        bgColor: 0x4a0080,
        element: null,
        level: 0
    },
    
    // === 海洋/湖泊区域（水属性）===
    // A行全部（最远，等级5）
    ocean_A1: { id: "ocean_A1", name: "北海深渊(Boss)", bounds: getGridCoords(1, 0), safeZone: false, element: "water", bgColor: 0x0f172a, level: 6, isBoss: true },
    ocean_A2: { id: "ocean_A2", name: "北海", bounds: getGridCoords(2, 0), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_A3: { id: "ocean_A3", name: "北海", bounds: getGridCoords(3, 0), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_A4: { id: "ocean_A4", name: "北海", bounds: getGridCoords(4, 0), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_A5: { id: "ocean_A5", name: "北海", bounds: getGridCoords(5, 0), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_A6: { id: "ocean_A6", name: "北海", bounds: getGridCoords(6, 0), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    
    // 西侧海洋
    ocean_B1: { id: "ocean_B1", name: "西海", bounds: getGridCoords(1, 1), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 4 },
    ocean_C1: { id: "ocean_C1", name: "西海", bounds: getGridCoords(1, 2), safeZone: false, element: "water", bgColor: 0x2563eb, level: 3 },
    ocean_D1: { id: "ocean_D1", name: "西海", bounds: getGridCoords(1, 3), safeZone: false, element: "water", bgColor: 0x2563eb, level: 3 },
    ocean_E1: { id: "ocean_E1", name: "西海", bounds: getGridCoords(1, 4), safeZone: false, element: "water", bgColor: 0x2563eb, level: 3 },
    ocean_F1: { id: "ocean_F1", name: "西南深渊(Boss)", bounds: getGridCoords(1, 5), safeZone: false, element: "water", bgColor: 0x0f172a, level: 6, isBoss: true },
    
    // 东侧海洋
    ocean_E6: { id: "ocean_E6", name: "东海", bounds: getGridCoords(6, 4), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 4 },
    ocean_F6: { id: "ocean_F6", name: "东南深渊(Boss)", bounds: getGridCoords(6, 5), safeZone: false, element: "water", bgColor: 0x0f172a, level: 6, isBoss: true },
    
    // F行其他（南侧，最远）
    ocean_F2: { id: "ocean_F2", name: "南海", bounds: getGridCoords(2, 5), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_F3: { id: "ocean_F3", name: "南海", bounds: getGridCoords(3, 5), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_F4: { id: "ocean_F4", name: "南海", bounds: getGridCoords(4, 5), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    ocean_F5: { id: "ocean_F5", name: "南海", bounds: getGridCoords(5, 5), safeZone: false, element: "water", bgColor: 0x1e3a8a, level: 5 },
    
    // === 沙漠区域（火属性）===
    desert_C2: { id: "desert_C2", name: "西部沙漠", bounds: getGridCoords(2, 2), safeZone: false, element: "fire", bgColor: 0xedc9af, level: 2 },
    desert_B3: { id: "desert_B3", name: "北部沙漠", bounds: getGridCoords(3, 1), safeZone: false, element: "fire", bgColor: 0xedc9af, level: 3 },
    
    // === 矿区（土属性）===
    mine_B4: { id: "mine_B4", name: "北部矿区", bounds: getGridCoords(4, 1), safeZone: false, element: "earth", bgColor: 0x78716c, level: 3 },
    
    // === 平原区域（木属性）===
    plains_C3: { id: "plains_C3", name: "中央平原", bounds: getGridCoords(3, 2), safeZone: false, element: "wood", bgColor: 0x9acd32, level: 1 },
    plains_C4: { id: "plains_C4", name: "东部平原", bounds: getGridCoords(4, 2), safeZone: false, element: "wood", bgColor: 0x9acd32, level: 2 },
    plains_D2: { id: "plains_D2", name: "西南平原", bounds: getGridCoords(2, 3), safeZone: false, element: "wood", bgColor: 0x9acd32, level: 2 },
    plains_D3: { id: "plains_D3", name: "南部平原", bounds: getGridCoords(3, 3), safeZone: false, element: "wood", bgColor: 0x9acd32, level: 1 },
    plains_D4: { id: "plains_D4", name: "东南平原", bounds: getGridCoords(4, 3), safeZone: false, element: "wood", bgColor: 0x9acd32, level: 2 },
    
    // === 森林区域（木属性）===
    forest_B2: { id: "forest_B2", name: "西北森林", bounds: getGridCoords(2, 1), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 2 },
    forest_B5: { id: "forest_B5", name: "东北森林", bounds: getGridCoords(5, 1), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 3 },
    forest_C5: { id: "forest_C5", name: "东部森林", bounds: getGridCoords(5, 2), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 2 },
    forest_D5: { id: "forest_D5", name: "东南森林", bounds: getGridCoords(5, 3), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 3 },
    forest_E2: { id: "forest_E2", name: "西南森林", bounds: getGridCoords(2, 4), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 3 },
    forest_E3: { id: "forest_E3", name: "南部森林", bounds: getGridCoords(3, 4), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 2 },
    forest_E4: { id: "forest_E4", name: "东南森林", bounds: getGridCoords(4, 4), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 3 },
    forest_E5: { id: "forest_E5", name: "东部森林", bounds: getGridCoords(5, 4), safeZone: false, element: "wood", bgColor: 0x2d5016, level: 4 }
};

// 检查坐标是否在某个区域内
function getAreaByPosition(x, y) {
    for (let areaId in MAP_AREAS) {
        const area = MAP_AREAS[areaId];
        const bounds = area.bounds;
        
        if (x >= bounds.x && x <= bounds.x + bounds.width &&
            y >= bounds.y && y <= bounds.y + bounds.height) {
            return area;
        }
    }
    return null;
}

// 检查是否在安全区
function isInSafeZone(x, y) {
    const area = getAreaByPosition(x, y);
    return area ? area.safeZone : false;
}

// 获取区域的魂兽等级范围（5层分布）
// 每层限制最高等级，低级魂兽在所有区域都可能出现
// 等级分布采用正态分布，偏向区域最高等级
function getMonsterLevelRange(areaId) {
    const area = MAP_AREAS[areaId];
    if (!area || area.safeZone) return null;
    
    const baseLevel = area.level || 1;
    
    // 5层等级分布：min始终为1，max随区域等级提升
    const levelRanges = {
        1: { min: 1, max: 19 },
        2: { min: 1, max: 29 },
        3: { min: 1, max: 59 },
        4: { min: 1, max: 79 },
        5: { min: 1, max: 99 },
        6: { min: 100, max: 100 }  // Boss区域，固定100级
    };
    
    return levelRanges[baseLevel] || { min: 1, max: 19 };
}

// 计算魂骨掉落概率（基于魂兽等级）
// 50级以下：1%，50-99级：10%-40%线性增长，100级Boss：50%
function calculateBoneDropChance(monsterLevel, isBoss) {
    if (isBoss) return 0.5; // Boss固定50%
    if (monsterLevel < 50) return 0.01; // 50级以下1%
    // 50-99级：从10%线性增长到40%
    // level 50 -> 10%, level 99 -> 40%
    const progress = (monsterLevel - 50) / 49; // 0到1
    return 0.10 + progress * 0.30; // 10% + 0-30%
}

// 导出配置
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
        MAP_AREAS, 
        getAreaByPosition, 
        isInSafeZone,
        getMonsterLevelRange,
        calculateBoneDropChance,
        GRID_SIZE,
        MAP_SIZE,
        MAP_HALF
    };
}
