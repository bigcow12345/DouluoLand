// 游戏逻辑工具函数

// 计算凝魂丹提供的成功率加成
// 第1颗+10%，第2颗+8%，第3颗+6%...递减
// 10颗总计: 10+8+6+4+2+2+2+2+2+2 = 40%
function calculateAbsorbPillBonus(pillCount) {
    if (pillCount <= 0) return 0;
    
    let bonus = 0;
    for (let i = 1; i <= pillCount; i++) {
        // 前5颗递减：10%, 8%, 6%, 4%, 2%
        // 之后每颗固定2%
        if (i <= 5) {
            bonus += (12 - i * 2) / 100; // 10%, 8%, 6%, 4%, 2%
        } else {
            bonus += 0.01; // 固定1%
        }
    }
    return bonus;
}

// 计算魂环吸收成功率
// pillCount: 玩家服用的凝魂丹数量
function calculateAbsorbSuccessRate(playerLevel, ringLevel, pillCount = 0) {
    const levelDiff = ringLevel - playerLevel; // 魂环等级 - 玩家等级
    
    // 魂环等级低于或等于玩家等级+5，100%成功
    if (levelDiff <= 5) {
        return 1.0;
    }
    
    // 基础成功率：超出5级后，每超1级降低10%
    // 例如：玩家10级，魂环15级 -> levelDiff=5 -> 100%
    //       玩家10级，魂环16级 -> levelDiff=6 -> 90%
    //       玩家10级，魂环20级 -> levelDiff=10 -> 50%
    let baseRate = Math.max(0, 1.0 - (levelDiff - 5) * 0.1);
    
    // 加上凝魂丹加成
    const pillBonus = calculateAbsorbPillBonus(pillCount);
    const finalRate = Math.min(1.0, baseRate + pillBonus);
    
    return finalRate;
}

// 检查是否在瓶颈期
function isAtBottleneck(level, hasRingAtLevel) {
    // 每10级是一个瓶颈
    if (level % 10 === 0 && level > 0 && level <= 100) {
        // 检查是否已经吸收了该等级的魂环
        return !hasRingAtLevel;
    }
    return false;
}

// 计算魂兽体型缩放
function calculateBeastScale(level) {
    // 基础大小 1.0，每10级增加 1
    return 0.5 + Math.floor(level / 10) * 1;
}

// 计算魂兽属性（基于等级）
function calculateBeastStats(baseStats, level) {
    // 增加难度：每级增加50%属性（大幅提升魂兽强度）
    const multiplier = 1 + (level - 1) * 0.5;
    
    return {
        hp: Math.floor(baseStats.hp * multiplier),
        attack: Math.floor(baseStats.attack * multiplier),
        defense: Math.floor(baseStats.defense * multiplier),
        speed: baseStats.speed // 速度不随等级变化
    };
}

// 计算经验需求
function calculateExpRequired(level) {
    // 基础经验 100，每级增加 50
    return 100 + level * 50;
}

// 计算魂环总等级加成
function calculateRingLevelBonus(soulRings) {
    if (!soulRings || soulRings.length === 0) return { attack: 0, defense: 0, hp: 0, mp: 0 };
    
    let totalBonus = { attack: 0, defense: 0, hp: 0, mp: 0 };
    
    for (const ring of soulRings) {
        const ringLevel = ring.level || 1;
        // 每个魂环根据等级提供加成
        // 基础加成 + 等级加成（每10级额外+1）
        const levelFactor = 1 + Math.floor(ringLevel / 10) * 0.5;
        totalBonus.attack += Math.floor(5 * levelFactor);
        totalBonus.defense += Math.floor(3 * levelFactor);
        totalBonus.hp += Math.floor(20 * levelFactor);
        totalBonus.mp += Math.floor(10 * levelFactor);
    }
    
    return totalBonus;
}

// 计算玩家属性（基于等级和武魂）
// training 参数可选，包含 hpBonus, mpBonus, defenseBonus
function calculatePlayerStats(level, soulSpirit, soulRings, soulBones, training) {
    const baseHp = 100;
    const baseMp = 100;
    const baseAttack = 10;
    const baseDefense = 5;
    
    // 等级加成
    let hp = baseHp + level * 10;
    let mp = baseMp + level * 10;
    let attack = baseAttack + level * 2;
    let defense = baseDefense + level * 1;
    
    // 武魂加成
    if (soulSpirit) {
        attack += soulSpirit.baseStats.attack;
        defense += soulSpirit.baseStats.defense;
    }
    
    // 魂环加成（根据每个魂环的等级计算）
    const ringBonus = calculateRingLevelBonus(soulRings);
    attack += ringBonus.attack;
    defense += ringBonus.defense;
    hp += ringBonus.hp;
    mp += ringBonus.mp;
    
    // 魂骨加成
    let boneBonus = 0;
    for (let part in soulBones) {
        if (soulBones[part]) {
            boneBonus += 10;
        }
    }
    attack += boneBonus;
    defense += boneBonus;
    
    // 体魄锻炼加成
    if (training) {
        hp += training.hpBonus || 0;
        mp += training.mpBonus || 0;
        defense += training.defenseBonus || 0;
    }
    
    return {
        maxHp: hp,
        maxMp: mp,
        attack,
        defense
    };
}

// 吸收魂环失败惩罚
function applyAbsorbFailurePenalty(playerLevel) {
    // 掉落 5-10 级
    const levelLoss = 5 + Math.floor(Math.random() * 6);
    const newLevel = Math.max(1, playerLevel - levelLoss);
    
    return {
        newLevel,
        levelLoss,
        hpPercent: 0.01 // 残血 10%
    };
}

// 生成魂环掉落
function generateSoulRingDrop(beastId, beastLevel, beastElement) {
    return {
        id: `ring_${Date.now()}_${Math.random()}`,
        beastId,
        level: beastLevel,
        element: beastElement,
        type: "soulRing"
    };
}

// 生成魂骨掉落
function generateSoulBoneDrop(beastConfig, beastLevel) {
    const dropConfig = beastConfig.drops.soulBone;
    
    if (Math.random() > dropConfig.chance) {
        return null;
    }
    
    // 随机选择一个部位
    const part = dropConfig.parts[Math.floor(Math.random() * dropConfig.parts.length)];
    const skill = dropConfig.skills[Math.floor(Math.random() * dropConfig.skills.length)];
    
    return {
        id: `bone_${Date.now()}_${Math.random()}`,
        beastId: beastConfig.id,
        beastName: beastConfig.name,
        level: beastLevel,
        part,
        skill,
        type: "soulBone"
    };
}

// 导出函数
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        calculateAbsorbSuccessRate,
        calculateAbsorbPillBonus,
        isAtBottleneck,
        calculateBeastScale,
        calculateBeastStats,
        calculateExpRequired,
        calculatePlayerStats,
        calculateRingLevelBonus,
        applyAbsorbFailurePenalty,
        generateSoulRingDrop,
        generateSoulBoneDrop
    };
}
