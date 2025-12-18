// shared/config/skills.js

/* =========================
   魂兽技能配置
========================= */

const BEAST_SKILLS = {
    // 火属性魂兽
    fire_lizard: {
        name: '火蜥蜴',
        element: 'fire',
        skills: [
            {
                id: 'fire_breath',
                name: '火焰吐息',
                type: 'attack',
                minLevel: 1,
                damage: 30,
                range: 60,              // 近战范围（普通攻击30的2倍）
                cooldown: 3000,
                visual: 'projectile',   // 发射类特效
                description: '喷射火焰攻击前方敌人'
            },
            {
                id: 'fire_shield',
                name: '火焰护盾',
                type: 'buff',
                minLevel: 20,
                duration: 5000,
                range: 0,               // 自身buff无范围
                effect: { defense: 20 },
                cooldown: 10000,
                visual: 'aura',         // 光环特效
                description: '提升20%防御，持续5秒'
            },
            {
                id: 'flame_burst',
                name: '烈焰爆发',
                type: 'attack',
                minLevel: 40,
                damage: 50,
                range: 60,              // 近战范围
                aoe: true,
                aoeRadius: 100,         // AOE半径
                cooldown: 8000,
                visual: 'explosion',    // 爆炸特效
                description: '范围火焰爆炸'
            },
            {
                id: 'fire_rage',
                name: '怒火',
                type: 'buff',
                minLevel: 60,
                duration: 8000,
                range: 0,
                effect: { attack: 30 },
                cooldown: 15000,
                visual: 'aura',
                description: '提升30%攻击力，持续8秒'
            },
            {
                id: 'inferno',
                name: '炼狱',
                type: 'attack',
                minLevel: 80,
                damage: 80,
                range: 80,
                aoe: true,
                aoeRadius: 150,         // 大范围AOE
                dot: { damage: 10, duration: 5000 },
                cooldown: 20000,
                visual: 'ground_fire',  // 地面火焰特效
                description: '大范围火焰，持续灼烧'
            }
        ]
    },
    
    fire_slime: {
        name: '火史莱姆',
        element: 'fire',
        skills: [
            {
                id: 'fire_ball',
                name: '火球术',
                type: 'attack',
                minLevel: 1,
                damage: 25,
                range: 120,
                cooldown: 2500,
                visual: 'projectile',
                description: '发射火球攻击敌人'
            },
            {
                id: 'split',
                name: '分裂',
                type: 'summon',
                minLevel: 30,
                duration: 10000,
                range: 0,
                cooldown: 30000,
                visual: 'summon',
                description: '分裂成小史莱姆协助战斗'
            },
            {
                id: 'fire_rain',
                name: '火雨',
                type: 'attack',
                minLevel: 50,
                damage: 40,
                range: 180,
                aoe: true,
                aoeRadius: 120,
                cooldown: 12000,
                visual: 'ground_fire',
                description: '召唤火雨攻击范围内敌人'
            },
            {
                id: 'melt',
                name: '熔化',
                type: 'debuff',
                minLevel: 70,
                duration: 6000,
                range: 60,
                effect: { defense: -30 },
                cooldown: 15000,
                visual: 'debuff',
                description: '降低敌人30%防御'
            }
        ]
    },
    
    // 水属性魂兽
    water_snake: {
        name: '水蛇',
        element: 'water',
        skills: [
            {
                id: 'water_jet',
                name: '水流喷射',
                type: 'attack',
                minLevel: 1,
                damage: 28,
                range: 110,
                cooldown: 2800,
                visual: 'projectile',
                description: '高压水流攻击'
            },
            {
                id: 'poison_bite',
                name: '毒咬',
                type: 'attack',
                minLevel: 25,
                damage: 20,
                dot: { damage: 5, duration: 8000 },
                range: 50,
                cooldown: 5000,
                visual: 'melee',
                description: '咬击并施加毒素'
            },
            {
                id: 'water_heal',
                name: '水之治愈',
                type: 'heal',
                minLevel: 45,
                heal: 50,
                range: 0,
                cooldown: 20000,
                visual: 'heal',
                description: '恢复50点生命值'
            },
            {
                id: 'tidal_wave',
                name: '潮汐波',
                type: 'attack',
                minLevel: 65,
                damage: 45,
                range: 160,
                aoe: true,
                aoeRadius: 100,
                knockback: true,
                cooldown: 10000,
                visual: 'wave',
                description: '水浪击退敌人'
            },
            {
                id: 'water_prison',
                name: '水牢',
                type: 'control',
                minLevel: 85,
                duration: 3000,
                range: 100,
                cooldown: 25000,
                visual: 'control',
                controlType: 'root',
                description: '困住敌人3秒'
            }
        ]
    },
    
    // 木属性魂兽
    forest_wolf: {
        name: '森林狼',
        element: 'wood',
        skills: [
            {
                id: 'claw_strike',
                name: '利爪突袭',
                type: 'attack',
                minLevel: 1,
                damage: 35,
                range: 60,
                cooldown: 2000,
                visual: 'melee',
                description: '快速近战攻击'
            },
            {
                id: 'howl',
                name: '狼嚎',
                type: 'buff',
                minLevel: 20,
                duration: 10000,
                range: 0,
                effect: { speed: 30, attack: 15 },
                cooldown: 20000,
                visual: 'aura',
                description: '提升速度和攻击力'
            },
            {
                id: 'pack_hunt',
                name: '群狼战术',
                type: 'summon',
                minLevel: 40,
                duration: 15000,
                range: 0,
                cooldown: 35000,
                visual: 'summon',
                description: '召唤狼群协助战斗'
            },
            {
                id: 'feral_rage',
                name: '野性狂暴',
                type: 'buff',
                minLevel: 60,
                duration: 8000,
                range: 0,
                effect: { attack: 50, critRate: 30 },
                cooldown: 30000,
                visual: 'aura',
                description: '大幅提升攻击和暴击'
            },
            {
                id: 'nature_blessing',
                name: '自然祝福',
                type: 'heal',
                minLevel: 80,
                heal: 80,
                duration: 10000,
                range: 0,
                effect: { regen: 5 },
                cooldown: 40000,
                visual: 'heal',
                description: '恢复生命并持续回血'
            }
        ]
    },
    
    // 土属性魂兽
    rock_turtle: {
        name: '岩石龟',
        element: 'earth',
        skills: [
            {
                id: 'rock_throw',
                name: '投石',
                type: 'attack',
                minLevel: 1,
                damage: 30,
                range: 100,
                cooldown: 3500,
                visual: 'projectile',
                description: '投掷岩石攻击'
            },
            {
                id: 'shell_defense',
                name: '龟壳防御',
                type: 'buff',
                minLevel: 15,
                duration: 8000,
                range: 0,
                effect: { defense: 50 },
                cooldown: 15000,
                visual: 'aura',
                description: '大幅提升防御'
            },
            {
                id: 'earthquake',
                name: '地震',
                type: 'attack',
                minLevel: 35,
                damage: 40,
                range: 150,
                aoe: true,
                aoeRadius: 120,
                stun: 2000,
                cooldown: 12000,
                visual: 'ground_shake',
                controlType: 'stun',
                description: '震动地面，眩晕敌人'
            },
            {
                id: 'stone_skin',
                name: '石肤',
                type: 'buff',
                minLevel: 55,
                duration: 12000,
                range: 0,
                effect: { defense: 40, damageReduction: 20 },
                cooldown: 25000,
                visual: 'aura',
                description: '提升防御并减伤'
            },
            {
                id: 'mountain_crash',
                name: '山崩',
                type: 'attack',
                minLevel: 75,
                damage: 70,
                range: 180,
                aoe: true,
                aoeRadius: 150,
                knockback: true,
                cooldown: 18000,
                visual: 'explosion',
                description: '巨大岩石砸击'
            }
        ]
    },

    // 铁傀儡 - 金属性
    iron_golem: {
        name: '铁傀儡',
        element: 'metal',
        skills: [
            {
                id: 'iron_fist',
                name: '铁拳',
                type: 'attack',
                minLevel: 1,
                damage: 40,
                range: 60,
                cooldown: 2500,
                visual: 'melee',
                description: '重拳攻击敌人'
            },
            {
                id: 'metal_armor',
                name: '金属护甲',
                type: 'buff',
                minLevel: 20,
                duration: 10000,
                range: 0,
                effect: { defense: 60, damageReduction: 20 },
                cooldown: 18000,
                visual: 'aura',
                description: '强化金属外壳，大幅提升防御'
            },
            {
                id: 'ground_pound',
                name: '震地',
                type: 'attack',
                minLevel: 40,
                damage: 55,
                range: 120,
                aoe: true,
                aoeRadius: 100,
                stun: 1500,
                cooldown: 10000,
                visual: 'ground_shake',
                controlType: 'stun',
                description: '重击地面，震晕周围敌人'
            },
            {
                id: 'magnetic_pull',
                name: '磁力牵引',
                type: 'control',
                minLevel: 60,
                duration: 2000,
                range: 150,
                cooldown: 15000,
                visual: 'control',
                controlType: 'pull',
                description: '用磁力将敌人拉向自己'
            },
            {
                id: 'metal_storm',
                name: '金属风暴',
                type: 'attack',
                minLevel: 80,
                damage: 90,
                range: 200,
                aoe: true,
                aoeRadius: 150,
                dot: { damage: 15, duration: 4000 },
                cooldown: 22000,
                visual: 'storm',
                description: '释放金属碎片风暴'
            }
        ]
    },

    // 树精 - 木属性
    tree_spirit: {
        name: '树精',
        element: 'wood',
        skills: [
            {
                id: 'vine_whip',
                name: '藤鞭',
                type: 'attack',
                minLevel: 1,
                damage: 25,
                range: 90,
                cooldown: 2200,
                visual: 'projectile',
                description: '用藤蔓抽打敌人'
            },
            {
                id: 'nature_heal',
                name: '自然治愈',
                type: 'heal',
                minLevel: 15,
                heal: 40,
                range: 0,
                cooldown: 12000,
                visual: 'heal',
                description: '恢复自身生命值'
            },
            {
                id: 'root_bind',
                name: '根须缠绕',
                type: 'control',
                minLevel: 35,
                duration: 3000,
                range: 100,
                damage: 15,
                cooldown: 14000,
                visual: 'control',
                controlType: 'root',
                description: '用根须困住敌人'
            },
            {
                id: 'photosynthesis',
                name: '光合作用',
                type: 'heal',
                minLevel: 55,
                heal: 30,
                duration: 10000,
                range: 0,
                effect: { regen: 8 },
                cooldown: 25000,
                visual: 'heal',
                description: '持续恢复生命值'
            },
            {
                id: 'forest_wrath',
                name: '森林之怒',
                type: 'attack',
                minLevel: 75,
                damage: 65,
                range: 180,
                aoe: true,
                aoeRadius: 130,
                cooldown: 20000,
                visual: 'explosion',
                description: '召唤森林之力攻击敌人'
            }
        ]
    },

    // 食人鱼 - 水属性
    piranha: {
        name: '食人鱼',
        element: 'water',
        skills: [
            {
                id: 'sharp_bite',
                name: '利齿撕咬',
                type: 'attack',
                minLevel: 1,
                damage: 35,
                range: 40,
                cooldown: 1800,
                visual: 'melee',
                description: '快速撕咬敌人'
            },
            {
                id: 'blood_frenzy',
                name: '嗜血狂热',
                type: 'buff',
                minLevel: 20,
                duration: 8000,
                range: 0,
                effect: { attack: 40, speed: 20 },
                cooldown: 15000,
                visual: 'aura',
                description: '进入狂暴状态，攻击和速度提升'
            },
            {
                id: 'swarm_attack',
                name: '群体撕咬',
                type: 'attack',
                minLevel: 40,
                damage: 50,
                range: 80,
                aoe: true,
                aoeRadius: 80,
                dot: { damage: 8, duration: 5000 },
                cooldown: 12000,
                visual: 'swarm',
                description: '召唤鱼群一起攻击'
            },
            {
                id: 'bleeding_wound',
                name: '流血伤口',
                type: 'debuff',
                minLevel: 60,
                duration: 8000,
                effect: { healReduction: 50 },
                dot: { damage: 12, duration: 8000 },
                range: 50,
                cooldown: 18000,
                visual: 'debuff',
                description: '造成流血效果，降低治疗效果'
            },
            {
                id: 'feeding_frenzy',
                name: '疯狂进食',
                type: 'attack',
                minLevel: 80,
                damage: 80,
                range: 60,
                lifesteal: 0.3,
                cooldown: 20000,
                visual: 'melee',
                description: '疯狂撕咬并吸取生命'
            }
        ]
    },

    // ============ BOSS魂兽技能 ============
    
    // 深海巨鲸 - 北海深渊Boss
    deep_whale: {
        name: '深海巨鲸',
        element: 'water',
        isBoss: true,
        skills: [
            {
                id: 'tsunami',
                name: '海啸',
                type: 'attack',
                minLevel: 1,
                damage: 120,
                range: 300,
                aoe: true,
                aoeRadius: 250,
                knockback: true,
                cooldown: 8000,
                visual: 'wave',
                description: '掀起巨浪攻击所有敌人'
            },
            {
                id: 'abyss_vortex',
                name: '深渊漩涡',
                type: 'control',
                minLevel: 1,
                damage: 80,
                duration: 3000,
                range: 250,
                aoe: true,
                aoeRadius: 200,
                cooldown: 12000,
                visual: 'vortex',
                controlType: 'root',
                description: '创造漩涡困住敌人'
            },
            {
                id: 'whale_charge',
                name: '巨鲸冲撞',
                type: 'attack',
                minLevel: 1,
                damage: 200,
                range: 150,
                knockback: true,
                cooldown: 10000,
                visual: 'charge',
                description: '以巨大身躯冲撞敌人'
            },
            {
                id: 'water_pressure',
                name: '水压粉碎',
                type: 'attack',
                minLevel: 1,
                damage: 150,
                range: 200,
                aoe: true,
                aoeRadius: 180,
                dot: { damage: 30, duration: 5000 },
                cooldown: 15000,
                visual: 'ground_fire',
                description: '深海水压持续压迫敌人'
            },
            {
                id: 'deep_domain',
                name: '深海领域',
                type: 'debuff',
                minLevel: 1,
                duration: 10000,
                range: 400,
                aoe: true,
                aoeRadius: 350,
                effect: { speed: -50, defense: -30 },
                cooldown: 30000,
                visual: 'domain',
                description: '展开深海领域，削弱所有敌人'
            }
        ]
    },

    // 九头蛇王 - 西南深渊Boss
    hydra_king: {
        name: '九头蛇王',
        element: 'water',
        isBoss: true,
        skills: [
            {
                id: 'nine_head_bite',
                name: '九头齐咬',
                type: 'attack',
                minLevel: 1,
                damage: 180,
                range: 120,
                aoe: true,
                aoeRadius: 100,
                cooldown: 6000,
                visual: 'melee',
                description: '九个头同时攻击'
            },
            {
                id: 'poison_fog',
                name: '毒雾弥漫',
                type: 'attack',
                minLevel: 1,
                damage: 60,
                range: 300,
                aoe: true,
                aoeRadius: 250,
                dot: { damage: 40, duration: 8000 },
                cooldown: 10000,
                visual: 'ground_fire',
                description: '释放剧毒雾气'
            },
            {
                id: 'snake_bind',
                name: '蛇王缠绕',
                type: 'control',
                minLevel: 1,
                damage: 100,
                duration: 4000,
                range: 150,
                cooldown: 12000,
                visual: 'control',
                controlType: 'root',
                description: '用蛇身缠绕敌人'
            },
            {
                id: 'regeneration',
                name: '再生之力',
                type: 'heal',
                minLevel: 1,
                heal: 500,
                duration: 10000,
                range: 0,
                effect: { regen: 50 },
                cooldown: 25000,
                visual: 'heal',
                description: '九头蛇的再生能力'
            },
            {
                id: 'death_gaze',
                name: '死亡凝视',
                type: 'debuff',
                minLevel: 1,
                duration: 5000,
                range: 200,
                effect: { attack: -50, defense: -50 },
                cooldown: 20000,
                visual: 'debuff',
                description: '九头同时凝视，令敌人恐惧'
            }
        ]
    },

    // 海龙皇 - 东南深渊Boss
    sea_dragon: {
        name: '海龙皇',
        element: 'water',
        isBoss: true,
        skills: [
            {
                id: 'dragon_breath',
                name: '龙息',
                type: 'attack',
                minLevel: 1,
                damage: 160,
                range: 250,
                aoe: true,
                aoeRadius: 200,
                cooldown: 7000,
                visual: 'projectile',
                description: '喷射强力龙息'
            },
            {
                id: 'tornado_storm',
                name: '龙卷风暴',
                type: 'attack',
                minLevel: 1,
                damage: 100,
                range: 350,
                aoe: true,
                aoeRadius: 300,
                knockback: true,
                duration: 5000,
                cooldown: 15000,
                visual: 'storm',
                description: '召唤龙卷风暴'
            },
            {
                id: 'dragon_scale',
                name: '龙鳞护体',
                type: 'buff',
                minLevel: 1,
                duration: 15000,
                range: 0,
                effect: { defense: 100, damageReduction: 50 },
                cooldown: 20000,
                visual: 'aura',
                description: '龙鳞提供强大防护'
            },
            {
                id: 'sea_god_wrath',
                name: '海神之怒',
                type: 'attack',
                minLevel: 1,
                damage: 250,
                range: 300,
                aoe: true,
                aoeRadius: 250,
                stun: 2000,
                cooldown: 18000,
                visual: 'explosion',
                controlType: 'stun',
                description: '海神降下神罚'
            },
            {
                id: 'dragon_domain',
                name: '龙皇领域',
                type: 'buff',
                minLevel: 1,
                duration: 20000,
                range: 0,
                effect: { attack: 50, defense: 50, speed: 30 },
                cooldown: 35000,
                visual: 'domain',
                description: '展开龙皇领域，全属性提升'
            }
        ]
    }
};

/* =========================
   根据魂兽等级获取可用技能
========================= */
function getAvailableSkills(beastType, beastLevel) {
    const beast = BEAST_SKILLS[beastType];
    if (!beast) return [];
    
    return beast.skills.filter(skill => beastLevel >= skill.minLevel);
}

/* =========================
   随机选择一个技能
========================= */
function getRandomSkill(beastType, beastLevel) {
    const availableSkills = getAvailableSkills(beastType, beastLevel);
    if (availableSkills.length === 0) return null;
    
    return availableSkills[Math.floor(Math.random() * availableSkills.length)];
}

/* =========================
   导出
========================= */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        BEAST_SKILLS,
        getAvailableSkills,
        getRandomSkill
    };
}
