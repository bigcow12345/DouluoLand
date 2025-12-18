// shared/config/soulBones.js
// 魂骨配置文件 - 包含属性加成和被动技能

const SOUL_BONES = {
    // ============ 头部魂骨 ============
    head: {
        name: '头骨',
        baseBonus: {
            maxMp: 50,           // MP上限+50
            mpCostReduction: 0.2  // MP消耗减少20%
        },
        bones: [
            {
                id: 'head_wisdom',
                name: '智慧头骨',
                rarity: 'rare',
                description: '蕴含古老智慧的头骨',
                bonusMultiplier: 1.0,
                passive: {
                    id: 'mental_fortress',
                    name: '精神堡垒',
                    description: '受到致命伤害时，消耗全部MP抵消伤害并获得3秒无敌，冷却时间5分钟',
                    type: 'survival',
                    trigger: 'on_fatal_damage',
                    effect: {
                        consumeAllMp: true,
                        invincible: 3000,
                        cooldown: 300000
                    }
                }
            },
            {
                id: 'head_insight',
                name: '洞察头骨',
                rarity: 'epic',
                description: '拥有预知能力的神秘头骨',
                bonusMultiplier: 1.5,
                passive: {
                    id: 'sixth_sense',
                    name: '第六感',
                    description: 'HP低于30%时，自动进入预知状态，闪避率+50%，持续10秒，冷却3分钟',
                    type: 'defensive',
                    trigger: 'on_low_hp',
                    threshold: 0.3,
                    effect: {
                        dodgeRate: 50,
                        duration: 10000,
                        cooldown: 180000
                    }
                }
            }
        ]
    },

    // ============ 躯干魂骨 ============
    torso: {
        name: '躯干骨',
        baseBonus: {
            maxHp: 100,          // HP上限+100
            hpRegen: 1           // 每秒回复1点HP
        },
        bones: [
            {
                id: 'torso_immortal',
                name: '不死躯干骨',
                rarity: 'legendary',
                description: '传说中不死鸟的躯干骨',
                bonusMultiplier: 1.2,
                passive: {
                    id: 'phoenix_rebirth',
                    name: '浴火重生',
                    description: '死亡时立即复活，恢复50%HP，但全属性降低50%持续24小时，冷却24小时',
                    type: 'resurrection',
                    trigger: 'on_death',
                    effect: {
                        revive: true,
                        hpRestore: 0.5,
                        debuff: {
                            allStats: -0.5,
                            duration: 86400000  // 24小时
                        },
                        cooldown: 86400000
                    }
                }
            },
            {
                id: 'torso_berserker',
                name: '狂战躯干骨',
                rarity: 'epic',
                description: '狂战士的躯干骨，蕴含疯狂之力',
                bonusMultiplier: 1.0,
                passive: {
                    id: 'last_stand',
                    name: '背水一战',
                    description: 'HP低于10%时触发，恢复满状态并全属性+50%持续1分钟，之后全属性-50%持续24小时，冷却24小时',
                    type: 'berserk',
                    trigger: 'on_near_death',
                    threshold: 0.1,
                    effect: {
                        fullRestore: true,
                        buff: {
                            allStats: 0.5,
                            duration: 60000  // 1分钟
                        },
                        debuff: {
                            allStats: -0.5,
                            duration: 86400000  // 24小时
                        },
                        cooldown: 86400000
                    }
                }
            }
        ]
    },

    // ============ 左臂魂骨 ============
    leftArm: {
        name: '左臂骨',
        baseBonus: {
            attack: 20,          // 攻击力+20
            skillDamage: 0.1     // 技能伤害+10%
        },
        bones: [
            {
                id: 'leftArm_thunder',
                name: '雷霆左臂骨',
                rarity: 'epic',
                description: '蕴含雷电之力的左臂骨',
                bonusMultiplier: 1.2,
                passive: {
                    id: 'chain_lightning',
                    name: '连锁闪电',
                    description: '攻击时15%概率触发连锁闪电，对周围3个敌人造成50%攻击力的雷电伤害',
                    type: 'proc',
                    trigger: 'on_attack',
                    chance: 0.15,
                    effect: {
                        damage: 0.5,
                        targets: 3,
                        element: 'lightning',
                        range: 150
                    }
                }
            },
            {
                id: 'leftArm_vampire',
                name: '嗜血左臂骨',
                rarity: 'rare',
                description: '吸血蝙蝠的左臂骨',
                bonusMultiplier: 1.0,
                passive: {
                    id: 'life_steal',
                    name: '生命汲取',
                    description: '攻击时恢复造成伤害的15%为自身HP',
                    type: 'lifesteal',
                    trigger: 'on_attack',
                    effect: {
                        healPercent: 0.15
                    }
                }
            }
        ]
    },

    // ============ 右臂魂骨 ============
    rightArm: {
        name: '右臂骨',
        baseBonus: {
            attack: 25,          // 攻击力+25
            critRate: 0.1        // 暴击率+10%
        },
        bones: [
            {
                id: 'rightArm_destruction',
                name: '毁灭右臂骨',
                rarity: 'legendary',
                description: '毁灭之神的右臂骨',
                bonusMultiplier: 1.5,
                passive: {
                    id: 'execute',
                    name: '斩杀',
                    description: '攻击HP低于20%的敌人时，伤害提升100%',
                    type: 'execute',
                    trigger: 'on_attack',
                    threshold: 0.2,
                    effect: {
                        damageBonus: 1.0
                    }
                }
            },
            {
                id: 'rightArm_critical',
                name: '致命右臂骨',
                rarity: 'epic',
                description: '刺客大师的右臂骨',
                bonusMultiplier: 1.2,
                passive: {
                    id: 'deadly_strike',
                    name: '致命一击',
                    description: '暴击伤害提升50%，暴击时有30%概率重置技能冷却',
                    type: 'critical',
                    trigger: 'on_crit',
                    effect: {
                        critDamageBonus: 0.5,
                        resetCooldownChance: 0.3
                    }
                }
            }
        ]
    },

    // ============ 左腿魂骨 ============
    leftLeg: {
        name: '左腿骨',
        baseBonus: {
            speed: 20,           // 移动速度+20
            dodgeRate: 0.05      // 闪避率+5%
        },
        bones: [
            {
                id: 'leftLeg_wind',
                name: '疾风左腿骨',
                rarity: 'epic',
                description: '风之精灵的左腿骨',
                bonusMultiplier: 1.3,
                passive: {
                    id: 'wind_walk',
                    name: '风之步',
                    description: '移动时积累风之力，满100层后下次攻击附带100%攻击力的风属性伤害并清空层数',
                    type: 'stack',
                    trigger: 'on_move',
                    effect: {
                        maxStacks: 100,
                        stackPerMove: 1,
                        bonusDamage: 1.0,
                        element: 'wind'
                    }
                }
            },
            {
                id: 'leftLeg_shadow',
                name: '暗影左腿骨',
                rarity: 'rare',
                description: '暗影刺客的左腿骨',
                bonusMultiplier: 1.0,
                passive: {
                    id: 'shadow_step',
                    name: '暗影步',
                    description: '闪避成功后获得2秒隐身，下次攻击伤害+50%',
                    type: 'stealth',
                    trigger: 'on_dodge',
                    effect: {
                        invisibleDuration: 2000,
                        nextAttackBonus: 0.5
                    }
                }
            }
        ]
    },

    // ============ 右腿魂骨 ============
    rightLeg: {
        name: '右腿骨',
        baseBonus: {
            speed: 25,           // 移动速度+25
            attackSpeed: 0.1     // 攻击速度+10%
        },
        bones: [
            {
                id: 'rightLeg_flash',
                name: '闪电右腿骨',
                rarity: 'legendary',
                description: '雷神的右腿骨',
                bonusMultiplier: 1.5,
                passive: {
                    id: 'flash_step',
                    name: '瞬步',
                    description: '每30秒可瞬移到目标位置（范围500），瞬移后3秒内攻击速度+100%',
                    type: 'teleport',
                    trigger: 'active',
                    effect: {
                        range: 500,
                        attackSpeedBuff: 1.0,
                        buffDuration: 3000,
                        cooldown: 30000
                    }
                }
            },
            {
                id: 'rightLeg_pursuit',
                name: '追猎右腿骨',
                rarity: 'epic',
                description: '猎豹的右腿骨',
                bonusMultiplier: 1.2,
                passive: {
                    id: 'predator',
                    name: '捕食者',
                    description: '攻击同一目标时，每次攻击移动速度+5%，攻击力+3%，最多叠加10层，切换目标后重置',
                    type: 'stack',
                    trigger: 'on_attack_same_target',
                    effect: {
                        speedPerStack: 0.05,
                        attackPerStack: 0.03,
                        maxStacks: 10
                    }
                }
            }
        ]
    }
};

// 魂骨稀有度配置
const BONE_RARITY = {
    common: { name: '普通', color: 0xffffff, dropWeight: 50 },
    rare: { name: '稀有', color: 0x4444ff, dropWeight: 30 },
    epic: { name: '史诗', color: 0xaa44ff, dropWeight: 15 },
    legendary: { name: '传说', color: 0xffaa00, dropWeight: 5 }
};

// 根据部位获取随机魂骨
function getRandomBoneForPart(part) {
    const partConfig = SOUL_BONES[part];
    if (!partConfig || !partConfig.bones || partConfig.bones.length === 0) {
        return null;
    }
    
    // 根据稀有度权重随机选择
    const totalWeight = partConfig.bones.reduce((sum, bone) => {
        return sum + (BONE_RARITY[bone.rarity]?.dropWeight || 50);
    }, 0);
    
    let random = Math.random() * totalWeight;
    for (const bone of partConfig.bones) {
        const weight = BONE_RARITY[bone.rarity]?.dropWeight || 50;
        random -= weight;
        if (random <= 0) {
            return bone;
        }
    }
    
    return partConfig.bones[0];
}

// 计算魂骨属性加成
function calculateBoneBonus(part, boneId, level) {
    const partConfig = SOUL_BONES[part];
    if (!partConfig) return {};
    
    const bone = partConfig.bones.find(b => b.id === boneId);
    const multiplier = bone ? bone.bonusMultiplier : 1.0;
    const levelMultiplier = 1 + (level - 1) * 0.02; // 每级+2%
    
    const bonus = {};
    for (const [key, value] of Object.entries(partConfig.baseBonus)) {
        bonus[key] = Math.floor(value * multiplier * levelMultiplier);
    }
    
    return bonus;
}

// 获取魂骨被动技能
function getBonePassive(part, boneId) {
    const partConfig = SOUL_BONES[part];
    if (!partConfig) return null;
    
    const bone = partConfig.bones.find(b => b.id === boneId);
    return bone ? bone.passive : null;
}

// 导出配置
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SOUL_BONES,
        BONE_RARITY,
        getRandomBoneForPart,
        calculateBoneBonus,
        getBonePassive
    };
}
