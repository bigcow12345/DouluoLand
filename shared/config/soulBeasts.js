// 魂兽配置文件 - 可扩展框架
// habitat 使用相对位置（相对于地块，0-1范围）
// offsetX/offsetY: 0=左/上, 0.5=中间, 1=右/下
// radius: 相对于地块大小的比例（1.0 = 整个地块，约5000像素）

const SOUL_BEASTS = {
    // 火属性魂兽
    fire_lizard: {
        id: "fire_lizard",
        name: "火蜥蜴",
        element: "fire",
        // 栖息地：覆盖整个火属性地块
        habitats: [
            { offsetX: 0.3, offsetY: 0.3, radius: 0.5 },  // 左上大区域
            { offsetX: 0.7, offsetY: 0.5, radius: 0.4 }   // 右中区域
        ],
        baseStats: {
            hp: 150,
            attack: 35,
            defense: 20,
            speed: 140
        },
        drops: {
            meat: { chance: 1.0, amount: [1, 3] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["head", "leftArm"],
                skills: ["火焰吐息", "灼烧抗性"]
            }
        },
        skills: ["火球术", "火焰冲撞"],
        sprite: "fire_lizard"
    },

    fire_slime: {
        id: "fire_slime",
        name: "火史莱姆",
        element: "fire",
        // 栖息地：覆盖整个火属性地块
        habitats: [
            { offsetX: 0.7, offsetY: 0.3, radius: 0.5 },  // 右上大区域
            { offsetX: 0.4, offsetY: 0.6, radius: 0.45 }  // 中下区域
        ],
        baseStats: {
            hp: 100,
            attack: 30,
            defense: 50,
            speed: 80
        },
        drops: {
            meat: { chance: 1.0, amount: [1, 2] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["torso"],
                skills: ["火焰护盾"]
            }
        },
        skills: ["火焰弹"],
        sprite: "fire_slime"
    },

    // 水属性魂兽
    water_snake: {
        id: "water_snake",
        name: "水蛇",
        element: "water",
        // 栖息地：覆盖整个水属性地块
        habitats: [
            { offsetX: 0.3, offsetY: 0.5, radius: 0.5 },   // 左半区域
            { offsetX: 0.7, offsetY: 0.5, radius: 0.5 }    // 右半区域
        ],
        baseStats: {
            hp: 100,
            attack: 40,
            defense: 30,
            speed: 145
        },
        drops: {
            meat: { chance: 1.0, amount: [1, 2] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["rightArm", "leftLeg"],
                skills: ["水流缠绕", "游泳加速"]
            }
        },
        skills: ["水箭", "毒液喷射"],
        sprite: "water_snake"
    },

    piranha: {
        id: "piranha",
        name: "食人鱼",
        element: "water",
        // 栖息地：覆盖整个水属性地块
        habitats: [
            { offsetX: 0.5, offsetY: 0.5, radius: 0.6 },   // 中心大区域
            { offsetX: 0.3, offsetY: 0.7, radius: 0.4 }    // 左下区域
        ],
        baseStats: {
            hp: 50,
            attack: 10,
            defense: 10,
            speed: 145
        },
        drops: {
            meat: { chance: 1.0, amount: [1, 1] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["head"],
                skills: ["撕咬强化"]
            }
        },
        skills: ["疯狂撕咬"],
        sprite: "piranha"
    },

    // 木属性魂兽
    forest_wolf: {
        id: "forest_wolf",
        name: "森林狼",
        element: "wood",
        // 栖息地：覆盖整个森林地块
        habitats: [
            { offsetX: 0.3, offsetY: 0.3, radius: 0.5 },   // 左上大区域
            { offsetX: 0.7, offsetY: 0.7, radius: 0.5 }    // 右下大区域
        ],
        baseStats: {
            hp: 90,
            attack: 40,
            defense: 10,
            speed: 140
        },
        drops: {
            meat: { chance: 1.0, amount: [2, 4] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["leftLeg", "rightLeg"],
                skills: ["疾风步", "嗅觉强化"]
            }
        },
        skills: ["利爪撕裂", "狼嚎"],
        sprite: "forest_wolf"
    },

    tree_spirit: {
        id: "tree_spirit",
        name: "树精",
        element: "wood",
        // 栖息地：覆盖整个森林地块
        habitats: [
            { offsetX: 0.5, offsetY: 0.5, radius: 0.6 },   // 中心大区域
            { offsetX: 0.5, offsetY: 0.3, radius: 0.4 }    // 中上区域
        ],
        baseStats: {
            hp: 200,
            attack: 35,
            defense: 80,
            speed: 80
        },
        drops: {
            meat: { chance: 0.8, amount: [1, 2] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["torso", "leftArm"],
                skills: ["生命恢复", "藤蔓缠绕"]
            }
        },
        skills: ["根须束缚", "治疗"],
        sprite: "tree_spirit"
    },

    // 金/土属性魂兽
    iron_golem: {
        id: "iron_golem",
        name: "铁傀儡",
        element: "earth",  // 改为土属性，因为没有金属性地块
        // 栖息地：覆盖整个土属性地块
        habitats: [
            { offsetX: 0.4, offsetY: 0.5, radius: 0.5 },   // 左中大区域
            { offsetX: 0.6, offsetY: 0.6, radius: 0.5 }    // 右下大区域
        ],
        baseStats: {
            hp: 250,
            attack: 45,
            defense: 70,
            speed: 90
        },
        drops: {
            meat: { chance: 0.5, amount: [1, 1] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["torso", "rightArm"],
                skills: ["钢铁之躯", "重击"]
            }
        },
        skills: ["金属风暴", "铁壁"],
        sprite: "iron_golem"
    },

    rock_turtle: {
        id: "rock_turtle",
        name: "岩龟",
        element: "earth",
        // 栖息地：覆盖整个土属性地块
        habitats: [
            { offsetX: 0.5, offsetY: 0.4, radius: 0.55 },  // 中上大区域
            { offsetX: 0.4, offsetY: 0.7, radius: 0.45 }   // 左下大区域
        ],
        baseStats: {
            hp: 250,
            attack: 30,
            defense: 120,
            speed: 50
        },
        drops: {
            meat: { chance: 1.0, amount: [2, 3] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.01, 
                parts: ["torso", "head"],
                skills: ["大地护盾", "防御强化"]
            }
        },
        skills: ["岩石投掷", "龟壳防御"],
        sprite: "rock_turtle"
    },

    // ============ BOSS魂兽 (100级) ============
    // Boss使用绝对坐标，只在特定区域生成
    
    deep_whale: {
        id: "deep_whale",
        name: "深海巨鲸",
        element: "water",
        isBoss: true,
        bossArea: "ocean_A1",
        habitats: [
            { offsetX: 0.5, offsetY: 0.5, radius: 0.3 }  // Boss区域中心
        ],
        baseStats: {
            hp: 5000,
            attack: 150,
            defense: 100,
            speed: 148
        },
        drops: {
            meat: { chance: 1.0, amount: [10, 20] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.5,
                parts: ["head", "torso"],
                skills: ["深海之力", "巨鲸吞噬"]
            }
        },
        skills: ["海啸", "深渊漩涡", "巨鲸冲撞", "水压粉碎", "深海领域"],
        sprite: "deep_whale",
        description: "北海深渊的霸主，拥有毁天灭地的力量"
    },

    hydra_king: {
        id: "hydra_king",
        name: "九头蛇王",
        element: "water",
        isBoss: true,
        bossArea: "ocean_F1",
        habitats: [
            { offsetX: 0.5, offsetY: 0.5, radius: 0.3 }
        ],
        baseStats: {
            hp: 4500,
            attack: 180,
            defense: 60,
            speed: 149
        },
        drops: {
            meat: { chance: 1.0, amount: [10, 20] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.5,
                parts: ["head", "leftArm", "rightArm"],
                skills: ["九头连击", "剧毒之血"]
            }
        },
        skills: ["九头齐咬", "毒雾弥漫", "蛇王缠绕", "再生之力", "死亡凝视"],
        sprite: "hydra_king",
        description: "西南深渊的恐怖存在，九个头颅各具神通"
    },

    sea_dragon: {
        id: "sea_dragon",
        name: "海龙皇",
        element: "water",
        isBoss: true,
        bossArea: "ocean_F6",
        habitats: [
            { offsetX: 0.5, offsetY: 0.5, radius: 0.3 }
        ],
        baseStats: {
            hp: 4800,
            attack: 160,
            defense: 100,
            speed: 149
        },
        drops: {
            meat: { chance: 1.0, amount: [10, 20] },
            soulRing: { chance: 1.0 },
            soulBone: { 
                chance: 0.5,
                parts: ["torso", "leftLeg", "rightLeg"],
                skills: ["龙皇之威", "海神护佑"]
            }
        },
        skills: ["龙息", "龙卷风暴", "龙鳞护体", "海神之怒", "龙皇领域"],
        sprite: "sea_dragon",
        description: "东南深渊的至尊王者，传说中的海中神龙"
    }
};

// 元素配置
const ELEMENTS = {
    fire: { name: "火", color: 0xff4444, area: "沙漠" },
    water: { name: "水", color: 0x4444ff, area: "湖泊" },
    wood: { name: "木", color: 0x44ff44, area: "森林" },
    metal: { name: "金", color: 0xcccccc, area: "矿区" },
    earth: { name: "土", color: 0xaa8844, area: "平原" }
};

// 导出配置
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SOUL_BEASTS, ELEMENTS };
}
