// 武魂配置文件

const WEAPON_SPIRITS = {
    sword: {
        id: "sword",
        name: "剑",
        type: "weapon",
        element: "metal",
        baseStats: {
            attack: 15,
            speed: 10,
            defense: 5,
            hpBonus: 0 // 器武魂无生命加成
        },
        attackRange: 80,
        attackType: "melee",
        sprite: "sword",
        description: "平衡型武器，攻击距离适中"
    },

    hammer: {
        id: "hammer",
        name: "锤",
        type: "weapon",
        element: "earth",
        baseStats: {
            attack: 25,
            speed: -10, // 降低速度（最慢之一）
            defense: 10,
            hpBonus: 0
        },
        attackRange: 80, // 与剑相同
        attackType: "melee",
        sprite: "hammer",
        description: "高攻击力，移动速度最慢"
    },

    staff: {
        id: "staff",
        name: "棍",
        type: "weapon",
        element: "wood",
        baseStats: {
            attack: 12,
            speed: 15,
            defense: 8,
            hpBonus: 0
        },
        attackRange: 100, // 比剑和锤远
        attackType: "melee",
        sprite: "staff",
        description: "攻击距离最远的近战武器"
    },

    bow: {
        id: "bow",
        name: "弓",
        type: "weapon",
        element: "wood",
        baseStats: {
            attack: 10, // 降低攻击力（最低）
            speed: 5,
            defense: 3,
            hpBonus: 0
        },
        attackRange: 250, // 远程攻击
        attackType: "ranged",
        sprite: "bow",
        description: "远程武器，攻击力最低但可以远距离攻击"
    }
};

const BEAST_SPIRITS = {
    wolf: {
        id: "wolf",
        name: "狼",
        type: "beast",
        element: "wood",
        baseStats: {
            attack: 18,
            speed: 25, // 提高速度（最快）
            defense: 8,
            hpBonus: 30 // 兽武魂有生命加成
        },
        attackRange: 70,
        attackType: "melee",
        transformBonus: {
            speed: 30,
            attack: 10
        },
        sprite: "wolf_form",
        description: "速度型兽武魂，移动速度最快"
    },

    tiger: {
        id: "tiger",
        name: "虎",
        type: "beast",
        element: "fire",
        baseStats: {
            attack: 22,
            speed: 15,
            defense: 10,
            hpBonus: 40
        },
        attackRange: 75,
        attackType: "melee",
        transformBonus: {
            attack: 20,
            defense: 5
        },
        sprite: "tiger_form",
        description: "攻击型兽武魂，爆发力强"
    },

    bear: {
        id: "bear",
        name: "熊",
        type: "beast",
        element: "earth",
        baseStats: {
            attack: 20,
            speed: -5, // 降低速度（最慢之一）
            defense: 20,
            hpBonus: 60 // 熊的生命加成最高
        },
        attackRange: 80,
        attackType: "melee",
        transformBonus: {
            defense: 30,
            hp: 50
        },
        sprite: "bear_form",
        description: "防御型兽武魂，生命值最高但移动速度慢"
    },

    dragon: {
        id: "dragon",
        name: "龙",
        type: "beast",
        element: "fire",
        baseStats: {
            attack: 30,
            speed: 12,
            defense: 15,
            hpBonus: 50
        },
        attackRange: 100,
        attackType: "melee",
        transformBonus: {
            attack: 30,
            defense: 20,
            hp: 30
        },
        sprite: "dragon_form",
        rare: true,
        description: "稀有兽武魂，全面强大"
    }
};

// 随机生成武魂
function generateRandomSoulSpirit() {
    const allSpirits = { ...WEAPON_SPIRITS, ...BEAST_SPIRITS };
    const spiritKeys = Object.keys(allSpirits);
    
    // 龙武魂稀有度低
    const weights = spiritKeys.map(key => 
        allSpirits[key].rare ? 0.05 : 1
    );
    
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;
    
    for (let i = 0; i < spiritKeys.length; i++) {
        random -= weights[i];
        if (random <= 0) {
            return allSpirits[spiritKeys[i]];
        }
    }
    
    return allSpirits[spiritKeys[0]];
}

// 导出配置
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { 
        WEAPON_SPIRITS, 
        BEAST_SPIRITS, 
        generateRandomSoulSpirit 
    };
}
