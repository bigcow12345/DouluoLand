// 武魂配置文件
// 
// 武魂分为两大类：器武魂(WEAPON_SPIRITS)和兽武魂(BEAST_SPIRITS)
// 玩家在创建角色时会随机获得一个武魂，武魂决定了角色的基础属性和战斗风格

/* ========================================
   器武魂 (WEAPON_SPIRITS)
   - 器武魂是武器类型的武魂，如剑、锤、棍、弓等
   - 特点：无生命加成(hpBonus=0)，但攻击属性各有特色
   - 没有变身能力(transformBonus)
======================================== */
const WEAPON_SPIRITS = {
    // 【剑】- 平衡型器武魂示例
    sword: {
        id: "sword",              // 唯一标识符，用于代码中引用
        name: "剑",               // 显示名称，用于UI展示
        type: "weapon",           // 武魂类型: "weapon"=器武魂, "beast"=兽武魂
        element: "metal",         // 元素属性: metal/earth/wood/fire/water，影响技能效果
        baseStats: {              // 基础属性加成，会加到玩家的基础属性上
            attack: 15,           // 攻击力加成，影响普攻和技能伤害
            speed: 10,            // 速度加成，影响移动速度(基础150+speed)
            defense: 5,           // 防御力加成，减少受到的伤害
            hpBonus: 0            // 生命值加成，器武魂通常为0
        },
        attackRange: 80,          // 攻击范围(像素)，决定普攻能打多远
        attackType: "melee",      // 攻击类型: "melee"=近战, "ranged"=远程
        sprite: "sword",          // 精灵图名称，用于渲染武魂外观
        description: "平衡型武器，攻击距离适中"  // 描述文字，用于UI展示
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
            attack: 5, // 降低攻击力（最低）
            speed: -20,
            defense: 3,
            hpBonus: 0
        },
        attackRange: 200, // 远程攻击
        attackType: "ranged",
        sprite: "bow",
        description: "远程武器，攻击力最低但可以远距离攻击"
    }
};

/* ========================================
   兽武魂 (BEAST_SPIRITS)
   - 兽武魂是动物/神兽类型的武魂，如狼、虎、熊、龙等
   - 特点：有生命加成(hpBonus>0)，更适合近战
   - 拥有变身能力(transformBonus)，变身后获得额外属性加成
======================================== */
const BEAST_SPIRITS = {
    // 【狼】- 速度型兽武魂示例
    wolf: {
        id: "wolf",               // 唯一标识符
        name: "狼",               // 显示名称
        type: "beast",            // 武魂类型: "beast"=兽武魂
        element: "wood",          // 元素属性，影响技能效果和克制关系
        baseStats: {              // 基础属性加成
            attack: 18,           // 攻击力加成
            speed: 25,            // 速度加成(最快)，狼的特色是高机动性
            defense: 8,           // 防御力加成
            hpBonus: 30           // 生命值加成，兽武魂特有，增加最大HP
        },
        attackRange: 70,          // 攻击范围(像素)
        attackType: "melee",      // 攻击类型: 近战
        transformBonus: {         // 变身加成(兽武魂特有)，百分比加成
            speedPercent: 30,     // 变身后速度+30%
            attackPercent: 15     // 变身后攻击+15%
        },
        sprite: "wolf_form",      // 精灵图名称(变身形态)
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
            attackPercent: 25,    // 变身后攻击+25%
            defensePercent: 10    // 变身后防御+10%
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
            defensePercent: 40,   // 变身后防御+40%
            hpPercent: 20         // 变身后最大HP+20%（并恢复该数值）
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
            attackPercent: 30,    // 变身后攻击+30%
            defensePercent: 25,   // 变身后防御+25%
            hpPercent: 15         // 变身后最大HP+15%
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
