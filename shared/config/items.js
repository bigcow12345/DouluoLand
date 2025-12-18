// 物品配置文件

const ITEMS = {
    // 药品
    health_potion_small: {
        id: "health_potion_small",
        name: "小型回血药",
        type: "consumable",
        effect: { hp: 50 },
        price: 10,
        sprite: "potion_red_small"
    },

    health_potion_large: {
        id: "health_potion_large",
        name: "大型回血药",
        type: "consumable",
        effect: { hp: 150 },
        price: 30,
        sprite: "potion_red_large"
    },

    mana_potion_small: {
        id: "mana_potion_small",
        name: "小型回蓝药",
        type: "consumable",
        effect: { mp: 50 },
        price: 10,
        sprite: "potion_blue_small"
    },

    mana_potion_large: {
        id: "mana_potion_large",
        name: "大型回蓝药",
        type: "consumable",
        effect: { mp: 150 },
        price: 30,
        sprite: "potion_blue_large"
    },

    // 保命道具
    revival_token: {
        id: "revival_token",
        name: "复活令牌",
        type: "special",
        effect: { revive: true },
        price: 100,
        sprite: "token_gold"
    },

    teleport_scroll: {
        id: "teleport_scroll",
        name: "传送卷轴",
        type: "special",
        effect: { teleport: "town" },
        price: 50,
        sprite: "scroll"
    },

    // 攻击道具
    bomb: {
        id: "bomb",
        name: "炸弹",
        type: "attack",
        effect: { damage: 100, radius: 150 },
        price: 40,
        sprite: "bomb"
    },

    poison_dart: {
        id: "poison_dart",
        name: "毒镖",
        type: "attack",
        effect: { damage: 30, poison: 5 },
        price: 20,
        sprite: "dart"
    },

    // 魂兽肉
    beast_meat: {
        id: "beast_meat",
        name: "魂兽肉",
        type: "material",
        tradeable: true,
        price: 5,
        sprite: "meat"
    }
};

// 魂骨部位
const SOUL_BONE_PARTS = {
    head: { name: "头部魂骨", slot: "head" },
    torso: { name: "躯干魂骨", slot: "torso" },
    leftArm: { name: "左臂魂骨", slot: "leftArm" },
    rightArm: { name: "右臂魂骨", slot: "rightArm" },
    leftLeg: { name: "左腿魂骨", slot: "leftLeg" },
    rightLeg: { name: "右腿魂骨", slot: "rightLeg" }
};

// 导出配置
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ITEMS, SOUL_BONE_PARTS };
}
