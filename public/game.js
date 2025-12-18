let socket;
let playerId = null;
let players = {};      // 所有玩家
let monsters = {};     // 所有怪物
let currentScene = null;

// 登录系统
let playerNickname = null;
let gameStarted = false;

// 移动参数
const SPEED = 150;
let moveDir = { x: 0, y: 0 };
let lastSendTime = 0;

// 玩家状态
let playerStats = {
    level: 1,
    exp: 0,
    maxExp: 100,
    hp: 100,
    maxHp: 100,
    mp: 100,        // 法力值
    maxMp: 100,     // 最大法力值
    soulSpirit: null,  // 武魂
    soulRings: [],     // 魂环列表
    soulBones: {       // 魂骨
        head: null,
        torso: null,
        leftArm: null,
        rightArm: null,
        leftLeg: null,
        rightLeg: null
    },
    skills: []      // 已解锁的技能列表
};

// 攻击参数
let lastAttackTime = 0;
const ATTACK_COOLDOWN = 500; // 攻击冷却 500ms

// 技能系统
let skillButtons = []; // 技能按钮数组
let skillCooldowns = {}; // 技能冷却记录 { skillId: lastUseTime }
const MAX_SKILL_SLOTS = 10; // 最多显示10个技能（两排）
let activeSkill = null; // 当前激活的技能（待释放状态）
let skillReadyIndicator = null; // 技能准备指示器

// 控制状态
let isControlled = false; // 是否被控制（禁锢/眩晕）
let isTraining = false; // 是否正在修炼
let trainingEffect = null; // 修炼特效
let controlEndTime = 0;   // 控制结束时间

// UI元素
let uiText = null;
let pickupBtn = null;
let inventoryBtn = null;
let absorbBtn = null;
let nearbyItem = null;
let nearbyRing = null;
let inventoryPanel = null;
let shopPanel = null;
let dropItems = {};

// 弹丸系统
let activeProjectiles = {}; // { projectileId: { sprite, skill, trail } }

// 魂环外显系统
let displayRingsBtn = null;  // 外显魂环按钮
let displayedRings = [];     // 当前外显的魂环精灵
let ringsDisplayed = false;  // 魂环是否外显
let otherPlayersRings = {};  // 其他玩家的魂环 { oderId: [ringSprites] }

// 地图系统
let mapBtn = null;           // 地图按钮
let mapPanel = null;         // 地图面板
let mapPlayerMarker = null;  // 玩家位置标记
let mapVisible = false;      // 地图是否显示

// 玩家背包
let playerInventory = {
    gold: 100,
    meat: 0,
    soulBones: [],
    potions: { health: 0, mana: 0 },
    potionLimits: { health: 10, mana: 10 }
};

// 攻击摇杆
let attackJoystick = {
    base: null,
    stick: null,
    aimIndicator: null,
    dragging: false,
    pointerId: null,
    angle: 0,
    pressTime: 0
};

// 获取当前武魂的攻击范围
function getAttackRange() {
    if (!playerStats.soulSpirit) return 80;
    return playerStats.soulSpirit.attackRange || 80;
}

// 断线重连
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
let isPermanentDeath = false; // 永久死亡标志，阻止重连

window.onload = function () {
    // 等待登录后再启动游戏
    window.addEventListener('gameStart', (event) => {
        if (gameStarted) return;
        gameStarted = true;
        playerNickname = event.detail.nickname;
        // 玩家登录
        initGame();
    });
};

function initGame() {
    // 隐藏加载提示
    setTimeout(() => {
        const loading = document.getElementById('loading');
        if (loading) loading.style.display = 'none';
    }, 1000);
    
    // 检测设备类型
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const isTablet = /(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(navigator.userAgent);
    
    // 设备检测
    
    // 获取实际可用的屏幕尺寸
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    // 屏幕尺寸
    
    const config = {
        type: Phaser.AUTO,
        width: width,
        height: height,
        backgroundColor: "#2c2c2c",
        parent: document.body,
        physics: {
            default: 'arcade',
            arcade: {
                debug: false
            }
        },
        scene: {
            preload,
            create,
            update
        },
        scale: {
            mode: Phaser.Scale.FIT,  // 改为 FIT 模式，自动适配
            autoCenter: Phaser.Scale.CENTER_BOTH,
            width: width,
            height: height
        },
        // 移动端优化
        render: {
            pixelArt: false,
            antialias: true,
            roundPixels: true
        },
        // 输入优化
        input: {
            activePointers: 3  // 支持多点触控（最多3个触摸点）
        }
    };

    const game = new Phaser.Game(config);
    
    // 监听窗口大小变化（处理旋转等情况）
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            const newWidth = window.innerWidth;
            const newHeight = window.innerHeight;
            
            // 窗口大小改变
            
            if (currentScene) {
                currentScene.scale.resize(newWidth, newHeight);
                
                // 重新定位UI元素
                repositionUI(currentScene);
            }
        }, 100);
    });
    
    // 防止页面滚动（移动端）
    document.addEventListener('touchmove', (e) => {
        e.preventDefault();
    }, { passive: false });
    
    // 防止双指缩放
    document.addEventListener('gesturestart', (e) => {
        e.preventDefault();
    });
    
    // 监听屏幕方向变化
    window.addEventListener('orientationchange', () => {
        // 方向改变
        setTimeout(() => {
            if (currentScene) {
                currentScene.scale.resize(window.innerWidth, window.innerHeight);
                repositionUI(currentScene);
            }
        }, 100);
    });
}

/* =========================
   创建玩家动画
========================= */
function createPlayerAnimations(scene) {
    // 检查动画是否已经创建
    if (scene.anims.exists('player_idle')) {
        return;
    }

    // Idle动画（行0-2，假设每行3帧）
    scene.anims.create({
        key: 'player_idle',
        frames: scene.anims.generateFrameNumbers('player', { 
            start: 0, 
            end: 8  // 行0-2，每行3帧 = 9帧
        }),
        frameRate: 6,
        repeat: -1
    });

    // Move动画（行3-5，假设每行3帧）
    scene.anims.create({
        key: 'player_move',
        frames: scene.anims.generateFrameNumbers('player', { 
            start: 9,   // 第3行开始
            end: 17     // 行3-5，每行3帧 = 9帧
        }),
        frameRate: 10,
        repeat: -1
    });

    // 玩家动画创建完成
}

/* =========================
   创建魂环动画
========================= */
function createSoulRingAnimations(scene) {
    // 检查动画是否已经创建
    if (scene.anims.exists('ring_yellow')) {
        return;
    }

    const colors = ['yellow', 'green', 'blue', 'purple', 'red'];
    
    colors.forEach(color => {
        scene.anims.create({
            key: `ring_${color}`,
            frames: scene.anims.generateFrameNumbers(`soul_ring_${color}`, { 
                start: 0, 
                end: 14  // 5列x3行 = 15帧 (0-14)
            }),
            frameRate: 10,
            repeat: -1
        });
    });

    // 魂环动画创建完成
}

function preload() {
    // 4. 修复：使用正确的资源路径（需要前导斜杠）
    // 添加版本号防止缓存问题
    // 每次更新游戏时，修改这个版本号！
    const v = '?v=2.0.1';  // 添加瓦片地图
    
    // 加载地图瓦片素材
    this.load.image('tile_grass', '/assets/tiles/tile_grass.png' + v);
    this.load.image('tile_grass_flower', '/assets/tiles/tile_grass_flower.png' + v);
    this.load.image('tile_sand', '/assets/tiles/tile_sand.png' + v);
    this.load.image('tile_sand_rock', '/assets/tiles/tile_sand_rock.png' + v);
    this.load.image('tile_water', '/assets/tiles/tile_water.png' + v);
    this.load.image('tile_water_deep', '/assets/tiles/tile_water_deep.png' + v);
    this.load.image('tile_stone', '/assets/tiles/tile_stone.png' + v);
    this.load.image('tile_stone_ore', '/assets/tiles/tile_stone_ore.png' + v);
    this.load.image('tile_town_brick', '/assets/tiles/tile_town_brick.png' + v);
    this.load.image('tile_town_road', '/assets/tiles/tile_town_road.png' + v);
    
    // 加载角色素材（48x48 spritesheet）
    this.load.spritesheet('player', '/assets/characters/player.png' + v, {
        frameWidth: 48,
        frameHeight: 48
    });
    
    // 加载魂兽素材
    this.load.image('fire_lizard', '/assets/fire_lizard.png' + v);
    this.load.image('fire_slime', '/assets/fire_slime.png' + v);
    this.load.image('water_snake', '/assets/water_snake.png' + v);
    this.load.image('forest_wolf', '/assets/forest_wolf.png' + v);
    this.load.image('rock_turtle', '/assets/rock_turtle.png' + v);
    this.load.image('tree_spirit', '/assets/tree_spirit.png' + v);
    this.load.image('iron_golem', '/assets/iron_golem.png' + v);
    this.load.image('piranha', '/assets/piranha.png' + v);
    
    // 加载Boss魂兽素材
    this.load.image('deep_whale', '/assets/deep_whale.png' + v);
    this.load.image('hydra_king', '/assets/hydra_king.png' + v);
    this.load.image('sea_dragon', '/assets/sea_dragon.png' + v);
    
    // 加载UI素材
    this.load.image('btn_attack', '/assets/btn_attack.png' + v);
    this.load.image('btn_pickup', '/assets/btn_pickup.png' + v);
    this.load.image('joystick_base', '/assets/joystick_base.png' + v);
    this.load.image('joystick_stick', '/assets/joystick_stick.png' + v);
    
    // 加载物品素材
    this.load.image('soul_ring', '/assets/soul_ring.png' + v);
    this.load.image('soul_bone', '/assets/soul_bone.png' + v);
    this.load.image('meat', '/assets/meat.png' + v);
    this.load.image('health_potion', '/assets/health_potion.png' + v);
    
    // 加载魂环精灵图（5种颜色，每种独立文件，5列x3行，192x192）
    this.load.spritesheet('soul_ring_yellow', '/assets/soul_rings/yellow.png' + v, {
        frameWidth: 192,
        frameHeight: 192
    });
    this.load.spritesheet('soul_ring_green', '/assets/soul_rings/green.png' + v, {
        frameWidth: 192,
        frameHeight: 192
    });
    this.load.spritesheet('soul_ring_blue', '/assets/soul_rings/blue.png' + v, {
        frameWidth: 192,
        frameHeight: 192
    });
    this.load.spritesheet('soul_ring_purple', '/assets/soul_rings/purple.png' + v, {
        frameWidth: 192,
        frameHeight: 192
    });
    this.load.spritesheet('soul_ring_red', '/assets/soul_rings/red.png' + v, {
        frameWidth: 192,
        frameHeight: 192
    });
    
    // 加载武器精灵图（器武魂）
    this.load.image('weapon_sword', '/assets/weapons/sword.png' + v);
    this.load.image('weapon_hammer', '/assets/weapons/hammer.png' + v);
    this.load.image('weapon_staff', '/assets/weapons/staff.png' + v);
    this.load.image('weapon_bow', '/assets/weapons/bow.png' + v);
    
    // 加载特效素材（如果有的话，没有就用代码生成）
    // this.load.image('attack_effect', '/assets/effects/attack.png');
    
    // 开始加载资源
    
    // 监听加载完成
    this.load.on('complete', () => {
        // 资源加载完成
    });
    
    // 监听加载错误
    this.load.on('loaderror', (file) => {
        console.error('[PRELOAD] 资源加载失败:', file.src);
    });
}

/* =========================
   UI 重新定位（响应式布局）
========================= */
function repositionUI(scene) {
    const width = scene.scale.width;
    const height = scene.scale.height;
    
    // 重新定位UI
    
    // 重新定位移动摇杆（左下角）
    if (scene.moveJoystickBase) {
        scene.moveJoystickBase.x = 240;
        scene.moveJoystickBase.y = height - 240;
        scene.moveJoystickStick.x = 240;
        scene.moveJoystickStick.y = height - 240;
    }
    
    // 重新定位攻击摇杆（右下角）
    if (attackJoystick.base) {
        const joyX = width - 240;
        const joyY = height - 240;
        attackJoystick.base.x = joyX;
        attackJoystick.base.y = joyY;
        attackJoystick.stick.x = joyX;
        attackJoystick.stick.y = joyY;
        
        // 重新定位翻滚按钮
        if (attackJoystick.dodgeBtn) {
            attackJoystick.dodgeBtn.x = joyX + 80;
            attackJoystick.dodgeBtn.y = joyY - 100;
        }
    }
    
    // 重新定位拾取按钮（中下，技能栏上方）
    if (pickupBtn) {
        pickupBtn.x = width / 2;
        pickupBtn.y = height - 300;
    }
    
    // 重新定位吸收按钮（中下）
    if (absorbBtn) {
        absorbBtn.x = width / 2;
        absorbBtn.y = height - 200;
    }
    

    // 重新定位背包按钮（右上角）
    if (inventoryBtn) {
        inventoryBtn.x = width - 10;
    }
    
    // 重新定位外显魂环按钮（背包按钮下方）
    if (displayRingsBtn) {
        displayRingsBtn.x = width - 10;
    }
    
    // 重新定位地图按钮（魂环按钮下方）
    if (mapBtn) {
        mapBtn.x = width - 10;
    }
    
    // 重新定位背包面板（居中）
    if (inventoryPanel) {
        inventoryPanel.x = width / 2;
        inventoryPanel.y = height / 2;
    }
    
    // 重新定位商店面板（居中）
    if (shopPanel) {
        shopPanel.x = width / 2;
        shopPanel.y = height / 2;
    }
    
    // 重新定位技能栏（底部中央，两排）
    if (skillButtons.length > 0) {
        const skillSize = 50;
        const skillGap = 8;
        const skillsPerRow = 5;
        const rowGap = 8;
        
        const totalWidth = skillsPerRow * skillSize + (skillsPerRow - 1) * skillGap;
        const skillBarStartX = width / 2 - totalWidth / 2;
        const skillBarBottomY = height - 60;
        
        skillButtons.forEach((btn, i) => {
            if (btn.container) {
                const row = Math.floor(i / skillsPerRow);
                const col = i % skillsPerRow;
                
                btn.container.x = skillBarStartX + col * (skillSize + skillGap) + skillSize / 2;
                btn.container.y = skillBarBottomY - row * (skillSize + rowGap) - skillSize / 2;
            }
        });
    }
}

function create() {
    currentScene = this;

    /* =========================
       创建玩家动画
    ========================= */
    createPlayerAnimations(this);
    
    /* =========================
       创建魂环动画
    ========================= */
    createSoulRingAnimations(this);

    /* =========================
       1️⃣ 创建无限地图（tilemap）
    ========================= */
    createInfiniteMap(this);

    /* =========================
       2️⃣ 设置摄像机边界（30000x30000世界）
    ========================= */
    this.cameras.main.setBounds(-15000, -15000, 30000, 30000);

    /* =========================
       3️⃣ UI 层（固定在屏幕上）
    ========================= */
    createUI(this);

    /* =========================
       WebSocket 连接
    ========================= */
    connectWebSocket();

    /* =========================
       虚拟摇杆（遥感）
    ========================= */
    createJoystick(this);

    /* =========================
       攻击摇杆（指向性攻击）
    ========================= */
    createAttackJoystick(this);
    
    /* =========================
       魂环吸收按钮
    ========================= */
    createAbsorbButton(this);
}

/* =========================
   背包UI
========================= */
function toggleInventory(scene) {
    if (inventoryPanel && inventoryPanel.visible) {
        // 关闭背包
        inventoryPanel.setVisible(false);
        if (inventoryPanel.closeBtn) inventoryPanel.closeBtn.setVisible(false);
        if (inventoryPanel.shopBtn) inventoryPanel.shopBtn.setVisible(false);
        if (inventoryPanel.eatMeatBtn) inventoryPanel.eatMeatBtn.setVisible(false);
        if (inventoryPanel.useHealthBtn) inventoryPanel.useHealthBtn.setVisible(false);
        if (inventoryPanel.useManaBtn) inventoryPanel.useManaBtn.setVisible(false);
        if (inventoryPanel.absorbButtons) {
            inventoryPanel.absorbButtons.forEach(btn => btn.setVisible(false));
        }
        return;
    }
    
    // 打开背包时，关闭商店并销毁魂骨按钮
    if (shopPanel && shopPanel.visible) {
        shopPanel.setVisible(false);
        if (shopPanel.buyButtons) {
            shopPanel.buyButtons.forEach(btn => btn.setVisible(false));
        }
        if (shopPanel.sellMeatBtn) shopPanel.sellMeatBtn.setVisible(false);
        if (shopPanel.sellBonesBtn) shopPanel.sellBonesBtn.setVisible(false);
        if (shopPanel.closeBtn) shopPanel.closeBtn.setVisible(false);
        // 销毁魂骨按钮
        if (shopPanel.boneButtons && shopPanel.boneButtons.length > 0) {
            // 销毁魂骨按钮
            shopPanel.boneButtons.forEach(btn => {
                if (btn && btn.destroy) {
                    btn.destroy();
                }
            });
            shopPanel.boneButtons = [];
        }
    }
    
    // 创建或显示背包面板
    if (!inventoryPanel) {
        createInventoryPanel(scene);
    } else {
        updateInventoryPanel();
        inventoryPanel.setVisible(true);
        if (inventoryPanel.closeBtn) inventoryPanel.closeBtn.setVisible(true);
        if (inventoryPanel.shopBtn) inventoryPanel.shopBtn.setVisible(true);
        if (inventoryPanel.eatMeatBtn) inventoryPanel.eatMeatBtn.setVisible(true);
        if (inventoryPanel.useHealthBtn) inventoryPanel.useHealthBtn.setVisible(true);
        if (inventoryPanel.useManaBtn) inventoryPanel.useManaBtn.setVisible(true);
        if (inventoryPanel.absorbButtons) {
            inventoryPanel.absorbButtons.forEach(btn => btn.setVisible(true));
        }
    }
}

function createInventoryPanel(scene) {
    const width = scene.scale.width;
    const height = scene.scale.height;
    const panelWidth = Math.min(700, width - 40);
    const panelHeight = Math.min(550, height - 100);
    const panelX = width / 2;
    const panelY = height / 2;
    
    // 创建容器
    inventoryPanel = scene.add.container(panelX, panelY).setScrollFactor(0).setDepth(3000);
    
    // 背景（设置为可交互，阻止点击穿透）
    const bg = scene.add.rectangle(0, 0, panelWidth, panelHeight, 0x000000, 0.9)
        .setInteractive();
    const border = scene.add.rectangle(0, 0, panelWidth, panelHeight).setStrokeStyle(3, 0xFFD700);
    
    // 标题
    const title = scene.add.text(0, -panelHeight/2 + 30, '🎒 角色信息', {
        fontSize: '24px',
        fill: '#FFD700'
    }).setOrigin(0.5);
    
    // 中间分隔线
    const divider = scene.add.line(0, 0, 0, -panelHeight/2 + 60, 0, panelHeight/2 - 60, 0xFFD700, 0.5);
    
    // === 左侧：角色信息 ===
    const leftX = -panelWidth/2 + 20;
    let yOffset = -panelHeight/2 + 70;
    
    // 等级和经验
    const soulSpiritText = playerStats.soulSpirit ? 
        `${playerStats.soulSpirit.name} (${playerStats.soulSpirit.type === 'weapon' ? '器武魂' : '兽武魂'})` : 
        '无';
    const bottleneck = (playerStats.level % 10 === 0 && playerStats.level > 0) ? ' [瓶颈期]' : '';
    
    const levelText = scene.add.text(leftX, yOffset, `等级: ${playerStats.level}${bottleneck}`, {
        fontSize: '16px',
        fill: '#fff'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    const expText = scene.add.text(leftX, yOffset, `经验: ${playerStats.exp}/${playerStats.maxExp}`, {
        fontSize: '14px',
        fill: '#aaa'
    }).setOrigin(0, 0);
    yOffset += 30;
    
    // 生命值
    const hpText = scene.add.text(leftX, yOffset, `生命值: ${playerStats.hp}/${playerStats.maxHp}`, {
        fontSize: '16px',
        fill: '#ff6666'
    }).setOrigin(0, 0);
    yOffset += 30;
    
    // 武魂
    const spiritTitle = scene.add.text(leftX, yOffset, '武魂:', {
        fontSize: '16px',
        fill: '#FFD700'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    const spiritText = scene.add.text(leftX + 10, yOffset, soulSpiritText, {
        fontSize: '14px',
        fill: '#fff'
    }).setOrigin(0, 0);
    yOffset += 30;
    
    // 魂环
    const ringCount = playerStats.soulRings ? playerStats.soulRings.length : 0;
    const ringsTitle = scene.add.text(leftX, yOffset, `魂环 (${ringCount}/10):`, {
        fontSize: '16px',
        fill: '#aa00ff'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    const ringsText = scene.add.text(leftX + 10, yOffset, 
        ringCount > 0 ? 
            playerStats.soulRings.map((r, i) => `  ${i+1}. ${r.level}年 ${r.element}属性`).join('\n') :
            '  无',
        {
            fontSize: '12px',
            fill: '#ccc',
            wordWrap: { width: panelWidth/2 - 40 }
        }
    ).setOrigin(0, 0);
    yOffset += Math.max(25, ringCount * 18);
    
    // 魂骨（已装备）
    const equippedBonesTitle = scene.add.text(leftX, yOffset, '已装备魂骨:', {
        fontSize: '16px',
        fill: '#ff8800'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    const partNames = { head: '头骨', torso: '躯干', leftArm: '左臂', rightArm: '右臂', leftLeg: '左腿', rightLeg: '右腿' };
    const equippedBones = [];
    for (let part in playerStats.soulBones) {
        if (playerStats.soulBones[part]) {
            const bone = playerStats.soulBones[part];
            const boneName = bone.boneName || partNames[part];
            const passiveName = bone.passive ? bone.passive.name : '无';
            equippedBones.push(`  ${partNames[part]}: ${boneName}\n    被动: ${passiveName}`);
        }
    }
    
    const equippedBonesText = scene.add.text(leftX + 10, yOffset, 
        equippedBones.length > 0 ? equippedBones.join('\n') : '  无',
        {
            fontSize: '12px',
            fill: '#ccc'
        }
    ).setOrigin(0, 0);
    
    // === 右侧：物品信息 ===
    const rightX = 20;
    yOffset = -panelHeight/2 + 70;
    
    // 金币
    const goldText = scene.add.text(rightX, yOffset, `💰 金币: ${playerInventory.gold}`, {
        fontSize: '18px',
        fill: '#FFD700'
    }).setOrigin(0, 0);
    yOffset += 35;
    
    // 肉
    const meatText = scene.add.text(rightX, yOffset, `🥩 魂兽肉: ${playerInventory.meat}`, {
        fontSize: '16px',
        fill: '#fff'
    }).setOrigin(0, 0);
    yOffset += 30;
    
    // 药水
    const potionsText = scene.add.text(rightX, yOffset, 
        `🧪 回血药: ${playerInventory.potions.health}/${playerInventory.potionLimits.health}\n🧪 回蓝药: ${playerInventory.potions.mana}/${playerInventory.potionLimits.mana}`, {
        fontSize: '16px',
        fill: '#fff'
    }).setOrigin(0, 0);
    yOffset += 60;
    
    // 未装备魂骨
    const bonesTitle = scene.add.text(rightX, yOffset, '💀 背包魂骨:', {
        fontSize: '16px',
        fill: '#ff8800'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    const raritySymbol = { common: '○', rare: '◆', epic: '★', legendary: '✦' };
    const bonesList = scene.add.text(rightX + 10, yOffset, 
        playerInventory.soulBones.length > 0 ? 
            playerInventory.soulBones.map((b, i) => {
                const symbol = raritySymbol[b.rarity] || '○';
                const name = b.boneName || b.part;
                const passive = b.passive ? ` [${b.passive.name}]` : '';
                return `  ${i+1}. ${symbol}${name} Lv${b.level || 10}${passive}`;
            }).join('\n') :
            '  无',
        {
            fontSize: '14px',
            fill: '#ccc',
            wordWrap: { width: panelWidth/2 - 40 }
        }
    ).setOrigin(0, 0);
    
    // 魂骨吸收按钮（在容器外创建）
    const absorbButtons = [];
    playerInventory.soulBones.forEach((bone, index) => {
        const btnY = panelY - panelHeight/2 + 265 + index * 18;
        const absorbBtn = scene.add.text(
            panelX + rightX + 200,
            btnY,
            '吸收',
            {
                fontSize: '12px',
                fill: '#fff',
                backgroundColor: '#ff8800',
                padding: { x: 6, y: 2 }
            }
        )
            .setOrigin(0, 0)
            .setScrollFactor(0)
            .setDepth(3001)
            .setInteractive();
        
        absorbBtn.on('pointerdown', () => {
            // 吸收魂骨
            absorbSoulBone(index);
        });
        
        absorbButtons.push(absorbBtn);
    });
    
    // 添加所有元素到容器
    inventoryPanel.add([bg, border, title, divider, 
        levelText, expText, hpText, 
        spiritTitle, spiritText, 
        ringsTitle, ringsText,
        equippedBonesTitle, equippedBonesText,
        goldText, meatText, potionsText, bonesTitle, bonesList]);
    
    // 食用肉按钮（在使用回血药上方）
    const eatMeatBtn = scene.add.text(
        panelX - panelWidth/2 + 30, 
        panelY - panelHeight/2 + 475, 
        '🍖 食用肉', 
        {
            fontSize: '14px',
            fill: '#fff',
            backgroundColor: '#8B4513',
            padding: { x: 8, y: 4 }
        }
    )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    eatMeatBtn.on('pointerdown', () => {
        // 食用肉
        eatMeat();
    });
    
    // 使用药水按钮（在容器外创建）
    const useHealthBtn = scene.add.text(
        panelX - panelWidth/2 + 30, 
        panelY - panelHeight/2 + 510, 
        '使用回血药', 
        {
            fontSize: '14px',
            fill: '#fff',
            backgroundColor: '#DC143C',
            padding: { x: 8, y: 4 }
        }
    )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    useHealthBtn.on('pointerdown', () => {
        // 使用回血药
        usePotion('health');
    });
    
    const useManaBtn = scene.add.text(
        panelX - panelWidth/2 + 150, 
        panelY - panelHeight/2 + 510, 
        '使用回蓝药', 
        {
            fontSize: '14px',
            fill: '#fff',
            backgroundColor: '#1E90FF',
            padding: { x: 8, y: 4 }
        }
    )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    useManaBtn.on('pointerdown', () => {
        // 使用回蓝药
        usePotion('mana');
    });
    
    // 关闭按钮（在容器外创建，使用绝对坐标）
    const closeBtn = scene.add.text(panelX + panelWidth/2 - 20, panelY - panelHeight/2 + 20, '❌', {
        fontSize: '24px',
        fill: '#fff'
    })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setDepth(3001)  // 比容器深度高
        .setInteractive();
    
    closeBtn.on('pointerdown', () => {
        // 关闭背包
        inventoryPanel.setVisible(false);
        closeBtn.setVisible(false);
        shopBtn.setVisible(false);
        if (inventoryPanel.eatMeatBtn) inventoryPanel.eatMeatBtn.setVisible(false);
        if (inventoryPanel.useHealthBtn) inventoryPanel.useHealthBtn.setVisible(false);
        if (inventoryPanel.useManaBtn) inventoryPanel.useManaBtn.setVisible(false);
        if (inventoryPanel.absorbButtons) {
            inventoryPanel.absorbButtons.forEach(btn => btn.setVisible(false));
        }
    });
    
    // 商店按钮（在容器外创建，使用绝对坐标）
    const shopBtn = scene.add.text(panelX, panelY + panelHeight/2 - 40, '🏪 打开商店', {
        fontSize: '18px',
        fill: '#fff',
        backgroundColor: '#228B22',
        padding: { x: 15, y: 8 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(3001)  // 比容器深度高
        .setInteractive();
    
    shopBtn.on('pointerdown', () => {
        // 打开商店
        inventoryPanel.setVisible(false);
        closeBtn.setVisible(false);
        shopBtn.setVisible(false);
        if (inventoryPanel.eatMeatBtn) inventoryPanel.eatMeatBtn.setVisible(false);
        if (inventoryPanel.useHealthBtn) inventoryPanel.useHealthBtn.setVisible(false);
        if (inventoryPanel.useManaBtn) inventoryPanel.useManaBtn.setVisible(false);
        if (inventoryPanel.absorbButtons) {
            inventoryPanel.absorbButtons.forEach(btn => btn.setVisible(false));
        }
        toggleShop(scene);
    });
    
    // 保存引用以便更新
    inventoryPanel.levelText = levelText;
    inventoryPanel.expText = expText;
    inventoryPanel.hpText = hpText;
    inventoryPanel.spiritText = spiritText;
    inventoryPanel.ringsTitle = ringsTitle;
    inventoryPanel.ringsText = ringsText;
    inventoryPanel.equippedBonesText = equippedBonesText;
    inventoryPanel.goldText = goldText;
    inventoryPanel.meatText = meatText;
    inventoryPanel.bonesList = bonesList;
    inventoryPanel.potionsText = potionsText;
    inventoryPanel.closeBtn = closeBtn;
    inventoryPanel.shopBtn = shopBtn;
    inventoryPanel.eatMeatBtn = eatMeatBtn;
    inventoryPanel.useHealthBtn = useHealthBtn;
    inventoryPanel.useManaBtn = useManaBtn;
    inventoryPanel.absorbButtons = absorbButtons;
}

/* =========================
   使用药水
========================= */
function usePotion(potionType) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'use_potion',
            potionType: potionType
        }));
    }
}

/* =========================
   食用肉
========================= */
function eatMeat() {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'eat_meat'
        }));
    }
}

/* =========================
   吸收魂骨
========================= */
function absorbSoulBone(boneIndex) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'absorb_soul_bone',
            boneIndex: boneIndex
        }));
    }
}

// 更新HP条显示
function updateHpBar() {
    if (uiText && uiText.hpBar && uiText.hpText) {
        const hpPercent = Math.max(0, Math.min(1, playerStats.hp / playerStats.maxHp));
        const newWidth = uiText.barWidth * hpPercent;
        uiText.hpBar.displayWidth = newWidth;
        uiText.hpBar.width = newWidth;
        uiText.hpText.setText(`${Math.floor(playerStats.hp)}/${Math.floor(playerStats.maxHp)}`);
    }
    // 同时更新背包中的HP显示
    if (inventoryPanel && inventoryPanel.hpText) {
        inventoryPanel.hpText.setText(`生命值: ${Math.floor(playerStats.hp)}/${Math.floor(playerStats.maxHp)}`);
    }
}

// 更新MP条显示
function updateMpBar() {
    if (uiText && uiText.mpBar && uiText.mpText) {
        const mpPercent = Math.max(0, Math.min(1, playerStats.mp / playerStats.maxMp));
        const newWidth = uiText.barWidth * mpPercent;
        uiText.mpBar.displayWidth = newWidth;
        uiText.mpBar.width = newWidth;
        uiText.mpText.setText(`${Math.floor(playerStats.mp)}/${Math.floor(playerStats.maxMp)}`);
    }
}

function updateInventoryPanel() {
    if (!inventoryPanel) return;
    
    // 更新左侧角色信息
    if (inventoryPanel.levelText) {
        const bottleneck = (playerStats.level % 10 === 0 && playerStats.level > 0) ? ' [瓶颈期]' : '';
        inventoryPanel.levelText.setText(`等级: ${playerStats.level}${bottleneck}`);
    }
    if (inventoryPanel.expText) {
        inventoryPanel.expText.setText(`经验: ${playerStats.exp}/${playerStats.maxExp}`);
    }
    if (inventoryPanel.hpText) {
        inventoryPanel.hpText.setText(`生命值: ${playerStats.hp}/${playerStats.maxHp}`);
    }
    if (inventoryPanel.spiritText) {
        const soulSpiritText = playerStats.soulSpirit ? 
            `${playerStats.soulSpirit.name} (${playerStats.soulSpirit.type === 'weapon' ? '器武魂' : '兽武魂'})` : 
            '无';
        inventoryPanel.spiritText.setText(soulSpiritText);
    }
    if (inventoryPanel.ringsTitle) {
        const ringCount = playerStats.soulRings ? playerStats.soulRings.length : 0;
        inventoryPanel.ringsTitle.setText(`魂环 (${ringCount}/10):`);
    }
    if (inventoryPanel.ringsText) {
        const ringCount = playerStats.soulRings ? playerStats.soulRings.length : 0;
        inventoryPanel.ringsText.setText(
            ringCount > 0 ? 
                playerStats.soulRings.map((r, i) => `  ${i+1}. ${r.level}年 ${r.element}属性`).join('\n') :
                '  无'
        );
    }
    if (inventoryPanel.equippedBonesText) {
        const partNames = { head: '头骨', torso: '躯干', leftArm: '左臂', rightArm: '右臂', leftLeg: '左腿', rightLeg: '右腿' };
        const equippedBones = [];
        for (let part in playerStats.soulBones) {
            if (playerStats.soulBones[part]) {
                const bone = playerStats.soulBones[part];
                const boneName = bone.boneName || partNames[part];
                const passiveName = bone.passive ? bone.passive.name : '无';
                equippedBones.push(`  ${partNames[part]}: ${boneName}\n    被动: ${passiveName}`);
            }
        }
        inventoryPanel.equippedBonesText.setText(
            equippedBones.length > 0 ? equippedBones.join('\n') : '  无'
        );
    }
    
    // 更新右侧物品信息
    if (inventoryPanel.goldText) {
        inventoryPanel.goldText.setText(`💰 金币: ${playerInventory.gold}`);
    }
    if (inventoryPanel.meatText) {
        inventoryPanel.meatText.setText(`🥩 魂兽肉: ${playerInventory.meat}`);
    }
    if (inventoryPanel.potionsText) {
        inventoryPanel.potionsText.setText(
            `🧪 回血药: ${playerInventory.potions.health}/${playerInventory.potionLimits.health}\n🧪 回蓝药: ${playerInventory.potions.mana}/${playerInventory.potionLimits.mana}`
        );
    }
    if (inventoryPanel.bonesList) {
        const raritySymbol = { common: '○', rare: '◆', epic: '★', legendary: '✦' };
        inventoryPanel.bonesList.setText(
            playerInventory.soulBones.length > 0 ? 
                playerInventory.soulBones.map((b, i) => {
                    const symbol = raritySymbol[b.rarity] || '○';
                    const name = b.boneName || b.part;
                    const passive = b.passive ? ` [${b.passive.name}]` : '';
                    return `  ${i+1}. ${symbol}${name} Lv${b.level || 10}${passive}`;
                }).join('\n') :
                '  无'
        );
    }
    
    // 重新创建魂骨吸收按钮
    if (inventoryPanel.absorbButtons) {
        inventoryPanel.absorbButtons.forEach(btn => {
            if (btn && btn.destroy) {
                btn.destroy();
            }
        });
        inventoryPanel.absorbButtons = [];
    }
    
    if (currentScene && playerInventory.soulBones.length > 0) {
        const width = currentScene.scale.width;
        const height = currentScene.scale.height;
        const panelWidth = Math.min(700, width - 40);
        const panelHeight = Math.min(550, height - 100);
        const panelX = width / 2;
        const panelY = height / 2;
        const rightX = 20;
        
        playerInventory.soulBones.forEach((bone, index) => {
            const btnY = panelY - panelHeight/2 + 265 + index * 18;
            const absorbBtn = currentScene.add.text(
                panelX + rightX + 200,
                btnY,
                '吸收',
                {
                    fontSize: '12px',
                    fill: '#fff',
                    backgroundColor: '#ff8800',
                    padding: { x: 6, y: 2 }
                }
            )
                .setOrigin(0, 0)
                .setScrollFactor(0)
                .setDepth(3001)
                .setInteractive();
            
            absorbBtn.on('pointerdown', () => {
                // 吸收魂骨
                absorbSoulBone(index);
            });
            
            inventoryPanel.absorbButtons.push(absorbBtn);
        });
    }
    if (inventoryPanel.meatText) {
        inventoryPanel.meatText.setText(`🥩 魂兽肉: ${playerInventory.meat}`);
    }
    if (inventoryPanel.bonesList) {
        const raritySymbol = { common: '○', rare: '◆', epic: '★', legendary: '✦' };
        inventoryPanel.bonesList.setText(
            playerInventory.soulBones.length > 0 ? 
                playerInventory.soulBones.map((b, i) => {
                    const symbol = raritySymbol[b.rarity] || '○';
                    const name = b.boneName || b.part;
                    const passive = b.passive ? ` [${b.passive.name}]` : '';
                    return `  ${i+1}. ${symbol}${name} Lv${b.level || 10}${passive}`;
                }).join('\n') :
                '  无'
        );
    }
    if (inventoryPanel.potionsText) {
        inventoryPanel.potionsText.setText(
            `🧪 回血药: ${playerInventory.potions.health}/${playerInventory.potionLimits.health}\n🧪 回蓝药: ${playerInventory.potions.mana}/${playerInventory.potionLimits.mana}`
        );
    }
}

/* =========================
   商店UI
========================= */
let currentArea = 'town'; // 当前区域

function toggleShop(scene) {
    // 检查是否在城镇
    if (currentArea !== 'town') {
        if (players[playerId]) {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                '只能在城镇交易！', 0xff0000);
        }
        return;
    }
    
    if (shopPanel && shopPanel.visible) {
        // 关闭商店
        shopPanel.setVisible(false);
        if (shopPanel.buyButtons) {
            shopPanel.buyButtons.forEach(btn => btn.setVisible(false));
        }
        if (shopPanel.sellMeatBtn) shopPanel.sellMeatBtn.setVisible(false);
        if (shopPanel.sellBonesBtn) shopPanel.sellBonesBtn.setVisible(false);
        if (shopPanel.closeBtn) shopPanel.closeBtn.setVisible(false);
        // 销毁魂骨按钮
        if (shopPanel.boneButtons && shopPanel.boneButtons.length > 0) {
            // 关闭商店销毁按钮
            shopPanel.boneButtons.forEach(btn => {
                if (btn && btn.destroy) {
                    btn.destroy();
                }
            });
            shopPanel.boneButtons = [];
        }
        return;
    }
    
    if (!shopPanel) {
        createShopPanel(scene);
    } else {
        // 显示商店
        shopPanel.setVisible(true);
        if (shopPanel.buyButtons) {
            shopPanel.buyButtons.forEach(btn => btn.setVisible(true));
        }
        if (shopPanel.sellMeatBtn) shopPanel.sellMeatBtn.setVisible(true);
        if (shopPanel.sellBonesBtn) shopPanel.sellBonesBtn.setVisible(true);
        if (shopPanel.closeBtn) shopPanel.closeBtn.setVisible(true);
    }
    
    // 请求魂骨列表
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'shop_get_bones' }));
    }
}

function updateShopPanel() {
    if (!shopPanel) return;
    
    if (shopPanel.goldText) {
        shopPanel.goldText.setText(`💰 你的金币: ${playerInventory.gold}`);
    }
    if (shopPanel.sellMeatBtn) {
        shopPanel.sellMeatBtn.setText(`出售魂兽肉 (10💰) - 拥有: ${playerInventory.meat}`);
    }
    if (shopPanel.sellBonesBtn) {
        shopPanel.sellBonesBtn.setText(`出售魂骨 (100-150💰) - 拥有: ${playerInventory.soulBones.length}`);
    }
}

function updateShopBonesList(bones) {
    if (!shopPanel) return;
    
    const width = currentScene.scale.width;
    const height = currentScene.scale.height;
    const panelWidth = Math.min(700, width - 40);
    const panelHeight = Math.min(550, height - 100);
    const panelX = width / 2;
    const panelY = height / 2;
    
    // 清除旧的魂骨按钮
    if (shopPanel.boneButtons) {
        shopPanel.boneButtons.forEach(btn => btn.destroy());
    }
    shopPanel.boneButtons = [];
    
    // 更新提示文字
    if (shopPanel.bonesHint) {
        shopPanel.bonesHint.setText(
            bones.length === 0 ? '(暂无魂骨)' : ''
        );
    }
    
    // 创建魂骨购买按钮 - 显示在右侧
    bones.forEach((bone, index) => {
        const price = calculateBonePrice(bone);
        const btn = currentScene.add.text(
            panelX + 20, 
            panelY - panelHeight/2 + 160 + index * 30, 
            `${bone.part} Lv${bone.level} - ${price}💰`, 
            {
                fontSize: '14px',
                fill: '#fff',
                backgroundColor: '#ff8800',
                padding: { x: 8, y: 4 }
            }
        )
            .setOrigin(0, 0)
            .setScrollFactor(0)
            .setDepth(3001)
            .setInteractive();
        
        btn.on('pointerdown', () => {
            // 购买魂骨
            buyItem(`soul_bone_${index}`);
        });
        
        shopPanel.boneButtons.push(btn);
    });
}

function calculateBonePrice(bone) {
    const basePrice = 100;
    const partMultiplier = {
        head: 1.5,
        torso: 1.3,
        leftArm: 1.0,
        rightArm: 1.0,
        leftLeg: 0.8,
        rightLeg: 0.8
    };
    const multiplier = partMultiplier[bone.part] || 1.0;
    return Math.floor(basePrice * multiplier);
}

function createShopPanel(scene) {
    const width = scene.scale.width;
    const height = scene.scale.height;
    const panelWidth = Math.min(700, width - 40);
    const panelHeight = Math.min(550, height - 100);
    const panelX = width / 2;
    const panelY = height / 2;
    
    shopPanel = scene.add.container(panelX, panelY).setScrollFactor(0).setDepth(3000);
    
    // 背景（设置为可交互，阻止点击穿透）
    const bg = scene.add.rectangle(0, 0, panelWidth, panelHeight, 0x1a1a1a, 0.95)
        .setInteractive();
    const border = scene.add.rectangle(0, 0, panelWidth, panelHeight).setStrokeStyle(3, 0x228B22);
    
    // 标题
    const title = scene.add.text(0, -panelHeight/2 + 30, '🏪 商店', {
        fontSize: '24px',
        fill: '#228B22'
    }).setOrigin(0.5);
    
    // 金币显示
    const goldText = scene.add.text(0, -panelHeight/2 + 65, `💰 你的金币: ${playerInventory.gold}`, {
        fontSize: '16px',
        fill: '#FFD700'
    }).setOrigin(0.5);
    
    // 中间分隔线
    const divider = scene.add.line(0, 0, 0, -panelHeight/2 + 90, 0, panelHeight/2 - 60, 0x228B22, 0.5);
    
    // === 左侧：购买和出售 ===
    const leftX = -panelWidth/2 + 20;
    
    // 购买区域
    const buyTitle = scene.add.text(leftX, -panelHeight/2 + 100, '📦 购买:', {
        fontSize: '18px',
        fill: '#fff'
    }).setOrigin(0, 0);
    
    // 出售区域标题
    const sellTitle = scene.add.text(leftX, -panelHeight/2 + 310, '💰 出售:', {
        fontSize: '18px',
        fill: '#fff'
    }).setOrigin(0, 0);
    
    // === 右侧：魂骨列表 ===
    const rightX = 20;
    
    const bonesTitle = scene.add.text(rightX, -panelHeight/2 + 100, '💀 玩家出售的魂骨:', {
        fontSize: '18px',
        fill: '#ff8800'
    }).setOrigin(0, 0);
    
    const bonesHint = scene.add.text(rightX, -panelHeight/2 + 130, '(暂无魂骨)', {
        fontSize: '14px',
        fill: '#888'
    }).setOrigin(0, 0);
    
    // 添加基础元素到容器
    shopPanel.add([bg, border, title, goldText, divider, buyTitle, sellTitle, bonesTitle, bonesHint]);
    
    // 购买按钮（在容器外创建，使用绝对坐标）
    const buyItems = [
        { id: 'health_potion', name: '回血药', price: 50, y: 130 },
        { id: 'mana_potion', name: '回蓝药', price: 50, y: 170 },
        { id: 'expand_health_potion', name: '扩充回血药上限+5', price: 200, y: 210 },
        { id: 'expand_mana_potion', name: '扩充回蓝药上限+5', price: 200, y: 250 }
    ];
    
    const buyButtons = [];
    buyItems.forEach(item => {
        const btn = scene.add.text(
            panelX - panelWidth/2 + 30, 
            panelY - panelHeight/2 + item.y, 
            `${item.name} - ${item.price}💰`, 
            {
                fontSize: '16px',
                fill: '#fff',
                backgroundColor: '#228B22',
                padding: { x: 10, y: 5 }
            }
        )
            .setOrigin(0, 0)
            .setScrollFactor(0)
            .setDepth(3001)
            .setInteractive();
        
        btn.on('pointerdown', () => {
            // 购买物品
            buyItem(item.id);
        });
        
        buyButtons.push(btn);
    });
    
    // 出售按钮（在容器外创建）
    const sellMeatBtn = scene.add.text(
        panelX - panelWidth/2 + 30, 
        panelY - panelHeight/2 + 340, 
        `出售魂兽肉 (10💰) - 拥有: ${playerInventory.meat}`, 
        {
            fontSize: '15px',
            fill: '#fff',
            backgroundColor: '#8B4513',
            padding: { x: 8, y: 4 }
        }
    )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    sellMeatBtn.on('pointerdown', () => {
        // 出售肉
        if (playerInventory.meat <= 0) {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    '没有肉可以出售！', 0xff0000);
            }
            return;
        }
        sellItem('meat', 0);
    });
    
    const sellBonesBtn = scene.add.text(
        panelX - panelWidth/2 + 30, 
        panelY - panelHeight/2 + 375, 
        `出售魂骨 (100-150💰) - 拥有: ${playerInventory.soulBones.length}`, 
        {
            fontSize: '15px',
            fill: '#fff',
            backgroundColor: '#8B4513',
            padding: { x: 8, y: 4 }
        }
    )
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    sellBonesBtn.on('pointerdown', () => {
        // 出售魂骨
        if (playerInventory.soulBones.length <= 0) {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    '没有魂骨可以出售！', 0xff0000);
            }
            return;
        }
        sellItem('soulBone', 0);
    });
    
    // 关闭按钮（在容器外创建）
    const closeBtn = scene.add.text(
        panelX + panelWidth/2 - 20, 
        panelY - panelHeight/2 + 20, 
        '❌', 
        {
            fontSize: '24px',
            fill: '#fff'
        }
    )
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setDepth(3001)
        .setInteractive();
    
    closeBtn.on('pointerdown', () => {
        // 关闭商店
        shopPanel.setVisible(false);
        buyButtons.forEach(btn => btn.setVisible(false));
        sellMeatBtn.setVisible(false);
        sellBonesBtn.setVisible(false);
        closeBtn.setVisible(false);
        // 销毁魂骨按钮
        if (shopPanel.boneButtons && shopPanel.boneButtons.length > 0) {
            // 销毁魂骨按钮
            shopPanel.boneButtons.forEach(btn => {
                if (btn && btn.destroy) {
                    btn.destroy();
                }
            });
            shopPanel.boneButtons = [];
        }
    });
    
    // 保存引用
    shopPanel.goldText = goldText;
    shopPanel.buyButtons = buyButtons;
    shopPanel.sellMeatBtn = sellMeatBtn;
    shopPanel.sellBonesBtn = sellBonesBtn;
    shopPanel.closeBtn = closeBtn;
}

function buyItem(itemId) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'shop_buy',
            itemId: itemId
        }));
    }
}

function sellItem(itemType, itemIndex) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'shop_sell',
            itemType: itemType,
            itemIndex: itemIndex
        }));
    }
}

function update(time, delta) {
    if (!playerId || !players[playerId]) return;

    const player = players[playerId];
    const dt = delta / 1000;
    
    // 检查控制状态是否结束
    if (isControlled && Date.now() >= controlEndTime) {
        isControlled = false;
        controlEndTime = 0;
        if (player && player.active) {
            player.clearTint();
        }
    }

    // 本地移动（被控制或修炼时禁止移动）
    const canMove = !isControlled && !isTraining;
    const isMoving = canMove && (moveDir.x !== 0 || moveDir.y !== 0);
    
    // 更新修炼特效位置
    updateTrainingEffectPosition();
    
    if (canMove) {
        player.x += moveDir.x * SPEED * dt;
        player.y += moveDir.y * SPEED * dt;
    }

    // 根据移动状态切换动画
    if (isMoving) {
        if (player.anims.currentAnim?.key !== 'player_move') {
            player.play('player_move');
        }
        // 根据移动方向翻转精灵
        if (moveDir.x < 0) {
            player.setFlipX(true);  // 向左移动，翻转
        } else if (moveDir.x > 0) {
            player.setFlipX(false); // 向右移动，不翻转
        }
    } else {
        if (player.anims.currentAnim?.key !== 'player_idle') {
            player.play('player_idle');
        }
    }

    // 无限地图，不限制边界
    // player.x = Phaser.Math.Clamp(player.x, -5000, 5000);
    // player.y = Phaser.Math.Clamp(player.y, -5000, 5000);

    // 更新武器精灵位置（跟随玩家）
    if (player.weaponSprite) {
        // 根据玩家朝向调整武器位置
        const weaponOffsetX = player.flipX ? -20 : 20;
        player.weaponSprite.x = player.x + weaponOffsetX;
        player.weaponSprite.y = player.y - 10;
        player.weaponSprite.setFlipX(player.flipX); // 武器也跟随翻转
        
        // 如果不在瞄准状态，确保武器可见且角度为0（除非正在播放挥动动画）
        if (!attackJoystick.dragging) {
            player.weaponSprite.setVisible(true); // 确保可见
            if (player.weaponSprite.angle !== 0) {
                // 检查是否有正在进行的tween动画
                const hasTween = currentScene.tweens.getTweensOf(player.weaponSprite).length > 0;
                if (!hasTween) {
                    player.weaponSprite.setAngle(0);
                }
            }
        }
    }
    
    // 更新昵称位置（跟随玩家）
    if (player.nicknameText) {
        player.nicknameText.x = player.x;
        player.nicknameText.y = player.y - 45;
    }

    // 1️⃣ 摄像机跟随玩家
    currentScene.cameras.main.centerOn(player.x, player.y);

    // 发送给服务器（20 次/秒）
    if (time - lastSendTime > 50 && (moveDir.x !== 0 || moveDir.y !== 0)) {
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: "move",
                x: player.x,
                y: player.y
            }));
            lastSendTime = time;
        }
    }

    // 更新 UI
    updateUI();
    
    // 更新技能冷却显示
    if (skillButtons.length > 0) {
        for (let i = 0; i < skillButtons.length; i++) {
            if (skillButtons[i].skill) {
                updateSkillCooldown(i);
            }
        }
    }
    
    // 更新技能准备指示器位置
    if (activeSkill && skillReadyIndicator && skillReadyIndicator.visible) {
        skillReadyIndicator.x = player.x;
        skillReadyIndicator.y = player.y - 60;
    }
    
    // 更新外显魂环位置
    updateDisplayedRings();
    updateOtherPlayersRings();
    
    // 更新地图玩家位置
    if (mapVisible) {
        updateMapPlayerPosition();
    }
}

/* =========================
   WebSocket 连接与断线重连
========================= */
function connectWebSocket() {
    // 自动检测连接地址：本地开发用 ws，生产环境用 wss
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168');
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = isLocal 
        ? 'ws://192.168.1.6:3001'  // 本地开发
        : `${wsProtocol}//${window.location.host}`;  // 生产环境
    
    console.log('[WS] 连接到:', wsUrl);
    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
        // 连接服务器成功
        reconnectAttempts = 0;
        
        // 发送登录消息
        if (playerNickname) {
            socket.send(JSON.stringify({
                type: "login",
                nickname: playerNickname
            }));
        }
        
        // 4️⃣ 如果是重连，请求恢复状态
        if (playerId) {
            socket.send(JSON.stringify({
                type: "reconnect",
                id: playerId
            }));
        }
    };

    socket.onmessage = (event) => {
        const data = JSON.parse(event.data);

        // 被踢出（账号在其他设备登录）
        if (data.type === "kicked") {
            // 被踢出
            isPermanentDeath = true; // 阻止重连
            if (socket) socket.close();
            alert('您的账号在其他设备登录，当前连接已断开');
            window.location.reload();
            return;
        }

        // 自己
        if (data.type === "welcome") {
            playerId = data.id;
            playerStats = data.stats || playerStats;
            if (data.inventory) playerInventory = data.inventory;
            if (data.nickname) playerNickname = data.nickname;

            // 使用精灵图创建玩家（带动画）
            players[playerId] = currentScene.add.sprite(
                data.x || 0,
                data.y || 0,
                'player'
            );
            players[playerId].setScale(1.0); // 调整大小
            players[playerId].play('player_idle'); // 播放idle动画
            players[playerId].nickname = playerNickname;
            players[playerId].ringsDisplayed = false;
            
            // 创建自己的昵称文本（绿色区分）
            players[playerId].nicknameText = currentScene.add.text(
                data.x || 0,
                (data.y || 0) - 45,
                playerNickname,
                { fontSize: '14px', fill: '#00ff00', stroke: '#000000', strokeThickness: 2 }
            ).setOrigin(0.5);

            // 如果是器武魂，创建武器精灵显示在玩家旁边
            if (playerStats.soulSpirit && playerStats.soulSpirit.type === 'weapon') {
                const weaponKey = 'weapon_' + playerStats.soulSpirit.sprite;
                players[playerId].weaponSprite = currentScene.add.sprite(
                    data.x || 0,
                    data.y || 0,
                    weaponKey
                );
                players[playerId].weaponSprite.setScale(1.5); // 武器稍大一点
                players[playerId].weaponSprite.setDepth(players[playerId].depth + 1); // 显示在玩家上方
            }

            // 玩家初始化完成
            
            // 显示武魂获得提示
            if (playerStats.soulSpirit) {
                showFloatingText(players[playerId].x, players[playerId].y - 60, 
                    `武魂: ${playerStats.soulSpirit.name}`, 0xffaa00);
            }
            
            // 初始化技能UI
            // 技能UI初始化
            if (playerStats.skills && playerStats.skills.length > 0) {
                // 加载已有技能
                // 延迟一帧确保UI已创建
                setTimeout(() => {
                    updateSkillUI();
                }, 100);
            }
        }

        // 状态恢复
        if (data.type === "state_restore") {
            playerStats = data.stats;
            if (players[playerId]) {
                players[playerId].x = data.x;
                players[playerId].y = data.y;
            }
        }

        // 其他玩家进入
        if (data.type === "player_join") {
            if (!players[data.id]) {
                // 其他玩家使用相同精灵但带红色色调
                players[data.id] = currentScene.add.sprite(
                    data.x,
                    data.y,
                    'player'
                );
                players[data.id].setScale(1.0);
                players[data.id].setTint(0xff8888); // 红色色调区分
                players[data.id].play('player_idle'); // 播放idle动画
                players[data.id].nickname = data.nickname || '';
                players[data.id].ringsDisplayed = data.ringsDisplayed || false;
                players[data.id].soulRings = data.soulRings || [];
                
                // 创建昵称文本
                players[data.id].nicknameText = currentScene.add.text(
                    data.x,
                    data.y - 45,
                    data.nickname || '???',
                    { fontSize: '14px', fill: '#ffffff', stroke: '#000000', strokeThickness: 2 }
                ).setOrigin(0.5);
                
                // 如果该玩家正在外显魂环，为其创建魂环
                if (data.ringsDisplayed && data.soulRings && data.soulRings.length > 0) {
                    showRingsForOtherPlayer(data.id, data.soulRings);
                }
            }
        }
        
        // 其他玩家魂环外显切换
        if (data.type === "player_rings_toggle") {
            const otherPlayer = players[data.playerId];
            if (otherPlayer && data.playerId !== playerId) {
                otherPlayer.ringsDisplayed = data.ringsDisplayed;
                otherPlayer.soulRings = data.soulRings || [];
                
                if (data.ringsDisplayed) {
                    showRingsForOtherPlayer(data.playerId, data.soulRings);
                } else {
                    hideRingsForOtherPlayer(data.playerId);
                }
            }
        }

        // 移动同步
        if (data.type === "player_move") {
            if (players[data.id]) {
                players[data.id].x = data.x;
                players[data.id].y = data.y;
                // 同步更新武器位置
                if (players[data.id].weaponSprite) {
                    players[data.id].weaponSprite.x = data.x + 20;
                    players[data.id].weaponSprite.y = data.y - 10;
                }
                // 同步更新昵称位置
                if (players[data.id].nicknameText) {
                    players[data.id].nicknameText.x = data.x;
                    players[data.id].nicknameText.y = data.y - 45;
                }
            }
        }

        // 玩家离开
        if (data.type === "player_leave") {
            if (players[data.id]) {
                // 销毁武器精灵
                if (players[data.id].weaponSprite) {
                    players[data.id].weaponSprite.destroy();
                }
                // 销毁昵称文本
                if (players[data.id].nicknameText) {
                    players[data.id].nicknameText.destroy();
                }
                // 销毁该玩家的魂环
                hideRingsForOtherPlayer(data.id);
                players[data.id].destroy();
                delete players[data.id];
            }
        }

        // 2️⃣ 怪物同步
        if (data.type === "monsters_update") {
            updateMonsters(data.monsters);
        }

        // 城镇防御塔攻击效果
        if (data.type === "tower_attack") {
            if (currentScene) {
                // 创建闪电效果从天空到魂兽位置
                const lightning = currentScene.add.graphics();
                lightning.lineStyle(3, 0xffff00, 1);
                lightning.beginPath();
                lightning.moveTo(data.monsterX, data.monsterY - 500);
                // 锯齿状闪电
                let y = data.monsterY - 500;
                let x = data.monsterX;
                while (y < data.monsterY) {
                    y += 50;
                    x += (Math.random() - 0.5) * 60;
                    lightning.lineTo(x, y);
                }
                lightning.lineTo(data.monsterX, data.monsterY);
                lightning.strokePath();
                
                // 爆炸效果
                const explosion = currentScene.add.circle(data.monsterX, data.monsterY, 30, 0xffff00, 0.8);
                
                // 显示伤害文字
                showFloatingText(data.monsterX, data.monsterY - 20, '⚡城镇防御', 0xffff00);
                
                // 0.3秒后消失
                currentScene.time.delayedCall(300, () => {
                    lightning.destroy();
                    explosion.destroy();
                });
            }
        }

        // 1. 修复：怪物死亡时销毁血条
        if (data.type === "monster_died") {
            // 怪物死亡
            const monster = monsters[data.monsterId];
            if (monster) {
                // 销毁怪物
                // 销毁等级文字
                if (monster.levelText) {
                    monster.levelText.destroy();
                    monster.levelText = null;
                }
                // 销毁血条
                if (monster.hpBarBg) {
                    monster.hpBarBg.destroy();
                    monster.hpBarBg = null;
                }
                if (monster.hpBar) {
                    monster.hpBar.destroy();
                    monster.hpBar = null;
                }
                // 销毁怪物精灵
                monster.destroy();
                delete monsters[data.monsterId];
                // 怪物已删除
            } else {
                // 怪物不存在
            }
        }

        // 3️⃣ 经验和等级更新
        if (data.type === "exp_gain") {
            playerStats.exp = data.exp;
            playerStats.level = data.level;
            playerStats.maxExp = data.maxExp;
            
            // 检查是否在瓶颈期
            if (data.bottleneck) {
                showFloatingText(players[playerId].x, players[playerId].y - 30, 
                    data.message || '瓶颈期！需要吸收魂环', 0xff0000);
            } else {
                // 显示经验获得提示
                if (data.gained > 0) {
                    showFloatingText(players[playerId].x, players[playerId].y - 30, `+${data.gained} EXP`, 0x00ff00);
                }
                
                if (data.levelUp) {
                    showFloatingText(players[playerId].x, players[playerId].y - 50, `Level Up! ${data.level}`, 0xffff00);
                }
            }
            
            // 更新背包面板（如果打开）
            if (inventoryPanel && inventoryPanel.visible) {
                updateInventoryPanel();
            }
        }

        // 魂兽攻击预警（前摇）
        if (data.type === "monster_windup") {
            if (monsters[data.monsterId]) {
                const monster = monsters[data.monsterId];
                
                // 使用 Graphics 绘制预警圈
                const graphics = currentScene.add.graphics();
                graphics.setDepth(500);
                
                // 魂兽变红表示蓄力
                monster.setTint(0xff6666);
                
                let circleRadius = 40;
                let circleAlpha = 0.3;
                const windupTime = data.windupTime || 400;
                const steps = windupTime / 50;
                const radiusStep = 20 / steps;
                const alphaStep = 0.5 / steps;
                
                const windupTimer = currentScene.time.addEvent({
                    delay: 50,
                    callback: () => {
                        circleRadius -= radiusStep;
                        circleAlpha += alphaStep;
                        graphics.clear();
                        graphics.fillStyle(0xff0000, Math.min(circleAlpha, 0.8));
                        graphics.fillCircle(monster.x, monster.y, Math.max(circleRadius, 20));
                    },
                    repeat: steps
                });
                
                currentScene.time.delayedCall(windupTime, () => {
                    windupTimer.destroy();
                    if (graphics && graphics.active) graphics.destroy();
                    if (monsters[data.monsterId]) {
                        monsters[data.monsterId].clearTint();
                    }
                });
            }
        }
        
        // 魂兽攻击落空
        if (data.type === "monster_attack_miss") {
            if (monsters[data.monsterId]) {
                showFloatingText(monsters[data.monsterId].x, monsters[data.monsterId].y - 20, 'MISS', 0x888888);
            }
        }
        
        // 怪物攻击玩家
        if (data.type === "monster_attack") {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 20, `-${data.damage}`, 0xff6666);
                // 更新玩家HP
                if (data.hp !== undefined) {
                    playerStats.hp = data.hp;
                    playerStats.maxHp = data.maxHp;
                    updateHpBar();
                }
                
                // 播放玩家受击动画
                playPlayerHitAnimation(data.damage);
                
                // 播放攻击魂兽的攻击动画
                if (data.monsterId && monsters[data.monsterId]) {
                    playMonsterAttackAnimation(
                        monsters[data.monsterId],
                        players[playerId].x,
                        players[playerId].y
                    );
                }
            }
        }
        
        // 玩家永久死亡 - 销户
        if (data.type === "player_permanent_death") {
            // 永久死亡
            isPermanentDeath = true; // 阻止重连
            playerStats.hp = 0;
            updateHpBar();
            
            // 显示永久死亡界面
            if (currentScene) {
                // 全屏遮罩
                const overlay = currentScene.add.rectangle(
                    currentScene.scale.width / 2,
                    currentScene.scale.height / 2,
                    currentScene.scale.width,
                    currentScene.scale.height,
                    0x000000, 0.85
                ).setScrollFactor(0).setDepth(5000);
                
                // 死亡标题
                currentScene.add.text(
                    currentScene.scale.width / 2,
                    currentScene.scale.height / 2 - 80,
                    '☠️ 你已死亡 ☠️',
                    { fontSize: '48px', fill: '#ff0000', fontStyle: 'bold' }
                ).setOrigin(0.5).setScrollFactor(0).setDepth(5001);
                
                // 死亡信息
                currentScene.add.text(
                    currentScene.scale.width / 2,
                    currentScene.scale.height / 2,
                    `被 ${data.killedBy} Lv${data.killerLevel || '?'} 击杀\n\n角色数据已清除\n存档ID: ${data.archiveId || '无'}`,
                    { fontSize: '24px', fill: '#ffffff', align: 'center', lineSpacing: 8 }
                ).setOrigin(0.5).setScrollFactor(0).setDepth(5001);
                
                // 重新开始按钮
                const restartBtn = currentScene.add.text(
                    currentScene.scale.width / 2,
                    currentScene.scale.height / 2 + 120,
                    '[ 重新开始 ]',
                    { 
                        fontSize: '28px', 
                        fill: '#ffffff',
                        backgroundColor: '#cc0000',
                        padding: { x: 40, y: 15 }
                    }
                ).setOrigin(0.5).setScrollFactor(0).setDepth(5001).setInteractive();
                
                restartBtn.on('pointerover', () => restartBtn.setStyle({ fill: '#ffff00' }));
                restartBtn.on('pointerout', () => restartBtn.setStyle({ fill: '#ffffff' }));
                restartBtn.on('pointerdown', () => {
                    // 关闭WebSocket连接
                    if (socket) socket.close();
                    // 刷新页面回到登录界面
                    window.location.reload();
                });
            }
        }
        
        // 魂兽释放技能（buff/heal/debuff等直接生效的技能）
        if (data.type === "monster_skill") {
            const monster = monsters[data.monsterId];
            if (monster && currentScene) {
                // 显示技能名称
                showFloatingText(data.monsterX, data.monsterY - 40, data.skill.name, 0xffaa00);
                
                // 创建技能特效
                createSkillEffect(currentScene, data.skill, data.monsterX, data.monsterY, data.targetX, data.targetY);
            }
        }
        
        // 魂兽近战攻击前摇（扇形预警）
        if (data.type === "monster_melee_windup") {
            if (currentScene) {
                showMeleeWindup(data.monsterX, data.monsterY, data.direction, data.angle, data.range, data.windupTime);
            }
        }
        
        // 魂兽近战攻击执行
        if (data.type === "monster_melee_attack") {
            if (currentScene) {
                showMeleeAttack(data.monsterX, data.monsterY, data.direction, data.angle, data.range);
            }
        }
        
        // 魂兽发射弹丸
        if (data.type === "monster_projectile") {
            if (currentScene) {
                createProjectile(data.projectileId, data.skill, data.startX, data.startY, data.targetX, data.targetY, data.speed);
            }
        }
        
        // 玩家发射弹丸
        if (data.type === "player_projectile") {
            if (currentScene) {
                createProjectile(data.projectileId, data.skill, data.startX, data.startY, data.targetX, data.targetY, data.speed);
            }
        }
        
        // 玩家弹丸命中
        if (data.type === "player_projectile_hit") {
            if (currentScene && activeProjectiles[data.projectileId]) {
                const proj = activeProjectiles[data.projectileId];
                // 先停止 trailTimer
                if (proj.trailTimer) {
                    proj.trailTimer.destroy();
                }
                // 停止所有相关的 tween
                if (proj.sprite) {
                    currentScene.tweens.killTweensOf(proj.sprite);
                    proj.sprite.destroy();
                }
                if (proj.trail) {
                    proj.trail.forEach(t => {
                        if (t && t.active) {
                            currentScene.tweens.killTweensOf(t);
                            t.destroy();
                        }
                    });
                }
                delete activeProjectiles[data.projectileId];
                
                // 显示命中特效
                showProjectileHitEffect(data.hitX, data.hitY, proj.skill);
                
                // 显示伤害数字
                if (monsters[data.targetId]) {
                    showFloatingText(data.hitX, data.hitY - 20, `-${data.damage}`, 0xff4444);
                }
            }
        }
        
        // 玩家弹丸未命中
        if (data.type === "player_projectile_miss") {
            if (currentScene && activeProjectiles[data.projectileId]) {
                const proj = activeProjectiles[data.projectileId];
                // 先停止 trailTimer
                if (proj.trailTimer) {
                    proj.trailTimer.destroy();
                }
                // 停止所有相关的 tween
                if (proj.sprite) {
                    currentScene.tweens.killTweensOf(proj.sprite);
                    proj.sprite.destroy();
                }
                if (proj.trail) {
                    proj.trail.forEach(t => {
                        if (t && t.active) {
                            currentScene.tweens.killTweensOf(t);
                            t.destroy();
                        }
                    });
                }
                delete activeProjectiles[data.projectileId];
            }
        }
        
        // 弹丸命中
        if (data.type === "projectile_hit") {
            if (currentScene && activeProjectiles[data.projectileId]) {
                const proj = activeProjectiles[data.projectileId];
                // 先停止 trailTimer
                if (proj.trailTimer) {
                    proj.trailTimer.destroy();
                }
                // 停止所有相关的 tween
                if (proj.sprite) {
                    currentScene.tweens.killTweensOf(proj.sprite);
                    proj.sprite.destroy();
                }
                if (proj.trail) {
                    proj.trail.forEach(t => {
                        if (t && t.active) {
                            currentScene.tweens.killTweensOf(t);
                            t.destroy();
                        }
                    });
                }
                delete activeProjectiles[data.projectileId];
                
                // 显示命中特效
                showProjectileHitEffect(data.hitX, data.hitY, proj.skill);
            }
        }
        
        // 弹丸未命中
        if (data.type === "projectile_miss") {
            if (currentScene && activeProjectiles[data.projectileId]) {
                const proj = activeProjectiles[data.projectileId];
                // 先停止 trailTimer
                if (proj.trailTimer) {
                    proj.trailTimer.destroy();
                }
                // 停止所有相关的 tween
                if (proj.sprite) {
                    currentScene.tweens.killTweensOf(proj.sprite);
                    proj.sprite.destroy();
                }
                if (proj.trail) {
                    proj.trail.forEach(t => {
                        if (t && t.active) {
                            currentScene.tweens.killTweensOf(t);
                            t.destroy();
                        }
                    });
                }
                delete activeProjectiles[data.projectileId];
            }
        }
        
        // AOE技能预警
        if (data.type === "monster_aoe_windup") {
            if (currentScene) {
                showAoeWindup(data.targetX, data.targetY, data.aoeRadius, data.windupTime, data.skill);
            }
        }
        
        // AOE爆发
        if (data.type === "aoe_explode") {
            if (currentScene) {
                showAoeExplode(data.centerX, data.centerY, data.radius, data.element, data.isControl);
            }
        }
        
        // 技能伤害
        if (data.type === "skill_damage") {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 20, 
                    `-${data.damage} (${data.skillName})`, 0xff4444);
                
                // 更新玩家HP
                if (data.hp !== undefined) {
                    playerStats.hp = data.hp;
                    playerStats.maxHp = data.maxHp;
                    updateHpBar();
                }
                
                // 如果有持续伤害，显示DoT图标
                if (data.hasDoT) {
                    showFloatingText(players[playerId].x, players[playerId].y - 50, 
                        `🔥 DoT`, 0xff8800);
                }
            }
        }
        
        // 持续伤害
        if (data.type === "dot_damage") {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 20, 
                    `-${data.damage} (DoT)`, 0xff6600);
                
                // 更新玩家HP
                if (data.hp !== undefined) {
                    playerStats.hp = data.hp;
                    playerStats.maxHp = data.maxHp;
                    updateHpBar();
                }
            }
        }
        
        // 减益效果
        if (data.type === "debuff_applied") {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    `${data.skillName} (减益)`, 0xaa00ff);
            }
        }
        
        // 控制效果
        if (data.type === "control_applied") {
            if (players[playerId]) {
                const controlText = data.controlType === 'stun' ? '眩晕' : 
                                   data.controlType === 'root' ? '禁锢' : '冰冻';
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    `${controlText}!`, 0x8888ff);
                
                // 设置控制状态
                isControlled = true;
                controlEndTime = Date.now() + (data.duration || 2000);
                
                // 显示控制特效
                playControlEffect(players[playerId], data.controlType, data.duration);
            }
        }
        
        // 控制效果结束
        if (data.type === "control_ended") {
            isControlled = false;
            controlEndTime = 0;
            if (players[playerId]) {
                players[playerId].clearTint();
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    '控制解除', 0x00ff00);
            }
        }
        
        // 玩家技能效果
        if (data.type === "skill_effect") {
            const caster = players[data.playerId];
            if (caster && currentScene) {
                // 显示技能特效
                showSkillEffect(data);
                
                // 如果是自己释放的技能，显示提示
                if (data.playerId === playerId) {
                    if (data.skillType === 'attack' && data.targets && data.targets.length > 0) {
                        showFloatingText(caster.x, caster.y - 60, 
                            `命中 ${data.targets.length} 个目标！`, 0xffaa00);
                    } else if (data.skillType === 'heal') {
                        showFloatingText(caster.x, caster.y - 60, 
                            `+${data.healAmount} HP`, 0x00ff00);
                    }
                }
                
                // 显示受击效果
                if (data.targets) {
                    data.targets.forEach(targetId => {
                        const target = monsters[targetId];
                        if (target) {
                            showFloatingText(target.x, target.y - 20, 
                                `-${data.damage}`, 0xff4444);
                        }
                    });
                }
            }
        }
        
        // 技能使用结果
        if (data.type === "skill_result") {
            if (data.success) {
                // 更新MP
                playerStats.mp = data.mp;
                if (data.hp !== undefined) {
                    playerStats.hp = data.hp;
                }
            } else {
                // 显示错误信息
                if (players[playerId]) {
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        data.message || '技能失败', 0xff0000);
                }
            }
        }

        // 掉落物品
        if (data.type === "item_drop") {
            createDropItem(data.item);
        }
        
        // 6. 物品移除（被拾取或过期）
        if (data.type === "item_remove") {
            // 物品移除
            if (dropItems[data.itemId]) {
                // 销毁物品
                dropItems[data.itemId].destroy();
                delete dropItems[data.itemId];
            } else {
                // 物品不存在
            }
        }

        // 攻击反馈
        if (data.type === "attack_result") {
            if (data.hit) {
                showFloatingText(data.x, data.y, `-${data.damage}`, 0xff0000);
                // 显示攻击特效
                showAttackEffect(data.x, data.y);
                
                // 播放魂兽受击动画
                if (data.targetId && monsters[data.targetId]) {
                    const playerX = players[playerId] ? players[playerId].x : data.x;
                    const playerY = players[playerId] ? players[playerId].y : data.y;
                    playMonsterHitAnimation(monsters[data.targetId], playerX, playerY);
                }
            }
        }
        
        // 魂环吸收结果
        if (data.type === "absorb_result") {
            // 吸收结果
            if (data.success) {
                // 区分魂环吸收和魂骨吸收
                if (data.part) {
                    // 魂骨吸收
                    playerStats.soulBones = data.stats.soulBones;
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        data.message || '魂骨吸收成功！', 0x00ff00);
                } else {
                    // 魂环吸收
                    playerStats.soulRings = data.soulRings;
                    playerStats.level = data.level;
                    playerStats.exp = data.exp;
                    playerStats.maxExp = data.maxExp;
                    playerStats.maxHp = data.stats.maxHp;
                    playerStats.hp = data.stats.hp;
                    playerStats.maxMp = data.stats.maxMp;
                    playerStats.mp = data.stats.mp;
                    playerStats.skills = data.stats.skills || [];
                    
                    // 新技能
                    
                    // 显示吸收成功提示
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `魂环吸收成功！`, 0xaa00ff);
                    
                    // 显示升级提示
                    if (data.levelUp) {
                        showFloatingText(players[playerId].x, players[playerId].y - 60, 
                            `突破瓶颈！Lv${data.oldLevel} → Lv${data.level}`, 0xffff00);
                    }
                    
                    // 显示技能解锁提示
                    if (data.newSkill) {
                        // 显示技能解锁提示
                        showFloatingText(players[playerId].x, players[playerId].y - 80, 
                            `解锁技能：${data.newSkill.name}`, 0x00ffff);
                        // 解锁新技能
                        
                        // 更新技能UI
                        updateSkillUI();
                    }
                    
                    showRingAbsorbEffect(players[playerId].x, players[playerId].y);
                }
                
                // 更新背包面板（如果打开）
                if (inventoryPanel && inventoryPanel.visible) {
                    updateInventoryPanel();
                }
            } else {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message || '吸收失败！', 0xff0000);
                if (data.penalty) {
                    playerStats.level = data.newLevel;
                    playerStats.hp = data.hp;
                    showFloatingText(players[playerId].x, players[playerId].y - 60, 
                        `等级降至 ${data.newLevel}`, 0xff6666);
                    
                    // 更新背包面板（如果打开）
                    if (inventoryPanel && inventoryPanel.visible) {
                        updateInventoryPanel();
                    }
                }
            }
        }
        
        // 当前区域更新
        if (data.type === "area_change") {
            currentArea = data.areaId; // 更新当前区域
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `进入: ${data.areaName}`, 0x00ffff);
        }
        
        // 背包更新
        if (data.type === "inventory_update") {
            playerInventory = data.inventory;
            // 背包更新
            
            // 如果背包面板打开，更新显示
            if (inventoryPanel && inventoryPanel.visible) {
                updateInventoryPanel();
            }
        }
        
        // 商店交易结果
        if (data.type === "shop_result") {
            if (data.success) {
                playerInventory = data.inventory;
                
                // 显示提示
                if (data.action === 'buy') {
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `购买 ${data.itemName} -${data.price}💰`, 0x00ff00);
                } else if (data.action === 'sell') {
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `出售 ${data.itemName} +${data.price}💰`, 0xFFD700);
                }
                
                // 更新UI
                if (inventoryPanel && inventoryPanel.visible) {
                    updateInventoryPanel();
                }
                if (shopPanel && shopPanel.visible) {
                    updateShopPanel();
                    // 重新请求魂骨列表
                    if (socket && socket.readyState === WebSocket.OPEN) {
                        socket.send(JSON.stringify({ type: 'shop_get_bones' }));
                    }
                }
            } else {
                // 显示错误提示
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message, 0xff0000);
            }
        }
        
        // 商店魂骨列表
        if (data.type === "shop_bones_list") {
            if (shopPanel && shopPanel.visible) {
                updateShopBonesList(data.bones);
            }
        }
        
        // 药水使用结果
        if (data.type === "potion_result") {
            if (data.success) {
                playerInventory = data.inventory;
                
                if (data.potionType === 'health') {
                    playerStats.hp = data.hp;
                    if (data.maxHp) playerStats.maxHp = data.maxHp;
                    updateHpBar();
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `+50 HP`, 0x00ff00);
                } else if (data.potionType === 'mana') {
                    playerStats.mp = data.mp;
                    if (data.maxMp) playerStats.maxMp = data.maxMp;
                    updateMpBar();
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `+50 MP`, 0x1E90FF);
                }
                
                // 更新修炼数据
                if (data.training) {
                    playerStats.training = data.training;
                }
                
                // 更新UI
                if (inventoryPanel && inventoryPanel.visible) {
                    updateInventoryPanel();
                }
            } else {
                // 同步服务器的实际HP值（如果提供）
                if (data.currentHp !== undefined) {
                    playerStats.hp = data.currentHp;
                    playerStats.maxHp = data.maxHp;
                    updateHpBar();
                    // 同步HP
                }
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message, 0xff0000);
            }
        }
        
        // 食用肉结果
        if (data.type === "eat_meat_result") {
            if (data.success) {
                playerInventory = data.inventory;
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    '🍖 开始恢复...', 0x8B4513);
                if (inventoryPanel && inventoryPanel.visible) {
                    updateInventoryPanel();
                }
            } else {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message, 0xff0000);
            }
        }
        
        // 食用肉恢复进度
        if (data.type === "meat_regen_tick") {
            playerStats.hp = data.hp;
            playerStats.maxHp = data.maxHp;
            playerStats.mp = data.mp;
            playerStats.maxMp = data.maxMp;
            updateHpBar();
            updateMpBar();
            // 每2秒显示一次恢复提示
            if (data.tick % 2 === 0) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    `+6 HP +3 MP`, 0x8B4513);
            }
        }
        
        // 食用肉恢复完成
        if (data.type === "meat_regen_complete") {
            playerStats.hp = data.hp;
            playerStats.maxHp = data.maxHp;
            playerStats.mp = data.mp;
            playerStats.maxMp = data.maxMp;
            updateHpBar();
            updateMpBar();
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                '🍖 恢复完成!', 0x00ff00);
        }
        
        // 修炼进度
        if (data.type === "training_progress") {
            playerStats.training = data.training;
            playerStats.maxHp = data.maxHp;
            playerStats.maxMp = data.maxMp;
            playerStats.defense = data.defense;
            updateHpBar();
            updateMpBar();
            
            // 显示修炼提升消息
            showFloatingText(players[playerId].x, players[playerId].y - 60, 
                data.message, 0xFFD700);
        }
        
        // 脱战恢复
        if (data.type === "out_of_combat_regen") {
            playerStats.hp = data.hp;
            playerStats.maxHp = data.maxHp;
            playerStats.mp = data.mp;
            playerStats.maxMp = data.maxMp;
            updateHpBar();
            updateMpBar();
        }
        
        // 修炼挂机状态
        if (data.type === "training_status") {
            isTraining = data.isTraining;
            
            // 更新按钮状态
            if (currentScene && currentScene.trainingBtn) {
                if (data.isTraining) {
                    currentScene.trainingBtn.setStyle({ backgroundColor: '#228B22' });
                    currentScene.trainingBtn.setText('🧘 修炼中');
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        '开始修炼...', 0x6B4423);
                    
                    // 创建修炼特效
                    createTrainingEffect();
                } else {
                    currentScene.trainingBtn.setStyle({ backgroundColor: '#6B4423' });
                    currentScene.trainingBtn.setText('🧘 修炼');
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        '停止修炼', 0x888888);
                    
                    // 移除修炼特效
                    removeTrainingEffect();
                }
            }
        }
        
        // 修炼获得经验
        if (data.type === "training_exp") {
            playerStats.exp = data.exp;
            playerStats.maxExp = data.maxExp;
            updateUI();
            // 每10次显示一次提示（避免刷屏）
            if (Math.random() < 0.1) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    `+${data.expGained} EXP`, 0x9370DB);
            }
        }
        
        // 修炼升级
        if (data.type === "training_level_up") {
            playerStats.level = data.level;
            playerStats.exp = data.exp;
            playerStats.maxExp = data.maxExp;
            playerStats.maxHp = data.maxHp;
            playerStats.maxMp = data.maxMp;
            playerStats.hp = data.maxHp;
            playerStats.mp = data.maxMp;
            updateHpBar();
            updateMpBar();
            updateUI();
            showFloatingText(players[playerId].x, players[playerId].y - 60, 
                `🎉 升级! Lv${data.level}`, 0xFFD700);
        }
        
        // 玩家翻滚
        if (data.type === "player_dodge") {
            const dodgePlayer = players[data.playerId];
            if (dodgePlayer) {
                // 更新位置
                dodgePlayer.x = data.x;
                dodgePlayer.y = data.y;
                
                // 播放翻滚动画效果
                if (currentScene) {
                    currentScene.tweens.add({
                        targets: dodgePlayer,
                        scaleX: 0.8,
                        scaleY: 0.8,
                        alpha: 0.7,
                        duration: 150,
                        yoyo: true,
                        onComplete: () => {
                            dodgePlayer.setScale(1);
                            dodgePlayer.setAlpha(1);
                        }
                    });
                    
                    // 显示翻滚特效
                    if (data.playerId === playerId) {
                        showFloatingText(data.x, data.y - 30, '💨', 0x4169E1);
                    }
                }
            }
        }
        
        // 魂骨吸收结果
        if (data.type === "absorb_result") {
            if (data.success) {
                // 更新玩家状态
                playerStats = data.stats;
                playerInventory = data.inventory;
                
                // 显示成功消息
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message, 0xff8800);
                
                // 更新UI
                if (inventoryPanel && inventoryPanel.visible) {
                    updateInventoryPanel();
                }
                
                if (data.bone && data.bone.skill) {
                    // 魂骨吸收成功
                }
            } else {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    data.message, 0xff0000);
            }
        }
    };

    socket.onclose = () => {
        // 断开连接
        
        // 如果是永久死亡，不要重连
        if (isPermanentDeath) {
            // 永久死亡不重连
            return;
        }
        
        // 4️⃣ 断线重连
        if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            reconnectAttempts++;
            // 尝试重连
            setTimeout(connectWebSocket, 2000);
        } else {
            // 重连失败
        }
    };

    socket.onerror = (error) => {
        console.error("WebSocket error:", error);
    };
}

/* =========================
   1️⃣ 创建多区域地图
========================= */
function createInfiniteMap(scene) {
    const graphics = scene.add.graphics();
    
    // 地图配置（30000x30000，6x6网格）
    const GRID_SIZE = 5000;
    const MAP_HALF = 15000;
    const TILE_SIZE = 64;  // 瓦片大小
    
    // 简化的地图区域定义（与服务器同步）
    const mapGrid = [
        // 行A (y: -15000 to -10000)
        ['ocean', 'ocean', 'ocean', 'ocean', 'ocean', 'ocean'],
        // 行B (y: -10000 to -5000)
        ['ocean', 'forest', 'desert', 'mine', 'forest', 'ocean'],
        // 行C (y: -5000 to 0)
        ['ocean', 'desert', 'plains', 'plains', 'forest', 'ocean'],
        // 行D (y: 0 to 5000)
        ['ocean', 'plains', 'plains', 'plains', 'forest', 'ocean'],
        // 行E (y: 5000 to 10000)
        ['ocean', 'forest', 'forest', 'forest', 'forest', 'ocean'],
        // 行F (y: 10000 to 15000)
        ['ocean', 'ocean', 'ocean', 'ocean', 'ocean', 'ocean']
    ];
    
    // 区域对应的瓦片类型
    const areaTiles = {
        ocean: ['tile_water', 'tile_water_deep'],
        forest: ['tile_grass', 'tile_grass_flower'],
        desert: ['tile_sand', 'tile_sand_rock'],
        mine: ['tile_stone', 'tile_stone_ore'],
        plains: ['tile_grass', 'tile_grass_flower']
    };
    
    // 备用颜色（如果瓦片未加载）
    const areaColors = {
        ocean: 0x1e3a8a,
        forest: 0x2d5016,
        desert: 0xedc9af,
        mine: 0x78716c,
        plains: 0x9acd32
    };
    
    const areaNames = {
        ocean: '海洋',
        forest: '森林',
        desert: '沙漠',
        mine: '矿区',
        plains: '平原'
    };
    
    // 检查瓦片是否已加载
    const tilesLoaded = scene.textures.exists('tile_grass');
    
    // 绘制地图网格
    for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
            const areaType = mapGrid[row][col];
            const areaX = -MAP_HALF + col * GRID_SIZE;
            const areaY = -MAP_HALF + row * GRID_SIZE;
            const color = areaColors[areaType];
            
            if (tilesLoaded) {
                // 使用瓦片填充区域（稀疏绘制以提高性能）
                const tileTypes = areaTiles[areaType];
                const tileSpacing = TILE_SIZE * 2; // 每隔一个瓦片绘制
                
                for (let ty = areaY; ty < areaY + GRID_SIZE; ty += tileSpacing) {
                    for (let tx = areaX; tx < areaX + GRID_SIZE; tx += tileSpacing) {
                        // 随机选择瓦片类型
                        const tileKey = tileTypes[Math.floor(Math.random() * tileTypes.length)];
                        if (scene.textures.exists(tileKey)) {
                            const tile = scene.add.image(tx, ty, tileKey);
                            tile.setOrigin(0, 0);
                            tile.setScale(2); // 放大以覆盖间隙
                            tile.setAlpha(0.8);
                            tile.setDepth(-100); // 确保在最底层
                        }
                    }
                }
            } else {
                // 备用：使用纯色填充
                graphics.fillStyle(color, 0.3);
                graphics.fillRect(areaX, areaY, GRID_SIZE, GRID_SIZE);
            }
            
            // 区域边框
            graphics.lineStyle(2, color, 0.6);
            graphics.strokeRect(areaX, areaY, GRID_SIZE, GRID_SIZE);
            
            // 区域名称（只在部分区域显示，避免太多文字）
            if ((row + col) % 2 === 0) {
                scene.add.text(
                    areaX + GRID_SIZE / 2, 
                    areaY + GRID_SIZE / 2, 
                    areaNames[areaType], 
                    {
                        fontSize: '48px',
                        fill: '#fff',
                        stroke: '#000',
                        strokeThickness: 6
                    }
                ).setOrigin(0.5).setAlpha(0.4).setDepth(-50);
            }
        }
    }
    
    // 绘制城镇（特殊标记）
    const townX = -500;
    const townY = -500;
    const townSize = 1000;
    
    // 城镇使用砖块瓦片
    if (tilesLoaded && scene.textures.exists('tile_town_brick')) {
        for (let ty = townY; ty < townY + townSize; ty += TILE_SIZE) {
            for (let tx = townX; tx < townX + townSize; tx += TILE_SIZE) {
                const tileKey = Math.random() < 0.7 ? 'tile_town_brick' : 'tile_town_road';
                if (scene.textures.exists(tileKey)) {
                    const tile = scene.add.image(tx, ty, tileKey);
                    tile.setOrigin(0, 0);
                    tile.setDepth(-90);
                }
            }
        }
    } else {
        graphics.fillStyle(0x8b7355, 0.5);
        graphics.fillRect(townX, townY, townSize, townSize);
    }
    
    // 城镇边框（金色）
    graphics.lineStyle(4, 0xFFD700, 1);
    graphics.strokeRect(townX, townY, townSize, townSize);
    
    scene.add.text(
        townX + townSize / 2, 
        townY + townSize / 2, 
        '🏰 城镇', 
        {
            fontSize: '64px',
            fill: '#FFD700',
            stroke: '#000',
            strokeThickness: 8
        }
    ).setOrigin(0.5).setAlpha(0.9).setDepth(-40);
    
    // 绘制主网格线（5000x5000）
    graphics.lineStyle(3, 0xffffff, 0.3);
    for (let x = -MAP_HALF; x <= MAP_HALF; x += GRID_SIZE) {
        graphics.lineBetween(x, -MAP_HALF, x, MAP_HALF);
    }
    for (let y = -MAP_HALF; y <= MAP_HALF; y += GRID_SIZE) {
        graphics.lineBetween(-MAP_HALF, y, MAP_HALF, y);
    }
    
    graphics.setDepth(-80);
}

/* =========================
   2️⃣ 更新怪物
========================= */
function updateMonsters(monsterData) {
    for (let mid in monsterData) {
        const m = monsterData[mid];
        
        if (!monsters[mid]) {
            // 根据类型创建不同的怪物精灵
            // 优先使用服务器发送的type字段，否则从ID解析
            let spriteKey = m.type || 'fire_lizard';
            
            // 如果没有type字段，尝试从ID解析（兼容旧数据）
            if (!m.type) {
                const knownTypes = ['fire_lizard', 'fire_slime', 'water_snake', 'forest_wolf', 
                                   'rock_turtle', 'tree_spirit', 'iron_golem', 'piranha',
                                   'deep_whale', 'hydra_king', 'sea_dragon'];
                for (const type of knownTypes) {
                    if (mid.includes(type)) {
                        spriteKey = type;
                        break;
                    }
                }
            }
            
            // 检查精灵是否已加载，如果没有则使用默认
            if (!currentScene.textures.exists(spriteKey)) {
                console.warn(`[MONSTER] 精灵 ${spriteKey} 未加载，使用默认精灵`);
                spriteKey = 'fire_lizard';
            }
            
            // 创建怪物精灵
            monsters[mid] = currentScene.add.sprite(m.x, m.y, spriteKey);
            
            // 根据等级缩放体积：scale = 0.8 + (level / 100)
            const level = m.level || 10;
            const scale = 2 + (level / 100);
            monsters[mid].setScale(scale);
            monsters[mid].hp = m.hp;
            monsters[mid].maxHp = m.maxHp;
            monsters[mid].level = level;
            
            // 添加等级文字
            const levelColor = level < 20 ? '#00ff00' : (level < 40 ? '#ffff00' : '#ff0000');
            monsters[mid].levelText = currentScene.add.text(m.x, m.y - 40, `Lv${level}`, {
                fontSize: '14px',
                fill: levelColor,
                stroke: '#000',
                strokeThickness: 3
            }).setOrigin(0.5);
            
            // 添加血条背景
            const barWidth = 32 * scale;
            monsters[mid].hpBarBg = currentScene.add.rectangle(m.x, m.y - 25, barWidth, 4, 0x000000);
            monsters[mid].hpBar = currentScene.add.rectangle(m.x, m.y - 25, barWidth, 4, 0xff0000);
            
            // 添加呼吸动画
            addMonsterBreathingAnimation(monsters[mid]);
        } else {
            // 更新位置和血量
            monsters[mid].x = m.x;
            monsters[mid].y = m.y;
            monsters[mid].hp = m.hp;
            
            // 更新等级文字位置
            if (monsters[mid].levelText) {
                monsters[mid].levelText.x = m.x;
                monsters[mid].levelText.y = m.y - 40;
            }
            
            // 更新血条位置和宽度
            if (monsters[mid].hpBarBg) {
                monsters[mid].hpBarBg.x = m.x;
                monsters[mid].hpBarBg.y = m.y - 25;
            }
            if (monsters[mid].hpBar) {
                monsters[mid].hpBar.x = m.x;
                monsters[mid].hpBar.y = m.y - 25;
                const hpPercent = m.hp / m.maxHp;
                const scale = monsters[mid].scaleX;
                monsters[mid].hpBar.width = 32 * scale * hpPercent;
            }
        }
    }

    // 1. 修复：移除不存在的怪物（包括血条和等级文字）
    for (let mid in monsters) {
        if (!monsterData[mid]) {
            if (monsters[mid].levelText) {
                monsters[mid].levelText.destroy();
                monsters[mid].levelText = null;
            }
            if (monsters[mid].hpBarBg) {
                monsters[mid].hpBarBg.destroy();
                monsters[mid].hpBarBg = null;
            }
            if (monsters[mid].hpBar) {
                monsters[mid].hpBar.destroy();
                monsters[mid].hpBar = null;
            }
            monsters[mid].destroy();
            delete monsters[mid];
        }
    }
}

/* =========================
   3️⃣ UI 层
========================= */
// UI变量已在文件开头声明

function createUI(scene) {
    // 简化的左上角UI - 只显示HP/MP条和坐标
    const barWidth = 200;
    const barHeight = 20;
    
    // HP条背景
    const hpBarBg = scene.add.rectangle(10 + barWidth/2, 15, barWidth, barHeight, 0x000000, 0.7)
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(1000);
    
    // HP条
    const hpBar = scene.add.rectangle(10, 15, barWidth, barHeight, 0xff0000, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(1001);
    
    // HP文字
    const hpText = scene.add.text(10 + barWidth/2, 15 + barHeight/2, '100/100', {
        fontSize: '14px',
        fill: '#fff',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1002);
    
    // MP条背景
    const mpBarBg = scene.add.rectangle(10 + barWidth/2, 40, barWidth, barHeight, 0x000000, 0.7)
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(1000);
    
    // MP条
    const mpBar = scene.add.rectangle(10, 40, barWidth, barHeight, 0x1E90FF, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(1001);
    
    // MP文字
    const mpText = scene.add.text(10 + barWidth/2, 40 + barHeight/2, '100/100', {
        fontSize: '14px',
        fill: '#fff',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1002);
    
    // 坐标显示
    const posText = scene.add.text(10, 70, 'Pos: (0, 0)', {
        fontSize: '12px',
        fill: '#fff',
        backgroundColor: '#000',
        padding: { x: 5, y: 2 }
    }).setScrollFactor(0).setDepth(1000);
    
    // 保存引用
    uiText = {
        hpBar: hpBar,
        hpBarBg: hpBarBg,
        hpText: hpText,
        mpBar: mpBar,
        mpBarBg: mpBarBg,
        mpText: mpText,
        posText: posText,
        barWidth: barWidth
    };
    
    // 背包按钮（右上角）
    inventoryBtn = scene.add.text(scene.scale.width - 10, 10, '🎒 背包', {
        fontSize: '18px',
        fill: '#fff',
        backgroundColor: '#8B4513',
        padding: { x: 10, y: 5 }
    })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setInteractive()
        .setDepth(1000);
    
    inventoryBtn.on('pointerdown', () => {
        toggleInventory(scene);
    });
    
    // 外显魂环按钮（背包按钮下方）
    displayRingsBtn = scene.add.text(scene.scale.width - 10, 50, '💍 魂环', {
        fontSize: '18px',
        fill: '#fff',
        backgroundColor: '#aa00ff',
        padding: { x: 10, y: 5 }
    })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setInteractive()
        .setDepth(1000);
    
    displayRingsBtn.on('pointerdown', () => {
        toggleRingsDisplay(scene);
    });
    
    // 地图按钮（魂环按钮下方）
    mapBtn = scene.add.text(scene.scale.width - 10, 90, '🗺️ 地图', {
        fontSize: '18px',
        fill: '#fff',
        backgroundColor: '#2196F3',
        padding: { x: 10, y: 5 }
    })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setInteractive()
        .setDepth(1000);
    
    mapBtn.on('pointerdown', () => {
        toggleMap(scene);
    });

    // 3. 拾取按钮（适配屏幕大小）
    // 尝试使用精灵图，如果失败则使用文本按钮
    try {
        if (scene.textures.exists('btn_pickup')) {
            pickupBtn = scene.add.sprite(scene.scale.width / 2, scene.scale.height - 280, 'btn_pickup')
                .setScrollFactor(0)
                .setInteractive()
                .setVisible(false)
                .setScale(1.0)
                .setDepth(900);
        } else {
            throw new Error('btn_pickup texture not found');
        }
    } catch (e) {
        console.warn('[UI] 拾取按钮精灵图加载失败，使用文本按钮:', e.message);
        pickupBtn = scene.add.text(scene.scale.width / 2, scene.scale.height - 220, '📦 拾取', {
            fontSize: '24px',
            fill: '#fff',
            backgroundColor: '#4CAF50',
            padding: { x: 20, y: 10 }
        })
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setInteractive()
            .setVisible(false)
            .setDepth(900);
    }

    pickupBtn.on('pointerdown', () => {
        if (nearbyItem && socket && socket.readyState === WebSocket.OPEN) {
            // 按下效果
            if (pickupBtn.setScale) {
                pickupBtn.setScale(0.9);
            } else {
                pickupBtn.setAlpha(0.8);
            }
            
            socket.send(JSON.stringify({
                type: "pickup",
                itemId: nearbyItem.id
            }));
            
            // 移除物品
            if (dropItems[nearbyItem.id]) {
                dropItems[nearbyItem.id].destroy();
                delete dropItems[nearbyItem.id];
            }
            
            nearbyItem = null;
            pickupBtn.setVisible(false);
        }
    });
    
    pickupBtn.on('pointerup', () => {
        if (pickupBtn.setScale) {
            pickupBtn.setScale(1.0);
        } else {
            pickupBtn.setAlpha(1.0);
        }
    });
    
    pickupBtn.on('pointerout', () => {
        if (pickupBtn.setScale) {
            pickupBtn.setScale(1.0);
        } else {
            pickupBtn.setAlpha(1.0);
        }
    });
    
    // 创建技能UI
    createSkillUI(scene);
    
    // 添加键盘快捷键（1-9和0释放技能）
    scene.input.keyboard.on('keydown', (event) => {
        const key = event.key;
        if (key >= '1' && key <= '9') {
            const index = parseInt(key) - 1;
            useSkill(index);
        } else if (key === '0') {
            useSkill(9); // 0键对应第10个技能
        }
    });
}

/* =========================
   技能UI系统
========================= */
function createSkillUI(scene) {
    const width = scene.scale.width;
    const height = scene.scale.height;
    
    // 技能栏配置：两排，每排5个
    const skillSize = 50; // 缩小技能图标
    const skillGap = 8;
    const skillsPerRow = 5;
    const rowGap = 8;
    
    // 计算总宽度和起始位置
    const totalWidth = skillsPerRow * skillSize + (skillsPerRow - 1) * skillGap;
    const skillBarStartX = width / 2 - totalWidth / 2;
    const skillBarBottomY = height - 60; // 底部留60像素
    
    // 清空旧的技能按钮
    skillButtons.forEach(btn => {
        if (btn.container) btn.container.destroy();
    });
    skillButtons = [];
    
    // 创建技能槽位（两排共10个）
    for (let i = 0; i < MAX_SKILL_SLOTS; i++) {
        const row = Math.floor(i / skillsPerRow); // 0或1
        const col = i % skillsPerRow; // 0-4
        
        const x = skillBarStartX + col * (skillSize + skillGap) + skillSize / 2;
        const y = skillBarBottomY - row * (skillSize + rowGap) - skillSize / 2;
        
        // 创建容器
        const container = scene.add.container(x, y).setScrollFactor(0).setDepth(1000);
        
        // 背景（空槽位）
        const bg = scene.add.rectangle(0, 0, skillSize, skillSize, 0x333333, 0.8);
        bg.setStrokeStyle(2, 0x666666);
        
        // 技能图标（占位符）- 设置为不可交互
        const icon = scene.add.text(0, 0, '?', {
            fontSize: '28px',
            fill: '#666',
            fontStyle: 'bold'
        }).setOrigin(0.5);
        icon.setInteractive(false); // 禁用交互，防止遮挡
        
        // 冷却遮罩
        const cooldownMask = scene.add.rectangle(0, 0, skillSize, skillSize, 0x000000, 0.6);
        cooldownMask.setVisible(false);
        
        // 冷却文本
        const cooldownText = scene.add.text(0, 0, '', {
            fontSize: '18px',
            fill: '#fff',
            fontStyle: 'bold'
        }).setOrigin(0.5);
        cooldownText.setVisible(false);
        
        // MP消耗文本
        const mpCostText = scene.add.text(0, skillSize / 2 - 6, '', {
            fontSize: '11px',
            fill: '#00ffff',
            backgroundColor: '#000000',
            padding: { x: 2, y: 1 }
        }).setOrigin(0.5, 1);
        mpCostText.setVisible(false);
        
        // 快捷键提示（1-9, 0）
        let keyLabel = '';
        if (i < 9) {
            keyLabel = (i + 1).toString();
        } else if (i === 9) {
            keyLabel = '0';
        }
        
        const keyText = scene.add.text(-skillSize / 2 + 4, -skillSize / 2 + 4, keyLabel, {
            fontSize: '12px',
            fill: '#ffff00',
            fontStyle: 'bold'
        }).setOrigin(0, 0);
        
        // 添加顺序：bg在最下面，其他元素在上面，但都不可交互
        container.add([bg, icon, cooldownMask, cooldownText, mpCostText, keyText]);
        
        // 禁用所有子元素的交互
        [icon, cooldownMask, cooldownText, mpCostText, keyText].forEach(el => {
            if (el.setInteractive) el.disableInteractive();
        });
        
        // 设置容器大小和交互（重要！）
        container.setSize(skillSize, skillSize);
        container.setInteractive(
            new Phaser.Geom.Rectangle(-skillSize/2, -skillSize/2, skillSize, skillSize),
            Phaser.Geom.Rectangle.Contains
        );
        
        // 保存引用
        skillButtons.push({
            container: container,
            bg: bg,
            icon: icon,
            cooldownMask: cooldownMask,
            cooldownText: cooldownText,
            mpCostText: mpCostText,
            keyText: keyText,
            skill: null,
            index: i
        });
        
        // 设置交互事件
        container.on('pointerdown', () => {
            // 点击技能槽
            const btn = skillButtons[i];
            if (btn.skill) {
                useSkill(i);
            }
        });
        
        // 添加悬停效果
        container.on('pointerover', () => {
            if (skillButtons[i].skill) {
                bg.setStrokeStyle(3, 0xffffff);
            }
        });
        
        container.on('pointerout', () => {
            if (skillButtons[i].skill && (!activeSkill || activeSkill.index !== i)) {
                bg.setStrokeStyle(2, 0x666666);
            }
        });
    }
    
    // 修炼按钮（技能栏右侧）
    const skillBarTopY = skillBarBottomY - skillSize - rowGap - skillSize; // 第二排顶部
    const trainingBtn = scene.add.text(
        skillBarStartX + totalWidth + 20,
        skillBarBottomY - skillSize,
        '🧘 修炼',
        {
            fontSize: '14px',
            fill: '#fff',
            backgroundColor: '#6B4423',
            padding: { x: 8, y: 15 }
        }
    )
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(1000)
        .setInteractive();
    
    trainingBtn.isTraining = false;
    
    trainingBtn.on('pointerdown', () => {
        toggleTraining();
        trainingBtn.isTraining = !trainingBtn.isTraining;
        if (trainingBtn.isTraining) {
            trainingBtn.setStyle({ backgroundColor: '#228B22' });
            trainingBtn.setText('🧘 修炼中');
        } else {
            trainingBtn.setStyle({ backgroundColor: '#6B4423' });
            trainingBtn.setText('🧘 修炼');
        }
    });
    
    // 保存引用
    scene.trainingBtn = trainingBtn;
    
    // 更新技能显示
    updateSkillUI();
}

// 切换修炼状态
function toggleTraining() {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'toggle_training'
        }));
    }
}

// 创建修炼特效
function createTrainingEffect() {
    if (!currentScene || !playerId || !players[playerId]) return;
    
    // 移除旧特效
    removeTrainingEffect();
    
    const player = players[playerId];
    
    // 创建修炼光环容器
    trainingEffect = currentScene.add.container(player.x, player.y);
    trainingEffect.setDepth(player.depth - 1);
    
    // 内圈光环
    const innerCircle = currentScene.add.graphics();
    innerCircle.lineStyle(2, 0x9370DB, 0.8);
    innerCircle.strokeCircle(0, 0, 40);
    trainingEffect.add(innerCircle);
    
    // 外圈光环
    const outerCircle = currentScene.add.graphics();
    outerCircle.lineStyle(2, 0x6B4423, 0.6);
    outerCircle.strokeCircle(0, 0, 55);
    trainingEffect.add(outerCircle);
    
    // 旋转的符文
    const runeText = currentScene.add.text(0, -48, '☯', {
        fontSize: '16px',
        fill: '#9370DB'
    }).setOrigin(0.5);
    trainingEffect.add(runeText);
    
    // 底部文字
    const meditateText = currentScene.add.text(0, 50, '修炼中...', {
        fontSize: '12px',
        fill: '#9370DB',
        fontStyle: 'bold'
    }).setOrigin(0.5);
    trainingEffect.add(meditateText);
    
    // 旋转动画
    currentScene.tweens.add({
        targets: trainingEffect,
        angle: 360,
        duration: 8000,
        repeat: -1,
        ease: 'Linear'
    });
    
    // 呼吸效果（缩放）
    currentScene.tweens.add({
        targets: trainingEffect,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 2000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
    });
}

// 移除修炼特效
function removeTrainingEffect() {
    if (trainingEffect) {
        trainingEffect.destroy();
        trainingEffect = null;
    }
}

// 更新修炼特效位置（跟随玩家）
function updateTrainingEffectPosition() {
    if (trainingEffect && playerId && players[playerId]) {
        trainingEffect.x = players[playerId].x;
        trainingEffect.y = players[playerId].y;
    }
}

// 更新技能UI显示
function updateSkillUI() {
    // 更新技能UI
    if (!playerStats.skills || skillButtons.length === 0) {
        return;
    }
    
    // 更新每个技能槽
    for (let i = 0; i < MAX_SKILL_SLOTS; i++) {
        const btn = skillButtons[i];
        const skill = playerStats.skills[i];
        
        if (skill) {
            // 有技能
            btn.skill = skill;
            btn.icon.setText(getSkillIcon(skill.type));
            btn.icon.setStyle({ fill: getSkillColor(skill.element) });
            
            // 显示MP消耗
            const mpCost = skill.mpCost || 20;
            btn.mpCostText.setText(`${mpCost}MP`);
            btn.mpCostText.setVisible(true);
            
            // 检查冷却
            updateSkillCooldown(i);
        } else {
            // 空槽位
            btn.skill = null;
            btn.icon.setText('?');
            btn.icon.setStyle({ fill: '#666' });
            btn.mpCostText.setVisible(false);
            btn.cooldownMask.setVisible(false);
            btn.cooldownText.setVisible(false);
        }
    }
}

// 获取技能图标
function getSkillIcon(type) {
    const icons = {
        'attack': '⚔️',
        'buff': '🛡️',
        'heal': '❤️',
        'debuff': '💀',
        'control': '❄️',
        'summon': '👥',
        'dot': '🔥',
        'hot': '💚'
    };
    return icons[type] || '✨';
}

// 获取技能颜色
function getSkillColor(element) {
    const colors = {
        'fire': '#ff4400',
        'water': '#0088ff',
        'earth': '#88ff00',
        'wind': '#00ffff',
        'light': '#ffff00',
        'dark': '#8800ff'
    };
    return colors[element] || '#ffffff';
}

// 更新技能冷却显示
function updateSkillCooldown(index) {
    const btn = skillButtons[index];
    if (!btn || !btn.skill) return;
    
    const skill = btn.skill;
    const skillId = skill.id;
    const lastUseTime = skillCooldowns[skillId] || 0;
    const now = Date.now();
    const cooldown = skill.cooldown || 3000;
    const remaining = Math.max(0, cooldown - (now - lastUseTime));
    
    if (remaining > 0) {
        // 冷却中
        btn.cooldownMask.setVisible(true);
        btn.cooldownText.setVisible(true);
        btn.cooldownText.setText(Math.ceil(remaining / 1000).toString());
    } else {
        // 冷却完成
        btn.cooldownMask.setVisible(false);
        btn.cooldownText.setVisible(false);
    }
}

// 使用技能
function useSkill(index) {
    const btn = skillButtons[index];
    if (!btn || !btn.skill) return;
    
    const skill = btn.skill;
    const skillId = skill.id;
    const mpCost = skill.mpCost || 20;
    
    // 检查MP
    if (playerStats.mp < mpCost) {
        showFloatingText(players[playerId].x, players[playerId].y - 40, 'MP不足！', 0xff0000);
        return;
    }
    
    // 检查冷却
    const lastUseTime = skillCooldowns[skillId] || 0;
    const now = Date.now();
    const cooldown = skill.cooldown || 3000;
    if (now - lastUseTime < cooldown) {
        const remaining = Math.ceil((cooldown - (now - lastUseTime)) / 1000);
        showFloatingText(players[playerId].x, players[playerId].y - 40, `冷却中 ${remaining}秒`, 0xffaa00);
        return;
    }
    
    // 判断技能类型
    const skillType = skill.type;
    
    // 增益类和治疗类技能：立即释放
    if (skillType === 'buff' || skillType === 'heal' || skillType === 'hot') {
        castSkillImmediately(skill, index);
    } else {
        // 攻击、减益、DoT、控制类：进入待释放状态
        enterSkillReadyState(skill, index);
    }
}

// 立即释放技能（增益/治疗类）
function castSkillImmediately(skill, index) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    socket.send(JSON.stringify({
        type: 'use_skill',
        skillId: skill.id,
        skillIndex: index
    }));
    
    // 记录使用时间
    skillCooldowns[skill.id] = Date.now();
    
    // 更新冷却显示
    updateSkillCooldown(index);
    
    // 显示释放特效
    if (players[playerId]) {
        showSkillCastEffect(players[playerId].x, players[playerId].y, skill);
    }
    
    // 立即释放技能
}

// 进入技能待释放状态
function enterSkillReadyState(skill, index) {
    // 如果已有激活技能，取消之前的
    if (activeSkill) {
        cancelSkillReadyState();
    }
    
    activeSkill = {
        skill: skill,
        index: index
    };
    
    // 高亮技能按钮
    const btn = skillButtons[index];
    if (btn && btn.bg) {
        btn.bg.setStrokeStyle(4, 0x00ff00);
        btn.bg.setFillStyle(0x444444, 0.9);
    }
    
    // 在玩家身上显示准备特效
    if (players[playerId] && currentScene) {
        // 创建技能准备指示器
        if (!skillReadyIndicator) {
            skillReadyIndicator = currentScene.add.container(0, 0).setDepth(600);
            
            // 外圈
            const outerCircle = currentScene.add.circle(0, 0, 40, 0x00ff00, 0);
            outerCircle.setStrokeStyle(3, 0x00ff00, 0.8);
            
            // 内圈
            const innerCircle = currentScene.add.circle(0, 0, 30, 0x00ff00, 0.2);
            
            // 技能图标文字
            const iconText = currentScene.add.text(0, 0, '', {
                fontSize: '32px',
                fontStyle: 'bold'
            }).setOrigin(0.5);
            
            skillReadyIndicator.add([outerCircle, innerCircle, iconText]);
            skillReadyIndicator.outerCircle = outerCircle;
            skillReadyIndicator.iconText = iconText;
        }
        
        // 更新指示器
        skillReadyIndicator.x = players[playerId].x;
        skillReadyIndicator.y = players[playerId].y - 60;
        skillReadyIndicator.iconText.setText(getSkillIcon(skill.type));
        skillReadyIndicator.iconText.setStyle({ fill: getSkillColor(skill.element) });
        skillReadyIndicator.setVisible(true);
        
        // 脉冲动画
        currentScene.tweens.add({
            targets: skillReadyIndicator.outerCircle,
            scaleX: 1.3,
            scaleY: 1.3,
            alpha: 0.3,
            duration: 800,
            yoyo: true,
            repeat: -1
        });
    }
    
    showFloatingText(players[playerId].x, players[playerId].y - 40, 
        `${skill.name} 准备就绪！`, 0x00ff00);
    
    // 进入待释放状态
}

// 取消技能待释放状态
function cancelSkillReadyState() {
    if (!activeSkill) return;
    
    // 恢复技能按钮样式
    const btn = skillButtons[activeSkill.index];
    if (btn && btn.bg) {
        btn.bg.setStrokeStyle(2, 0x666666);
        btn.bg.setFillStyle(0x333333, 0.8);
    }
    
    // 隐藏准备指示器
    if (skillReadyIndicator) {
        skillReadyIndicator.setVisible(false);
        // 停止所有动画
        if (currentScene) {
            currentScene.tweens.killTweensOf(skillReadyIndicator.outerCircle);
        }
    }
    
    activeSkill = null;
    // 取消待释放状态
}

// 释放待释放的技能（由攻击摇杆触发）
function castActiveSkill(targetAngle) {
    if (!activeSkill) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    const skill = activeSkill.skill;
    const index = activeSkill.index;
    
    // 发送技能使用请求
    socket.send(JSON.stringify({
        type: 'use_skill',
        skillId: skill.id,
        skillIndex: index,
        angle: targetAngle
    }));
    
    // 记录使用时间
    skillCooldowns[skill.id] = Date.now();
    
    // 更新冷却显示
    updateSkillCooldown(index);
    
    // 显示释放特效
    if (players[playerId]) {
        showSkillCastEffect(players[playerId].x, players[playerId].y, skill);
    }
    
    // 释放技能
    
    // 取消待释放状态
    cancelSkillReadyState();
}

// 显示技能释放特效
function showSkillCastEffect(x, y, skill) {
    if (!currentScene) return;
    
    const color = getSkillColor(skill.element);
    const colorHex = parseInt(color.replace('#', ''), 16);
    
    // 释放光环
    const circle = currentScene.add.circle(x, y, 20, colorHex, 0.6);
    currentScene.tweens.add({
        targets: circle,
        scaleX: 3,
        scaleY: 3,
        alpha: 0,
        duration: 500,
        onComplete: () => circle.destroy()
    });
    
    // 上升粒子
    for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 / 8) * i;
        const particle = currentScene.add.circle(x, y, 5, colorHex, 0.8);
        currentScene.tweens.add({
            targets: particle,
            x: x + Math.cos(angle) * 40,
            y: y + Math.sin(angle) * 40 - 30,
            alpha: 0,
            duration: 600,
            onComplete: () => particle.destroy()
        });
    }
}

function updateUI() {
    if (!playerId || !players[playerId]) return;
    
    const player = players[playerId];
    
    if (uiText) {
        // 更新HP条
        const hpPercent = playerStats.hp / playerStats.maxHp;
        uiText.hpBar.width = uiText.barWidth * hpPercent;
        uiText.hpText.setText(`${playerStats.hp}/${playerStats.maxHp}`);
        
        // 更新MP条
        const mpPercent = playerStats.mp / playerStats.maxMp;
        uiText.mpBar.width = uiText.barWidth * mpPercent;
        uiText.mpText.setText(`${playerStats.mp}/${playerStats.maxMp}`);
        
        // 更新坐标
        uiText.posText.setText(`Pos: (${Math.floor(player.x)}, ${Math.floor(player.y)})`);
    }

    // 检查附近是否有掉落物
    checkNearbyItems(player);
}

/* =========================
   武器挥动动画
========================= */
function playWeaponSwingAnimation(player, targetX, targetY) {
    if (!player.weaponSprite) return;
    
    const weapon = player.weaponSprite;
    const startX = weapon.x;
    const startY = weapon.y;
    
    // 计算攻击方向
    const angle = Phaser.Math.Angle.Between(player.x, player.y, targetX, targetY);
    
    // 武器挥动动画
    currentScene.tweens.add({
        targets: weapon,
        x: startX + Math.cos(angle) * 30,
        y: startY + Math.sin(angle) * 30,
        angle: angle * (180 / Math.PI) + 45, // 旋转武器
        duration: 150,
        yoyo: true,
        onComplete: () => {
            weapon.angle = 0; // 恢复角度
        }
    });
}

/* =========================
   攻击最近的敌人
========================= */
function performAttackNearest() {
    const now = Date.now();
    if (now - lastAttackTime < ATTACK_COOLDOWN) return;
    if (!playerId || !players[playerId]) return;

    lastAttackTime = now;
    const player = players[playerId];

    // 查找范围内的怪物
    let targetMonster = null;
    const attackRange = getAttackRange();
    let minDist = attackRange;

    for (let mid in monsters) {
        const m = monsters[mid];
        const dist = Phaser.Math.Distance.Between(player.x, player.y, m.x, m.y);
        if (dist < minDist) {
            minDist = dist;
            targetMonster = mid;
        }
    }

    if (targetMonster && socket && socket.readyState === WebSocket.OPEN) {
        const targetX = monsters[targetMonster].x;
        const targetY = monsters[targetMonster].y;
        
        // 播放武器挥动动画
        playWeaponSwingAnimation(player, targetX, targetY);
        
        // 检查是否是弓箭攻击
        const isBowAttack = playerStats.soulSpirit && playerStats.soulSpirit.id === 'bow';
        
        if (isBowAttack) {
            // 弓箭攻击：先显示特效，延迟发送伤害请求
            showAttackEffect(player.x, player.y, targetX, targetY, targetMonster);
        } else {
            // 近战攻击：立即发送伤害请求
            socket.send(JSON.stringify({
                type: "attack",
                targetId: targetMonster
            }));
            
            // 显示攻击特效
            showAttackEffect(player.x, player.y, targetX, targetY);
        }
    }
}

/* =========================
   指向性攻击（朝指定方向攻击）
========================= */
function performAttackDirection(angle) {
    const now = Date.now();
    if (now - lastAttackTime < ATTACK_COOLDOWN) return;
    if (!playerId || !players[playerId]) return;

    lastAttackTime = now;
    const player = players[playerId];

    // 在指定方向上查找怪物
    let targetMonster = null;
    const attackRange = getAttackRange();
    let minDist = attackRange;
    const angleThreshold = Math.PI / 6; // 30度容差

    for (let mid in monsters) {
        const m = monsters[mid];
        const dist = Phaser.Math.Distance.Between(player.x, player.y, m.x, m.y);
        
        if (dist < attackRange) {
            // 计算怪物相对于玩家的角度
            const monsterAngle = Math.atan2(m.y - player.y, m.x - player.x);
            
            // 计算角度差（考虑角度环绕）
            let angleDiff = Math.abs(angle - monsterAngle);
            if (angleDiff > Math.PI) {
                angleDiff = 2 * Math.PI - angleDiff;
            }
            
            // 如果在攻击方向的扇形范围内，且距离最近
            if (angleDiff < angleThreshold && dist < minDist) {
                minDist = dist;
                targetMonster = mid;
            }
        }
    }

    if (targetMonster && socket && socket.readyState === WebSocket.OPEN) {
        const targetX = monsters[targetMonster].x;
        const targetY = monsters[targetMonster].y;
        
        // 播放武器挥动动画
        playWeaponSwingAnimation(player, targetX, targetY);
        
        // 检查是否是弓箭攻击
        const isBowAttack = playerStats.soulSpirit && playerStats.soulSpirit.id === 'bow';
        
        if (isBowAttack) {
            // 弓箭攻击：先显示特效，延迟发送伤害请求
            showAttackEffect(player.x, player.y, targetX, targetY, targetMonster);
        } else {
            // 近战攻击：立即发送伤害请求
            socket.send(JSON.stringify({
                type: "attack",
                targetId: targetMonster
            }));
            
            // 显示攻击特效
            showAttackEffect(player.x, player.y, targetX, targetY);
        }
    } else {
        // 没有目标，显示空挥特效
        const attackDist = 60;
        const targetX = player.x + Math.cos(angle) * attackDist;
        const targetY = player.y + Math.sin(angle) * attackDist;
        showAttackEffect(player.x, player.y, targetX, targetY);
    }
}

/* =========================
   魂环吸收按钮
========================= */
// absorbBtn 和 nearbyRing 已在文件开头声明

function createAbsorbButton(scene) {
    // 3. 吸收按钮（适配屏幕大小）
    absorbBtn = scene.add.text(scene.scale.width / 2, scene.scale.height - 200, '吸收魂环', {
        fontSize: '18px',
        fill: '#fff',
        backgroundColor: '#aa00ff',
        padding: { x: 15, y: 10 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setInteractive()
        .setVisible(false)
        .setDepth(900); // 深度低于摇杆

    absorbBtn.on('pointerdown', () => {
        if (nearbyRing && socket && socket.readyState === WebSocket.OPEN) {
            // 检查是否在瓶颈期
            if (playerStats.level % 10 !== 0 || playerStats.level === 0) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    '未到瓶颈期！', 0xff0000);
                return;
            }
            
            absorbBtn.setScale(0.9);
            
            socket.send(JSON.stringify({
                type: "absorb_ring",
                ringId: nearbyRing.id
            }));
            
            // 移除魂环
            if (dropItems[nearbyRing.id]) {
                dropItems[nearbyRing.id].destroy();
                delete dropItems[nearbyRing.id];
            }
            
            nearbyRing = null;
            absorbBtn.setVisible(false);
        }
    });
    
    absorbBtn.on('pointerup', () => {
        absorbBtn.setScale(1.0);
    });
}

/* =========================
   掉落物品
========================= */
// dropItems 已在文件开头声明
const PICKUP_RANGE = 60; // 拾取范围

function createDropItem(item) {
    // 5. 修复：防止重复创建
    if (dropItems[item.id]) {
        return;
    }
    
    // 根据物品类型选择精灵
    let drop;
    
    if (item.type === 'soulRing') {
        // 魂环使用新的精灵图（192x192）
        const { spriteKey, animKey } = getRingColorAndKey(item.level || 10);
        drop = currentScene.add.sprite(item.x, item.y, spriteKey);
        drop.setScale(0.18);  // 掉落的魂环是迷你版（192px需要更小的缩放）
        
        // 播放动画
        drop.play(animKey);
    } else if (item.type === 'soulBone') {
        drop = currentScene.add.sprite(item.x, item.y, 'soul_bone');
        drop.setScale(1.0);
    } else if (item.type === 'meat') {
        drop = currentScene.add.sprite(item.x, item.y, 'meat');
        drop.setScale(1.0);
    } else {
        drop = currentScene.add.sprite(item.x, item.y, 'meat');
        drop.setScale(1.0);
    }
    
    drop.id = item.id;
    drop.itemData = item;
    
    // 添加闪烁动画
    currentScene.tweens.add({
        targets: drop,
        alpha: 0.5,
        duration: 500,
        yoyo: true,
        repeat: -1
    });
    
    dropItems[item.id] = drop;
}

// 检查附近的掉落物
function checkNearbyItems(player) {
    let closestItem = null;
    let closestRing = null;
    let minItemDist = PICKUP_RANGE;
    let minRingDist = PICKUP_RANGE;

    for (let itemId in dropItems) {
        const item = dropItems[itemId];
        const dist = Phaser.Math.Distance.Between(player.x, player.y, item.x, item.y);
        
        if (item.itemData.type === 'soulRing') {
            if (dist < minRingDist) {
                minRingDist = dist;
                closestRing = item;
            }
        } else {
            if (dist < minItemDist) {
                minItemDist = dist;
                closestItem = item;
            }
        }
    }

    // 普通物品拾取
    if (closestItem) {
        nearbyItem = closestItem.itemData;
        pickupBtn.setVisible(true);
    } else {
        nearbyItem = null;
        pickupBtn.setVisible(false);
    }
    
    // 魂环吸收
    if (closestRing) {
        nearbyRing = closestRing.itemData;
        absorbBtn.setVisible(true);
    } else {
        nearbyRing = null;
        absorbBtn.setVisible(false);
    }
}

/* =========================
   浮动文字
========================= */
function showFloatingText(x, y, text, color) {
    const txt = currentScene.add.text(x, y - 60, text, {
        fontSize: '28px',
        fill: `#${color.toString(16).padStart(6, '0')}`,
        stroke: '#000',
        strokeThickness: 4,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        padding: { x: 8, y: 4 }
    }).setOrigin(0.5).setDepth(9999); // 最上层

    currentScene.tweens.add({
        targets: txt,
        y: y - 120,
        alpha: 0,
        duration: 1500,
        onComplete: () => txt.destroy()
    });
}

/* =========================
   魂兽动画效果
========================= */

// 魂兽呼吸动画（创建时调用）
function addMonsterBreathingAnimation(monster) {
    if (!monster || !currentScene) return;
    
    const baseScale = monster.scaleX;
    currentScene.tweens.add({
        targets: monster,
        scaleX: baseScale * 1.05,
        scaleY: baseScale * 0.95,
        duration: 1000 + Math.random() * 500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
    });
}

// 魂兽攻击动画（向目标冲刺再返回）
function playMonsterAttackAnimation(monster, targetX, targetY, onComplete) {
    if (!monster || !currentScene) {
        if (onComplete) onComplete();
        return;
    }
    
    const originalX = monster.x;
    const originalY = monster.y;
    const dx = targetX - originalX;
    const dy = targetY - originalY;
    const dist = Math.hypot(dx, dy);
    
    // 向目标方向冲刺30像素
    const rushDist = Math.min(30, dist * 0.5);
    const rushX = originalX + (dx / dist) * rushDist;
    const rushY = originalY + (dy / dist) * rushDist;
    
    // 前摇：蓄力（缩小）
    currentScene.tweens.add({
        targets: monster,
        scaleX: monster.scaleX * 0.85,
        scaleY: monster.scaleY * 1.15,
        duration: 150,
        ease: 'Back.easeIn',
        onComplete: () => {
            // 冲刺
            currentScene.tweens.add({
                targets: monster,
                x: rushX,
                y: rushY,
                scaleX: monster.scaleX * 1.3,
                scaleY: monster.scaleY * 0.85,
                duration: 100,
                ease: 'Power2',
                onComplete: () => {
                    // 后摇：返回原位
                    currentScene.tweens.add({
                        targets: monster,
                        x: originalX,
                        y: originalY,
                        scaleX: monster.scaleX / 1.3 / 0.85,
                        scaleY: monster.scaleY / 0.85 / 1.15,
                        duration: 300,
                        ease: 'Back.easeOut',
                        onComplete: onComplete
                    });
                }
            });
        }
    });
}

// 魂兽受击动画（闪烁+击退）
function playMonsterHitAnimation(monster, fromX, fromY) {
    if (!monster || !currentScene) return;
    
    // 计算击退方向
    const dx = monster.x - fromX;
    const dy = monster.y - fromY;
    const dist = Math.hypot(dx, dy) || 1;
    const knockbackDist = 15;
    
    // 闪白
    monster.setTint(0xffffff);
    
    // 击退
    currentScene.tweens.add({
        targets: monster,
        x: monster.x + (dx / dist) * knockbackDist,
        y: monster.y + (dy / dist) * knockbackDist,
        duration: 100,
        yoyo: true,
        ease: 'Power2',
        onComplete: () => {
            // 恢复颜色
            monster.clearTint();
        }
    });
}

// 玩家受击动画（屏幕震动+角色闪红）
function playPlayerHitAnimation(damage) {
    if (!currentScene) return;
    
    // 屏幕震动（伤害越高震动越强）
    const intensity = Math.min(10, 3 + damage / 20);
    currentScene.cameras.main.shake(200, intensity / 1000);
    
    // 玩家角色闪红
    if (players[playerId]) {
        players[playerId].setTint(0xff6666);
        currentScene.time.delayedCall(150, () => {
            if (players[playerId]) {
                players[playerId].clearTint();
            }
        });
    }
    
    // 屏幕边缘红色闪烁（低血量警告）
    if (playerStats.hp < playerStats.maxHp * 0.3) {
        const redOverlay = currentScene.add.rectangle(
            currentScene.scale.width / 2,
            currentScene.scale.height / 2,
            currentScene.scale.width,
            currentScene.scale.height,
            0xff0000, 0.3
        ).setScrollFactor(0).setDepth(4000);
        
        currentScene.tweens.add({
            targets: redOverlay,
            alpha: 0,
            duration: 500,
            onComplete: () => redOverlay.destroy()
        });
    }
}

// 魂兽死亡动画
function playMonsterDeathAnimation(monster, onComplete) {
    if (!monster || !currentScene) {
        if (onComplete) onComplete();
        return;
    }
    
    // 停止呼吸动画
    currentScene.tweens.killTweensOf(monster);
    
    // 死亡动画：旋转+缩小+淡出
    currentScene.tweens.add({
        targets: monster,
        angle: 360,
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
        duration: 500,
        ease: 'Power2',
        onComplete: onComplete
    });
}

// 控制效果特效（禁锢/眩晕/冰冻）
function playControlEffect(target, controlType, duration) {
    if (!target || !currentScene) return;
    
    const colors = {
        stun: 0xffff00,   // 眩晕 - 黄色
        root: 0x8b4513,   // 禁锢 - 棕色
        freeze: 0x00ffff  // 冰冻 - 青色
    };
    
    const color = colors[controlType] || 0xffffff;
    
    // 角色变色
    target.setTint(color);
    
    // 使用 Graphics 绘制控制圈脉冲
    const graphics = currentScene.add.graphics();
    graphics.setDepth(500);
    
    let pulseRadius = 30;
    let pulseAlpha = 0.3;
    let pulseCount = 0;
    const maxPulses = Math.floor(duration / 500);
    
    const pulseTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            pulseRadius += 2;
            pulseAlpha -= 0.03;
            
            graphics.clear();
            if (pulseAlpha > 0) {
                graphics.fillStyle(color, pulseAlpha);
                graphics.fillCircle(target.x, target.y, pulseRadius);
            } else {
                // 重置脉冲
                pulseRadius = 30;
                pulseAlpha = 0.3;
                pulseCount++;
            }
        },
        repeat: maxPulses * 10
    });
    
    // 显示控制图标（眩晕星星/禁锢锁链）
    const icons = {
        stun: '💫',
        root: '⛓️',
        freeze: '❄️'
    };
    const icon = currentScene.add.text(target.x, target.y - 50, icons[controlType] || '🔒', {
        fontSize: '24px'
    }).setOrigin(0.5).setDepth(1000);
    
    // 图标上下浮动
    currentScene.tweens.add({
        targets: icon,
        y: target.y - 60,
        duration: 300,
        yoyo: true,
        repeat: Math.floor(duration / 600) - 1,
        onComplete: () => { if (icon && icon.active) icon.destroy(); }
    });
    
    // 控制结束后恢复颜色和清理
    currentScene.time.delayedCall(duration, () => {
        pulseTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
        if (target && target.active) {
            target.clearTint();
        }
    });
}

// AOE范围预警特效
function showAoeWarning(x, y, radius, duration, color) {
    if (!currentScene) return;
    
    color = color || 0xff0000;
    
    // 使用 Graphics 绘制预警圈
    const graphics = currentScene.add.graphics();
    graphics.setDepth(400);
    
    let currentAlpha = 0.2;
    let currentScale = 1;
    let blinkDir = 1;
    const targetScale = 0.3;
    const scaleStep = (1 - targetScale) / (duration / 50);
    
    const warningTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            // 闪烁效果
            currentAlpha += blinkDir * 0.03;
            if (currentAlpha >= 0.5) blinkDir = -1;
            if (currentAlpha <= 0.2) blinkDir = 1;
            
            // 收缩效果
            currentScale = Math.max(currentScale - scaleStep, targetScale);
            
            graphics.clear();
            graphics.fillStyle(color, currentAlpha);
            graphics.lineStyle(3, color, 0.8);
            graphics.fillCircle(x, y, radius * currentScale);
            graphics.strokeCircle(x, y, radius * currentScale);
        },
        repeat: Math.floor(duration / 50)
    });
    
    // 预警结束后爆发
    currentScene.time.delayedCall(duration, () => {
        warningTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
        
        // 爆发特效
        const explosionGraphics = currentScene.add.graphics();
        explosionGraphics.setDepth(450);
        let expAlpha = 0.8;
        let expRadius = 10;
        const targetRadius = radius * 1.2;
        
        const expTimer = currentScene.time.addEvent({
            delay: 30,
            callback: () => {
                expAlpha -= 0.08;
                expRadius += (targetRadius - 10) / 10;
                explosionGraphics.clear();
                if (expAlpha > 0) {
                    explosionGraphics.fillStyle(color, expAlpha);
                    explosionGraphics.fillCircle(x, y, expRadius);
                }
            },
            repeat: 10
        });
        
        currentScene.time.delayedCall(350, () => {
            expTimer.destroy();
            if (explosionGraphics && explosionGraphics.active) explosionGraphics.destroy();
        });
    });
}

/* =========================
   近战攻击前摇（扇形预警）
========================= */
function showMeleeWindup(x, y, direction, angle, range, windupTime) {
    if (!currentScene) return;
    
    const startAngle = direction - (angle * Math.PI / 180) / 2;
    const endAngle = direction + (angle * Math.PI / 180) / 2;
    
    // 使用 Graphics 绘制扇形预警区域
    const graphics = currentScene.add.graphics();
    graphics.setDepth(400);
    
    let currentAlpha = 0;
    const targetAlpha = 0.4;
    const alphaStep = targetAlpha / (windupTime / 50);
    
    // 逐渐填充扇形
    const fillTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            currentAlpha = Math.min(currentAlpha + alphaStep, targetAlpha);
            graphics.clear();
            graphics.fillStyle(0xff0000, currentAlpha);
            graphics.lineStyle(3, 0xff0000, 0.8);
            graphics.beginPath();
            graphics.moveTo(x, y);
            graphics.arc(x, y, range, startAngle, endAngle, false);
            graphics.closePath();
            graphics.fillPath();
            graphics.strokePath();
        },
        repeat: Math.floor(windupTime / 50)
    });
    
    // 前摇结束后销毁预警
    currentScene.time.delayedCall(windupTime, () => {
        fillTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
    });
}

/* =========================
   近战攻击执行（扇形斩击）
========================= */
function showMeleeAttack(x, y, direction, angle, range) {
    if (!currentScene) return;
    
    const startAngle = direction - (angle * Math.PI / 180) / 2;
    const endAngle = direction + (angle * Math.PI / 180) / 2;
    
    // 使用 Graphics 绘制攻击扇形
    const graphics = currentScene.add.graphics();
    graphics.setDepth(500);
    
    let currentAlpha = 0.7;
    let currentRange = range;
    
    // 快速扩散并消失
    const attackTimer = currentScene.time.addEvent({
        delay: 20,
        callback: () => {
            currentAlpha -= 0.07;
            currentRange += 2;
            graphics.clear();
            if (currentAlpha > 0) {
                graphics.fillStyle(0xffffff, currentAlpha);
                graphics.beginPath();
                graphics.moveTo(x, y);
                graphics.arc(x, y, currentRange, startAngle, endAngle, false);
                graphics.closePath();
                graphics.fillPath();
            }
        },
        repeat: 10
    });
    
    // 销毁
    currentScene.time.delayedCall(250, () => {
        attackTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
    });
    
    // 添加斩击线条效果
    for (let i = 0; i < 3; i++) {
        const lineAngle = direction + (Math.random() - 0.5) * (angle * Math.PI / 180);
        const line = currentScene.add.line(
            x, y,
            0, 0,
            Math.cos(lineAngle) * range,
            Math.sin(lineAngle) * range,
            0xffffff, 0.8
        );
        line.setLineWidth(3);
        line.setDepth(501);
        
        currentScene.tweens.add({
            targets: line,
            alpha: 0,
            duration: 300,
            onComplete: () => { if (line && line.active) line.destroy(); }
        });
    }
}

/* =========================
   创建弹丸
========================= */
function createProjectile(projectileId, skill, startX, startY, targetX, targetY, speed) {
    if (!currentScene) return;
    
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[skill.element] || 0xffaa00;
    
    // 创建弹丸精灵
    const projectile = currentScene.add.circle(startX, startY, 12, color, 1);
    projectile.setDepth(1000);
    projectile.setStrokeStyle(2, 0xffffff, 0.8);
    
    // 计算飞行时间
    const dist = Math.hypot(targetX - startX, targetY - startY);
    const duration = (dist / speed) * 1000;
    
    // 添加拖尾效果
    const trailTimer = currentScene.time.addEvent({
        delay: 40,
        callback: () => {
            if (!activeProjectiles[projectileId]) return;
            if (!projectile || !projectile.active) return;
            const trail = currentScene.add.circle(projectile.x, projectile.y, 8, color, 0.5);
            trail.setDepth(999);
            activeProjectiles[projectileId].trail.push(trail);
            
            currentScene.tweens.add({
                targets: trail,
                alpha: 0,
                scaleX: 0.3,
                scaleY: 0.3,
                duration: 200,
                onComplete: () => {
                    if (trail && trail.active) trail.destroy();
                    if (activeProjectiles[projectileId]) {
                        const idx = activeProjectiles[projectileId].trail.indexOf(trail);
                        if (idx > -1) activeProjectiles[projectileId].trail.splice(idx, 1);
                    }
                }
            });
        },
        repeat: Math.floor(duration / 40)
    });
    
    // 存储弹丸信息（包括 trailTimer）
    activeProjectiles[projectileId] = {
        sprite: projectile,
        skill: skill,
        trail: [],
        trailTimer: trailTimer
    };
    
    // 弹丸飞行动画
    currentScene.tweens.add({
        targets: projectile,
        x: targetX,
        y: targetY,
        duration: duration,
        ease: 'Linear',
        onComplete: () => {
            if (activeProjectiles[projectileId] && activeProjectiles[projectileId].trailTimer) {
                activeProjectiles[projectileId].trailTimer.destroy();
            }
            // 服务器会发送命中或未命中消息，这里不处理
        }
    });
}

/* =========================
   弹丸命中特效
========================= */
function showProjectileHitEffect(x, y, skill) {
    if (!currentScene) return;
    
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[skill?.element] || 0xffaa00;
    
    // 爆炸效果（使用scale代替radius）
    const explosion = currentScene.add.circle(x, y, 15, color, 0.9);
    explosion.setDepth(1000);
    
    currentScene.tweens.add({
        targets: explosion,
        scaleX: 3.5,
        scaleY: 3.5,
        alpha: 0,
        duration: 300,
        onComplete: () => { if (explosion && explosion.active) explosion.destroy(); }
    });
    
    // 碎片效果
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const fragment = currentScene.add.circle(x, y, 5, color, 0.8);
        fragment.setDepth(1000);
        
        currentScene.tweens.add({
            targets: fragment,
            x: x + Math.cos(angle) * 40,
            y: y + Math.sin(angle) * 40,
            alpha: 0,
            duration: 400,
            onComplete: () => { if (fragment && fragment.active) fragment.destroy(); }
        });
    }
}

/* =========================
   AOE技能预警
========================= */
function showAoeWindup(x, y, radius, windupTime, skill) {
    if (!currentScene) return;
    
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[skill?.element] || 0xff0000;
    
    // 使用 Graphics 绘制预警圈
    const graphics = currentScene.add.graphics();
    graphics.setDepth(400);
    
    // 显示技能名称
    const skillName = currentScene.add.text(x, y - radius - 20, skill?.name || '危险', {
        fontSize: '16px',
        fill: '#ff0000',
        stroke: '#000',
        strokeThickness: 3
    }).setOrigin(0.5).setDepth(401);
    
    let fillAlpha = 0.15;
    let blinkDir = 1;
    let innerScale = 1;
    const innerScaleStep = 0.9 / (windupTime / 50);
    
    const windupTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            // 闪烁效果
            fillAlpha += blinkDir * 0.025;
            if (fillAlpha >= 0.4) blinkDir = -1;
            if (fillAlpha <= 0.15) blinkDir = 1;
            
            // 内圈收缩
            innerScale = Math.max(innerScale - innerScaleStep, 0.1);
            
            graphics.clear();
            // 外圈
            graphics.fillStyle(color, fillAlpha);
            graphics.lineStyle(4, color, 0.9);
            graphics.fillCircle(x, y, radius);
            graphics.strokeCircle(x, y, radius);
            // 内圈
            graphics.lineStyle(2, 0xffffff, 0.6);
            graphics.strokeCircle(x, y, radius * innerScale);
        },
        repeat: Math.floor(windupTime / 50)
    });
    
    // 预警结束后销毁
    currentScene.time.delayedCall(windupTime, () => {
        windupTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
        if (skillName && skillName.active) skillName.destroy();
    });
}

/* =========================
   AOE爆发特效
========================= */
function showAoeExplode(x, y, radius, element, isControl) {
    if (!currentScene) return;
    
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[element] || 0xff0000;
    
    // 使用 Graphics 绘制爆发效果
    const graphics = currentScene.add.graphics();
    graphics.setDepth(500);
    
    let centerRadius = 20;
    let centerAlpha = 1;
    let shockRadius = radius * 0.5;
    let shockAlpha = 0.9;
    const targetRadius = radius;
    
    const explodeTimer = currentScene.time.addEvent({
        delay: 40,
        callback: () => {
            centerRadius += (targetRadius - 20) / 10;
            centerAlpha -= 0.1;
            shockRadius += radius * 0.2;
            shockAlpha -= 0.09;
            
            graphics.clear();
            if (centerAlpha > 0) {
                graphics.fillStyle(color, centerAlpha);
                graphics.fillCircle(x, y, centerRadius);
            }
            if (shockAlpha > 0) {
                graphics.lineStyle(5, color, shockAlpha);
                graphics.strokeCircle(x, y, shockRadius);
            }
        },
        repeat: 10
    });
    
    currentScene.time.delayedCall(450, () => {
        explodeTimer.destroy();
        if (graphics && graphics.active) graphics.destroy();
    });
    
    // 如果是控制技能，添加特殊效果
    if (isControl) {
        const controlGraphics = currentScene.add.graphics();
        controlGraphics.setDepth(499);
        let ctrlAlpha = 0.3;
        
        const ctrlTimer = currentScene.time.addEvent({
            delay: 100,
            callback: () => {
                ctrlAlpha -= 0.03;
                controlGraphics.clear();
                if (ctrlAlpha > 0) {
                    controlGraphics.fillStyle(0x8888ff, ctrlAlpha);
                    controlGraphics.fillCircle(x, y, radius);
                }
            },
            repeat: 10
        });
        
        currentScene.time.delayedCall(1100, () => {
            ctrlTimer.destroy();
            if (controlGraphics && controlGraphics.active) controlGraphics.destroy();
        });
    }
    
    // 屏幕震动（如果玩家在范围内）
    if (playerId && players[playerId]) {
        const playerDist = Math.hypot(players[playerId].x - x, players[playerId].y - y);
        if (playerDist < radius * 1.5) {
            currentScene.cameras.main.shake(200, 0.01);
        }
    }
}

/* =========================
   技能特效
========================= */
function createSkillEffect(scene, skill, startX, startY, targetX, targetY) {
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[skill.element] || 0xffaa00;
    const aoeRadius = skill.aoeRadius || 80;
    const visual = skill.visual || skill.type;
    
    // 如果是AOE技能，先显示预警区域
    if (skill.aoe && skill.aoeRadius) {
        showAoeWarning(targetX, targetY, skill.aoeRadius, 500, color);
    }
    
    // 根据visual类型创建不同特效
    switch (visual) {
        case 'projectile':
            // 发射类特效：弹道飞行
            const projectile = scene.add.circle(startX, startY, 10, color, 1);
            projectile.setDepth(1000);
            
            // 添加拖尾效果
            const trail = [];
            const trailTimer = scene.time.addEvent({
                delay: 30,
                callback: () => {
                    if (!projectile || !projectile.active) return;
                    const t = scene.add.circle(projectile.x, projectile.y, 6, color, 0.5);
                    t.setDepth(999);
                    trail.push(t);
                    scene.tweens.add({
                        targets: t,
                        alpha: 0,
                        scaleX: 0.3,
                        scaleY: 0.3,
                        duration: 200,
                        onComplete: () => { if (t && t.active) t.destroy(); }
                    });
                },
                repeat: 15
            });
            
            scene.tweens.add({
                targets: projectile,
                x: targetX,
                y: targetY,
                duration: 400,
                onComplete: () => {
                    trailTimer.destroy();
                    // 爆炸特效
                    const explosion = scene.add.circle(targetX, targetY, 15, color, 0.8);
                    explosion.setDepth(1000);
                    const expScale = (skill.aoe ? aoeRadius : 40) / 15;
                    scene.tweens.add({
                        targets: explosion,
                        scaleX: expScale,
                        scaleY: expScale,
                        alpha: 0,
                        duration: 400,
                        onComplete: () => { if (explosion && explosion.active) explosion.destroy(); }
                    });
                    if (projectile && projectile.active) projectile.destroy();
                }
            });
            break;
            
        case 'melee':
            // 近战攻击特效：弧形斩击（使用 Graphics）
            const meleeGraphics = scene.add.graphics();
            meleeGraphics.setDepth(1000);
            const meleeAngle = Math.atan2(targetY - startY, targetX - startX);
            const meleeStartAngle = meleeAngle - Math.PI / 4;
            const meleeEndAngle = meleeAngle + Math.PI / 4;
            
            let meleeAlpha = 0.7;
            let meleeRadius = 40;
            
            const meleeTimer = scene.time.addEvent({
                delay: 30,
                callback: () => {
                    meleeAlpha -= 0.07;
                    meleeRadius += 4;
                    meleeGraphics.clear();
                    if (meleeAlpha > 0) {
                        meleeGraphics.fillStyle(color, meleeAlpha);
                        meleeGraphics.beginPath();
                        meleeGraphics.moveTo(startX, startY);
                        meleeGraphics.arc(startX, startY, meleeRadius, meleeStartAngle, meleeEndAngle, false);
                        meleeGraphics.closePath();
                        meleeGraphics.fillPath();
                    }
                },
                repeat: 10
            });
            
            scene.time.delayedCall(350, () => {
                meleeTimer.destroy();
                if (meleeGraphics && meleeGraphics.active) meleeGraphics.destroy();
            });
            break;
            
        case 'explosion':
            // 爆炸特效：中心扩散
            const explosionCenter = scene.add.circle(targetX, targetY, 10, color, 1);
            explosionCenter.setDepth(1000);
            const centerScale = aoeRadius / 10;
            
            scene.tweens.add({
                targets: explosionCenter,
                scaleX: centerScale,
                scaleY: centerScale,
                alpha: 0,
                duration: 600,
                ease: 'Power2',
                onComplete: () => { if (explosionCenter && explosionCenter.active) explosionCenter.destroy(); }
            });
            
            // 添加碎片效果
            for (let i = 0; i < 8; i++) {
                const angle = (i / 8) * Math.PI * 2;
                const fragment = scene.add.circle(targetX, targetY, 5, color, 0.8);
                fragment.setDepth(1000);
                scene.tweens.add({
                    targets: fragment,
                    x: targetX + Math.cos(angle) * aoeRadius,
                    y: targetY + Math.sin(angle) * aoeRadius,
                    alpha: 0,
                    duration: 500,
                    onComplete: () => fragment.destroy()
                });
            }
            break;
            
        case 'ground_fire':
        case 'ground_shake':
            // 地面特效：持续区域伤害
            const groundEffect = scene.add.circle(targetX, targetY, aoeRadius, color, 0.3);
            groundEffect.setStrokeStyle(3, color, 0.8);
            groundEffect.setDepth(400);
            
            // 闪烁效果
            scene.tweens.add({
                targets: groundEffect,
                alpha: 0.6,
                duration: 200,
                yoyo: true,
                repeat: 5,
                onComplete: () => groundEffect.destroy()
            });
            
            // 地面裂纹效果（震地）
            if (visual === 'ground_shake') {
                for (let i = 0; i < 6; i++) {
                    const angle = (i / 6) * Math.PI * 2;
                    const crack = scene.add.line(
                        targetX, targetY,
                        0, 0,
                        Math.cos(angle) * aoeRadius * 0.8,
                        Math.sin(angle) * aoeRadius * 0.8,
                        color, 0.8
                    );
                    crack.setDepth(401);
                    scene.tweens.add({
                        targets: crack,
                        alpha: 0,
                        duration: 1000,
                        onComplete: () => crack.destroy()
                    });
                }
            }
            break;
            
        case 'wave':
            // 波浪特效：扩散波纹
            for (let i = 0; i < 3; i++) {
                scene.time.delayedCall(i * 150, () => {
                    const waveRadius = 20;
                    const wave = scene.add.circle(startX, startY, waveRadius, color, 0);
                    wave.setStrokeStyle(4, color, 0.8);
                    wave.setDepth(1000);
                    const targetScale = (aoeRadius + i * 30) / waveRadius;
                    scene.tweens.add({
                        targets: wave,
                        scaleX: targetScale,
                        scaleY: targetScale,
                        alpha: 0,
                        duration: 800,
                        onComplete: () => wave.destroy()
                    });
                });
            }
            break;
            
        case 'storm':
            // 风暴特效：旋转粒子
            const stormParticles = [];
            for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2;
                const particle = scene.add.circle(
                    targetX + Math.cos(angle) * 30,
                    targetY + Math.sin(angle) * 30,
                    6, color, 0.8
                );
                particle.setDepth(1000);
                stormParticles.push(particle);
            }
            
            let stormAngle = 0;
            const stormTimer = scene.time.addEvent({
                delay: 50,
                callback: () => {
                    stormAngle += 0.3;
                    stormParticles.forEach((p, i) => {
                        const a = stormAngle + (i / 12) * Math.PI * 2;
                        const r = 30 + Math.sin(stormAngle * 2) * 20;
                        p.x = targetX + Math.cos(a) * r;
                        p.y = targetY + Math.sin(a) * r;
                    });
                },
                repeat: 40
            });
            
            scene.time.delayedCall(2000, () => {
                stormTimer.destroy();
                stormParticles.forEach(p => {
                    scene.tweens.add({
                        targets: p,
                        alpha: 0,
                        duration: 300,
                        onComplete: () => p.destroy()
                    });
                });
            });
            break;
            
        case 'vortex':
            // 漩涡特效：螺旋收缩
            const vortex = scene.add.circle(targetX, targetY, aoeRadius, color, 0.2);
            vortex.setStrokeStyle(3, color, 0.8);
            vortex.setDepth(400);
            
            scene.tweens.add({
                targets: vortex,
                angle: 720,
                scaleX: 20 / aoeRadius,
                scaleY: 20 / aoeRadius,
                duration: skill.duration || 2000,
                onComplete: () => vortex.destroy()
            });
            break;
            
        case 'control':
            // 控制特效：锁链/冰冻
            const controlType = skill.controlType || 'freeze';
            const controlColors = {
                stun: 0xffff00,
                root: 0x8b4513,
                freeze: 0x00ffff,
                pull: 0xaa00ff
            };
            const ctrlColor = controlColors[controlType] || 0x8888ff;
            
            const controlCircle = scene.add.circle(targetX, targetY, 35, ctrlColor, 0.4);
            controlCircle.setStrokeStyle(3, ctrlColor, 0.9);
            controlCircle.setDepth(1000);
            
            // 脉冲效果
            scene.tweens.add({
                targets: controlCircle,
                scaleX: 50 / 35,
                scaleY: 50 / 35,
                alpha: 0,
                duration: skill.duration || 2000,
                onComplete: () => controlCircle.destroy()
            });
            
            // 控制图标
            const ctrlIcons = { stun: '💫', root: '⛓️', freeze: '❄️', pull: '🧲' };
            const ctrlIcon = scene.add.text(targetX, targetY - 40, ctrlIcons[controlType] || '🔒', {
                fontSize: '28px'
            }).setOrigin(0.5).setDepth(1001);
            
            scene.tweens.add({
                targets: ctrlIcon,
                y: targetY - 55,
                duration: 400,
                yoyo: true,
                repeat: Math.floor((skill.duration || 2000) / 800),
                onComplete: () => ctrlIcon.destroy()
            });
            break;
            
        case 'aura':
            // 光环特效：自身增益
            const aura = scene.add.circle(startX, startY, 25, color, 0.3);
            aura.setDepth(999);
            
            scene.tweens.add({
                targets: aura,
                scaleX: 60 / 25,
                scaleY: 60 / 25,
                alpha: 0,
                duration: 1000,
                onComplete: () => aura.destroy()
            });
            
            // 上升光点
            for (let i = 0; i < 6; i++) {
                const sparkle = scene.add.circle(
                    startX + (Math.random() - 0.5) * 40,
                    startY + 20,
                    3, 0xffffff, 0.9
                );
                sparkle.setDepth(1000);
                scene.tweens.add({
                    targets: sparkle,
                    y: startY - 50,
                    alpha: 0,
                    duration: 800,
                    delay: i * 100,
                    onComplete: () => sparkle.destroy()
                });
            }
            break;
            
        case 'heal':
            // 治疗特效：绿色上升光点
            for (let i = 0; i < 8; i++) {
                const healParticle = scene.add.circle(
                    startX + (Math.random() - 0.5) * 50,
                    startY + 10,
                    5, 0x00ff00, 0.8
                );
                healParticle.setDepth(1000);
                scene.tweens.add({
                    targets: healParticle,
                    y: startY - 70,
                    alpha: 0,
                    duration: 1200,
                    delay: i * 80,
                    onComplete: () => healParticle.destroy()
                });
            }
            
            // 治疗光环
            const healAura = scene.add.circle(startX, startY, 20, 0x00ff00, 0.2);
            healAura.setDepth(998);
            scene.tweens.add({
                targets: healAura,
                scaleX: 50 / 20,
                scaleY: 50 / 20,
                alpha: 0,
                duration: 1000,
                onComplete: () => healAura.destroy()
            });
            break;
            
        case 'debuff':
            // 减益特效：紫色下降箭头
            for (let i = 0; i < 4; i++) {
                const debuffArrow = scene.add.triangle(
                    targetX + (Math.random() - 0.5) * 40,
                    targetY - 50,
                    0, 0, -10, 20, 10, 20,
                    0xaa00ff, 0.8
                );
                debuffArrow.setDepth(1000);
                scene.tweens.add({
                    targets: debuffArrow,
                    y: targetY + 10,
                    alpha: 0,
                    duration: 800,
                    delay: i * 120,
                    onComplete: () => debuffArrow.destroy()
                });
            }
            
            // 减益光环
            const debuffAura = scene.add.circle(targetX, targetY, 30, 0xaa00ff, 0.3);
            debuffAura.setDepth(999);
            scene.tweens.add({
                targets: debuffAura,
                alpha: 0,
                duration: 1500,
                onComplete: () => debuffAura.destroy()
            });
            break;
            
        case 'summon':
            // 召唤特效：魔法阵
            const summonCircle1 = scene.add.circle(startX, startY, 45, color, 0);
            summonCircle1.setStrokeStyle(3, color, 0.9);
            summonCircle1.setDepth(999);
            
            const summonCircle2 = scene.add.circle(startX, startY, 65, color, 0);
            summonCircle2.setStrokeStyle(2, color, 0.6);
            summonCircle2.setDepth(999);
            
            const summonTween1 = scene.tweens.add({
                targets: summonCircle1,
                angle: 360,
                duration: 2000
            });
            const summonTween2 = scene.tweens.add({
                targets: summonCircle2,
                angle: -360,
                duration: 2000
            });
            
            scene.time.delayedCall(2000, () => {
                if (summonTween1) summonTween1.stop();
                if (summonTween2) summonTween2.stop();
                scene.tweens.add({
                    targets: [summonCircle1, summonCircle2],
                    alpha: 0,
                    duration: 300,
                    onComplete: () => {
                        if (summonCircle1 && summonCircle1.active) summonCircle1.destroy();
                        if (summonCircle2 && summonCircle2.active) summonCircle2.destroy();
                    }
                });
            });
            break;
            
        case 'domain':
            // 领域特效：大范围光环
            const domainRadius = 50;
            const domain = scene.add.circle(startX, startY, domainRadius, color, 0.1);
            domain.setStrokeStyle(4, color, 0.7);
            domain.setDepth(300);
            
            const domainExpandTween = scene.tweens.add({
                targets: domain,
                scaleX: aoeRadius / domainRadius,
                scaleY: aoeRadius / domainRadius,
                duration: 1000,
                ease: 'Power2'
            });
            
            // 领域持续闪烁
            const domainBlinkTween = scene.tweens.add({
                targets: domain,
                alpha: 0.3,
                duration: 500,
                yoyo: true,
                repeat: Math.floor((skill.duration || 5000) / 1000),
                onComplete: () => {
                    if (domainExpandTween) domainExpandTween.stop();
                    scene.tweens.add({
                        targets: domain,
                        alpha: 0,
                        scaleX: 20 / domainRadius,
                        scaleY: 20 / domainRadius,
                        duration: 500,
                        onComplete: () => { if (domain && domain.active) domain.destroy(); }
                    });
                }
            });
            break;
            
        case 'charge':
            // 冲撞特效：快速移动轨迹
            const chargeTrail = scene.add.line(
                0, 0,
                startX, startY,
                targetX, targetY,
                color, 0.8
            );
            chargeTrail.setLineWidth(8);
            chargeTrail.setDepth(999);
            
            scene.tweens.add({
                targets: chargeTrail,
                alpha: 0,
                duration: 500,
                onComplete: () => chargeTrail.destroy()
            });
            
            // 冲击波
            const impact = scene.add.circle(targetX, targetY, 20, color, 0.8);
            impact.setDepth(1000);
            scene.tweens.add({
                targets: impact,
                scaleX: 4,
                scaleY: 4,
                alpha: 0,
                duration: 400,
                onComplete: () => impact.destroy()
            });
            break;
            
        case 'swarm':
            // 群体攻击特效：多个小粒子
            for (let i = 0; i < 15; i++) {
                const swarmParticle = scene.add.circle(
                    startX + (Math.random() - 0.5) * 30,
                    startY + (Math.random() - 0.5) * 30,
                    4, color, 0.9
                );
                swarmParticle.setDepth(1000);
                
                scene.tweens.add({
                    targets: swarmParticle,
                    x: targetX + (Math.random() - 0.5) * aoeRadius,
                    y: targetY + (Math.random() - 0.5) * aoeRadius,
                    duration: 400 + Math.random() * 200,
                    delay: i * 30,
                    onComplete: () => {
                        scene.tweens.add({
                            targets: swarmParticle,
                            alpha: 0,
                            duration: 200,
                            onComplete: () => swarmParticle.destroy()
                        });
                    }
                });
            }
            break;
            
        default:
            // 默认特效：简单弹道
            const defaultProj = scene.add.circle(startX, startY, 8, color, 1);
            defaultProj.setDepth(1000);
            scene.tweens.add({
                targets: defaultProj,
                x: targetX,
                y: targetY,
                duration: 500,
                onComplete: () => {
                    const defaultExp = scene.add.circle(targetX, targetY, 10, color, 0.8);
                    defaultExp.setDepth(1000);
                    scene.tweens.add({
                        targets: defaultExp,
                        scaleX: 4,
                        scaleY: 4,
                        alpha: 0,
                        duration: 400,
                        onComplete: () => defaultExp.destroy()
                    });
                    defaultProj.destroy();
                }
            });
            break;
    }
}

/* =========================
   攻击特效
========================= */
function showAttackEffect(startX, startY, targetX, targetY, targetMonsterId) {
    if (!playerStats.soulSpirit) return;
    
    const spirit = playerStats.soulSpirit;
    const spiritType = spirit.type; // 'weapon' or 'beast'
    const spiritId = spirit.id; // 'sword', 'hammer', 'staff', 'bow', 'wolf', 'tiger', etc.
    
    if (spiritType === 'weapon') {
        // 器武魂攻击特效
        switch (spiritId) {
            case 'sword':
                // 剑：快速斩击轨迹
                showSwordSlash(startX, startY, targetX, targetY);
                break;
            case 'hammer':
                // 锤：重击震动
                showHammerSmash(startX, startY, targetX, targetY);
                break;
            case 'staff':
                // 棍：旋转挥舞
                showStaffSpin(startX, startY, targetX, targetY);
                break;
            case 'bow':
                // 弓：箭矢飞行（延迟伤害）
                showArrowShot(startX, startY, targetX, targetY, targetMonsterId);
                break;
        }
    } else if (spiritType === 'beast') {
        // 兽武魂攻击特效：显示兽形爪击
        showBeastClaw(startX, startY, targetX, targetY, spiritId);
    }
}

// 剑斩击特效
function showSwordSlash(startX, startY, targetX, targetY) {
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const distance = 60;
    const midX = startX + Math.cos(angle) * distance / 2;
    const midY = startY + Math.sin(angle) * distance / 2;
    
    // 斩击线
    const slash = currentScene.add.line(0, 0, startX, startY, targetX, targetY, 0x00ffff, 1);
    slash.setLineWidth(3);
    slash.setDepth(1000);
    
    currentScene.tweens.add({
        targets: slash,
        alpha: 0,
        duration: 200,
        onComplete: () => slash.destroy()
    });
    
    // 斩击光效
    const slashEffect = currentScene.add.ellipse(midX, midY, 60, 20, 0xffffff, 0.8);
    slashEffect.setRotation(angle);
    slashEffect.setDepth(1000);
    
    currentScene.tweens.add({
        targets: slashEffect,
        alpha: 0,
        scaleX: 1.5,
        duration: 250,
        onComplete: () => slashEffect.destroy()
    });
}

// 锤重击特效
function showHammerSmash(startX, startY, targetX, targetY) {
    // 重击冲击波
    const shockwave = currentScene.add.circle(targetX, targetY, 10, 0xaa8844, 0.8);
    shockwave.setDepth(1000);
    
    currentScene.tweens.add({
        targets: shockwave,
        scaleX: 6,
        scaleY: 6,
        alpha: 0,
        duration: 400,
        onComplete: () => shockwave.destroy()
    });
    
    // 震动粒子
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 / 6) * i;
        const particle = currentScene.add.circle(targetX, targetY, 4, 0x8b4513, 1);
        particle.setDepth(1000);
        
        currentScene.tweens.add({
            targets: particle,
            x: targetX + Math.cos(angle) * 40,
            y: targetY + Math.sin(angle) * 40,
            alpha: 0,
            duration: 300,
            onComplete: () => particle.destroy()
        });
    }
}

// 棍旋转特效
function showStaffSpin(startX, startY, targetX, targetY) {
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const distance = 70;
    
    // 旋转轨迹
    for (let i = 0; i < 3; i++) {
        const arcAngle = angle + (i - 1) * Math.PI / 6;
        const arcX = startX + Math.cos(arcAngle) * distance;
        const arcY = startY + Math.sin(arcAngle) * distance;
        
        const arc = currentScene.add.circle(arcX, arcY, 8, 0x44ff44, 0.7);
        arc.setDepth(1000);
        
        currentScene.tweens.add({
            targets: arc,
            alpha: 0,
            scale: 1.5,
            duration: 300,
            delay: i * 50,
            onComplete: () => arc.destroy()
        });
    }
}

// 弓箭特效（带延迟伤害）
function showArrowShot(startX, startY, targetX, targetY, targetMonsterId) {
    if (!currentScene) return;
    
    const angle = Math.atan2(targetY - startY, targetX - startX);
    
    // 使用graphics绘制箭矢（更兼容）
    const arrow = currentScene.add.graphics();
    arrow.fillStyle(0x8b4513, 1);
    arrow.beginPath();
    arrow.moveTo(0, -3);
    arrow.lineTo(20, 0);
    arrow.lineTo(0, 3);
    arrow.closePath();
    arrow.fillPath();
    arrow.setPosition(startX, startY);
    arrow.setRotation(angle);
    arrow.setDepth(1000);
    
    // 箭矢飞行动画
    currentScene.tweens.add({
        targets: arrow,
        x: targetX,
        y: targetY,
        duration: 300,
        onComplete: () => {
            // 箭矢到达目标位置
            arrow.destroy();
            
            // 命中特效
            const hit = currentScene.add.circle(targetX, targetY, 8, 0xffaa00, 1);
            hit.setDepth(1000);
            currentScene.tweens.add({
                targets: hit,
                scaleX: 25 / 8,
                scaleY: 25 / 8,
                alpha: 0,
                duration: 200,
                onComplete: () => hit.destroy()
            });
            
            // 检查目标是否还存在且在合理范围内
            if (targetMonsterId && monsters[targetMonsterId]) {
                const monster = monsters[targetMonsterId];
                const dist = Math.hypot(monster.x - targetX, monster.y - targetY);
                
                // 如果怪物还在箭矢命中点附近（50像素内），则造成伤害
                if (dist < 50) {
                    // 发送攻击请求
                    if (socket && socket.readyState === WebSocket.OPEN) {
                        socket.send(JSON.stringify({
                            type: "attack",
                            targetId: targetMonsterId
                        }));
                    }
                } else {
                    // 怪物躲开了，显示Miss
                    showFloatingText(targetX, targetY, 'Miss!', 0x888888);
                }
            }
        }
    });
}

// 兽武魂爪击特效
function showBeastClaw(startX, startY, targetX, targetY, beastType) {
    const angle = Math.atan2(targetY - startY, targetX - startX);
    const distance = 50;
    const clawX = startX + Math.cos(angle) * distance;
    const clawY = startY + Math.sin(angle) * distance;
    
    // 根据兽类型选择颜色
    const beastColors = {
        wolf: 0x44ff44,
        tiger: 0xff4400,
        bear: 0x8b4513,
        dragon: 0xff0000
    };
    const color = beastColors[beastType] || 0xffffff;
    
    // 爪痕特效（三道爪痕）
    for (let i = 0; i < 3; i++) {
        const clawAngle = angle + (i - 1) * Math.PI / 12;
        const claw = currentScene.add.line(
            0, 0,
            clawX, clawY,
            clawX + Math.cos(clawAngle) * 40,
            clawY + Math.sin(clawAngle) * 40,
            color,
            1
        );
        claw.setLineWidth(4);
        claw.setDepth(1000);
        
        currentScene.tweens.add({
            targets: claw,
            alpha: 0,
            duration: 300,
            delay: i * 30,
            onComplete: () => claw.destroy()
        });
    }
    
    // 兽形虚影
    const shadow = currentScene.add.circle(clawX, clawY, 25, color, 0.4);
    shadow.setDepth(999);
    
    currentScene.tweens.add({
        targets: shadow,
        scale: 1.5,
        alpha: 0,
        duration: 400,
        onComplete: () => shadow.destroy()
    });
}

/* =========================
   魂环吸收特效
========================= */
function showRingAbsorbEffect(x, y) {
    // 创建多个旋转的光环
    for (let i = 0; i < 3; i++) {
        const ring = currentScene.add.circle(x, y, 30 + i * 10, 0xaa00ff, 0.5);
        ring.setStrokeStyle(2, 0xff00ff);
        
        currentScene.tweens.add({
            targets: ring,
            y: y - 100,
            alpha: 0,
            scale: 1.5,
            duration: 1000,
            delay: i * 100,
            onComplete: () => ring.destroy()
        });
    }
    
    // 中心光柱
    const beam = currentScene.add.rectangle(x, y, 20, 100, 0xaa00ff, 0.7);
    currentScene.tweens.add({
        targets: beam,
        alpha: 0,
        height: 200,
        duration: 800,
        onComplete: () => beam.destroy()
    });
}

/* =========================
   升级特效
========================= */
function showLevelUpEffect(x, y) {
    // 创建光环扩散
    for (let i = 0; i < 5; i++) {
        const particle = currentScene.add.circle(x, y, 5, 0xffff00, 1);
        const angle = (Math.PI * 2 / 5) * i;
        const distance = 50;
        
        currentScene.tweens.add({
            targets: particle,
            x: x + Math.cos(angle) * distance,
            y: y + Math.sin(angle) * distance,
            alpha: 0,
            duration: 500,
            onComplete: () => particle.destroy()
        });
    }
}

/* =========================
   技能特效
========================= */
function showSkillEffect(data) {
    const { x, y, skillType, element, range, targets } = data;
    
    // 获取元素颜色
    const elementColors = {
        'fire': 0xff4400,
        'water': 0x0088ff,
        'earth': 0x88ff00,
        'wind': 0x00ffff,
        'light': 0xffff00,
        'dark': 0x8800ff
    };
    const color = elementColors[element] || 0xffffff;
    
    switch (skillType) {
        case 'attack':
            // 攻击技能：显示冲击波或范围圈
            if (range && range > 100) {
                // AOE技能：显示范围圈
                const circleRadius = 10;
                const circle = currentScene.add.circle(x, y, circleRadius, color, 0.6);
                currentScene.tweens.add({
                    targets: circle,
                    scaleX: range / circleRadius,
                    scaleY: range / circleRadius,
                    alpha: 0,
                    duration: 500,
                    onComplete: () => circle.destroy()
                });
            } else {
                // 单体技能：显示冲击波
                for (let i = 0; i < 8; i++) {
                    const angle = (Math.PI * 2 / 8) * i;
                    const particle = currentScene.add.circle(x, y, 8, color, 0.8);
                    currentScene.tweens.add({
                        targets: particle,
                        x: x + Math.cos(angle) * 60,
                        y: y + Math.sin(angle) * 60,
                        alpha: 0,
                        duration: 400,
                        onComplete: () => particle.destroy()
                    });
                }
            }
            break;
            
        case 'buff':
            // 增益技能：显示光环
            const buffCircle = currentScene.add.circle(x, y, 40, color, 0.3);
            buffCircle.setStrokeStyle(3, color);
            currentScene.tweens.add({
                targets: buffCircle,
                scaleX: 1.5,
                scaleY: 1.5,
                alpha: 0,
                duration: 800,
                onComplete: () => buffCircle.destroy()
            });
            break;
            
        case 'heal':
            // 治疗技能：显示上升的光点
            for (let i = 0; i < 10; i++) {
                setTimeout(() => {
                    const particle = currentScene.add.circle(
                        x + (Math.random() - 0.5) * 40,
                        y + 20,
                        5,
                        0x00ff00,
                        0.8
                    );
                    currentScene.tweens.add({
                        targets: particle,
                        y: y - 60,
                        alpha: 0,
                        duration: 1000,
                        onComplete: () => particle.destroy()
                    });
                }, i * 50);
            }
            break;
            
        default:
            // 默认特效：简单的闪光
            const flash = currentScene.add.circle(x, y, 30, color, 0.8);
            currentScene.tweens.add({
                targets: flash,
                scaleX: 2,
                scaleY: 2,
                alpha: 0,
                duration: 300,
                onComplete: () => flash.destroy()
            });
            break;
    }
}

/* =========================
   虚拟摇杆实现（移动）
========================= */
function createJoystick(scene) {
    // 移动摇杆（左下角，更大尺寸）
    const joyX = 240;
    const joyY = scene.scale.height - 240;
    
    let base, stick;
    
    // 尝试使用精灵图，如果失败则使用圆形
    try {
        if (scene.textures.exists('joystick_base') && scene.textures.exists('joystick_stick')) {
            base = scene.add.sprite(joyX, joyY, 'joystick_base')
                .setScrollFactor(0)
                .setAlpha(0.7)
                .setScale(1.5)
                .setDepth(2000);
            
            stick = scene.add.sprite(joyX, joyY, 'joystick_stick')
                .setScrollFactor(0)
                .setAlpha(0.9)
                .setScale(1.5)
                .setDepth(2001);
        } else {
            throw new Error('joystick textures not found');
        }
    } catch (e) {
        console.warn('[UI] 摇杆精灵图加载失败，使用圆形:', e.message);
        base = scene.add.circle(joyX, joyY, 60, 0x333333, 0.5)
            .setScrollFactor(0)
            .setDepth(2000);
        base.setStrokeStyle(3, 0x666666);
        
        stick = scene.add.circle(joyX, joyY, 30, 0x666666, 0.8)
            .setScrollFactor(0)
            .setDepth(2001);
        stick.setStrokeStyle(2, 0xaaaaaa);
    }

    // 保存引用以便重新定位
    scene.moveJoystickBase = base;
    scene.moveJoystickStick = stick;

    // 只让 base 可交互，stick 不设置交互（避免遮挡）
    base.setInteractive();

    let dragging = false;
    let joystickPointerId = null;
    const maxDistance = 60;

    // 监听整个 base 区域的触摸
    base.on('pointerdown', (pointer) => {
        dragging = true;
        joystickPointerId = pointer.id;
    });

    // 使用全局 pointermove 监听
    scene.input.on('pointermove', (pointer) => {
        if (!dragging || pointer.id !== joystickPointerId) return;
        
        // 修炼状态下禁止移动
        if (isTraining) {
            return;
        }

        // 计算相对于 base 中心的偏移
        const dx = pointer.x - base.x;
        const dy = pointer.y - base.y;
        const dist = Math.min(maxDistance, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);

        // 更新 stick 位置
        stick.x = base.x + Math.cos(angle) * dist;
        stick.y = base.y + Math.sin(angle) * dist;

        // 更新移动方向
        moveDir.x = Math.cos(angle) * (dist / maxDistance);
        moveDir.y = Math.sin(angle) * (dist / maxDistance);
    });

    // 使用全局 pointerup 监听
    scene.input.on('pointerup', (pointer) => {
        if (dragging && pointer.id === joystickPointerId) {
            dragging = false;
            joystickPointerId = null;
            
            // 重置 stick 位置
            stick.x = base.x;
            stick.y = base.y;
            
            // 停止移动
            moveDir.x = 0;
            moveDir.y = 0;
        }
    });
}

/* =========================
   攻击摇杆实现（指向性攻击）
========================= */
// attackJoystick 已在文件开头声明

function createAttackJoystick(scene) {
    // 攻击摇杆（右下角，更大尺寸）
    const joyX = scene.scale.width - 240;
    const joyY = scene.scale.height - 240;
    
    let base, stick;
    
    // 尝试使用精灵图，如果失败则使用圆形
    try {
        if (scene.textures.exists('btn_attack') && scene.textures.exists('joystick_stick')) {
            base = scene.add.sprite(joyX, joyY, 'btn_attack')
                .setScrollFactor(0)
                .setAlpha(0.7)
                .setScale(1.5)
                .setTint(0xff6666)
                .setDepth(2000);
            
            stick = scene.add.sprite(joyX, joyY, 'joystick_stick')
                .setScrollFactor(0)
                .setAlpha(0.9)
                .setScale(1.5)
                .setTint(0xff0000)
                .setDepth(2001);
        } else {
            throw new Error('attack joystick textures not found');
        }
    } catch (e) {
        console.warn('[UI] 攻击摇杆精灵图加载失败，使用圆形:', e.message);
        base = scene.add.circle(joyX, joyY, 60, 0xff3333, 0.5)
            .setScrollFactor(0)
            .setDepth(2000);
        base.setStrokeStyle(3, 0xff6666);
        
        stick = scene.add.circle(joyX, joyY, 30, 0xff6666, 0.8)
            .setScrollFactor(0)
            .setDepth(2001);
        stick.setStrokeStyle(2, 0xff9999);
    }

    // 只让 base 可交互，stick 不设置交互（避免遮挡）
    base.setInteractive();

    // 瞄准指示器（使用武器精灵图，初始隐藏）
    // 注意：这里先创建一个占位符，实际武器会在瞄准时动态设置
    const aimIndicator = scene.add.sprite(0, 0, 'weapon_sword')
        .setDepth(500) // 在游戏世界中显示
        .setScale(2.0) // 放大显示，更清晰
        .setVisible(false)
        .setAlpha(0.8); // 半透明效果

    attackJoystick.base = base;
    attackJoystick.stick = stick;
    attackJoystick.aimIndicator = aimIndicator;
    
    // 翻滚按钮（攻击摇杆右上方）
    const dodgeBtn = scene.add.text(
        joyX + 80,
        joyY - 100,
        '🔄',
        {
            fontSize: '32px',
            fill: '#fff',
            backgroundColor: '#4169E1',
            padding: { x: 12, y: 8 }
        }
    )
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(1000)
        .setInteractive();
    
    dodgeBtn.lastDodgeTime = 0;
    const DODGE_COOLDOWN = 1500; // 1.5秒冷却
    
    dodgeBtn.on('pointerdown', () => {
        // 修炼状态下禁止翻滚
        if (isTraining) {
            showFloatingText(players[playerId]?.x || 0, (players[playerId]?.y || 0) - 40, 
                '修炼中无法翻滚', 0xff6666);
            return;
        }
        
        const now = Date.now();
        if (now - dodgeBtn.lastDodgeTime < DODGE_COOLDOWN) {
            // 冷却中，显示提示
            return;
        }
        
        // 获取翻滚方向（使用攻击摇杆的角度，如果没有则使用移动方向）
        let dodgeAngle = attackJoystick.angle || 0;
        
        // 如果攻击摇杆没有拨动，使用移动摇杆的方向
        if (!attackJoystick.dragging && (moveDir.x !== 0 || moveDir.y !== 0)) {
            dodgeAngle = Math.atan2(moveDir.y, moveDir.x);
        }
        
        // 发送翻滚请求
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'dodge_roll',
                angle: dodgeAngle
            }));
            
            dodgeBtn.lastDodgeTime = now;
            
            // 冷却效果
            dodgeBtn.setAlpha(0.5);
            scene.time.delayedCall(DODGE_COOLDOWN, () => {
                dodgeBtn.setAlpha(1);
            });
        }
    });
    
    attackJoystick.dodgeBtn = dodgeBtn;

    const maxDistance = 60;
    const QUICK_TAP_TIME = 150;

    base.on('pointerdown', (pointer) => {
        // 修炼状态下禁止攻击
        if (isTraining) {
            showFloatingText(players[playerId]?.x || 0, (players[playerId]?.y || 0) - 40, 
                '修炼中无法攻击', 0xff6666);
            return;
        }
        attackJoystick.dragging = true;
        attackJoystick.pointerId = pointer.id;
        attackJoystick.pressTime = Date.now();
    });

    scene.input.on('pointermove', (pointer) => {
        if (!attackJoystick.dragging || pointer.id !== attackJoystick.pointerId) return;
        if (!playerId || !players[playerId]) return;
        if (isTraining) return; // 修炼状态下禁止攻击

        const dx = pointer.x - base.x;
        const dy = pointer.y - base.y;
        const dist = Math.min(maxDistance, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);

        // 更新摇杆位置
        stick.x = base.x + Math.cos(angle) * dist;
        stick.y = base.y + Math.sin(angle) * dist;

        // 保存攻击角度
        attackJoystick.angle = angle;

        // 显示瞄准指示器（使用武器精灵图）
        const player = players[playerId];
        
        // 使用当前武魂的攻击距离
        const aimDistance = getAttackRange();
        
        // 更新瞄准指示器位置（在攻击距离处）
        aimIndicator.x = player.x + Math.cos(angle) * aimDistance;
        aimIndicator.y = player.y + Math.sin(angle) * aimDistance;
        
        // 设置瞄准指示器的武器纹理（如果有武魂）
        if (playerStats.soulSpirit && playerStats.soulSpirit.type === 'weapon') {
            const weaponKey = 'weapon_' + playerStats.soulSpirit.sprite;
            aimIndicator.setTexture(weaponKey);
        }
        
        // 旋转瞄准指示器指向瞄准方向
        aimIndicator.setAngle(angle * (180 / Math.PI));
        aimIndicator.setVisible(true);

        // 隐藏玩家身上的武器精灵（避免重复显示）
        if (player.weaponSprite) {
            player.weaponSprite.setVisible(false);
        }

        // 瞄准角度更新
    });

    scene.input.on('pointerup', (pointer) => {
        if (attackJoystick.dragging && pointer.id === attackJoystick.pointerId) {
            const holdTime = Date.now() - attackJoystick.pressTime;
            
            // 优先检查是否有激活的技能
            if (activeSkill) {
                // 释放技能
                castActiveSkill(attackJoystick.angle);
            } else {
                // 普通攻击
                // 判断是快速点击还是瞄准攻击
                if (holdTime < QUICK_TAP_TIME) {
                    // 快速点击：攻击最近的敌人
                    performAttackNearest();
                } else {
                    // 瞄准攻击：朝指定方向攻击
                    performAttackDirection(attackJoystick.angle);
                }
            }
            
            // 重置摇杆
            attackJoystick.dragging = false;
            attackJoystick.pointerId = null;
            stick.x = base.x;
            stick.y = base.y;
            aimIndicator.setVisible(false);
            
            // 恢复玩家身上的武器显示和角度
            if (playerId && players[playerId] && players[playerId].weaponSprite) {
                players[playerId].weaponSprite.setVisible(true);
                players[playerId].weaponSprite.setAngle(0);
            }
        }
    });
}


/* =========================
   魂环外显系统
========================= */

// 根据魂环等级获取颜色和精灵图key
function getRingColorAndKey(level) {
    let colorName = 'yellow';
    let animKey = 'ring_yellow';
    let spriteKey = 'soul_ring_yellow';
    
    if (level >= 100) {
        colorName = 'red';
        animKey = 'ring_red';
        spriteKey = 'soul_ring_red';
    } else if (level >= 61) {
        colorName = 'purple';
        animKey = 'ring_purple';
        spriteKey = 'soul_ring_purple';
    } else if (level >= 31) {
        colorName = 'blue';
        animKey = 'ring_blue';
        spriteKey = 'soul_ring_blue';
    } else if (level >= 21) {
        colorName = 'green';
        animKey = 'ring_green';
        spriteKey = 'soul_ring_green';
    }
    
    return { colorName, animKey, spriteKey };
}

// 切换魂环外显
function toggleRingsDisplay(scene) {
    if (!playerId || !players[playerId]) return;
    
    ringsDisplayed = !ringsDisplayed;
    players[playerId].ringsDisplayed = ringsDisplayed;
    
    if (ringsDisplayed) {
        // 显示魂环
        showRingsAroundPlayer(scene);
        displayRingsBtn.setStyle({ backgroundColor: '#ff00ff' });
    } else {
        // 隐藏魂环
        hideRingsAroundPlayer();
        displayRingsBtn.setStyle({ backgroundColor: '#aa00ff' });
    }
    
    // 通知服务器同步给其他玩家
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'rings_toggle',
            ringsDisplayed: ringsDisplayed
        }));
    }
}

// 在玩家周围显示魂环
function showRingsAroundPlayer(scene) {
    // 清除旧的魂环
    hideRingsAroundPlayer();
    
    if (!playerStats.soulRings || playerStats.soulRings.length === 0) {
        return;
    }
    
    const player = players[playerId];
    const ringCount = playerStats.soulRings.length;
    
    playerStats.soulRings.forEach((ring, index) => {
        const { spriteKey, animKey } = getRingColorAndKey(ring.level);
        
        // 计算魂环大小（等级越高越大）- 192x192精灵图需要缩小
        const baseScale = 0.2;
        const scaleIncrement = 0.06;
        const scale = baseScale + (index * scaleIncrement);
        
        // 计算魂环位置（环绕玩家）
        const angle = (index / ringCount) * Math.PI * 2;
        const radius = 40 + (index * 5);  // 等级越高，半径越大
        
        // 创建魂环精灵
        const ringSprite = scene.add.sprite(
            player.x + Math.cos(angle) * radius,
            player.y + Math.sin(angle) * radius,
            spriteKey
        );
        
        ringSprite.setScale(scale);
        ringSprite.setDepth(player.depth - 1);  // 显示在玩家下方
        ringSprite.setAlpha(0.8);
        
        // 播放动画
        ringSprite.play(animKey);
        
        // 保存引用
        ringSprite.ringIndex = index;
        ringSprite.ringData = ring;
        displayedRings.push(ringSprite);
    });
}

// 隐藏魂环
function hideRingsAroundPlayer() {
    displayedRings.forEach(ring => {
        if (ring && ring.destroy) {
            ring.destroy();
        }
    });
    displayedRings = [];
}

// 更新魂环位置（跟随玩家）
function updateDisplayedRings() {
    if (!ringsDisplayed || displayedRings.length === 0) return;
    if (!playerId || !players[playerId]) return;
    
    const player = players[playerId];
    const ringCount = displayedRings.length;
    
    displayedRings.forEach((ringSprite, index) => {
        if (!ringSprite || !ringSprite.active) return;
        
        // 计算环绕位置
        const angle = (index / ringCount) * Math.PI * 2 + (Date.now() / 1000);  // 缓慢旋转
        const radius = 40 + (index * 5);
        
        ringSprite.x = player.x + Math.cos(angle) * radius;
        ringSprite.y = player.y + Math.sin(angle) * radius;
    });
}

/* =========================
   地图系统
========================= */
// 地图配置
const MAP_CONFIG = {
    size: 30000,        // 地图总大小
    gridSize: 5000,     // 每个区域大小
    panelWidth: 300,    // 地图面板宽度
    panelHeight: 300    // 地图面板高度
};

// 区域信息（简化版，用于地图显示）
const MAP_REGIONS = {
    // 城镇
    town: { name: '城镇', color: 0x8b7355, x: 2.5, y: 2.5, level: 0 },
    // 海洋区域
    north_sea: { name: '北海', color: 0x1e3a8a, x: 3, y: 0.5, level: 5, element: '水' },
    west_sea: { name: '西海', color: 0x2563eb, x: 0.5, y: 2.5, level: 3, element: '水' },
    south_sea: { name: '南海', color: 0x1e3a8a, x: 3, y: 5.5, level: 5, element: '水' },
    east_sea: { name: '东海', color: 0x1e3a8a, x: 5.5, y: 4.5, level: 4, element: '水' },
    // Boss区域
    boss_nw: { name: '北海深渊', color: 0x0f172a, x: 0.5, y: 0.5, level: 6, boss: true },
    boss_sw: { name: '西南深渊', color: 0x0f172a, x: 0.5, y: 5.5, level: 6, boss: true },
    boss_se: { name: '东南深渊', color: 0x0f172a, x: 5.5, y: 5.5, level: 6, boss: true },
    // 沙漠
    desert: { name: '沙漠', color: 0xedc9af, x: 2.5, y: 1.5, level: 2, element: '火' },
    // 矿区
    mine: { name: '矿区', color: 0x78716c, x: 3.5, y: 1, level: 3, element: '土' },
    // 平原
    plains: { name: '平原', color: 0x9acd32, x: 3, y: 3, level: 1, element: '木' },
    // 森林
    forest_nw: { name: '西北森林', color: 0x2d5016, x: 1.5, y: 1, level: 2, element: '木' },
    forest_ne: { name: '东北森林', color: 0x2d5016, x: 4.5, y: 1, level: 3, element: '木' },
    forest_e: { name: '东部森林', color: 0x2d5016, x: 4.5, y: 3, level: 3, element: '木' },
    forest_s: { name: '南部森林', color: 0x2d5016, x: 3, y: 4.5, level: 3, element: '木' }
};

// 切换地图显示
function toggleMap(scene) {
    if (mapVisible) {
        hideMap();
    } else {
        showMap(scene);
    }
}

// 显示地图
function showMap(scene) {
    const activeScene = scene || currentScene;
    
    if (mapPanel) {
        mapPanel.setVisible(true);
        mapVisible = true;
        if (mapBtn) {
            mapBtn.setStyle({ backgroundColor: '#1976D2' });
        }
        // 立即更新玩家位置
        updateMapPlayerPosition();
        return;
    }
    
    createMapPanel(activeScene);
    mapVisible = true;
    if (mapBtn) {
        mapBtn.setStyle({ backgroundColor: '#1976D2' });
    }
}

// 隐藏地图
function hideMap() {
    if (mapPanel) {
        mapPanel.setVisible(false);
    }
    mapVisible = false;
    if (mapBtn) {
        mapBtn.setStyle({ backgroundColor: '#2196F3' });
    }
}

// 创建地图面板
function createMapPanel(scene) {
    const width = scene.scale.width;
    const height = scene.scale.height;
    const panelW = MAP_CONFIG.panelWidth;
    const panelH = MAP_CONFIG.panelHeight;
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2 - 30;
    
    // 创建容器
    mapPanel = scene.add.container(panelX, panelY);
    mapPanel.setScrollFactor(0);
    mapPanel.setDepth(2000);
    
    // 背景
    const bg = scene.add.rectangle(0, 0, panelW, panelH + 60, 0x000000, 0.9)
        .setOrigin(0, 0);
    mapPanel.add(bg);
    
    // 标题
    const title = scene.add.text(panelW / 2, 10, '🗺️ 斗罗大陆', {
        fontSize: '18px',
        fill: '#fff',
        fontStyle: 'bold'
    }).setOrigin(0.5, 0);
    mapPanel.add(title);
    
    // 地图绘制区域
    const mapGraphics = scene.add.graphics();
    mapPanel.add(mapGraphics);
    
    const mapOffsetX = 10;
    const mapOffsetY = 35;
    const mapW = panelW - 20;
    const mapH = panelH - 20;
    const cellW = mapW / 6;
    const cellH = mapH / 6;
    
    // 绘制6x6网格背景
    for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
            const x = mapOffsetX + col * cellW;
            const y = mapOffsetY + row * cellH;
            
            // 根据位置确定颜色
            let color = 0x333333;
            
            // 海洋区域
            if (row === 0 || row === 5 || col === 0 || col === 5) {
                color = 0x1e3a8a; // 深蓝色海洋
            }
            // Boss区域
            if ((row === 0 && col === 0) || (row === 5 && col === 0) || (row === 5 && col === 5)) {
                color = 0x0f172a; // 深渊
            }
            // 平原/森林
            if (row >= 2 && row <= 3 && col >= 2 && col <= 3) {
                color = 0x9acd32; // 平原
            }
            if ((row === 1 && col === 1) || (row === 1 && col === 4) || 
                (row === 4 && col >= 2 && col <= 4)) {
                color = 0x2d5016; // 森林
            }
            // 沙漠
            if ((row === 1 && col === 2) || (row === 2 && col === 1)) {
                color = 0xedc9af; // 沙漠
            }
            // 矿区
            if (row === 1 && col === 3) {
                color = 0x78716c; // 矿区
            }
            
            mapGraphics.fillStyle(color, 0.8);
            mapGraphics.fillRect(x, y, cellW - 1, cellH - 1);
        }
    }
    
    // 城镇标记（中心）
    const townX = mapOffsetX + 2.5 * cellW;
    const townY = mapOffsetY + 2.5 * cellH;
    mapGraphics.fillStyle(0x8b7355, 1);
    mapGraphics.fillCircle(townX, townY, 8);
    mapGraphics.lineStyle(2, 0xffffff, 1);
    mapGraphics.strokeCircle(townX, townY, 8);
    
    // Boss标记
    const bossPositions = [
        { x: 0.5, y: 0.5, name: '深海巨鲸' },
        { x: 0.5, y: 5.5, name: '九头蛇王' },
        { x: 5.5, y: 5.5, name: '海龙皇' }
    ];
    
    bossPositions.forEach(boss => {
        const bx = mapOffsetX + boss.x * cellW;
        const by = mapOffsetY + boss.y * cellH;
        mapGraphics.fillStyle(0xff0000, 1);
        mapGraphics.fillCircle(bx, by, 5);
        
        // Boss名称
        const bossLabel = scene.add.text(bx, by + 10, '💀', {
            fontSize: '12px'
        }).setOrigin(0.5, 0);
        mapPanel.add(bossLabel);
    });
    
    // 玩家位置标记
    mapPlayerMarker = scene.add.graphics();
    mapPanel.add(mapPlayerMarker);
    
    // 图例
    const legendY = panelH + 15;
    const legendItems = [
        { color: 0x9acd32, text: '平原(1-19)' },
        { color: 0x2d5016, text: '森林(20-59)' },
        { color: 0x1e3a8a, text: '海洋(60-99)' },
        { color: 0xff0000, text: 'Boss(100)' }
    ];
    
    legendItems.forEach((item, i) => {
        const lx = 10 + i * 75;
        mapGraphics.fillStyle(item.color, 1);
        mapGraphics.fillRect(lx, legendY, 10, 10);
        
        const label = scene.add.text(lx + 14, legendY, item.text, {
            fontSize: '10px',
            fill: '#aaa'
        }).setOrigin(0, 0);
        mapPanel.add(label);
    });
    
    // 关闭按钮
    const closeBtn = scene.add.text(panelW - 10, 5, '✕', {
        fontSize: '20px',
        fill: '#fff'
    })
        .setOrigin(1, 0)
        .setInteractive();
    
    closeBtn.on('pointerdown', () => {
        hideMap();
    });
    mapPanel.add(closeBtn);
    
    // 保存地图参数供更新使用
    mapPanel.mapParams = { mapOffsetX, mapOffsetY, cellW, cellH };
    
    // 更新玩家位置
    updateMapPlayerPosition();
}

// 更新地图上的玩家位置
function updateMapPlayerPosition() {
    // 安全检查
    if (!mapVisible) return;
    if (!mapPanel) return;
    if (!mapPlayerMarker) return;
    if (!playerId || !players || !players[playerId]) return;
    
    const player = players[playerId];
    if (!player || typeof player.x !== 'number' || typeof player.y !== 'number') return;
    
    const params = mapPanel.mapParams;
    if (!params || !params.cellW || !params.cellH) return;
    
    // 将世界坐标转换为地图坐标
    // 世界坐标范围: -15000 到 +15000
    // 地图坐标范围: 0 到 6 (格子)
    const worldX = player.x;
    const worldY = player.y;
    
    const mapX = params.mapOffsetX + ((worldX + 15000) / 30000) * 6 * params.cellW;
    const mapY = params.mapOffsetY + ((worldY + 15000) / 30000) * 6 * params.cellH;
    
    // 清除旧标记
    mapPlayerMarker.clear();
    
    // 绘制玩家标记（绿色三角形）
    mapPlayerMarker.fillStyle(0x00ff00, 1);
    mapPlayerMarker.beginPath();
    mapPlayerMarker.moveTo(mapX, mapY - 6);
    mapPlayerMarker.lineTo(mapX - 5, mapY + 4);
    mapPlayerMarker.lineTo(mapX + 5, mapY + 4);
    mapPlayerMarker.closePath();
    mapPlayerMarker.fillPath();
    
    // 白色边框
    mapPlayerMarker.lineStyle(1, 0xffffff, 1);
    mapPlayerMarker.beginPath();
    mapPlayerMarker.moveTo(mapX, mapY - 6);
    mapPlayerMarker.lineTo(mapX - 5, mapY + 4);
    mapPlayerMarker.lineTo(mapX + 5, mapY + 4);
    mapPlayerMarker.closePath();
    mapPlayerMarker.strokePath();
}


// 为其他玩家显示魂环
function showRingsForOtherPlayer(otherPlayerId, soulRings) {
    if (!currentScene || !players[otherPlayerId]) return;
    
    // 先清除该玩家的旧魂环
    hideRingsForOtherPlayer(otherPlayerId);
    
    if (!soulRings || soulRings.length === 0) return;
    
    const otherPlayer = players[otherPlayerId];
    const ringCount = soulRings.length;
    otherPlayersRings[otherPlayerId] = [];
    
    soulRings.forEach((ring, index) => {
        const { spriteKey, animKey } = getRingColorAndKey(ring.level);
        
        // 192x192精灵图需要缩小
        const baseScale = 0.17;
        const scaleIncrement = 0.03;
        const scale = baseScale + (index * scaleIncrement);
        
        const angle = (index / ringCount) * Math.PI * 2;
        const radius = 40 + (index * 5);
        
        const ringSprite = currentScene.add.sprite(
            otherPlayer.x + Math.cos(angle) * radius,
            otherPlayer.y + Math.sin(angle) * radius,
            spriteKey
        );
        
        ringSprite.setScale(scale);
        ringSprite.setDepth(otherPlayer.depth - 1);
        ringSprite.setAlpha(0.8);
        ringSprite.play(animKey);
        ringSprite.ringIndex = index;
        ringSprite.ownerId = otherPlayerId;
        
        otherPlayersRings[otherPlayerId].push(ringSprite);
    });
}

// 隐藏其他玩家的魂环
function hideRingsForOtherPlayer(otherPlayerId) {
    if (otherPlayersRings[otherPlayerId]) {
        otherPlayersRings[otherPlayerId].forEach(ring => {
            if (ring && ring.destroy) {
                ring.destroy();
            }
        });
        delete otherPlayersRings[otherPlayerId];
    }
}

// 更新其他玩家的魂环位置
function updateOtherPlayersRings() {
    for (let otherPlayerId in otherPlayersRings) {
        const otherPlayer = players[otherPlayerId];
        if (!otherPlayer || !otherPlayersRings[otherPlayerId]) continue;
        
        const rings = otherPlayersRings[otherPlayerId];
        const ringCount = rings.length;
        
        rings.forEach((ringSprite, index) => {
            if (!ringSprite || !ringSprite.active) return;
            
            const angle = (index / ringCount) * Math.PI * 2 + (Date.now() / 1000);
            const radius = 40 + (index * 5);
            
            ringSprite.x = otherPlayer.x + Math.cos(angle) * radius;
            ringSprite.y = otherPlayer.y + Math.sin(angle) * radius;
        });
    }
}
