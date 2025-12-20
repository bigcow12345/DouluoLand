// shared/config/shop.js

/* =========================
   商店物品配置
========================= */

const SHOP_ITEMS = {
    // 可购买的物品
    buyable: {
        health_potion: {
            id: 'health_potion',
            name: '回血药',
            type: 'consumable',
            price: 30,  // 降低价格，提高性价比
            effect: { hp: 50 },
            description: '瞬间恢复50点生命值'
        },
        mana_potion: {
            id: 'mana_potion',
            name: '回蓝药',
            type: 'consumable',
            price: 30,  // 降低价格，提高性价比
            effect: { mp: 50 },
            description: '瞬间恢复50点魔法值'
        },
        expand_health_potion: {
            id: 'expand_health_potion',
            name: '扩充回血药上限',
            type: 'upgrade',
            price: 200,
            description: '回血药上限+5'
        },
        expand_mana_potion: {
            id: 'expand_mana_potion',
            name: '扩充回蓝药上限',
            type: 'upgrade',
            price: 200,
            description: '回蓝药上限+5'
        },
        absorb_pill: {
            id: 'absorb_pill',
            name: '凝魂丹',
            type: 'consumable',
            price: 200,
            description: '提高魂环吸收成功率，效果可叠加但递减'
        }
        // 注意：魂骨只能从玩家售卖的库存中购买，不在固定商品列表中
    },
    
    // 可出售的物品
    sellable: {
        meat: {
            id: 'meat',
            name: '魂兽肉',
            price: 15,  // 提高售价，让打怪更有收益
            description: '击杀魂兽获得的肉，可食用恢复30HP+15MP'
        },
        soulBone: {
            id: 'soulBone',
            name: '魂骨',
            basePrice: 100,
            description: '魂骨价格根据部位和等级浮动'
        }
    }
};

/* =========================
   魂骨价格配置
========================= */
const SOUL_BONE_PRICES = {
    // 卖出价格（玩家卖给商店）
    sell: {
        head: 10000,      // 头骨卖出1万
        torso: 8000,      // 躯干骨卖出8千
        leftArm: 6000,    // 左臂骨卖出6千
        rightArm: 6000,   // 右臂骨卖出6千
        leftLeg: 5000,    // 左腿骨卖出5千
        rightLeg: 5000    // 右腿骨卖出5千
    },
    // 买入价格倍率（相对于卖出价格的1.5倍）
    buyMultiplier: 1.5,
    // 稀有度加成
    rarityMultiplier: {
        common: 1.0,
        rare: 1.5,
        epic: 2.5,
        legendary: 5.0
    },
    // 等级加成（每10级+10%）
    levelBonus: 0.01  // 每级+1%
};

/* =========================
   计算魂骨卖出价格（玩家卖给商店）
========================= */
function calculateSoulBoneSellPrice(soulBone) {
    const basePrice = SOUL_BONE_PRICES.sell[soulBone.part] || 5000;
    const rarityMult = SOUL_BONE_PRICES.rarityMultiplier[soulBone.rarity] || 1.0;
    const levelMult = 1 + (soulBone.level || 1) * SOUL_BONE_PRICES.levelBonus;
    
    return Math.floor(basePrice * rarityMult * levelMult);
}

/* =========================
   计算魂骨购买价格（玩家从商店买）
========================= */
function calculateSoulBoneBuyPrice(soulBone) {
    const sellPrice = calculateSoulBoneSellPrice(soulBone);
    return Math.floor(sellPrice * SOUL_BONE_PRICES.buyMultiplier);
}

/* =========================
   计算魂骨价格（兼容旧代码，默认返回卖出价格）
========================= */
function calculateSoulBonePrice(soulBone) {
    return calculateSoulBoneSellPrice(soulBone);
}

/* =========================
   商店库存（全局共享）
========================= */
const shopInventory = {
    soulBones: []  // 玩家出售的魂骨会存储在这里
};

/* =========================
   药水上限配置
========================= */
const POTION_LIMITS = {
    health: {
        base: 10,
        expandCost: 200,
        expandAmount: 5
    },
    mana: {
        base: 10,
        expandCost: 200,
        expandAmount: 5
    }
};

/* =========================
   导出
========================= */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SHOP_ITEMS,
        SOUL_BONE_PRICES,
        calculateSoulBonePrice,
        calculateSoulBoneSellPrice,
        calculateSoulBoneBuyPrice,
        shopInventory,
        POTION_LIMITS
    };
}
