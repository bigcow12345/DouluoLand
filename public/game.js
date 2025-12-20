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
let isTransformed = false; // 是否处于变身状态
let transformEffect = null; // 变身特效
let transformBtn = null; // 变身按钮
let controlEndTime = 0;   // 控制结束时间

// 手柄控制
let gamepadConnected = false;
let gamepadIndex = null;
let lastGamepadAttack = 0;
let lastGamepadSkill = 0;
let gamepadAimAngle = 0; // 手柄瞄准角度
let gamepadAiming = false; // 是否正在用右摇杆瞄准
let gamepadSelectedSkill = 0; // 当前选中的技能索引
let gamepadSkillHighlight = null; // 技能高亮指示器
let gamepadInventoryCursor = { x: 0, y: 0 }; // 背包光标位置
let gamepadInventoryHighlight = null; // 背包高亮指示器
let lastDpadPress = 0; // 上次方向键按下时间
let lastButtonPress = {}; // 按钮防抖

// 键盘控制
let keysPressed = { w: false, a: false, s: false, d: false };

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

// 濒死/救援系统
let isDying = false;         // 是否处于濒死状态
let dyingUI = null;          // 濒死UI容器
let sosMarkers = {};         // SOS标记 { playerId: { marker, x, y, nickname } }
let rescueBtn = null;        // 救援按钮
let nearbyDyingPlayer = null; // 附近的濒死玩家ID

// 凝魂丹系统
let playerAbsorbPillCount = 0; // 当前服用的凝魂丹数量

// 交易系统
let tradePanel = null;           // 交易面板
let tradeTargetId = null;        // 交易对象ID
let tradeTargetNickname = null;  // 交易对象昵称
let tradeState = null;           // 交易状态: null, 'pending', 'trading'
let myTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
let theirTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
let myTradeConfirmed = false;
let theirTradeConfirmed = false;
let tradeRequestPanel = null;    // 交易请求弹窗
let nearbyPlayerForTrade = null; // 附近可交易的玩家
let tradeBtn = null;             // 交易按钮

// 竞技场系统
let inArena = false;             // 是否在竞技场中
let arenaRoomId = null;          // 竞技场房间ID
let arenaTeam = null;            // 所在队伍 'red' | 'blue'
let arenaIsHost = false;         // 是否是房主
let arenaState = 'waiting';      // 竞技场状态 'waiting' | 'fighting' | 'ended'
let arenaPanel = null;           // 竞技场大厅面板
let arenaPlayers = {};           // 竞技场内玩家状态
let arenaMap = null;             // 竞技场地图配置
let arenaEnterBtn = null;        // 进入竞技场按钮
let arenaRecordsBtn = null;      // 查看战绩按钮
let arenaRecordsPanel = null;    // 战绩面板
let arenaInvitePanel = null;     // 邀请弹窗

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
    
    // 加载兽武魂大头照（变身用）
    this.load.image('beast_wolf', '/assets/soul_beast/wolf.png' + v);
    this.load.image('beast_tiger', '/assets/soul_beast/tiger.png' + v);
    this.load.image('beast_bear', '/assets/soul_beast/bear.png' + v);
    this.load.image('beast_dragon', '/assets/soul_beast/dragon.png' + v);
    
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
            const row = Math.floor(i / skillsPerRow);
            const col = i % skillsPerRow;
            const newX = skillBarStartX + col * (skillSize + skillGap) + skillSize / 2;
            const newY = skillBarBottomY - row * (skillSize + rowGap) - skillSize / 2;
            
            if (btn.container) {
                btn.container.x = newX;
                btn.container.y = newY;
            }
            // 同步更新hitArea位置
            if (btn.hitArea) {
                btn.hitArea.x = newX;
                btn.hitArea.y = newY;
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
    
    /* =========================
       手柄支持初始化
    ========================= */
    initGamepad();
    
    /* =========================
       键盘控制初始化
    ========================= */
    initKeyboardControls();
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
    
    // 魂环和已装备魂骨并排显示
    const ringCount = playerStats.soulRings ? playerStats.soulRings.length : 0;
    const ringsTitle = scene.add.text(leftX, yOffset, `魂环 (${ringCount}/10):`, {
        fontSize: '16px',
        fill: '#aa00ff'
    }).setOrigin(0, 0);
    
    // 已装备魂骨标题（在魂环右边）
    const partNames = { head: '头骨', torso: '躯干', leftArm: '左臂', rightArm: '右臂', leftLeg: '左腿', rightLeg: '右腿' };
    const equippedBonesTitle = scene.add.text(leftX + 160, yOffset, '已装备魂骨:', {
        fontSize: '16px',
        fill: '#ff8800'
    }).setOrigin(0, 0);
    yOffset += 25;
    
    // 魂环列表
    const ringsText = scene.add.text(leftX + 10, yOffset, 
        ringCount > 0 ? 
            playerStats.soulRings.map((r, i) => `${i+1}. ${r.level}年 ${r.skillName || r.element}`).join('\n') :
            '无',
        {
            fontSize: '12px',
            fill: '#ccc',
            lineSpacing: 4
        }
    ).setOrigin(0, 0);
    
    // 已装备魂骨列表（在魂环右边）
    const equippedBones = [];
    for (let part in playerStats.soulBones) {
        if (playerStats.soulBones[part]) {
            const bone = playerStats.soulBones[part];
            const boneName = bone.boneName || partNames[part];
            equippedBones.push(`${partNames[part]}: ${boneName}`);
        }
    }
    
    const equippedBonesText = scene.add.text(leftX + 170, yOffset, 
        equippedBones.length > 0 ? equippedBones.join('\n') : '无',
        {
            fontSize: '12px',
            fill: '#ccc',
            lineSpacing: 4
        }
    ).setOrigin(0, 0);
    
    // 计算两列中较高的那个来确定下一行位置
    const ringHeight = Math.max(25, ringCount * 18);
    const boneHeight = Math.max(25, equippedBones.length * 18);
    yOffset += Math.max(ringHeight, boneHeight) + 10;
    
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
                playerStats.soulRings.map((r, i) => `${i+1}. ${r.level}年 ${r.skillName || r.element}`).join('\n') :
                '无'
        );
    }
    if (inventoryPanel.equippedBonesText) {
        const partNames = { head: '头骨', torso: '躯干', leftArm: '左臂', rightArm: '右臂', leftLeg: '左腿', rightLeg: '右腿' };
        const equippedBones = [];
        for (let part in playerStats.soulBones) {
            if (playerStats.soulBones[part]) {
                const bone = playerStats.soulBones[part];
                const boneName = bone.boneName || partNames[part];
                equippedBones.push(`${partNames[part]}: ${boneName}`);
            }
        }
        inventoryPanel.equippedBonesText.setText(
            equippedBones.length > 0 ? equippedBones.join('\n') : '无'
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
    const partNames = { head: '头骨', torso: '躯干骨', leftArm: '左臂骨', rightArm: '右臂骨', leftLeg: '左腿骨', rightLeg: '右腿骨' };
    const rarityColors = { common: '#fff', rare: '#4444ff', epic: '#aa44ff', legendary: '#ffaa00' };
    
    bones.forEach((bone, index) => {
        const price = calculateBonePrice(bone);
        const boneName = bone.boneName || partNames[bone.part] || bone.part;
        const partName = partNames[bone.part] || bone.part;
        const rarityColor = rarityColors[bone.rarity] || '#fff';
        const passiveText = bone.passive ? ` [${bone.passive.name}]` : '';
        
        const btn = currentScene.add.text(
            panelX + 20, 
            panelY - panelHeight/2 + 160 + index * 30, 
            `${partName}: ${boneName} Lv${bone.level}${passiveText} - ${price}💰`, 
            {
                fontSize: '14px',
                fill: rarityColor,
                backgroundColor: '#333',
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
        { id: 'health_potion', name: '回血药', price: 30, y: 130 },
        { id: 'mana_potion', name: '回蓝药', price: 30, y: 165 },
        { id: 'absorb_pill', name: '凝魂丹(提高吸收率)', price: 200, y: 200 },
        { id: 'expand_health_potion', name: '扩充回血药上限+5', price: 200, y: 235 },
        { id: 'expand_mana_potion', name: '扩充回蓝药上限+5', price: 200, y: 270 }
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

    // 处理手柄输入
    handleGamepadInput();
    
    // 处理键盘输入
    handleKeyboardInput();
    
    // 本地移动（被控制、修炼或濒死时禁止移动）
    const canMove = !isControlled && !isTraining && !isDying;
    const isMoving = canMove && (moveDir.x !== 0 || moveDir.y !== 0);
    
    // 更新修炼特效位置
    updateTrainingEffectPosition();
    
    // 更新变身特效位置
    updateTransformEffectPosition();
    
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
            // 竞技场内发送竞技场移动消息
            if (inArena && arenaState === 'fighting') {
                socket.send(JSON.stringify({
                    type: "arena_move",
                    x: player.x,
                    y: player.y
                }));
            } else {
                socket.send(JSON.stringify({
                    type: "move",
                    x: player.x,
                    y: player.y
                }));
            }
            lastSendTime = time;
        }
    }

    // 更新 UI
    updateUI();
    
    // 更新竞技场
    if (inArena && arenaState === 'fighting') {
        updateArena();
    }
    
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
    
    // 检查附近是否有濒死玩家（用于显示救援按钮）
    checkNearbyDyingPlayers();
    
    // 检查附近是否有可交易的玩家
    checkNearbyPlayersForTrade();
    
    // 检查是否靠近竞技场入口（不在竞技场时）
    if (!inArena) {
        checkArenaEntrance();
    }
}

/* =========================
   WebSocket 连接与断线重连
========================= */
function connectWebSocket() {
    // 自动检测连接地址
    // 本地开发：使用当前页面的主机名 + 游戏服务器端口3001
    // 生产环境（Render等）：使用同一个端口（HTTP和WS共用）
    const isLocal = window.location.port === '8080' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    
    let wsUrl;
    if (isLocal) {
        // 本地开发：HTTP在8080，WebSocket在3001
        wsUrl = `ws://${window.location.hostname}:3001`;
    } else {
        // 生产环境：HTTP和WebSocket共用同一端口
        wsUrl = `${wsProtocol}//${window.location.host}`;
    }
    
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
                
                // 如果是兽武魂，显示变身按钮
                if (playerStats.soulSpirit.type === 'beast' && transformBtn) {
                    transformBtn.setVisible(true);
                }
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
                
                // 如果该玩家正在修炼，为其创建修炼特效
                if (data.isTraining) {
                    createTrainingEffectForPlayer(players[data.id]);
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
                // 销毁修炼特效
                if (players[data.id].trainingEffect) {
                    players[data.id].trainingEffect.destroy();
                }
                // 销毁该玩家的魂环
                hideRingsForOtherPlayer(data.id);
                players[data.id].destroy();
                delete players[data.id];
            }
        }
        
        // 其他玩家修炼状态变化
        if (data.type === "player_training") {
            const otherPlayer = players[data.playerId];
            if (otherPlayer && data.playerId !== playerId) {
                if (data.isTraining) {
                    // 创建修炼特效
                    createTrainingEffectForPlayer(otherPlayer);
                } else {
                    // 移除修炼特效
                    if (otherPlayer.trainingEffect) {
                        otherPlayer.trainingEffect.destroy();
                        otherPlayer.trainingEffect = null;
                    }
                }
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
                // 保存位置用于特效
                const deathX = monster.x;
                const deathY = monster.y;
                const monsterScale = monster.scaleX || 1;
                const monsterLevel = monster.level || 10;
                
                // 播放死亡特效
                showMonsterDeathEffect(deathX, deathY, monsterScale, monsterLevel);
                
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
        
        // 玩家进入濒死状态
        if (data.type === "player_dying") {
            isDying = true;
            playerStats.hp = 0;
            updateHpBar();
            showDyingUI(data.killedBy, data.killerLevel, data.timeLimit);
        }
        
        // 收到其他玩家的SOS求救
        if (data.type === "player_sos") {
            // 不显示自己的SOS
            if (data.dyingPlayerId !== playerId) {
                addSosMarker(data.dyingPlayerId, data.nickname, data.x, data.y, data.killedBy);
                showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 60, 
                    `🆘 ${data.nickname} 濒死求救！`, 0xff0000);
            }
        }
        
        // SOS取消（玩家被救或真正死亡）
        if (data.type === "player_sos_cancel") {
            removeSosMarker(data.dyingPlayerId);
        }
        
        // 被救援成功
        if (data.type === "player_rescued") {
            isDying = false;
            playerStats.hp = data.newHp;
            playerInventory.gold = data.newGold;
            updateHpBar();
            hideDyingUI();
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                `被 ${data.rescuerName} 救援！-${data.goldPaid}金币`, 0x00ff00);
        }
        
        // 救援成功（救援者收到）
        if (data.type === "rescue_success") {
            playerInventory.gold = data.newGold;
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                `成功救援 ${data.rescuedName}！+${data.goldReceived}金币`, 0x00ff00);
        }
        
        // 救援失败
        if (data.type === "rescue_failed") {
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                data.reason, 0xff6666);
        }
        
        // 其他玩家被复活
        if (data.type === "player_revived") {
            if (players[data.playerId]) {
                players[data.playerId].hp = data.hp;
            }
        }
        
        // 玩家永久死亡 - 销户
        if (data.type === "player_permanent_death") {
            // 永久死亡
            isPermanentDeath = true; // 阻止重连
            isDying = false;
            playerStats.hp = 0;
            updateHpBar();
            hideDyingUI();
            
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
                
                // 更新怪物血量并显示伤害数字
                if (monsters[data.targetId]) {
                    const monster = monsters[data.targetId];
                    monster.hp = data.monsterHp;
                    monster.maxHp = data.monsterMaxHp;
                    
                    // 更新血条
                    if (monster.hpBar && monster.maxHp > 0) {
                        const hpPercent = monster.hp / monster.maxHp;
                        const scale = monster.scaleX || 1;
                        monster.hpBar.width = 32 * scale * Math.max(0, hpPercent);
                    }
                    
                    showFloatingText(data.hitX, data.hitY - 20, `-${data.damage}`, 0xff4444);
                    
                    // 显示受伤红色粒子效果
                    showMonsterHurtParticles(monster.x, monster.y);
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
        
        // 魂兽蓄力（远程技能）
        if (data.type === "monster_charge") {
            if (currentScene && monsters[data.monsterId]) {
                showMonsterCharge(data.monsterId, data.chargeTime, data.skill);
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
            // 检查是否是怪物受到的DOT伤害
            if (data.targetId && monsters[data.targetId]) {
                const monster = monsters[data.targetId];
                monster.hp = data.hp;
                monster.maxHp = data.maxHp;
                
                // 更新血条
                if (monster.hpBar && monster.maxHp > 0) {
                    const hpPercent = monster.hp / monster.maxHp;
                    const scale = monster.scaleX || 1;
                    monster.hpBar.width = 32 * scale * Math.max(0, hpPercent);
                }
                
                showFloatingText(monster.x, monster.y - 20, 
                    `-${data.damage} (DoT)`, 0xff6600);
                
                // 显示受伤红色粒子效果（DOT伤害用较少粒子）
                showMonsterHurtParticles(monster.x, monster.y, 5);
            } else if (players[playerId]) {
                // 玩家受到的DOT伤害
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
                
                // 显示受击效果并更新怪物血量
                if (data.targets) {
                    data.targets.forEach(target => {
                        // target 现在是对象 {id, damage, hp, maxHp}
                        const targetId = typeof target === 'object' ? target.id : target;
                        const targetDamage = typeof target === 'object' ? target.damage : data.damage;
                        const monster = monsters[targetId];
                        if (monster) {
                            // 更新怪物血量
                            if (typeof target === 'object') {
                                monster.hp = target.hp;
                                monster.maxHp = target.maxHp;
                                
                                // 更新血条
                                if (monster.hpBar && monster.maxHp > 0) {
                                    const hpPercent = monster.hp / monster.maxHp;
                                    const scale = monster.scaleX || 1;
                                    monster.hpBar.width = 32 * scale * Math.max(0, hpPercent);
                                }
                            }
                            
                            showFloatingText(monster.x, monster.y - 20, 
                                `-${targetDamage}`, 0xff4444);
                            
                            // 显示受伤红色粒子效果
                            showMonsterHurtParticles(monster.x, monster.y);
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
        
        // Buff开始
        if (data.type === "buff_applied") {
            if (players[playerId]) {
                let buffText = data.skillName;
                if (data.attackBonus > 0) buffText += ` 攻击+${data.attackBonus}`;
                if (data.defenseBonus > 0) buffText += ` 防御+${data.defenseBonus}`;
                if (data.speedBonus > 0) buffText += ` 速度+${data.speedBonus}`;
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    buffText, 0x00ff88);
            }
        }
        
        // Buff结束
        if (data.type === "buff_ended") {
            if (players[playerId]) {
                showFloatingText(players[playerId].x, players[playerId].y - 40, 
                    `${data.skillName} 效果结束`, 0xaaaaaa);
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
                
                // 播放魂兽受击动画和受伤粒子
                if (data.targetId && monsters[data.targetId]) {
                    const playerX = players[playerId] ? players[playerId].x : data.x;
                    const playerY = players[playerId] ? players[playerId].y : data.y;
                    playMonsterHitAnimation(monsters[data.targetId], playerX, playerY);
                    
                    // 显示受伤红色粒子效果
                    showMonsterHurtParticles(data.x, data.y, 8);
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
                    // 更新经验值（修复bug：等级降低后经验需求也要更新）
                    if (data.exp !== undefined) playerStats.exp = data.exp;
                    if (data.maxExp !== undefined) playerStats.maxExp = data.maxExp;
                    
                    showFloatingText(players[playerId].x, players[playerId].y - 60, 
                        `等级降至 ${data.newLevel}`, 0xff6666);
                    
                    // 更新背包面板（如果打开）
                    if (inventoryPanel && inventoryPanel.visible) {
                        updateInventoryPanel();
                    }
                }
            }
            
            // 吸收后清除凝魂丹效果
            playerAbsorbPillCount = 0;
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
                    // 凝魂丹特殊提示
                    if (data.absorbPillCount !== undefined) {
                        showFloatingText(players[playerId].x, players[playerId].y - 40, 
                            `服用凝魂丹 吸收率+${data.absorbBonus}%`, 0x00ffff);
                        // 更新本地凝魂丹计数
                        playerAbsorbPillCount = data.absorbPillCount;
                    } else {
                        showFloatingText(players[playerId].x, players[playerId].y - 40, 
                            `购买 ${data.itemName} -${data.price}💰`, 0x00ff00);
                    }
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
        
        // 变身状态
        if (data.type === "transform_status") {
            isTransformed = data.isTransformed;
            
            // 更新玩家属性（变身加成）
            if (data.stats) {
                playerStats.attack = data.stats.attack;
                playerStats.defense = data.stats.defense;
                if (data.stats.speed !== undefined) {
                    playerStats.speed = data.stats.speed;
                }
                if (data.stats.mp !== undefined) {
                    playerStats.mp = data.stats.mp;
                    updateMpBar();
                }
                if (data.stats.maxHp !== undefined) {
                    playerStats.maxHp = data.stats.maxHp;
                }
                if (data.stats.hp !== undefined) {
                    playerStats.hp = data.stats.hp;
                    updateHpBar();
                }
            }
            
            // 更新按钮状态
            if (transformBtn) {
                const spiritName = playerStats.soulSpirit?.name || '兽';
                if (data.isTransformed) {
                    transformBtn.setStyle({ backgroundColor: '#FF4500' });
                    transformBtn.setText(`🔥 ${spiritName}附体`);
                    showFloatingText(players[playerId].x, players[playerId].y - 40, 
                        `${spiritName}附体!`, 0xFF4500);
                    
                    // 创建变身特效
                    createTransformEffect();
                } else {
                    transformBtn.setStyle({ backgroundColor: '#8B0000' });
                    transformBtn.setText('🐺 变身');
                    
                    // 根据原因显示不同提示
                    if (data.reason === 'mp_depleted') {
                        showFloatingText(players[playerId].x, players[playerId].y - 40, 
                            'MP耗尽，变身解除', 0xff6666);
                    } else {
                        showFloatingText(players[playerId].x, players[playerId].y - 40, 
                            '解除变身', 0x888888);
                    }
                    
                    // 移除变身特效
                    removeTransformEffect();
                }
            }
            
            updateUI();
        }
        
        // 其他玩家变身状态变化
        if (data.type === "player_transform") {
            const otherPlayer = players[data.playerId];
            if (otherPlayer && data.playerId !== playerId) {
                if (data.isTransformed) {
                    // 创建变身特效
                    createTransformEffectForPlayer(otherPlayer, data.spiritId);
                } else {
                    // 移除变身特效
                    removeTransformEffectForPlayer(otherPlayer);
                }
            }
        }
        
        // 变身MP消耗
        if (data.type === "transform_mp_drain") {
            playerStats.mp = data.mp;
            playerStats.maxMp = data.maxMp;
            updateMpBar();
        }
        
        // 玩家翻滚
        if (data.type === "player_dodge") {
            const dodgePlayer = players[data.playerId];
            if (dodgePlayer) {
                // 更新位置
                dodgePlayer.x = data.x;
                dodgePlayer.y = data.y;
                
                // 保存当前缩放（竞技场内是2倍）
                const currentScale = (inArena && arenaState === 'fighting') ? 2 : 1;
                
                // 播放翻滚动画效果
                if (currentScene) {
                    currentScene.tweens.add({
                        targets: dodgePlayer,
                        scaleX: currentScale * 0.8,
                        scaleY: currentScale * 0.8,
                        alpha: 0.7,
                        duration: 150,
                        yoyo: true,
                        onComplete: () => {
                            dodgePlayer.setScale(currentScale);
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
        
        // === 交易系统消息 ===
        
        // 收到交易请求
        if (data.type === "trade_request") {
            showTradeRequestPopup(data.fromPlayerId, data.fromNickname);
        }
        
        // 交易请求被拒绝
        if (data.type === "trade_rejected") {
            tradeState = null;
            tradeTargetId = null;
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `${data.targetNickname} 拒绝了交易请求`, 0xff6666);
        }
        
        // 交易请求超时
        if (data.type === "trade_timeout") {
            tradeState = null;
            tradeTargetId = null;
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                '交易请求超时', 0xff6666);
        }
        
        // 交易开始
        if (data.type === "trade_start") {
            tradeState = 'trading';
            tradeTargetId = data.targetPlayerId;
            tradeTargetNickname = data.targetNickname;
            myTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
            theirTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
            myTradeConfirmed = false;
            theirTradeConfirmed = false;
            
            createTradePanel();
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `与 ${tradeTargetNickname} 开始交易`, 0x4169E1);
        }
        
        // 对方更新了交易内容
        if (data.type === "trade_update") {
            updateTheirTradeOffer(data.offer);
            resetConfirmStatus();
        }
        
        // 确认状态更新
        if (data.type === "trade_confirm_status") {
            updateTradeConfirmStatus(data.myConfirmed, data.theirConfirmed);
        }
        
        // 交易完成
        if (data.type === "trade_complete") {
            playerInventory = data.inventory;
            closeTrade();
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                '交易完成!', 0x00ff00);
            
            // 更新背包UI
            if (inventoryPanel && inventoryPanel.visible) {
                updateInventoryPanel();
            }
        }
        
        // 交易取消
        if (data.type === "trade_cancelled") {
            closeTrade();
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                data.reason || '交易已取消', 0xff6666);
        }
        
        // 交易错误
        if (data.type === "trade_error") {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                data.message, 0xff0000);
        }
        
        // === 竞技场消息处理 ===
        
        // 竞技场战绩
        if (data.type === "arena_records") {
            showArenaRecordsPanel(data.records);
        }
        
        // 竞技场创建成功
        if (data.type === "arena_created") {
            inArena = true;
            arenaRoomId = data.roomId;
            arenaTeam = data.team;
            arenaIsHost = true;
            arenaMap = data.arenaMap;
            arenaState = 'waiting';
            showArenaLobby(data.onlinePlayers, data.redTeam, data.blueTeam, true);
        }
        
        // 竞技场加入成功
        if (data.type === "arena_joined") {
            inArena = true;
            arenaRoomId = data.roomId;
            arenaTeam = data.team;
            arenaIsHost = data.isHost;
            arenaMap = data.arenaMap;
            arenaState = 'waiting';
            showArenaLobby(data.onlinePlayers, data.redTeam, data.blueTeam, data.isHost);
        }
        
        // 收到竞技场邀请
        if (data.type === "arena_invite") {
            showArenaInvitePopup(data.roomId, data.hostName, data.hostLevel);
        }
        
        // 邀请已发送
        if (data.type === "arena_invite_sent") {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `已邀请 ${data.targetName}`, 0x00ff00);
        }
        
        // 邀请被拒绝
        if (data.type === "arena_invite_declined") {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `${data.playerName} 拒绝了邀请`, 0xff6666);
        }
        
        // 玩家加入竞技场
        if (data.type === "arena_player_joined") {
            updateArenaLobbyTeams(data.redTeam, data.blueTeam);
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `${data.playerName} 加入了竞技场`, 0x00ff00);
        }
        
        // 玩家离开竞技场
        if (data.type === "arena_player_left") {
            updateArenaLobbyTeams(data.redTeam, data.blueTeam);
            if (data.newHostId === playerId) {
                arenaIsHost = true;
                updateArenaHostUI();
            }
        }
        
        // 队伍变更
        if (data.type === "arena_team_changed") {
            updateArenaLobbyTeams(data.redTeam, data.blueTeam);
        }
        
        // 成为房主
        if (data.type === "arena_host_changed") {
            arenaIsHost = data.isHost;
            updateArenaHostUI();
        }
        
        // 战斗开始
        if (data.type === "arena_fight_start") {
            arenaState = 'fighting';
            arenaPlayers = data.arenaPlayers;
            startArenaFight();
        }
        
        // 竞技场内玩家移动
        if (data.type === "arena_player_move") {
            if (arenaPlayers[data.playerId]) {
                arenaPlayers[data.playerId].x = data.x;
                arenaPlayers[data.playerId].y = data.y;
            }
        }
        
        // 竞技场内攻击
        if (data.type === "arena_attack") {
            if (arenaPlayers[data.targetId]) {
                arenaPlayers[data.targetId].hp = data.targetHp;
            }
            // 如果自己被攻击，更新自己的HP显示
            if (data.targetId === playerId) {
                playerStats.hp = data.targetHp;
                updateUI();
            }
            // 显示伤害数字
            if (currentScene && arenaPlayers[data.targetId]) {
                showFloatingText(arenaPlayers[data.targetId].x, arenaPlayers[data.targetId].y - 20, 
                    `-${data.damage}`, 0xff0000);
            }
        }
        
        // 竞技场内技能
        if (data.type === "arena_skill") {
            // 显示技能弹丸特效
            if (currentScene && data.skill && data.angle !== undefined) {
                const isProjectile = data.skill.visual === 'projectile' || (data.skill.range && data.skill.range > 100);
                if (isProjectile) {
                    // 显示弹丸
                    showArenaProjectile(data.casterX, data.casterY, data.angle, data.skill);
                } else {
                    // 显示范围技能特效
                    showSkillCastEffect(data.casterX, data.casterY, data.skill);
                }
            }
            
            for (let hit of data.hitTargets) {
                if (arenaPlayers[hit.targetId]) {
                    arenaPlayers[hit.targetId].hp = hit.targetHp;
                }
                // 如果自己被技能击中，更新HP
                if (hit.targetId === playerId) {
                    playerStats.hp = hit.targetHp;
                    updateUI();
                }
                // 显示伤害数字
                if (currentScene && arenaPlayers[hit.targetId]) {
                    showFloatingText(arenaPlayers[hit.targetId].x, arenaPlayers[hit.targetId].y - 20, 
                        `-${hit.damage}`, 0xff6600);
                }
            }
        }
        
        // 玩家被击败
        if (data.type === "arena_player_defeated") {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                `${data.killerName} 击败了 ${data.defeatedName}!`, 0xffff00);
        }
        
        // 比赛结束
        if (data.type === "arena_match_end") {
            arenaState = 'ended';
            showArenaMatchResult(data.winningTeam);
        }
        
        // 返回主世界
        if (data.type === "arena_return_world") {
            inArena = false;
            arenaRoomId = null;
            arenaTeam = null;
            arenaIsHost = false;
            arenaState = 'waiting';
            arenaPlayers = {};
            closeArenaUI();
            
            // 恢复位置和状态
            if (players[playerId]) {
                players[playerId].x = data.x;
                players[playerId].y = data.y;
            }
            playerStats = data.stats;
            updateUI();
        }
        
        // 离开竞技场
        if (data.type === "arena_left") {
            inArena = false;
            arenaRoomId = null;
            arenaTeam = null;
            arenaIsHost = false;
            arenaState = 'waiting';
            arenaPlayers = {};
            closeArenaUI();
        }
        
        // 竞技场错误
        if (data.type === "arena_error") {
            showFloatingText(players[playerId].x, players[playerId].y - 40, 
                data.message, 0xff0000);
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
    
    // 绘制武魂斗魂场入口（城镇右上角）
    const arenaX = 500, arenaY = -700;
    const arenaW = 200, arenaH = 200;
    
    // 竞技场地面
    graphics.fillStyle(0x4a0080, 0.6);
    graphics.fillRect(arenaX, arenaY, arenaW, arenaH);
    
    // 竞技场边框（紫色）
    graphics.lineStyle(3, 0x9932cc, 1);
    graphics.strokeRect(arenaX, arenaY, arenaW, arenaH);
    
    // 绘制小房子
    const houseX = arenaX + 60, houseY = arenaY + 40;
    // 房子主体
    graphics.fillStyle(0x8b4513, 1);
    graphics.fillRect(houseX, houseY + 30, 80, 60);
    // 房顶
    graphics.fillStyle(0x800000, 1);
    graphics.fillTriangle(houseX - 10, houseY + 30, houseX + 40, houseY, houseX + 90, houseY + 30);
    // 门
    graphics.fillStyle(0x4a2500, 1);
    graphics.fillRect(houseX + 30, houseY + 50, 20, 40);
    
    // 竞技场标题
    scene.add.text(arenaX + arenaW / 2, arenaY + 130, '⚔️ 斗魂场', {
        fontSize: '20px',
        fill: '#ffd700',
        stroke: '#000',
        strokeThickness: 4
    }).setOrigin(0.5).setDepth(-39);
    
    // 绘制战绩牌子
    const signX = arenaX + 160, signY = arenaY + 60;
    // 牌子杆
    graphics.fillStyle(0x8b4513, 1);
    graphics.fillRect(signX + 12, signY + 30, 6, 40);
    // 牌子
    graphics.fillStyle(0xdeb887, 1);
    graphics.fillRect(signX, signY, 30, 35);
    graphics.lineStyle(2, 0x8b4513, 1);
    graphics.strokeRect(signX, signY, 30, 35);
    
    scene.add.text(signX + 15, signY + 17, '📜', {
        fontSize: '16px'
    }).setOrigin(0.5).setDepth(-39);
    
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
    // 竞技场内不显示怪物
    if (inArena && arenaState === 'fighting') {
        // 隐藏所有怪物
        for (let mid in monsters) {
            if (monsters[mid]) {
                monsters[mid].setVisible(false);
                if (monsters[mid].levelText) monsters[mid].levelText.setVisible(false);
                if (monsters[mid].hpBar) monsters[mid].hpBar.setVisible(false);
                if (monsters[mid].hpBg) monsters[mid].hpBg.setVisible(false);
            }
        }
        return;
    }
    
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
        
        // 技能图标（占位符）
        const icon = scene.add.text(0, 0, '?', {
            fontSize: '28px',
            fill: '#666',
            fontStyle: 'bold'
        }).setOrigin(0.5);
        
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
        
        // 添加到容器
        container.add([bg, icon, cooldownMask, cooldownText, mpCostText, keyText]);
        
        // 创建独立的透明交互层（不在容器内，直接放在场景中）
        const hitArea = scene.add.rectangle(x, y, skillSize, skillSize, 0xffffff, 0);
        hitArea.setScrollFactor(0);
        hitArea.setDepth(1001); // 比容器高一层
        hitArea.setInteractive({ useHandCursor: true });
        
        // 保存引用
        skillButtons.push({
            container: container,
            bg: bg,
            icon: icon,
            cooldownMask: cooldownMask,
            cooldownText: cooldownText,
            mpCostText: mpCostText,
            keyText: keyText,
            hitArea: hitArea,
            skill: null,
            index: i
        });
        
        // 设置交互事件
        hitArea.on('pointerdown', () => {
            const btn = skillButtons[i];
            if (btn.skill) {
                useSkill(i);
            }
        });
        
        hitArea.on('pointerover', () => {
            if (skillButtons[i].skill) {
                bg.setStrokeStyle(3, 0xffffff);
            }
        });
        
        hitArea.on('pointerout', () => {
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
    
    // 变身按钮（修炼按钮上方，仅兽武魂可用）
    transformBtn = scene.add.text(
        skillBarStartX + totalWidth + 20,
        skillBarBottomY - skillSize - 50,
        '🐺 变身',
        {
            fontSize: '14px',
            fill: '#fff',
            backgroundColor: '#8B0000',
            padding: { x: 8, y: 15 }
        }
    )
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(1000)
        .setInteractive();
    
    // 初始隐藏，等确认是兽武魂后再显示
    transformBtn.setVisible(false);
    
    transformBtn.on('pointerdown', () => {
        toggleTransform();
    });
    
    // 保存引用
    scene.transformBtn = transformBtn;
    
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

// 切换变身状态
function toggleTransform() {
    // 检查是否是兽武魂
    if (!playerStats.soulSpirit || playerStats.soulSpirit.type !== 'beast') {
        showFloatingText(players[playerId]?.x || 0, (players[playerId]?.y || 0) - 40, 
            '只有兽武魂才能变身', 0xff6666);
        return;
    }
    
    // 修炼中不能变身
    if (isTraining) {
        showFloatingText(players[playerId]?.x || 0, (players[playerId]?.y || 0) - 40, 
            '修炼中无法变身', 0xff6666);
        return;
    }
    
    // 濒死状态不能变身
    if (isDying) {
        showFloatingText(players[playerId]?.x || 0, (players[playerId]?.y || 0) - 40, 
            '濒死状态无法变身', 0xff6666);
        return;
    }
    
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'toggle_transform'
        }));
    }
}

// 创建变身特效
function createTransformEffect() {
    if (!currentScene || !playerId || !players[playerId]) return;
    
    // 移除旧特效
    removeTransformEffect();
    
    const player = players[playerId];
    const spiritId = playerStats.soulSpirit?.id || 'wolf';
    
    // 创建变身特效容器
    transformEffect = currentScene.add.container(player.x, player.y);
    transformEffect.setDepth(player.depth + 10);
    
    // 1. 兽魂虚影（大头照半透明显示在玩家上方）
    const beastImageKey = `beast_${spiritId}`;
    let beastShadow = null;
    
    if (currentScene.textures.exists(beastImageKey)) {
        beastShadow = currentScene.add.image(0, -60, beastImageKey);
        beastShadow.setScale(0.15);
        beastShadow.setAlpha(0.6);
        beastShadow.setTint(getBeastTint(spiritId));
        transformEffect.add(beastShadow);
        
        // 兽魂虚影呼吸动画
        currentScene.tweens.add({
            targets: beastShadow,
            scaleX: 0.18,
            scaleY: 0.18,
            alpha: 0.8,
            duration: 1000,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });
    }
    
    // 2. 能量光环（围绕玩家旋转）
    const auraGraphics = currentScene.add.graphics();
    const auraColor = getBeastAuraColor(spiritId);
    auraGraphics.lineStyle(3, auraColor, 0.7);
    auraGraphics.strokeCircle(0, 0, 40);
    transformEffect.add(auraGraphics);
    
    // 光环旋转和脉冲
    let auraAngle = 0;
    let auraPulse = 0;
    transformEffect.auraTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            auraAngle += 0.1;
            auraPulse += 0.15;
            const pulseScale = 1 + Math.sin(auraPulse) * 0.1;
            auraGraphics.clear();
            auraGraphics.lineStyle(3, auraColor, 0.5 + Math.sin(auraPulse) * 0.3);
            auraGraphics.strokeCircle(0, 0, 40 * pulseScale);
            // 添加内圈
            auraGraphics.lineStyle(2, auraColor, 0.3);
            auraGraphics.strokeCircle(0, 0, 25 * pulseScale);
        },
        loop: true
    });
    
    // 3. 能量粒子（从玩家身上飘出）
    transformEffect.particleTimer = currentScene.time.addEvent({
        delay: 200,
        callback: () => {
            if (!transformEffect || !transformEffect.active) return;
            
            const angle = Math.random() * Math.PI * 2;
            const distance = 20 + Math.random() * 20;
            const startX = Math.cos(angle) * distance;
            const startY = Math.sin(angle) * distance;
            
            const particle = currentScene.add.circle(
                player.x + startX, 
                player.y + startY, 
                3 + Math.random() * 3, 
                auraColor, 
                0.8
            );
            particle.setDepth(player.depth + 5);
            
            // 粒子上升消散
            currentScene.tweens.add({
                targets: particle,
                y: particle.y - 40 - Math.random() * 30,
                alpha: 0,
                scale: 0.3,
                duration: 800 + Math.random() * 400,
                ease: 'Quad.easeOut',
                onComplete: () => particle.destroy()
            });
        },
        loop: true
    });
    
    // 4. 变身文字
    const transformText = currentScene.add.text(0, 45, `${playerStats.soulSpirit.name}附体`, {
        fontSize: '12px',
        fill: '#FFD700',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5);
    transformEffect.add(transformText);
    
    // 文字闪烁
    currentScene.tweens.add({
        targets: transformText,
        alpha: 0.5,
        duration: 500,
        yoyo: true,
        repeat: -1
    });
    
    // 5. 玩家放大效果
    if (player.setScale) {
        currentScene.tweens.add({
            targets: player,
            scaleX: 1.3,
            scaleY: 1.3,
            duration: 300,
            ease: 'Back.easeOut'
        });
    }
    
    // 6. 变身爆发特效（一次性）
    createTransformBurstEffect(player.x, player.y, auraColor);
}

// 获取兽武魂对应的色调
function getBeastTint(spiritId) {
    const tints = {
        wolf: 0x88ff88,   // 绿色（木属性）
        tiger: 0xff8844,  // 橙红色（火属性）
        bear: 0xaa8866,   // 土黄色（土属性）
        dragon: 0xff4444  // 红色（火属性）
    };
    return tints[spiritId] || 0xffffff;
}

// 获取兽武魂光环颜色
function getBeastAuraColor(spiritId) {
    const colors = {
        wolf: 0x44ff44,   // 绿色
        tiger: 0xff6600,  // 橙色
        bear: 0xcc9933,   // 金色
        dragon: 0xff0000  // 红色
    };
    return colors[spiritId] || 0xffffff;
}

// 变身爆发特效
function createTransformBurstEffect(x, y, color) {
    if (!currentScene) return;
    
    // 中心闪光
    const flash = currentScene.add.circle(x, y, 10, color, 1);
    flash.setDepth(2000);
    
    currentScene.tweens.add({
        targets: flash,
        radius: 80,
        alpha: 0,
        duration: 400,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy()
    });
    
    // 能量环扩散
    for (let i = 0; i < 3; i++) {
        const ring = currentScene.add.circle(x, y, 20, color, 0);
        ring.setStrokeStyle(3 - i, color, 0.8 - i * 0.2);
        ring.setDepth(1999);
        
        currentScene.tweens.add({
            targets: ring,
            radius: 60 + i * 20,
            alpha: 0,
            duration: 500 + i * 100,
            delay: i * 100,
            ease: 'Quad.easeOut',
            onComplete: () => ring.destroy()
        });
    }
    
    // 粒子爆发
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const particle = currentScene.add.circle(x, y, 5, color, 1);
        particle.setDepth(2000);
        
        const targetX = x + Math.cos(angle) * 80;
        const targetY = y + Math.sin(angle) * 80;
        
        currentScene.tweens.add({
            targets: particle,
            x: targetX,
            y: targetY,
            alpha: 0,
            scale: 0.3,
            duration: 400,
            ease: 'Quad.easeOut',
            onComplete: () => particle.destroy()
        });
    }
}

// 移除变身特效
function removeTransformEffect() {
    if (transformEffect) {
        // 停止定时器
        if (transformEffect.auraTimer) {
            transformEffect.auraTimer.destroy();
        }
        if (transformEffect.particleTimer) {
            transformEffect.particleTimer.destroy();
        }
        transformEffect.destroy();
        transformEffect = null;
    }
    
    // 恢复玩家大小
    if (playerId && players[playerId]) {
        const player = players[playerId];
        if (player.setScale && currentScene) {
            currentScene.tweens.add({
                targets: player,
                scaleX: 1,
                scaleY: 1,
                duration: 300,
                ease: 'Back.easeIn'
            });
        }
    }
}

// 更新变身特效位置
function updateTransformEffectPosition() {
    if (transformEffect && playerId && players[playerId]) {
        transformEffect.x = players[playerId].x;
        transformEffect.y = players[playerId].y;
    }
    
    // 更新其他玩家的变身特效位置
    for (let pid in players) {
        if (pid !== playerId && players[pid].transformEffect) {
            players[pid].transformEffect.x = players[pid].x;
            players[pid].transformEffect.y = players[pid].y;
        }
    }
}

// 为其他玩家创建变身特效
function createTransformEffectForPlayer(player, spiritId) {
    if (!currentScene || !player) return;
    
    // 移除旧特效
    if (player.transformEffect) {
        if (player.transformEffect.auraTimer) player.transformEffect.auraTimer.destroy();
        if (player.transformEffect.particleTimer) player.transformEffect.particleTimer.destroy();
        player.transformEffect.destroy();
    }
    
    // 创建变身特效容器
    player.transformEffect = currentScene.add.container(player.x, player.y);
    player.transformEffect.setDepth(player.depth + 10);
    
    const auraColor = getBeastAuraColor(spiritId);
    
    // 能量光环
    const auraGraphics = currentScene.add.graphics();
    auraGraphics.lineStyle(3, auraColor, 0.7);
    auraGraphics.strokeCircle(0, 0, 40);
    player.transformEffect.add(auraGraphics);
    
    // 光环动画
    let auraPulse = 0;
    player.transformEffect.auraTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            auraPulse += 0.15;
            const pulseScale = 1 + Math.sin(auraPulse) * 0.1;
            auraGraphics.clear();
            auraGraphics.lineStyle(3, auraColor, 0.5 + Math.sin(auraPulse) * 0.3);
            auraGraphics.strokeCircle(0, 0, 40 * pulseScale);
        },
        loop: true
    });
    
    // 玩家放大
    if (player.setScale) {
        currentScene.tweens.add({
            targets: player,
            scaleX: 1.3,
            scaleY: 1.3,
            duration: 300,
            ease: 'Back.easeOut'
        });
    }
    
    // 爆发特效
    createTransformBurstEffect(player.x, player.y, auraColor);
}

// 移除其他玩家的变身特效
function removeTransformEffectForPlayer(player) {
    if (!player) return;
    
    if (player.transformEffect) {
        if (player.transformEffect.auraTimer) player.transformEffect.auraTimer.destroy();
        if (player.transformEffect.particleTimer) player.transformEffect.particleTimer.destroy();
        player.transformEffect.destroy();
        player.transformEffect = null;
    }
    
    // 恢复大小
    if (player.setScale && currentScene) {
        currentScene.tweens.add({
            targets: player,
            scaleX: 1,
            scaleY: 1,
            duration: 300,
            ease: 'Back.easeIn'
        });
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
    
    // 更新其他玩家的修炼特效位置
    for (let pid in players) {
        if (pid !== playerId && players[pid].trainingEffect) {
            players[pid].trainingEffect.x = players[pid].x;
            players[pid].trainingEffect.y = players[pid].y;
        }
    }
}

// 为其他玩家创建修炼特效
function createTrainingEffectForPlayer(player) {
    if (!currentScene || !player) return;
    
    // 移除旧特效
    if (player.trainingEffect) {
        player.trainingEffect.destroy();
    }
    
    // 创建修炼光环容器
    player.trainingEffect = currentScene.add.container(player.x, player.y);
    player.trainingEffect.setDepth(player.depth - 1);
    
    // 内圈光环
    const innerCircle = currentScene.add.graphics();
    innerCircle.lineStyle(2, 0x9370DB, 0.8);
    innerCircle.strokeCircle(0, 0, 40);
    player.trainingEffect.add(innerCircle);
    
    // 外圈光环
    const outerCircle = currentScene.add.graphics();
    outerCircle.lineStyle(2, 0x6B4423, 0.6);
    outerCircle.strokeCircle(0, 0, 55);
    player.trainingEffect.add(outerCircle);
    
    // 旋转的符文
    const runeText = currentScene.add.text(0, -48, '☯', {
        fontSize: '16px',
        fill: '#9370DB'
    }).setOrigin(0.5);
    player.trainingEffect.add(runeText);
    
    // 底部文字
    const meditateText = currentScene.add.text(0, 50, '修炼中...', {
        fontSize: '12px',
        fill: '#9370DB',
        fontStyle: 'bold'
    }).setOrigin(0.5);
    player.trainingEffect.add(meditateText);
    
    // 旋转动画
    currentScene.tweens.add({
        targets: player.trainingEffect,
        angle: 360,
        duration: 8000,
        repeat: -1,
        ease: 'Linear'
    });
    
    // 呼吸效果
    currentScene.tweens.add({
        targets: player.trainingEffect,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 2000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
    });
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
// 根据技能槽位获取固定冷却时间（毫秒）
// 1技能最短，10技能最长，平衡性设计
const SKILL_SLOT_COOLDOWNS = [
    2000,   // 1技能: 2秒 - 基础技能，频繁使用
    3000,   // 2技能: 3秒
    4000,   // 3技能: 4秒
    5000,   // 4技能: 5秒
    10000,   // 5技能: 10秒 - 中级技能
    12000,   // 6技能: 12秒
    15000,  // 7技能: 15秒
    20000,  // 8技能: 20秒 - 高级技能
    30000,  // 9技能: 30秒
    60000   // 10技能: 60秒 - 终极技能
];

function getSkillCooldown(slotIndex) {
    return SKILL_SLOT_COOLDOWNS[slotIndex] || 3000;
}

function updateSkillCooldown(index) {
    const btn = skillButtons[index];
    if (!btn || !btn.skill) return;
    
    const skill = btn.skill;
    const skillId = skill.id;
    const lastUseTime = skillCooldowns[skillId] || 0;
    const now = Date.now();
    const cooldown = getSkillCooldown(index); // 使用槽位固定冷却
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
    
    // 检查冷却（使用槽位固定冷却）
    const lastUseTime = skillCooldowns[skillId] || 0;
    const now = Date.now();
    const cooldown = getSkillCooldown(index);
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
    
    // 竞技场内使用竞技场技能消息
    const msgType = (inArena && arenaState === 'fighting') ? 'arena_skill' : 'use_skill';
    
    socket.send(JSON.stringify({
        type: msgType,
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
    
    // 竞技场内使用竞技场技能消息
    const msgType = (inArena && arenaState === 'fighting') ? 'arena_skill' : 'use_skill';
    
    // 发送技能使用请求
    socket.send(JSON.stringify({
        type: msgType,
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
    if (isDying) return; // 濒死状态不能攻击

    lastAttackTime = now;
    const player = players[playerId];
    const attackRange = getAttackRange();

    // 竞技场内攻击其他玩家
    if (inArena && arenaState === 'fighting') {
        let targetEnemy = null;
        let minDist = attackRange + 30;
        
        for (let pid in arenaPlayers) {
            if (pid === playerId) continue;
            const ap = arenaPlayers[pid];
            if (ap.team === arenaTeam || ap.hp <= 0) continue;
            
            const dist = Phaser.Math.Distance.Between(player.x, player.y, ap.x, ap.y);
            if (dist < minDist) {
                minDist = dist;
                targetEnemy = pid;
            }
        }
        
        if (targetEnemy && socket && socket.readyState === WebSocket.OPEN) {
            const targetX = arenaPlayers[targetEnemy].x;
            const targetY = arenaPlayers[targetEnemy].y;
            
            // 播放武器挥动动画
            playWeaponSwingAnimation(player, targetX, targetY);
            
            // 发送竞技场攻击
            socket.send(JSON.stringify({
                type: "arena_attack",
                targetId: targetEnemy
            }));
            
            // 显示攻击特效
            showAttackEffect(player.x, player.y, targetX, targetY);
        }
        return;
    }

    // 主世界攻击怪物
    let targetMonster = null;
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
    if (isDying) return; // 濒死状态不能攻击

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
   魂兽受伤红色粒子效果
========================= */
function showMonsterHurtParticles(x, y, count = 12) {
    if (!currentScene) return;
    
    for (let i = 0; i < count; i++) {
        // 随机角度和速度
        const angle = Math.random() * Math.PI * 2;
        const speed = 30 + Math.random() * 50;
        const size = 2 + Math.random() * 3;
        
        // 创建红色粒子
        const particle = currentScene.add.circle(x, y, size, 0xff0000, 0.9);
        particle.setDepth(550);
        
        // 粒子向外飞散
        const targetX = x + Math.cos(angle) * speed;
        const targetY = y + Math.sin(angle) * speed;
        
        currentScene.tweens.add({
            targets: particle,
            x: targetX,
            y: targetY - 10, // 稍微向上
            alpha: 0,
            scale: 0.3,
            duration: 300 + Math.random() * 200,
            ease: 'Power2',
            onComplete: () => {
                if (particle && particle.active) particle.destroy();
            }
        });
    }
    
    // 添加一个闪烁的红色光晕
    const glow = currentScene.add.circle(x, y, 20, 0xff0000, 0.4);
    glow.setDepth(549);
    
    currentScene.tweens.add({
        targets: glow,
        scale: 1.5,
        alpha: 0,
        duration: 200,
        onComplete: () => {
            if (glow && glow.active) glow.destroy();
        }
    });
}

/* =========================
   魂兽死亡特效
========================= */
function showMonsterDeathEffect(x, y, scale = 1, level = 10) {
    if (!currentScene) return;
    
    // 根据等级决定特效强度
    const intensity = Math.min(2, 0.5 + level / 50); // 0.5-2.0
    const particleCount = Math.floor(15 + level / 5); // 15-35个粒子
    
    // 颜色根据等级变化（低级偏黄，高级偏紫红）
    const baseColor = level < 30 ? 0xffaa00 : (level < 60 ? 0xff6600 : (level < 90 ? 0xff00ff : 0xff0000));
    
    // 1. 闪光效果
    const flash = currentScene.add.circle(x, y, 30 * scale, 0xffffff, 0.9);
    flash.setDepth(600);
    currentScene.tweens.add({
        targets: flash,
        scale: 2.5 * intensity,
        alpha: 0,
        duration: 200,
        onComplete: () => { if (flash && flash.active) flash.destroy(); }
    });
    
    // 2. 爆炸光环
    const ring = currentScene.add.circle(x, y, 20 * scale, baseColor, 0);
    ring.setStrokeStyle(4, baseColor, 1);
    ring.setDepth(599);
    currentScene.tweens.add({
        targets: ring,
        scale: 3 * intensity,
        alpha: 0,
        duration: 400,
        onComplete: () => { if (ring && ring.active) ring.destroy(); }
    });
    
    // 3. 粒子爆散
    for (let i = 0; i < particleCount; i++) {
        const angle = (i / particleCount) * Math.PI * 2 + Math.random() * 0.3;
        const speed = (40 + Math.random() * 60) * intensity;
        const size = (3 + Math.random() * 4) * scale;
        const color = Phaser.Display.Color.Interpolate.ColorWithColor(
            Phaser.Display.Color.ValueToColor(baseColor),
            Phaser.Display.Color.ValueToColor(0xffff00),
            100,
            Math.floor(Math.random() * 100)
        );
        const particleColor = Phaser.Display.Color.GetColor(color.r, color.g, color.b);
        
        const particle = currentScene.add.circle(x, y, size, particleColor, 0.9);
        particle.setDepth(598);
        
        const targetX = x + Math.cos(angle) * speed;
        const targetY = y + Math.sin(angle) * speed - 20; // 稍微向上
        
        currentScene.tweens.add({
            targets: particle,
            x: targetX,
            y: targetY,
            alpha: 0,
            scale: 0.2,
            duration: 400 + Math.random() * 300,
            ease: 'Power2',
            onComplete: () => { if (particle && particle.active) particle.destroy(); }
        });
    }
    
    // 4. 灵魂升腾效果（向上飘散的光点）
    for (let i = 0; i < 8; i++) {
        const offsetX = (Math.random() - 0.5) * 40 * scale;
        const soul = currentScene.add.circle(x + offsetX, y, 4, 0xaaffff, 0.8);
        soul.setDepth(597);
        
        currentScene.tweens.add({
            targets: soul,
            y: y - 80 - Math.random() * 40,
            x: x + offsetX + (Math.random() - 0.5) * 30,
            alpha: 0,
            scale: 0.3,
            duration: 600 + Math.random() * 400,
            delay: i * 50,
            ease: 'Power1',
            onComplete: () => { if (soul && soul.active) soul.destroy(); }
        });
    }
    
    // 5. 地面冲击波（高等级魂兽）
    if (level >= 50) {
        const shockwave = currentScene.add.circle(x, y + 10, 10, 0x000000, 0);
        shockwave.setStrokeStyle(2, 0x888888, 0.6);
        shockwave.setDepth(400);
        
        currentScene.tweens.add({
            targets: shockwave,
            scaleX: 4 * intensity,
            scaleY: 1.5 * intensity,
            alpha: 0,
            duration: 500,
            onComplete: () => { if (shockwave && shockwave.active) shockwave.destroy(); }
        });
    }
}

/* =========================
   魂兽蓄力条（远程技能）
========================= */
function showMonsterCharge(monsterId, chargeTime, skill) {
    if (!currentScene || !monsters[monsterId]) return;
    
    const monster = monsters[monsterId];
    const elementColors = {
        fire: 0xff4400,
        water: 0x4444ff,
        wood: 0x44ff44,
        earth: 0xaa8844,
        metal: 0xcccccc
    };
    
    const color = elementColors[skill?.element] || 0xff8800;
    
    // 创建蓄力条背景
    const barWidth = 40;
    const barHeight = 6;
    const barBg = currentScene.add.graphics();
    barBg.setDepth(600);
    
    // 创建蓄力条填充
    const barFill = currentScene.add.graphics();
    barFill.setDepth(601);
    
    // 显示技能名称
    const skillName = currentScene.add.text(0, 0, skill?.name || '蓄力', {
        fontSize: '12px',
        fill: '#ffff00',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5).setDepth(602);
    
    // 蓄力粒子效果
    let particles = [];
    
    let progress = 0;
    const step = 1 / (chargeTime / 50);
    
    const chargeTimer = currentScene.time.addEvent({
        delay: 50,
        callback: () => {
            if (!monsters[monsterId]) {
                // 怪物已死亡，清理
                chargeTimer.destroy();
                if (barBg && barBg.active) barBg.destroy();
                if (barFill && barFill.active) barFill.destroy();
                if (skillName && skillName.active) skillName.destroy();
                particles.forEach(p => p && p.active && p.destroy());
                return;
            }
            
            const m = monsters[monsterId];
            const x = m.x;
            const y = m.y - 50; // 在怪物头顶
            
            progress = Math.min(progress + step, 1);
            
            // 更新背景
            barBg.clear();
            barBg.fillStyle(0x000000, 0.7);
            barBg.fillRect(x - barWidth/2 - 2, y - barHeight/2 - 2, barWidth + 4, barHeight + 4);
            barBg.lineStyle(1, 0xffffff, 0.5);
            barBg.strokeRect(x - barWidth/2 - 2, y - barHeight/2 - 2, barWidth + 4, barHeight + 4);
            
            // 更新填充
            barFill.clear();
            barFill.fillStyle(color, 0.9);
            barFill.fillRect(x - barWidth/2, y - barHeight/2, barWidth * progress, barHeight);
            
            // 更新技能名称位置
            skillName.setPosition(x, y - 15);
            
            // 添加蓄力粒子
            if (Math.random() < 0.4) {
                const angle = Math.random() * Math.PI * 2;
                const dist = 20 + Math.random() * 15;
                const particle = currentScene.add.circle(
                    m.x + Math.cos(angle) * dist,
                    m.y + Math.sin(angle) * dist,
                    2 + Math.random() * 2,
                    color, 0.8
                ).setDepth(599);
                particles.push(particle);
                
                // 粒子向怪物中心移动
                currentScene.tweens.add({
                    targets: particle,
                    x: m.x,
                    y: m.y,
                    alpha: 0,
                    scale: 0.3,
                    duration: 300,
                    onComplete: () => {
                        if (particle && particle.active) particle.destroy();
                    }
                });
            }
        },
        repeat: Math.floor(chargeTime / 50)
    });
    
    // 蓄力结束后销毁
    currentScene.time.delayedCall(chargeTime + 100, () => {
        chargeTimer.destroy();
        if (barBg && barBg.active) barBg.destroy();
        if (barFill && barFill.active) barFill.destroy();
        if (skillName && skillName.active) skillName.destroy();
        particles.forEach(p => p && p.active && p.destroy());
    });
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
   键盘控制支持
========================= */
function initKeyboardControls() {
    // 按下按键
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        
        // WASD 移动
        if (key === 'w') keysPressed.w = true;
        if (key === 'a') keysPressed.a = true;
        if (key === 's') keysPressed.s = true;
        if (key === 'd') keysPressed.d = true;
        
        // 防止在输入框中触发
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        
        // 空格 - 攻击最近敌人
        if (key === ' ') {
            e.preventDefault();
            performGamepadAttack();
        }
        
        // E - 拾取
        if (key === 'e' && nearbyItem) {
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: "pickup",
                    itemId: nearbyItem.id
                }));
            }
        }
        
        // Q - 翻滚
        if (key === 'q') {
            const dodgeAngle = Math.atan2(moveDir.y || 0, moveDir.x || 1);
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: 'dodge_roll',
                    angle: dodgeAngle
                }));
            }
        }
        
        // M - 地图
        if (key === 'm') {
            toggleMap(currentScene);
        }
        
        // I - 背包
        if (key === 'i') {
            toggleInventory(currentScene);
        }
        
        // R - 显示魂环
        if (key === 'r') {
            toggleRingsDisplay();
        }
        
        // 数字键 1-0 使用技能
        if (key >= '1' && key <= '9') {
            const skillIndex = parseInt(key) - 1;
            if (playerStats.skills && playerStats.skills[skillIndex]) {
                useSkillByIndex(skillIndex, attackJoystick.angle || 0);
            }
        }
        if (key === '0') {
            if (playerStats.skills && playerStats.skills[9]) {
                useSkillByIndex(9, attackJoystick.angle || 0);
            }
        }
    });
    
    // 松开按键
    window.addEventListener('keyup', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'w') keysPressed.w = false;
        if (key === 'a') keysPressed.a = false;
        if (key === 's') keysPressed.s = false;
        if (key === 'd') keysPressed.d = false;
    });
}

// 处理键盘移动输入
function handleKeyboardInput() {
    let kx = 0, ky = 0;
    if (keysPressed.w) ky -= 1;
    if (keysPressed.s) ky += 1;
    if (keysPressed.a) kx -= 1;
    if (keysPressed.d) kx += 1;
    
    // 如果有键盘输入
    if (kx !== 0 || ky !== 0) {
        // 归一化斜向移动
        const len = Math.hypot(kx, ky);
        moveDir.x = kx / len;
        moveDir.y = ky / len;
    } else {
        // 没有键盘输入时，只有在没有使用摇杆和手柄时才停止
        // 检查触屏摇杆是否在拖动
        const joystickDragging = currentScene?.moveJoystickBase && 
            (currentScene.moveJoystickStick?.x !== currentScene.moveJoystickBase?.x ||
             currentScene.moveJoystickStick?.y !== currentScene.moveJoystickBase?.y);
        
        // 如果摇杆没在用，且手柄没连接或手柄左摇杆没输入
        if (!joystickDragging && !gamepadConnected) {
            moveDir.x = 0;
            moveDir.y = 0;
        }
    }
}

/* =========================
   手柄控制支持
========================= */
function initGamepad() {
    // 监听手柄连接
    window.addEventListener('gamepadconnected', (e) => {
        console.log('[Gamepad] 手柄已连接:', e.gamepad.id);
        gamepadConnected = true;
        gamepadIndex = e.gamepad.index;
        showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 60, 
            '🎮 手柄已连接', 0x00FF00);
        createGamepadSkillHighlight();
    });
    
    window.addEventListener('gamepaddisconnected', (e) => {
        console.log('[Gamepad] 手柄已断开');
        gamepadConnected = false;
        gamepadIndex = null;
        if (players[playerId]) {
            showFloatingText(players[playerId].x, players[playerId].y - 60, 
                '🎮 手柄已断开', 0xFF6666);
        }
        if (gamepadSkillHighlight) {
            gamepadSkillHighlight.destroy();
            gamepadSkillHighlight = null;
        }
    });
}

// 创建技能高亮指示器
function createGamepadSkillHighlight() {
    if (!currentScene || gamepadSkillHighlight) return;
    
    gamepadSkillHighlight = currentScene.add.graphics();
    gamepadSkillHighlight.setScrollFactor(0);
    gamepadSkillHighlight.setDepth(1100);
    updateGamepadSkillHighlight();
}

// 更新技能高亮位置
function updateGamepadSkillHighlight() {
    if (!gamepadSkillHighlight || !gamepadConnected) return;
    if (skillButtons.length === 0) return;
    
    gamepadSkillHighlight.clear();
    gamepadSkillHighlight.lineStyle(3, 0xFFFF00, 1);
    
    const btn = skillButtons[gamepadSelectedSkill];
    if (btn && btn.bg) {
        const x = btn.bg.x;
        const y = btn.bg.y;
        gamepadSkillHighlight.strokeRect(x - 27, y - 27, 54, 54);
    }
}

// 检测按钮是否刚按下（防抖）
function isButtonJustPressed(gp, btnIndex, debounceMs = 200) {
    const now = Date.now();
    const key = `btn_${btnIndex}`;
    
    if (gp.buttons[btnIndex]?.pressed) {
        if (!lastButtonPress[key] || now - lastButtonPress[key] > debounceMs) {
            lastButtonPress[key] = now;
            return true;
        }
    } else {
        lastButtonPress[key] = 0;
    }
    return false;
}

function handleGamepadInput() {
    if (!gamepadConnected || gamepadIndex === null) return;
    if (isTraining || isControlled || isDying) return;
    
    const gamepads = navigator.getGamepads();
    const gp = gamepads[gamepadIndex];
    if (!gp) return;
    
    const now = Date.now();
    const deadzone = 0.2;
    
    // ========== 左摇杆 - 移动 ==========
    let lx = gp.axes[0] || 0;
    let ly = gp.axes[1] || 0;
    if (Math.abs(lx) < deadzone) lx = 0;
    if (Math.abs(ly) < deadzone) ly = 0;
    moveDir.x = lx;
    moveDir.y = ly;
    
    // ========== 右摇杆 - 瞄准 ==========
    let rx = gp.axes[2] || 0;
    let ry = gp.axes[3] || 0;
    if (Math.abs(rx) < deadzone) rx = 0;
    if (Math.abs(ry) < deadzone) ry = 0;
    
    // 判断是否在瞄准
    gamepadAiming = (rx !== 0 || ry !== 0);
    if (gamepadAiming) {
        gamepadAimAngle = Math.atan2(ry, rx);
        attackJoystick.angle = gamepadAimAngle;
        
        // 显示瞄准指示器
        if (attackJoystick.aimIndicator && players[playerId]) {
            const player = players[playerId];
            const aimDistance = getAttackRange();
            attackJoystick.aimIndicator.x = player.x + Math.cos(gamepadAimAngle) * aimDistance;
            attackJoystick.aimIndicator.y = player.y + Math.sin(gamepadAimAngle) * aimDistance;
            attackJoystick.aimIndicator.setAngle(gamepadAimAngle * (180 / Math.PI));
            attackJoystick.aimIndicator.setVisible(true);
        }
    } else {
        // 隐藏瞄准指示器
        if (attackJoystick.aimIndicator) {
            attackJoystick.aimIndicator.setVisible(false);
        }
    }
    
    // ========== A键 (buttons[0]) - 拾取 ==========
    if (isButtonJustPressed(gp, 0)) {
        if (nearbyItem && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: "pickup",
                itemId: nearbyItem.id
            }));
        }
    }
    
    // ========== B键 (buttons[1]) - 背包 ==========
    if (isButtonJustPressed(gp, 1)) {
        toggleInventory(currentScene);
    }
    
    // ========== X键 (buttons[2]) - 显示魂环 ==========
    if (isButtonJustPressed(gp, 2)) {
        toggleRingsDisplay();
    }
    
    // ========== Y键 (buttons[3]) - 地图 ==========
    if (isButtonJustPressed(gp, 3)) {
        toggleMap(currentScene);
    }
    
    // ========== LB (buttons[4]) - 向左选择技能 ==========
    if (isButtonJustPressed(gp, 4)) {
        const maxSkills = playerStats.skills?.length || 0;
        if (maxSkills > 0) {
            gamepadSelectedSkill = (gamepadSelectedSkill - 1 + maxSkills) % maxSkills;
            updateGamepadSkillHighlight();
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                `技能: ${playerStats.skills[gamepadSelectedSkill]?.name || '无'}`, 0xFFFF00);
        }
    }
    
    // ========== RB (buttons[5]) - 确定/使用选中技能 ==========
    if (isButtonJustPressed(gp, 6)){
        const skill = playerStats.skills?.[gamepadSelectedSkill];
        if (skill) {
            // 检查技能是否需要瞄准
            const needsAim = skill.type === 'attack' || skill.range > 0;
            if (needsAim && !gamepadAiming) {
                // 需要瞄准但没瞄准，提示
                showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                    '请用右摇杆瞄准后释放', 0xFF6666);
            } else {
                useSkillByIndex(gamepadSelectedSkill, gamepadAimAngle);
            }
        }
    }
    
    // ========== LT (buttons[6]) - 攻击 ==========
    if (isButtonJustPressed(gp, 7, 300)) {
        if (gamepadAiming) {
            // 瞄准状态：向瞄准方向攻击
            performDirectionalAttack(gamepadAimAngle);
        } else {
            // 非瞄准状态：攻击最近敌人
            performGamepadAttack();
        }
    }
    
    // ========== RT (buttons[7]) - 向右选择技能 ==========
    if (isButtonJustPressed(gp, 5)) {
        const maxSkills = playerStats.skills?.length || 0;
        if (maxSkills > 0) {
            gamepadSelectedSkill = (gamepadSelectedSkill + 1) % maxSkills;
            updateGamepadSkillHighlight();
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                `技能: ${playerStats.skills[gamepadSelectedSkill]?.name || '无'}`, 0xFFFF00);
        }
    }
    
    // ========== P2 (buttons[8]) - 吸收魂环 ==========
    if (isButtonJustPressed(gp, 8)) {
        if (nearbyRing && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'absorb_ring',
                ringId: nearbyRing.id
            }));
        }
    }
    
    // ========== P1 (buttons[9]) - 翻滚 ==========
    if (isButtonJustPressed(gp, 9, 1500)) {
        const dodgeAngle = gamepadAiming ? gamepadAimAngle : Math.atan2(moveDir.y || 0, moveDir.x || 1);
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'dodge_roll',
                angle: dodgeAngle
            }));
        }
    }
    
    // ========== 方向键 - 背包导航 ==========
    if (inventoryPanel && inventoryPanel.visible) {
        handleGamepadInventoryNavigation(gp);
    }
}

// 方向键背包导航
function handleGamepadInventoryNavigation(gp) {
    const now = Date.now();
    if (now - lastDpadPress < 200) return;
    
    // 获取背包中的可交互按钮列表
    const buttons = getInventoryButtons();
    if (buttons.length === 0) return;
    
    let moved = false;
    
    // 方向键：buttons[12]=上, buttons[13]=下, buttons[14]=左, buttons[15]=右
    if (gp.buttons[12]?.pressed) { // 上
        lastDpadPress = now;
        gamepadInventoryCursor.y = Math.max(0, gamepadInventoryCursor.y - 1);
        moved = true;
    }
    if (gp.buttons[13]?.pressed) { // 下
        lastDpadPress = now;
        gamepadInventoryCursor.y = Math.min(Math.ceil(buttons.length / 2) - 1, gamepadInventoryCursor.y + 1);
        moved = true;
    }
    if (gp.buttons[14]?.pressed) { // 左
        lastDpadPress = now;
        gamepadInventoryCursor.x = Math.max(0, gamepadInventoryCursor.x - 1);
        moved = true;
    }
    if (gp.buttons[15]?.pressed) { // 右
        lastDpadPress = now;
        gamepadInventoryCursor.x = Math.min(1, gamepadInventoryCursor.x + 1);
        moved = true;
    }
    
    // 计算当前选中的按钮索引
    const selectedIndex = gamepadInventoryCursor.y * 2 + gamepadInventoryCursor.x;
    
    // 更新高亮显示
    if (moved) {
        updateInventoryHighlight(buttons, selectedIndex);
    }
    
    // A键(0)确认选择
    if (isButtonJustPressed(gp, 0)) {
        if (selectedIndex < buttons.length && buttons[selectedIndex]) {
            // 触发按钮点击
            buttons[selectedIndex].emit('pointerdown');
        }
    }
}

// 获取背包中的可交互按钮
function getInventoryButtons() {
    if (!inventoryPanel || !inventoryPanel.visible) return [];
    
    const buttons = [];
    // 按顺序添加按钮：吃肉、回血药、回蓝药、商店、关闭
    if (inventoryPanel.eatMeatBtn && inventoryPanel.eatMeatBtn.visible) buttons.push(inventoryPanel.eatMeatBtn);
    if (inventoryPanel.useHealthBtn && inventoryPanel.useHealthBtn.visible) buttons.push(inventoryPanel.useHealthBtn);
    if (inventoryPanel.useManaBtn && inventoryPanel.useManaBtn.visible) buttons.push(inventoryPanel.useManaBtn);
    if (inventoryPanel.shopBtn && inventoryPanel.shopBtn.visible) buttons.push(inventoryPanel.shopBtn);
    if (inventoryPanel.closeBtn && inventoryPanel.closeBtn.visible) buttons.push(inventoryPanel.closeBtn);
    
    // 添加魂骨吸收按钮
    if (inventoryPanel.absorbButtons) {
        inventoryPanel.absorbButtons.forEach(btn => {
            if (btn && btn.visible) buttons.push(btn);
        });
    }
    
    return buttons;
}

// 更新背包高亮显示
function updateInventoryHighlight(buttons, selectedIndex) {
    // 移除所有按钮的高亮
    buttons.forEach((btn, i) => {
        if (btn && btn.setStyle) {
            // 恢复原始样式
            if (i === selectedIndex) {
                btn.setStyle({ backgroundColor: '#FFD700' }); // 金色高亮
            } else {
                // 根据按钮类型恢复原色
                if (btn === inventoryPanel.eatMeatBtn) btn.setStyle({ backgroundColor: '#8B4513' });
                else if (btn === inventoryPanel.useHealthBtn) btn.setStyle({ backgroundColor: '#DC143C' });
                else if (btn === inventoryPanel.useManaBtn) btn.setStyle({ backgroundColor: '#1E90FF' });
                else if (btn === inventoryPanel.shopBtn) btn.setStyle({ backgroundColor: '#228B22' });
                else btn.setStyle({ backgroundColor: '#333' });
            }
        }
    });
    
    // 显示当前选中的按钮名称
    if (selectedIndex < buttons.length && buttons[selectedIndex]) {
        const btnText = buttons[selectedIndex].text || '按钮';
        showFloatingText(
            currentScene?.scale.width / 2 || 400,
            currentScene?.scale.height / 2 - 150 || 150,
            `选中: ${btnText}`,
            0xFFD700
        );
    }
}

// 向指定方向攻击
function performDirectionalAttack(angle) {
    if (!playerId || !players[playerId]) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    const player = players[playerId];
    const attackRange = getAttackRange();
    
    // 在瞄准方向上找最近的怪物
    let bestTarget = null;
    let bestScore = -1;
    
    for (let mid in monsters) {
        const m = monsters[mid];
        if (!m || !m.active) continue;
        
        const dist = Math.hypot(m.x - player.x, m.y - player.y);
        if (dist > attackRange * 1.5) continue;
        
        // 计算怪物相对于玩家的角度
        const monsterAngle = Math.atan2(m.y - player.y, m.x - player.x);
        let angleDiff = Math.abs(monsterAngle - angle);
        if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
        
        // 角度差越小、距离越近，分数越高
        if (angleDiff < Math.PI / 3) { // 60度范围内
            const score = (1 - angleDiff / Math.PI) * (1 - dist / (attackRange * 1.5));
            if (score > bestScore) {
                bestScore = score;
                bestTarget = mid;
            }
        }
    }
    
    if (bestTarget) {
        socket.send(JSON.stringify({
            type: 'attack',
            targetId: bestTarget
        }));
        
        // 播放攻击动画
        if (player.weaponSprite && currentScene) {
            currentScene.tweens.add({
                targets: player.weaponSprite,
                angle: 45,
                duration: 100,
                yoyo: true
            });
        }
    }
}

function performGamepadAttack() {
    if (!playerId || !players[playerId]) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    const player = players[playerId];
    
    // 找最近的怪物
    let nearestMonster = null;
    let nearestDist = getAttackRange();
    
    for (let mid in monsters) {
        const m = monsters[mid];
        if (!m || !m.active) continue;
        const dist = Math.hypot(m.x - player.x, m.y - player.y);
        if (dist < nearestDist) {
            nearestDist = dist;
            nearestMonster = mid;
        }
    }
    
    if (nearestMonster) {
        socket.send(JSON.stringify({
            type: 'attack',
            targetId: nearestMonster
        }));
        
        // 播放攻击动画
        if (player.weaponSprite && currentScene) {
            currentScene.tweens.add({
                targets: player.weaponSprite,
                angle: 45,
                duration: 100,
                yoyo: true
            });
        }
    }
}

// 切换魂环显示
function toggleRingsDisplay() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (!players[playerId]) return;
    
    const newState = !players[playerId].ringsDisplayed;
    socket.send(JSON.stringify({
        type: 'rings_toggle',
        ringsDisplayed: newState
    }));
}

function useSkillByIndex(index, angle) {
    if (isDying) return; // 濒死状态不能使用技能
    
    // 使用skillButtons中的技能数据，与useSkill保持一致
    const btn = skillButtons[index];
    if (!btn || !btn.skill) {
        // 如果skillButtons没有，尝试从playerStats获取
        if (!playerStats.skills || !playerStats.skills[index]) {
            showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
                '没有该技能', 0xFF6666);
            return;
        }
    }
    
    const skill = btn?.skill || playerStats.skills[index];
    if (!skill) return;
    
    const now = Date.now();
    const cooldown = getSkillCooldown(index); // 使用槽位固定冷却
    
    if (skillCooldowns[skill.id] && now - skillCooldowns[skill.id] < cooldown) {
        const remaining = Math.ceil((cooldown - (now - skillCooldowns[skill.id])) / 1000);
        showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
            `冷却中 ${remaining}秒`, 0xFF6666);
        return;
    }
    
    // 检查MP
    const mpCost = skill.mpCost || 20;
    if (playerStats.mp < mpCost) {
        showFloatingText(players[playerId]?.x || 400, (players[playerId]?.y || 300) - 40, 
            'MP不足', 0xff6666);
        return;
    }
    
    // 判断技能类型
    const skillType = skill.type;
    
    // 增益类和治疗类技能：立即释放
    if (skillType === 'buff' || skillType === 'heal' || skillType === 'hot') {
        // 立即释放
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'use_skill',
                skillId: skill.id,
                skillIndex: index
            }));
            skillCooldowns[skill.id] = now;
            updateSkillCooldown(index);
            if (players[playerId]) {
                showSkillCastEffect(players[playerId].x, players[playerId].y, skill);
            }
        }
    } else {
        // 攻击类技能：需要方向
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'use_skill',
                skillId: skill.id,
                skillIndex: index,
                angle: angle
            }));
            skillCooldowns[skill.id] = now;
            updateSkillCooldown(index);
            if (players[playerId]) {
                showSkillCastEffect(players[playerId].x, players[playerId].y, skill);
            }
        }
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
    
    // 魂环从脚下升起的动画效果
    playerStats.soulRings.forEach((ring, index) => {
        const { spriteKey, animKey } = getRingColorAndKey(ring.level);
        
        // 等级越高魂环越大
        const baseScale = 0.25;
        const scaleIncrement = 0.04;
        const targetScale = baseScale + (index * scaleIncrement);
        
        // 垂直排列：从脚下往上，第一个魂环在最下面
        const verticalSpacing = 16;
        const baseY = 25;
        const targetYOffset = baseY - (index * verticalSpacing);
        
        // 旋转半径（椭圆轨道）
        const orbitRadiusX = 35 + (index * 3); // 水平半径
        const orbitRadiusY = 8 + (index * 2);  // 垂直半径（压扁效果）
        
        // 创建魂环精灵（初始在脚下）
        const ringSprite = scene.add.sprite(
            player.x,
            player.y + baseY + 50,
            spriteKey
        );
        
        ringSprite.setScale(0.1);
        ringSprite.setDepth(player.depth + 10 - index);
        ringSprite.setAlpha(0);
        ringSprite.play(animKey);
        
        // 保存参数
        ringSprite.ringIndex = index;
        ringSprite.ringData = ring;
        ringSprite.targetYOffset = targetYOffset;
        ringSprite.targetScale = targetScale;
        ringSprite.orbitRadiusX = orbitRadiusX;
        ringSprite.orbitRadiusY = orbitRadiusY;
        ringSprite.orbitSpeed = 1.5 - (index * 0.08); // 内圈转得快一点
        ringSprite.orbitPhase = (index / ringCount) * Math.PI * 2; // 初始相位错开
        ringSprite.isRising = true; // 标记正在升起
        displayedRings.push(ringSprite);
        
        // 升起动画
        scene.tweens.add({
            targets: ringSprite,
            y: player.y + targetYOffset,
            scaleX: targetScale,
            scaleY: targetScale * 0.4,
            alpha: 0.6, // 更透明
            duration: 400,
            delay: index * 100,
            ease: 'Back.easeOut',
            onComplete: () => {
                ringSprite.isRising = false; // 升起完成
            }
        });
    });
    
    // 冲击波效果
    const shockwave = scene.add.circle(player.x, player.y + 20, 10, 0xffffff, 0.5);
    shockwave.setDepth(player.depth - 1);
    scene.tweens.add({
        targets: shockwave,
        radius: 80,
        alpha: 0,
        duration: 500,
        ease: 'Cubic.easeOut',
        onComplete: () => shockwave.destroy()
    });
}

// 隐藏魂环
function hideRingsAroundPlayer() {
    displayedRings.forEach(ring => {
        if (ring && ring.destroy) {
            if (currentScene) {
                currentScene.tweens.add({
                    targets: ring,
                    y: ring.y + 50,
                    scaleX: 0.1,
                    scaleY: 0.1,
                    alpha: 0,
                    duration: 200,
                    onComplete: () => ring.destroy()
                });
            } else {
                ring.destroy();
            }
        }
    });
    displayedRings = [];
}

// 更新魂环位置（跟随玩家 + 围绕旋转）
function updateDisplayedRings() {
    if (!ringsDisplayed || displayedRings.length === 0) return;
    if (!playerId || !players[playerId]) return;
    
    const player = players[playerId];
    const time = Date.now() / 1000;
    
    displayedRings.forEach((ringSprite, index) => {
        if (!ringSprite || !ringSprite.active) return;
        if (ringSprite.isRising) return; // 升起动画中不更新位置
        
        // 计算椭圆轨道位置（围绕玩家旋转）
        const angle = time * ringSprite.orbitSpeed + ringSprite.orbitPhase;
        const orbitX = Math.cos(angle) * ringSprite.orbitRadiusX;
        const orbitY = Math.sin(angle) * ringSprite.orbitRadiusY;
        
        // 跟随玩家位置 + 轨道偏移
        ringSprite.x = player.x + orbitX;
        ringSprite.y = player.y + ringSprite.targetYOffset + orbitY;
        
        // 根据轨道位置调整深度（前面的显示在上层）
        const depthOffset = Math.sin(angle) > 0 ? 5 : -5;
        ringSprite.setDepth(player.depth + 10 - index + depthOffset);
        
        // 根据轨道位置调整透明度（后面的更透明）
        const alphaOffset = Math.sin(angle) * 0.15;
        ringSprite.setAlpha(0.5 + alphaOffset);
        
        // 根据轨道位置调整缩放（模拟远近）
        const scaleOffset = Math.sin(angle) * 0.05;
        ringSprite.setScale(
            ringSprite.targetScale + scaleOffset,
            (ringSprite.targetScale + scaleOffset) * 0.4
        );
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
        
        // 等级越高魂环越大
        const baseScale = 0.22;
        const scaleIncrement = 0.035;
        const targetScale = baseScale + (index * scaleIncrement);
        
        const verticalSpacing = 14;
        const baseY = 22;
        const targetYOffset = baseY - (index * verticalSpacing);
        
        // 旋转轨道参数
        const orbitRadiusX = 30 + (index * 2.5);
        const orbitRadiusY = 7 + (index * 1.5);
        
        const ringSprite = currentScene.add.sprite(
            otherPlayer.x,
            otherPlayer.y + targetYOffset,
            spriteKey
        );
        
        ringSprite.setScale(targetScale, targetScale * 0.4);
        ringSprite.setDepth(otherPlayer.depth + 10 - index);
        ringSprite.setAlpha(0.5);
        ringSprite.play(animKey);
        ringSprite.ringIndex = index;
        ringSprite.ownerId = otherPlayerId;
        ringSprite.targetYOffset = targetYOffset;
        ringSprite.targetScale = targetScale;
        ringSprite.orbitRadiusX = orbitRadiusX;
        ringSprite.orbitRadiusY = orbitRadiusY;
        ringSprite.orbitSpeed = 1.5 - (index * 0.08);
        ringSprite.orbitPhase = (index / ringCount) * Math.PI * 2;
        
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
        
        const time = Date.now() / 1000;
        
        rings.forEach((ringSprite, index) => {
            if (!ringSprite || !ringSprite.active) return;
            
            // 计算椭圆轨道位置
            const angle = time * ringSprite.orbitSpeed + ringSprite.orbitPhase;
            const orbitX = Math.cos(angle) * ringSprite.orbitRadiusX;
            const orbitY = Math.sin(angle) * ringSprite.orbitRadiusY;
            
            // 跟随玩家 + 轨道偏移
            ringSprite.x = otherPlayer.x + orbitX;
            ringSprite.y = otherPlayer.y + ringSprite.targetYOffset + orbitY;
            
            // 深度和透明度调整
            const depthOffset = Math.sin(angle) > 0 ? 5 : -5;
            ringSprite.setDepth(otherPlayer.depth + 10 - index + depthOffset);
            const alphaOffset = Math.sin(angle) * 0.15;
            ringSprite.setAlpha(0.45 + alphaOffset);
            
            // 缩放调整
            const scaleOffset = Math.sin(angle) * 0.04;
            ringSprite.setScale(
                ringSprite.targetScale + scaleOffset,
                (ringSprite.targetScale + scaleOffset) * 0.4
            );
            ringSprite.angle = Math.sin(time * 0.5 + index * 0.5) * 5;
        });
    }
}

/* =========================
   濒死/救援系统
========================= */

// 显示濒死UI
function showDyingUI(killedBy, killerLevel, timeLimit) {
    if (!currentScene) return;
    
    // 清除旧UI
    hideDyingUI();
    
    const width = currentScene.scale.width;
    const height = currentScene.scale.height;
    const depth = 4500;
    
    // 存储所有UI元素
    dyingUI = { elements: [], countdownTimer: null };
    
    // 半透明红色遮罩
    const overlay = currentScene.add.rectangle(width/2, height/2, width, height, 0x330000, 0.6)
        .setScrollFactor(0).setDepth(depth);
    dyingUI.elements.push(overlay);
    
    // 濒死标题
    const title = currentScene.add.text(width/2, height/2 - 100, '💀 濒死状态 💀', {
        fontSize: '42px',
        fill: '#ff0000',
        fontStyle: 'bold',
        stroke: '#000',
        strokeThickness: 4
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
    dyingUI.elements.push(title);
    
    // 死因信息
    const info = currentScene.add.text(width/2, height/2 - 40, 
        `被 ${killedBy} Lv${killerLevel || '?'} 击倒`, {
        fontSize: '20px',
        fill: '#ffffff',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
    dyingUI.elements.push(info);
    
    // 倒计时显示
    const timeText = currentScene.add.text(width/2, height/2 + 10, 
        '等待救援中... 30:00', {
        fontSize: '18px',
        fill: '#ffaa00',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
    dyingUI.elements.push(timeText);
    
    // 更新倒计时
    const startTime = Date.now();
    const countdownTimer = currentScene.time.addEvent({
        delay: 1000,
        callback: () => {
            if (!isDying) {
                countdownTimer.destroy();
                return;
            }
            const elapsed = Date.now() - startTime;
            const remaining = Math.max(0, timeLimit - elapsed);
            const minutes = Math.floor(remaining / 60000);
            const seconds = Math.floor((remaining % 60000) / 1000);
            if (timeText && timeText.active) {
                timeText.setText(`等待救援中... ${minutes}:${seconds.toString().padStart(2, '0')}`);
            }
        },
        loop: true
    });
    dyingUI.countdownTimer = countdownTimer;
    
    // 求救按钮
    const sosBtn = currentScene.add.text(width/2 - 100, height/2 + 70, '🆘 发送求救信号', {
        fontSize: '20px',
        fill: '#ffffff',
        backgroundColor: '#cc0000',
        padding: { x: 20, y: 10 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 2).setInteractive({ useHandCursor: true });
    
    sosBtn.on('pointerover', () => sosBtn.setStyle({ fill: '#ffff00' }));
    sosBtn.on('pointerout', () => sosBtn.setStyle({ fill: '#ffffff' }));
    sosBtn.on('pointerdown', () => {
        console.log('[SOS] 点击求救按钮');
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'request_sos' }));
            // 显示发送成功提示
            const successText = currentScene.add.text(width/2, height/2 + 115, '求救信号已发送！', {
                fontSize: '16px',
                fill: '#00ff00',
                stroke: '#000',
                strokeThickness: 2
            }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 3);
            dyingUI.elements.push(successText);
            currentScene.time.delayedCall(2000, () => {
                if (successText && successText.active) successText.destroy();
            });
        }
    });
    dyingUI.elements.push(sosBtn);
    
    // 放弃按钮（结束濒死状态，直接死亡）
    const giveUpBtn = currentScene.add.text(width/2 + 100, height/2 + 70, '💀 放弃挣扎', {
        fontSize: '20px',
        fill: '#ffffff',
        backgroundColor: '#666666',
        padding: { x: 20, y: 10 }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 2).setInteractive({ useHandCursor: true });
    
    giveUpBtn.on('pointerover', () => giveUpBtn.setStyle({ fill: '#ff6666' }));
    giveUpBtn.on('pointerout', () => giveUpBtn.setStyle({ fill: '#ffffff' }));
    giveUpBtn.on('pointerdown', () => {
        console.log('[DYING] 点击放弃按钮');
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'give_up_dying' }));
        }
    });
    dyingUI.elements.push(giveUpBtn);
    
    // 提示信息
    const hint = currentScene.add.text(width/2, height/2 + 150, 
        '其他玩家靠近你可以进行救援\n被救后恢复10%生命值，支付200金币给救援者', {
        fontSize: '14px',
        fill: '#aaaaaa',
        align: 'center',
        stroke: '#000',
        strokeThickness: 1
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
    dyingUI.elements.push(hint);
}

// 隐藏濒死UI
function hideDyingUI() {
    if (dyingUI) {
        if (dyingUI.countdownTimer) {
            dyingUI.countdownTimer.destroy();
        }
        if (dyingUI.elements) {
            dyingUI.elements.forEach(el => {
                if (el && el.active) el.destroy();
            });
        }
        dyingUI = null;
    }
}

// 添加SOS标记（在地图和世界中）
function addSosMarker(dyingPlayerId, nickname, x, y, killedBy) {
    // 移除旧标记
    removeSosMarker(dyingPlayerId);
    
    if (!currentScene) return;
    
    // 世界中的SOS标记
    const sosContainer = currentScene.add.container(x, y);
    sosContainer.setDepth(500);
    
    // 闪烁的SOS图标
    const sosIcon = currentScene.add.text(0, -60, '🆘', {
        fontSize: '32px'
    }).setOrigin(0.5);
    sosContainer.add(sosIcon);
    
    // 玩家名称
    const nameText = currentScene.add.text(0, -30, nickname, {
        fontSize: '14px',
        fill: '#ff0000',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5);
    sosContainer.add(nameText);
    
    // 闪烁动画
    currentScene.tweens.add({
        targets: sosIcon,
        alpha: 0.3,
        duration: 500,
        yoyo: true,
        repeat: -1
    });
    
    // 上下浮动
    currentScene.tweens.add({
        targets: sosContainer,
        y: y - 10,
        duration: 1000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
    });
    
    sosMarkers[dyingPlayerId] = {
        container: sosContainer,
        x: x,
        y: y,
        nickname: nickname
    };
    
    console.log('[SOS] 添加SOS标记:', nickname, 'at', x, y);
}

// 移除SOS标记
function removeSosMarker(dyingPlayerId) {
    if (sosMarkers[dyingPlayerId]) {
        const marker = sosMarkers[dyingPlayerId];
        if (marker.container) {
            currentScene.tweens.killTweensOf(marker.container);
            marker.container.destroy();
        }
        delete sosMarkers[dyingPlayerId];
        console.log('[SOS] 移除SOS标记:', dyingPlayerId);
    }
}

// 检查附近是否有濒死玩家（用于显示救援按钮）
function checkNearbyDyingPlayers() {
    if (!playerId || !players[playerId] || isDying) return;
    
    const myPlayer = players[playerId];
    let closestDying = null;
    let closestDist = 100; // 100像素内才能救援
    
    for (let dpId in sosMarkers) {
        const marker = sosMarkers[dpId];
        const dx = myPlayer.x - marker.x;
        const dy = myPlayer.y - marker.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < closestDist) {
            closestDist = dist;
            closestDying = dpId;
        }
    }
    
    if (closestDying !== nearbyDyingPlayer) {
        nearbyDyingPlayer = closestDying;
        updateRescueButton();
    }
}

// 更新救援按钮显示
function updateRescueButton() {
    if (!currentScene) return;
    
    // 移除旧按钮
    if (rescueBtn) {
        rescueBtn.destroy();
        rescueBtn = null;
    }
    
    // 如果附近有濒死玩家，显示救援按钮
    if (nearbyDyingPlayer && sosMarkers[nearbyDyingPlayer]) {
        const marker = sosMarkers[nearbyDyingPlayer];
        
        rescueBtn = currentScene.add.text(
            currentScene.scale.width / 2,
            currentScene.scale.height - 150,
            `🏥 救援 ${marker.nickname} (支付200金币)`,
            {
                fontSize: '20px',
                fill: '#ffffff',
                backgroundColor: '#00aa00',
                padding: { x: 20, y: 10 }
            }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(1500).setInteractive();
        
        rescueBtn.on('pointerover', () => rescueBtn.setStyle({ fill: '#ffff00' }));
        rescueBtn.on('pointerout', () => rescueBtn.setStyle({ fill: '#ffffff' }));
        rescueBtn.on('pointerdown', () => {
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: 'rescue_player',
                    dyingPlayerId: nearbyDyingPlayer
                }));
            }
        });
    }
}

// 在游戏循环中调用检查濒死玩家
// 需要在update函数中添加 checkNearbyDyingPlayers() 调用

/* =========================
   交易系统
========================= */

// 检查附近是否有可交易的玩家
function checkNearbyPlayersForTrade() {
    if (!playerId || !players[playerId] || isDying || tradeState === 'trading') return;
    
    const myPlayer = players[playerId];
    const TRADE_RANGE = 100; // 交易范围100像素
    
    let closestPlayer = null;
    let closestDist = TRADE_RANGE;
    
    for (let pid in players) {
        if (pid === playerId) continue;
        const other = players[pid];
        if (!other || other.isDying) continue;
        
        const dx = other.x - myPlayer.x;
        const dy = other.y - myPlayer.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < closestDist) {
            closestDist = dist;
            closestPlayer = pid;
        }
    }
    
    if (closestPlayer !== nearbyPlayerForTrade) {
        nearbyPlayerForTrade = closestPlayer;
        updateTradeButton();
    }
}

// 更新交易按钮显示
function updateTradeButton() {
    // 移除旧按钮
    if (tradeBtn) {
        tradeBtn.destroy();
        tradeBtn = null;
    }
    
    // 如果正在交易中，不显示按钮
    if (tradeState === 'trading' || tradeState === 'pending') return;
    
    // 如果附近有玩家，显示交易按钮
    if (nearbyPlayerForTrade && players[nearbyPlayerForTrade] && currentScene) {
        const other = players[nearbyPlayerForTrade];
        const nickname = other.nickname || '玩家';
        
        tradeBtn = currentScene.add.text(
            other.x,
            other.y - 70,
            `🤝 交易`,
            {
                fontSize: '14px',
                fill: '#ffffff',
                backgroundColor: '#4169E1',
                padding: { x: 8, y: 4 }
            }
        )
            .setOrigin(0.5)
            .setDepth(2000)
            .setInteractive({ useHandCursor: true });
        
        tradeBtn.on('pointerdown', () => {
            requestTrade(nearbyPlayerForTrade);
        });
    }
}

// 发起交易请求
function requestTrade(targetPlayerId) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (tradeState) return; // 已经在交易中
    
    socket.send(JSON.stringify({
        type: 'trade_request',
        targetPlayerId: targetPlayerId
    }));
    
    tradeState = 'pending';
    tradeTargetId = targetPlayerId;
    tradeTargetNickname = players[targetPlayerId]?.nickname || '玩家';
    
    showFloatingText(players[playerId].x, players[playerId].y - 40, 
        `向 ${tradeTargetNickname} 发起交易请求...`, 0x4169E1);
    
    // 隐藏交易按钮
    if (tradeBtn) {
        tradeBtn.destroy();
        tradeBtn = null;
    }
}

// 显示交易请求弹窗
function showTradeRequestPopup(fromPlayerId, fromNickname) {
    if (tradeRequestPanel) {
        // 销毁旧的按钮
        if (tradeRequestPanel.acceptBtn) tradeRequestPanel.acceptBtn.destroy();
        if (tradeRequestPanel.rejectBtn) tradeRequestPanel.rejectBtn.destroy();
        tradeRequestPanel.destroy();
    }
    
    const width = currentScene.scale.width;
    const height = currentScene.scale.height;
    const panelX = width / 2;
    const panelY = height / 2;
    
    tradeRequestPanel = currentScene.add.container(panelX, panelY)
        .setScrollFactor(0)
        .setDepth(4000);
    
    // 背景
    const bg = currentScene.add.rectangle(0, 0, 300, 150, 0x000000, 0.9)
        .setStrokeStyle(2, 0x4169E1);
    
    // 标题
    const title = currentScene.add.text(0, -50, '🤝 交易请求', {
        fontSize: '18px',
        fill: '#FFD700'
    }).setOrigin(0.5);
    
    // 内容
    const content = currentScene.add.text(0, -10, `${fromNickname} 想要与你交易`, {
        fontSize: '16px',
        fill: '#ffffff'
    }).setOrigin(0.5);
    
    tradeRequestPanel.add([bg, title, content]);
    
    // 接受按钮（独立元素，不在容器内）
    const acceptBtn = currentScene.add.text(panelX - 60, panelY + 40, '✓ 接受', {
        fontSize: '16px',
        fill: '#ffffff',
        backgroundColor: '#228B22',
        padding: { x: 12, y: 6 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(4001)
        .setInteractive({ useHandCursor: true });
    
    acceptBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({
            type: 'trade_response',
            fromPlayerId: fromPlayerId,
            accepted: true
        }));
        acceptBtn.destroy();
        rejectBtn.destroy();
        tradeRequestPanel.destroy();
        tradeRequestPanel = null;
    });
    
    // 拒绝按钮（独立元素，不在容器内）
    const rejectBtn = currentScene.add.text(panelX + 60, panelY + 40, '✗ 拒绝', {
        fontSize: '16px',
        fill: '#ffffff',
        backgroundColor: '#DC143C',
        padding: { x: 12, y: 6 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(4001)
        .setInteractive({ useHandCursor: true });
    
    rejectBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({
            type: 'trade_response',
            fromPlayerId: fromPlayerId,
            accepted: false
        }));
        acceptBtn.destroy();
        rejectBtn.destroy();
        tradeRequestPanel.destroy();
        tradeRequestPanel = null;
    });
    
    // 保存按钮引用
    tradeRequestPanel.acceptBtn = acceptBtn;
    tradeRequestPanel.rejectBtn = rejectBtn;
    
    // 15秒后自动关闭
    currentScene.time.delayedCall(15000, () => {
        if (tradeRequestPanel) {
            socket.send(JSON.stringify({
                type: 'trade_response',
                fromPlayerId: fromPlayerId,
                accepted: false
            }));
            if (tradeRequestPanel.acceptBtn) tradeRequestPanel.acceptBtn.destroy();
            if (tradeRequestPanel.rejectBtn) tradeRequestPanel.rejectBtn.destroy();
            tradeRequestPanel.destroy();
            tradeRequestPanel = null;
        }
    });
}

// 创建交易面板
function createTradePanel() {
    if (tradePanel) {
        tradePanel.destroy();
    }
    
    const width = currentScene.scale.width;
    const height = currentScene.scale.height;
    const panelWidth = Math.min(500, width - 40);
    const panelHeight = Math.min(450, height - 100);
    
    tradePanel = currentScene.add.container(width / 2, height / 2)
        .setScrollFactor(0)
        .setDepth(4000);
    
    // 背景
    const bg = currentScene.add.rectangle(0, 0, panelWidth, panelHeight, 0x000000, 0.95)
        .setStrokeStyle(3, 0x4169E1)
        .setInteractive();
    
    // 标题
    const title = currentScene.add.text(0, -panelHeight/2 + 25, `🤝 交易 - ${tradeTargetNickname}`, {
        fontSize: '20px',
        fill: '#FFD700'
    }).setOrigin(0.5);
    
    // 分隔线
    const divider = currentScene.add.line(0, 0, 0, -panelHeight/2 + 50, 0, panelHeight/2 - 80, 0x4169E1, 0.5);
    
    // 左侧：我方提供
    const leftX = -panelWidth/4;
    const myTitle = currentScene.add.text(leftX, -panelHeight/2 + 55, '我方提供', {
        fontSize: '16px',
        fill: '#00ff00'
    }).setOrigin(0.5);
    
    // 右侧：对方提供
    const rightX = panelWidth/4;
    const theirTitle = currentScene.add.text(rightX, -panelHeight/2 + 55, '对方提供', {
        fontSize: '16px',
        fill: '#ff6666'
    }).setOrigin(0.5);
    
    tradePanel.add([bg, title, divider, myTitle, theirTitle]);
    
    // 创建输入控件
    createTradeInputs(leftX, rightX, panelWidth, panelHeight);
    
    // 确认状态显示
    tradePanel.myStatusText = currentScene.add.text(leftX, panelHeight/2 - 100, '未确认', {
        fontSize: '14px',
        fill: '#888888'
    }).setOrigin(0.5);
    
    tradePanel.theirStatusText = currentScene.add.text(rightX, panelHeight/2 - 100, '未确认', {
        fontSize: '14px',
        fill: '#888888'
    }).setOrigin(0.5);
    
    tradePanel.add([tradePanel.myStatusText, tradePanel.theirStatusText]);
    
    // 保存面板位置信息供按钮使用
    const panelX = width / 2;
    const panelY = height / 2;
    
    // 确认按钮（独立元素）
    const confirmBtn = currentScene.add.text(panelX - 70, panelY + panelHeight/2 - 50, '✓ 确认', {
        fontSize: '16px',
        fill: '#ffffff',
        backgroundColor: '#228B22',
        padding: { x: 15, y: 8 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(4001)
        .setInteractive({ useHandCursor: true });
    
    confirmBtn.on('pointerdown', () => {
        confirmTrade();
    });
    
    // 取消按钮（独立元素）
    const cancelBtn = currentScene.add.text(panelX + 70, panelY + panelHeight/2 - 50, '✗ 取消', {
        fontSize: '16px',
        fill: '#ffffff',
        backgroundColor: '#DC143C',
        padding: { x: 15, y: 8 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(4001)
        .setInteractive({ useHandCursor: true });
    
    cancelBtn.on('pointerdown', () => {
        cancelTrade();
    });
    
    tradePanel.confirmBtn = confirmBtn;
    tradePanel.cancelBtn = cancelBtn;
    tradePanel.externalButtons = [confirmBtn, cancelBtn]; // 保存外部按钮引用
}

// 创建交易输入控件
function createTradeInputs(leftX, rightX, panelWidth, panelHeight) {
    const width = currentScene.scale.width;
    const height = currentScene.scale.height;
    const panelX = width / 2;
    const panelY = height / 2;
    
    const startY = -panelHeight/2 + 90;
    const rowHeight = 35;
    
    const items = [
        { key: 'gold', label: '💰 金币', max: playerInventory.gold },
        { key: 'meat', label: '🥩 肉', max: playerInventory.meat },
        { key: 'healthPotion', label: '❤️ HP药', max: playerInventory.potions?.health || 0 },
        { key: 'manaPotion', label: '💙 MP药', max: playerInventory.potions?.mana || 0 }
    ];
    
    tradePanel.inputs = {};
    tradePanel.theirTexts = {};
    tradePanel.inputButtons = []; // 保存输入按钮引用
    
    items.forEach((item, i) => {
        const y = startY + i * rowHeight;
        
        // 我方标签
        const myLabel = currentScene.add.text(leftX - 80, y, item.label, {
            fontSize: '14px',
            fill: '#ffffff'
        }).setOrigin(0, 0.5);
        
        // 我方数量显示
        const valueText = currentScene.add.text(leftX + 50, y, '0', {
            fontSize: '14px',
            fill: '#FFD700'
        }).setOrigin(0.5);
        
        // 最大值显示
        const maxText = currentScene.add.text(leftX + 120, y, `/${item.max}`, {
            fontSize: '12px',
            fill: '#888888'
        }).setOrigin(0, 0.5);
        
        // 对方标签和数量
        const theirLabel = currentScene.add.text(rightX - 80, y, item.label, {
            fontSize: '14px',
            fill: '#ffffff'
        }).setOrigin(0, 0.5);
        
        const theirValue = currentScene.add.text(rightX + 50, y, '0', {
            fontSize: '14px',
            fill: '#FFD700'
        }).setOrigin(0.5);
        
        tradePanel.add([myLabel, valueText, maxText, theirLabel, theirValue]);
        
        // 减号按钮（独立元素）
        const minusBtn = currentScene.add.text(panelX + leftX + 10, panelY + y, '-', {
            fontSize: '18px',
            fill: '#ffffff',
            backgroundColor: '#555555',
            padding: { x: 8, y: 2 }
        })
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(4001)
            .setInteractive({ useHandCursor: true });
        
        // 加号按钮（独立元素）
        const plusBtn = currentScene.add.text(panelX + leftX + 90, panelY + y, '+', {
            fontSize: '18px',
            fill: '#ffffff',
            backgroundColor: '#555555',
            padding: { x: 8, y: 2 }
        })
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(4001)
            .setInteractive({ useHandCursor: true });
        
        // 按钮事件
        minusBtn.on('pointerdown', () => {
            if (myTradeOffer[item.key] > 0) {
                myTradeOffer[item.key]--;
                valueText.setText(myTradeOffer[item.key].toString());
                sendTradeUpdate();
                resetConfirmStatus();
            }
        });
        
        plusBtn.on('pointerdown', () => {
            if (myTradeOffer[item.key] < item.max) {
                myTradeOffer[item.key]++;
                valueText.setText(myTradeOffer[item.key].toString());
                sendTradeUpdate();
                resetConfirmStatus();
            }
        });
        
        tradePanel.inputButtons.push(minusBtn, plusBtn);
        tradePanel.inputs[item.key] = { valueText, maxText, max: item.max };
        tradePanel.theirTexts[item.key] = theirValue;
    });
    
    // 魂骨选择
    const boneY = startY + items.length * rowHeight + 10;
    
    const myBoneLabel = currentScene.add.text(leftX - 80, boneY, '💀 魂骨', {
        fontSize: '14px',
        fill: '#ffffff'
    }).setOrigin(0, 0.5);
    
    const theirBoneLabel = currentScene.add.text(rightX - 80, boneY, '💀 魂骨', {
        fontSize: '14px',
        fill: '#ffffff'
    }).setOrigin(0, 0.5);
    
    const theirBoneText = currentScene.add.text(rightX + 50, boneY, '无', {
        fontSize: '14px',
        fill: '#888888'
    }).setOrigin(0.5);
    
    tradePanel.add([myBoneLabel, theirBoneLabel, theirBoneText]);
    
    // 魂骨选择按钮（独立元素）
    const myBoneBtn = currentScene.add.text(panelX + leftX + 50, panelY + boneY, '选择...', {
        fontSize: '14px',
        fill: '#ffffff',
        backgroundColor: '#555555',
        padding: { x: 10, y: 4 }
    })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(4001)
        .setInteractive({ useHandCursor: true });
    
    myBoneBtn.on('pointerdown', () => {
        showBoneSelectionPanel();
    });
    
    tradePanel.inputButtons.push(myBoneBtn);
    tradePanel.myBoneBtn = myBoneBtn;
    tradePanel.theirBoneText = theirBoneText;
}

// 显示魂骨选择面板
function showBoneSelectionPanel() {
    if (!playerInventory.soulBones || playerInventory.soulBones.length === 0) {
        showFloatingText(players[playerId].x, players[playerId].y - 40, 
            '没有可交易的魂骨', 0xff6666);
        return;
    }
    
    // 创建魂骨选择弹窗
    const bonePanel = currentScene.add.container(0, 0).setDepth(4100);
    
    const bg = currentScene.add.rectangle(0, 50, 200, 150, 0x222222, 0.95)
        .setStrokeStyle(2, 0xff8800)
        .setInteractive();
    
    bonePanel.add(bg);
    
    // 清除选择按钮
    const clearBtn = currentScene.add.text(0, -20, '清除选择', {
        fontSize: '12px',
        fill: '#ffffff',
        backgroundColor: '#666666',
        padding: { x: 8, y: 4 }
    })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
    
    clearBtn.on('pointerdown', () => {
        myTradeOffer.soulBones = [];
        tradePanel.myBoneBtn.setText('选择...');
        sendTradeUpdate();
        resetConfirmStatus();
        bonePanel.destroy();
    });
    
    bonePanel.add(clearBtn);
    
    // 魂骨列表
    playerInventory.soulBones.forEach((bone, i) => {
        if (i >= 4) return; // 最多显示4个
        
        const boneName = bone.boneName || bone.part;
        const isSelected = myTradeOffer.soulBones.some(b => b.index === i);
        
        const boneBtn = currentScene.add.text(0, 10 + i * 30, `${isSelected ? '✓ ' : ''}${boneName} Lv${bone.level || 10}`, {
            fontSize: '12px',
            fill: isSelected ? '#00ff00' : '#ffffff',
            backgroundColor: '#444444',
            padding: { x: 8, y: 4 }
        })
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true });
        
        boneBtn.on('pointerdown', () => {
            if (isSelected) {
                myTradeOffer.soulBones = myTradeOffer.soulBones.filter(b => b.index !== i);
            } else {
                myTradeOffer.soulBones.push({ index: i, bone: bone });
            }
            
            // 更新显示
            if (myTradeOffer.soulBones.length > 0) {
                tradePanel.myBoneBtn.setText(`已选${myTradeOffer.soulBones.length}个`);
            } else {
                tradePanel.myBoneBtn.setText('选择...');
            }
            
            sendTradeUpdate();
            resetConfirmStatus();
            bonePanel.destroy();
        });
        
        bonePanel.add(boneBtn);
    });
    
    tradePanel.add(bonePanel);
    
    // 点击其他地方关闭
    currentScene.time.delayedCall(100, () => {
        const closeHandler = () => {
            bonePanel.destroy();
            currentScene.input.off('pointerdown', closeHandler);
        };
        currentScene.input.on('pointerdown', closeHandler);
    });
}

// 发送交易更新
function sendTradeUpdate() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    socket.send(JSON.stringify({
        type: 'trade_update',
        offer: myTradeOffer
    }));
}

// 重置确认状态
function resetConfirmStatus() {
    myTradeConfirmed = false;
    theirTradeConfirmed = false;
    
    if (tradePanel) {
        tradePanel.myStatusText.setText('未确认').setStyle({ fill: '#888888' });
        tradePanel.theirStatusText.setText('未确认').setStyle({ fill: '#888888' });
        tradePanel.confirmBtn.setStyle({ backgroundColor: '#228B22' });
    }
}

// 确认交易
function confirmTrade() {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    
    myTradeConfirmed = true;
    
    socket.send(JSON.stringify({
        type: 'trade_confirm'
    }));
    
    if (tradePanel) {
        tradePanel.myStatusText.setText('已确认').setStyle({ fill: '#00ff00' });
        tradePanel.confirmBtn.setStyle({ backgroundColor: '#555555' });
    }
}

// 取消交易
function cancelTrade() {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
            type: 'trade_cancel'
        }));
    }
    
    closeTrade();
}

// 关闭交易
function closeTrade() {
    tradeState = null;
    tradeTargetId = null;
    tradeTargetNickname = null;
    myTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
    theirTradeOffer = { gold: 0, meat: 0, healthPotion: 0, manaPotion: 0, soulBones: [] };
    myTradeConfirmed = false;
    theirTradeConfirmed = false;
    
    if (tradePanel) {
        // 销毁独立按钮
        if (tradePanel.externalButtons) {
            tradePanel.externalButtons.forEach(btn => btn && btn.destroy());
        }
        if (tradePanel.inputButtons) {
            tradePanel.inputButtons.forEach(btn => btn && btn.destroy());
        }
        tradePanel.destroy();
        tradePanel = null;
    }
    
    if (tradeRequestPanel) {
        if (tradeRequestPanel.acceptBtn) tradeRequestPanel.acceptBtn.destroy();
        if (tradeRequestPanel.rejectBtn) tradeRequestPanel.rejectBtn.destroy();
        tradeRequestPanel.destroy();
        tradeRequestPanel = null;
    }
}

// 更新对方的交易内容显示
function updateTheirTradeOffer(offer) {
    theirTradeOffer = offer;
    
    if (tradePanel && tradePanel.theirTexts) {
        tradePanel.theirTexts.gold.setText(offer.gold.toString());
        tradePanel.theirTexts.meat.setText(offer.meat.toString());
        tradePanel.theirTexts.healthPotion.setText(offer.healthPotion.toString());
        tradePanel.theirTexts.manaPotion.setText(offer.manaPotion.toString());
        
        // 魂骨显示
        if (offer.soulBones && offer.soulBones.length > 0) {
            tradePanel.theirBoneText.setText(`${offer.soulBones.length}个魂骨`).setStyle({ fill: '#ff8800' });
        } else {
            tradePanel.theirBoneText.setText('无').setStyle({ fill: '#888888' });
        }
    }
}

// 更新确认状态
function updateTradeConfirmStatus(myConfirmed, theirConfirmed) {
    myTradeConfirmed = myConfirmed;
    theirTradeConfirmed = theirConfirmed;
    
    if (tradePanel) {
        tradePanel.myStatusText.setText(myConfirmed ? '已确认' : '未确认')
            .setStyle({ fill: myConfirmed ? '#00ff00' : '#888888' });
        tradePanel.theirStatusText.setText(theirConfirmed ? '已确认' : '未确认')
            .setStyle({ fill: theirConfirmed ? '#00ff00' : '#888888' });
    }
}

/* =========================
   竞技场系统UI
========================= */

// 检查是否靠近竞技场入口
function checkArenaEntrance() {
    if (!players[playerId] || inArena) return;
    
    const px = players[playerId].x;
    const py = players[playerId].y;
    
    // 竞技场入口区域 (500, -700, 200x200)
    const arenaX = 500, arenaY = -700;
    const arenaW = 200, arenaH = 200;
    
    // 检查是否在入口附近
    const nearEntrance = px >= arenaX - 50 && px <= arenaX + arenaW + 50 &&
                         py >= arenaY - 50 && py <= arenaY + arenaH + 50;
    
    if (nearEntrance) {
        // 显示进入按钮
        if (!arenaEnterBtn && currentScene) {
            arenaEnterBtn = currentScene.add.text(
                currentScene.cameras.main.width / 2, 
                currentScene.cameras.main.height - 230,
                '进入斗魂场', 
                { fontSize: '18px', fill: '#fff', backgroundColor: '#4a0080', padding: { x: 15, y: 8 } }
            ).setScrollFactor(0).setDepth(1000).setOrigin(0.5).setInteractive({ useHandCursor: true });
            
            arenaEnterBtn.on('pointerdown', () => {
                socket.send(JSON.stringify({ type: 'arena_create' }));
            });
        }
        
        // 显示查看战绩按钮
        if (!arenaRecordsBtn && currentScene) {
            arenaRecordsBtn = currentScene.add.text(
                currentScene.cameras.main.width / 2, 
                currentScene.cameras.main.height - 190,
                '查看战绩', 
                { fontSize: '16px', fill: '#fff', backgroundColor: '#333', padding: { x: 12, y: 6 } }
            ).setScrollFactor(0).setDepth(1000).setOrigin(0.5).setInteractive({ useHandCursor: true });
            
            arenaRecordsBtn.on('pointerdown', () => {
                socket.send(JSON.stringify({ type: 'arena_get_records' }));
            });
        }
    } else {
        // 隐藏按钮
        if (arenaEnterBtn) {
            arenaEnterBtn.destroy();
            arenaEnterBtn = null;
        }
        if (arenaRecordsBtn) {
            arenaRecordsBtn.destroy();
            arenaRecordsBtn = null;
        }
    }
}

// 显示战绩面板
function showArenaRecordsPanel(records) {
    if (!currentScene) return;
    
    // 关闭已有面板
    if (arenaRecordsPanel) {
        arenaRecordsPanel.destroy();
        arenaRecordsPanel = null;
    }
    
    const cam = currentScene.cameras.main;
    const panelW = 400, panelH = 350;
    const panelX = cam.width / 2 - panelW / 2;
    const panelY = cam.height / 2 - panelH / 2;
    
    arenaRecordsPanel = currentScene.add.container(panelX, panelY).setScrollFactor(0).setDepth(2000);
    
    // 背景
    const bg = currentScene.add.rectangle(0, 0, panelW, panelH, 0x1a1a2e, 0.95).setOrigin(0);
    const border = currentScene.add.rectangle(0, 0, panelW, panelH, 0x4a0080, 1).setOrigin(0).setStrokeStyle(3, 0x4a0080);
    border.setFillStyle();
    
    // 标题
    const title = currentScene.add.text(panelW / 2, 20, '⚔️ 斗魂场战绩 ⚔️', 
        { fontSize: '20px', fill: '#ffd700', fontStyle: 'bold' }).setOrigin(0.5, 0);
    
    // 关闭按钮
    const closeBtn = currentScene.add.text(panelW - 30, 10, '✕', 
        { fontSize: '24px', fill: '#ff6666' }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => {
        arenaRecordsPanel.destroy();
        arenaRecordsPanel = null;
    });
    
    arenaRecordsPanel.add([bg, border, title, closeBtn]);
    
    // 战绩列表
    let y = 60;
    if (records.length === 0) {
        const noRecord = currentScene.add.text(panelW / 2, y + 50, '暂无战绩记录', 
            { fontSize: '16px', fill: '#888' }).setOrigin(0.5, 0);
        arenaRecordsPanel.add(noRecord);
    } else {
        for (let i = 0; i < Math.min(records.length, 10); i++) {
            const r = records[i];
            const date = new Date(r.timestamp);
            const dateStr = `${date.getMonth()+1}-${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2,'0')}`;
            
            const recordText = currentScene.add.text(20, y, 
                `Lv${r.winnerLevel} ${r.winner} 击败 Lv${r.loserLevel} ${r.loser}  ${dateStr}`, 
                { fontSize: '14px', fill: '#ddd' });
            arenaRecordsPanel.add(recordText);
            y += 26;
        }
    }
}

// 显示竞技场大厅
function showArenaLobby(onlinePlayers, redTeam, blueTeam, isHost) {
    if (!currentScene) return;
    
    closeArenaUI();
    
    const cam = currentScene.cameras.main;
    const panelW = 600, panelH = 450;
    const panelX = cam.width / 2 - panelW / 2;
    const panelY = cam.height / 2 - panelH / 2;
    
    arenaPanel = currentScene.add.container(panelX, panelY).setScrollFactor(0).setDepth(2000);
    arenaPanel.externalButtons = [];
    
    // 背景
    const bg = currentScene.add.rectangle(0, 0, panelW, panelH, 0x1a1a2e, 0.95).setOrigin(0);
    const border = currentScene.add.rectangle(0, 0, panelW, panelH, 0x4a0080, 1).setOrigin(0).setStrokeStyle(3, 0x4a0080);
    border.setFillStyle();
    
    // 标题
    const title = currentScene.add.text(panelW / 2, 15, '⚔️ 武魂斗魂场 ⚔️', 
        { fontSize: '22px', fill: '#ffd700', fontStyle: 'bold' }).setOrigin(0.5, 0);
    
    arenaPanel.add([bg, border, title]);
    
    // 红队区域
    const redBg = currentScene.add.rectangle(20, 50, 180, 200, 0x8b0000, 0.3).setOrigin(0);
    const redTitle = currentScene.add.text(110, 55, '🔴 红队', { fontSize: '18px', fill: '#ff6666', fontStyle: 'bold' }).setOrigin(0.5, 0);
    arenaPanel.add([redBg, redTitle]);
    
    // 红队成员
    arenaPanel.redTeamTexts = [];
    for (let i = 0; i < 5; i++) {
        const member = redTeam[i];
        const text = currentScene.add.text(30, 85 + i * 30, 
            member ? `Lv${member.level} ${member.nickname}` : '空位', 
            { fontSize: '14px', fill: member ? '#fff' : '#666' });
        arenaPanel.add(text);
        arenaPanel.redTeamTexts.push(text);
    }
    
    // 蓝队区域
    const blueBg = currentScene.add.rectangle(220, 50, 180, 200, 0x00008b, 0.3).setOrigin(0);
    const blueTitle = currentScene.add.text(310, 55, '🔵 蓝队', { fontSize: '18px', fill: '#6666ff', fontStyle: 'bold' }).setOrigin(0.5, 0);
    arenaPanel.add([blueBg, blueTitle]);
    
    // 蓝队成员
    arenaPanel.blueTeamTexts = [];
    for (let i = 0; i < 5; i++) {
        const member = blueTeam[i];
        const text = currentScene.add.text(230, 85 + i * 30, 
            member ? `Lv${member.level} ${member.nickname}` : '空位', 
            { fontSize: '14px', fill: member ? '#fff' : '#666' });
        arenaPanel.add(text);
        arenaPanel.blueTeamTexts.push(text);
    }
    
    // 切换队伍按钮
    const switchRedBtn = currentScene.add.text(panelX + 110, panelY + 260, '加入红队', 
        { fontSize: '14px', fill: '#fff', backgroundColor: '#8b0000', padding: { x: 10, y: 5 } }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
    switchRedBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_switch_team', team: 'red' }));
    });
    arenaPanel.externalButtons.push(switchRedBtn);
    
    const switchBlueBtn = currentScene.add.text(panelX + 310, panelY + 260, '加入蓝队', 
        { fontSize: '14px', fill: '#fff', backgroundColor: '#00008b', padding: { x: 10, y: 5 } }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
    switchBlueBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_switch_team', team: 'blue' }));
    });
    arenaPanel.externalButtons.push(switchBlueBtn);
    
    // 在线玩家列表（仅房主可见）
    if (isHost) {
        const onlineTitle = currentScene.add.text(420, 55, '在线玩家', { fontSize: '16px', fill: '#aaa' }).setOrigin(0, 0);
        arenaPanel.add(onlineTitle);
        
        let oy = 80;
        for (let i = 0; i < Math.min(onlinePlayers.length, 8); i++) {
            const p = onlinePlayers[i];
            const pText = currentScene.add.text(420, oy, `Lv${p.level} ${p.nickname}`, 
                { fontSize: '13px', fill: '#ccc' });
            arenaPanel.add(pText);
            
            // 邀请按钮
            const inviteBtn = currentScene.add.text(panelX + 560, panelY + oy, '邀请', 
                { fontSize: '12px', fill: '#fff', backgroundColor: '#4a0080', padding: { x: 6, y: 3 } }
            ).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
            inviteBtn.targetId = p.id;
            inviteBtn.on('pointerdown', () => {
                socket.send(JSON.stringify({ type: 'arena_invite', targetPlayerId: inviteBtn.targetId }));
            });
            arenaPanel.externalButtons.push(inviteBtn);
            
            oy += 25;
        }
        
        // 开始按钮
        const startBtn = currentScene.add.text(panelX + panelW / 2, panelY + 380, '开始战斗', 
            { fontSize: '20px', fill: '#fff', backgroundColor: '#228b22', padding: { x: 20, y: 10 } }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
        startBtn.on('pointerdown', () => {
            socket.send(JSON.stringify({ type: 'arena_start' }));
        });
        arenaPanel.externalButtons.push(startBtn);
        arenaPanel.startBtn = startBtn;
    }
    
    // 离开按钮
    const leaveBtn = currentScene.add.text(panelX + panelW / 2, panelY + 420, '离开', 
        { fontSize: '16px', fill: '#fff', backgroundColor: '#666', padding: { x: 15, y: 8 } }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
    leaveBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_leave' }));
    });
    arenaPanel.externalButtons.push(leaveBtn);
}

// 更新竞技场大厅队伍显示
function updateArenaLobbyTeams(redTeam, blueTeam) {
    if (!arenaPanel) return;
    
    // 更新红队
    if (arenaPanel.redTeamTexts) {
        for (let i = 0; i < 5; i++) {
            const member = redTeam[i];
            arenaPanel.redTeamTexts[i].setText(member ? `Lv${member.level} ${member.nickname}` : '空位');
            arenaPanel.redTeamTexts[i].setStyle({ fill: member ? '#fff' : '#666' });
        }
    }
    
    // 更新蓝队
    if (arenaPanel.blueTeamTexts) {
        for (let i = 0; i < 5; i++) {
            const member = blueTeam[i];
            arenaPanel.blueTeamTexts[i].setText(member ? `Lv${member.level} ${member.nickname}` : '空位');
            arenaPanel.blueTeamTexts[i].setStyle({ fill: member ? '#fff' : '#666' });
        }
    }
}

// 更新房主UI
function updateArenaHostUI() {
    // 如果成为房主，显示开始按钮
    if (arenaIsHost && arenaPanel && !arenaPanel.startBtn) {
        const cam = currentScene.cameras.main;
        const panelW = 600;
        const panelX = cam.width / 2 - panelW / 2;
        const panelY = cam.height / 2 - 225;
        
        const startBtn = currentScene.add.text(panelX + panelW / 2, panelY + 380, '开始战斗', 
            { fontSize: '20px', fill: '#fff', backgroundColor: '#228b22', padding: { x: 20, y: 10 } }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(2001).setInteractive({ useHandCursor: true });
        startBtn.on('pointerdown', () => {
            socket.send(JSON.stringify({ type: 'arena_start' }));
        });
        arenaPanel.externalButtons.push(startBtn);
        arenaPanel.startBtn = startBtn;
    }
}

// 显示竞技场邀请弹窗
function showArenaInvitePopup(roomId, hostName, hostLevel) {
    if (!currentScene) return;
    
    if (arenaInvitePanel) {
        arenaInvitePanel.destroy();
        arenaInvitePanel = null;
    }
    
    const cam = currentScene.cameras.main;
    const panelW = 280, panelH = 120;
    const panelX = cam.width / 2 - panelW / 2;
    const panelY = cam.height / 2 - panelH / 2;
    
    arenaInvitePanel = currentScene.add.container(panelX, panelY).setScrollFactor(0).setDepth(2500);
    
    const bg = currentScene.add.rectangle(0, 0, panelW, panelH, 0x1a1a2e, 0.95).setOrigin(0);
    const border = currentScene.add.rectangle(0, 0, panelW, panelH, 0x4a0080, 1).setOrigin(0).setStrokeStyle(2, 0x4a0080);
    border.setFillStyle();
    
    const title = currentScene.add.text(panelW / 2, 15, '⚔️ 斗魂场邀请', 
        { fontSize: '16px', fill: '#ffd700' }).setOrigin(0.5, 0);
    const info = currentScene.add.text(panelW / 2, 45, `Lv${hostLevel} ${hostName} 邀请你`, 
        { fontSize: '14px', fill: '#fff' }).setOrigin(0.5, 0);
    
    arenaInvitePanel.add([bg, border, title, info]);
    
    // 接受按钮
    const acceptBtn = currentScene.add.text(panelX + 70, panelY + 85, '接受', 
        { fontSize: '14px', fill: '#fff', backgroundColor: '#228b22', padding: { x: 15, y: 6 } }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2501).setInteractive({ useHandCursor: true });
    acceptBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_invite_response', roomId: roomId, accepted: true }));
        arenaInvitePanel.destroy();
        acceptBtn.destroy();
        rejectBtn.destroy();
        arenaInvitePanel = null;
    });
    
    // 拒绝按钮
    const rejectBtn = currentScene.add.text(panelX + 210, panelY + 85, '拒绝', 
        { fontSize: '14px', fill: '#fff', backgroundColor: '#8b0000', padding: { x: 15, y: 6 } }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2501).setInteractive({ useHandCursor: true });
    rejectBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_invite_response', roomId: roomId, accepted: false }));
        arenaInvitePanel.destroy();
        acceptBtn.destroy();
        rejectBtn.destroy();
        arenaInvitePanel = null;
    });
    
    // 15秒后自动关闭
    currentScene.time.delayedCall(15000, () => {
        if (arenaInvitePanel) {
            arenaInvitePanel.destroy();
            acceptBtn.destroy();
            rejectBtn.destroy();
            arenaInvitePanel = null;
        }
    });
}

// 开始竞技场战斗
function startArenaFight() {
    if (!currentScene) return;
    
    // 关闭大厅面板
    if (arenaPanel) {
        if (arenaPanel.externalButtons) {
            arenaPanel.externalButtons.forEach(btn => btn && btn.destroy());
        }
        arenaPanel.destroy();
        arenaPanel = null;
    }
    
    // 保存玩家在主世界的位置和缩放
    if (players[playerId]) {
        arenaOriginalPos = { x: players[playerId].x, y: players[playerId].y };
        arenaOriginalScale = players[playerId].scaleX || 1;
        // 放大玩家2倍
        players[playerId].setScale(2);
        if (players[playerId].weaponSprite) {
            players[playerId].weaponSprite.setScale(2);
        }
    }
    
    // 隐藏所有主世界怪物
    hideMainWorldElements();
    
    // 移动玩家到竞技场出生点
    const spawnPos = arenaTeam === 'red' ? arenaMap.redSpawn : arenaMap.blueSpawn;
    if (players[playerId]) {
        players[playerId].x = spawnPos.x;
        players[playerId].y = spawnPos.y;
    }
    
    // 更新自己在arenaPlayers中的位置
    if (arenaPlayers[playerId]) {
        arenaPlayers[playerId].x = spawnPos.x;
        arenaPlayers[playerId].y = spawnPos.y;
    }
    
    // 创建竞技场地图背景
    createArenaMapBackground();
    
    // 创建竞技场内其他玩家的精灵
    createArenaPlayerSprites();
    
    // 创建竞技场UI（HP条等）
    createArenaUI();
    
    // 显示战斗开始提示
    const cam = currentScene.cameras.main;
    const fightText = currentScene.add.text(cam.width / 2, cam.height / 2, '⚔️ 战斗开始! ⚔️', 
        { fontSize: '36px', fill: '#ffd700', fontStyle: 'bold' }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(3000);
    
    currentScene.tweens.add({
        targets: fightText,
        alpha: 0,
        scale: 2,
        duration: 1500,
        onComplete: () => fightText.destroy()
    });
}

// 隐藏主世界元素（进入竞技场时）
function hideMainWorldElements() {
    // 隐藏所有怪物
    for (let mid in monsters) {
        if (monsters[mid]) {
            monsters[mid].setVisible(false);
            if (monsters[mid].levelText) monsters[mid].levelText.setVisible(false);
            if (monsters[mid].hpBar) monsters[mid].hpBar.setVisible(false);
            if (monsters[mid].hpBg) monsters[mid].hpBg.setVisible(false);
        }
    }
    
    // 隐藏其他玩家（非竞技场内的）
    for (let pid in players) {
        if (pid === playerId) continue;
        // 如果这个玩家不在竞技场中，隐藏
        if (!arenaPlayers[pid]) {
            if (players[pid]) {
                players[pid].setVisible(false);
                if (players[pid].nicknameText) players[pid].nicknameText.setVisible(false);
                if (players[pid].weaponSprite) players[pid].weaponSprite.setVisible(false);
            }
        }
    }
    
    // 隐藏掉落物
    for (let itemId in dropItems) {
        if (dropItems[itemId] && dropItems[itemId].sprite) {
            dropItems[itemId].sprite.setVisible(false);
            if (dropItems[itemId].text) dropItems[itemId].text.setVisible(false);
        }
    }
}

// 显示主世界元素（离开竞技场时）
function showMainWorldElements() {
    // 显示所有怪物
    for (let mid in monsters) {
        if (monsters[mid]) {
            monsters[mid].setVisible(true);
            if (monsters[mid].levelText) monsters[mid].levelText.setVisible(true);
            if (monsters[mid].hpBar) monsters[mid].hpBar.setVisible(true);
            if (monsters[mid].hpBg) monsters[mid].hpBg.setVisible(true);
        }
    }
    
    // 显示其他玩家
    for (let pid in players) {
        if (pid === playerId) continue;
        if (players[pid]) {
            players[pid].setVisible(true);
            if (players[pid].nicknameText) players[pid].nicknameText.setVisible(true);
            if (players[pid].weaponSprite) players[pid].weaponSprite.setVisible(true);
        }
    }
    
    // 显示掉落物
    for (let itemId in dropItems) {
        if (dropItems[itemId] && dropItems[itemId].sprite) {
            dropItems[itemId].sprite.setVisible(true);
            if (dropItems[itemId].text) dropItems[itemId].text.setVisible(true);
        }
    }
}

// 竞技场原始位置
let arenaOriginalPos = null;
// 竞技场原始缩放
let arenaOriginalScale = 1;
// 竞技场玩家精灵
let arenaPlayerSprites = {};
// 竞技场背景
let arenaBackground = null;
// 竞技场标题文字
let arenaTitleText = null;
// 竞技场UI
let arenaUIContainer = null;

// 创建竞技场地图背景
function createArenaMapBackground() {
    if (!currentScene || !arenaMap) return;
    
    const offsetY = arenaMap.offsetY || 0;
    const tileSize = arenaMap.tileSize || 3000;
    const arenaW = arenaMap.width;
    const arenaH = arenaMap.height;
    
    // 创建竞技场背景
    const graphics = currentScene.add.graphics();
    
    // 铺设亮灰色石制瓦片地面 (3000x3000)
    const tileStartX = -500;  // 居中偏移
    const tileStartY = offsetY - 500;
    
    // 石制瓦片底色
    graphics.fillStyle(0x9a9a9a, 1);  // 亮灰色
    graphics.fillRect(tileStartX, tileStartY, tileSize, tileSize);
    
    // 绘制瓦片网格（模拟石砖）
    const brickSize = 64;
    graphics.lineStyle(1, 0x7a7a7a, 0.5);
    for (let x = tileStartX; x <= tileStartX + tileSize; x += brickSize) {
        graphics.lineBetween(x, tileStartY, x, tileStartY + tileSize);
    }
    for (let y = tileStartY; y <= tileStartY + tileSize; y += brickSize) {
        graphics.lineBetween(tileStartX, y, tileStartX + tileSize, y);
    }
    
    // 添加一些瓦片纹理变化
    graphics.fillStyle(0x8a8a8a, 0.3);
    for (let i = 0; i < 50; i++) {
        const rx = tileStartX + Math.random() * tileSize;
        const ry = tileStartY + Math.random() * tileSize;
        graphics.fillRect(rx, ry, brickSize, brickSize);
    }
    
    // 竞技场区域 (2000x2000)，Y轴下移offsetY
    const arenaStartX = 0;
    const arenaStartY = offsetY;
    
    // 竞技场地面（稍微深一点的灰色）
    graphics.fillStyle(0xb0b0b0, 0.3);
    graphics.fillRect(arenaStartX, arenaStartY, arenaW, arenaH);
    
    // 红队区域标记
    graphics.fillStyle(0xff4444, 0.15);
    graphics.fillRect(arenaStartX, arenaStartY, 400, arenaH);
    
    // 蓝队区域标记
    graphics.fillStyle(0x4444ff, 0.15);
    graphics.fillRect(arenaStartX + arenaW - 400, arenaStartY, 400, arenaH);
    
    // 中线
    graphics.lineStyle(4, 0xffd700, 0.6);
    graphics.lineBetween(arenaStartX + arenaW / 2, arenaStartY, arenaStartX + arenaW / 2, arenaStartY + arenaH);
    
    // 绘制围栏（竞技场边界）
    const fenceHeight = 30;
    const fenceColor = 0x5c4033;  // 深棕色木栏
    
    // 上围栏
    graphics.fillStyle(fenceColor, 1);
    graphics.fillRect(arenaStartX - 10, arenaStartY - fenceHeight, arenaW + 20, fenceHeight);
    // 下围栏
    graphics.fillRect(arenaStartX - 10, arenaStartY + arenaH, arenaW + 20, fenceHeight);
    // 左围栏
    graphics.fillRect(arenaStartX - fenceHeight, arenaStartY - 10, fenceHeight, arenaH + 20);
    // 右围栏
    graphics.fillRect(arenaStartX + arenaW, arenaStartY - 10, fenceHeight, arenaH + 20);
    
    // 围栏装饰线
    graphics.lineStyle(3, 0x3d2817, 1);
    graphics.strokeRect(arenaStartX - 10, arenaStartY - 10, arenaW + 20, arenaH + 20);
    
    // 围栏柱子
    const postColor = 0x4a3728;
    graphics.fillStyle(postColor, 1);
    const postSize = 20;
    // 四角柱子
    graphics.fillRect(arenaStartX - postSize, arenaStartY - postSize, postSize * 2, postSize * 2);
    graphics.fillRect(arenaStartX + arenaW - postSize, arenaStartY - postSize, postSize * 2, postSize * 2);
    graphics.fillRect(arenaStartX - postSize, arenaStartY + arenaH - postSize, postSize * 2, postSize * 2);
    graphics.fillRect(arenaStartX + arenaW - postSize, arenaStartY + arenaH - postSize, postSize * 2, postSize * 2);
    
    graphics.setDepth(-100);
    arenaBackground = graphics;
    
    // 添加竞技场标题
    arenaTitleText = currentScene.add.text(arenaStartX + arenaW / 2, arenaStartY + 80, '⚔️ 武魂斗魂场 ⚔️', {
        fontSize: '36px',
        fill: '#ffd700',
        stroke: '#000',
        strokeThickness: 5
    }).setOrigin(0.5).setDepth(-99);
}

// 创建竞技场内玩家精灵
function createArenaPlayerSprites() {
    if (!currentScene) return;
    
    // 清理旧精灵
    for (let pid in arenaPlayerSprites) {
        if (arenaPlayerSprites[pid].sprite) arenaPlayerSprites[pid].sprite.destroy();
        if (arenaPlayerSprites[pid].nameText) arenaPlayerSprites[pid].nameText.destroy();
        if (arenaPlayerSprites[pid].hpBar) arenaPlayerSprites[pid].hpBar.destroy();
        if (arenaPlayerSprites[pid].hpBg) arenaPlayerSprites[pid].hpBg.destroy();
    }
    arenaPlayerSprites = {};
    
    // 为每个竞技场玩家创建精灵
    for (let pid in arenaPlayers) {
        if (pid === playerId) continue; // 自己用主角精灵
        
        const ap = arenaPlayers[pid];
        const playerData = players[pid];
        const isRed = ap.team === 'red';
        
        // 创建精灵（放大2倍）
        const sprite = currentScene.add.sprite(ap.x, ap.y, 'player_idle');
        sprite.setDepth(100);
        sprite.setScale(2);
        sprite.setTint(isRed ? 0xff6666 : 0x6666ff);
        sprite.play('player_idle');
        
        // 昵称（调整位置适应放大后的精灵）
        const nameText = currentScene.add.text(ap.x, ap.y - 70, 
            playerData?.nickname || 'Player', {
            fontSize: '16px',
            fill: isRed ? '#ff6666' : '#6666ff',
            stroke: '#000',
            strokeThickness: 2
        }).setOrigin(0.5).setDepth(101);
        
        // HP条背景（放大）
        const hpBg = currentScene.add.rectangle(ap.x, ap.y - 50, 80, 8, 0x333333).setDepth(101);
        // HP条
        const hpBar = currentScene.add.rectangle(ap.x - 40, ap.y - 50, 80, 8, isRed ? 0xff0000 : 0x0000ff).setOrigin(0, 0.5).setDepth(102);
        
        arenaPlayerSprites[pid] = {
            sprite,
            nameText,
            hpBar,
            hpBg,
            team: ap.team
        };
    }
}

// 创建竞技场UI
function createArenaUI() {
    if (!currentScene) return;
    
    const cam = currentScene.cameras.main;
    
    // 创建UI容器
    arenaUIContainer = currentScene.add.container(0, 0).setScrollFactor(0).setDepth(2000);
    
    // 队伍信息
    const teamText = currentScene.add.text(cam.width / 2, 20, 
        `你是 ${arenaTeam === 'red' ? '🔴红队' : '🔵蓝队'}`, {
        fontSize: '18px',
        fill: arenaTeam === 'red' ? '#ff6666' : '#6666ff',
        stroke: '#000',
        strokeThickness: 2
    }).setOrigin(0.5, 0);
    
    // 离开按钮
    const leaveBtn = currentScene.add.text(cam.width - 80, 20, '离开', {
        fontSize: '16px',
        fill: '#fff',
        backgroundColor: '#8b0000',
        padding: { x: 10, y: 5 }
    }).setInteractive({ useHandCursor: true });
    leaveBtn.on('pointerdown', () => {
        socket.send(JSON.stringify({ type: 'arena_leave' }));
    });
    
    arenaUIContainer.add([teamText, leaveBtn]);
}

// 更新竞技场（在update中调用）
function updateArena() {
    if (!inArena || arenaState !== 'fighting') return;
    
    // 更新其他玩家精灵位置
    for (let pid in arenaPlayerSprites) {
        const ap = arenaPlayers[pid];
        const sprites = arenaPlayerSprites[pid];
        if (!ap || !sprites) continue;
        
        // 更新位置（调整适应放大后的精灵）
        sprites.sprite.x = ap.x;
        sprites.sprite.y = ap.y;
        sprites.nameText.x = ap.x;
        sprites.nameText.y = ap.y - 70;
        sprites.hpBg.x = ap.x;
        sprites.hpBg.y = ap.y - 50;
        
        // 更新HP条（放大后的尺寸）
        const hpPercent = Math.max(0, ap.hp / ap.maxHp);
        sprites.hpBar.x = ap.x - 40;
        sprites.hpBar.y = ap.y - 50;
        sprites.hpBar.width = 80 * hpPercent;
        
        // 如果HP为0，隐藏精灵
        if (ap.hp <= 0) {
            sprites.sprite.setVisible(false);
            sprites.nameText.setVisible(false);
            sprites.hpBar.setVisible(false);
            sprites.hpBg.setVisible(false);
        }
    }
}

// 竞技场内攻击处理
function handleArenaAttackInput() {
    if (!inArena || arenaState !== 'fighting') return false;
    
    // 找到最近的敌人
    let nearestEnemy = null;
    let nearestDist = Infinity;
    const myPos = players[playerId];
    if (!myPos) return false;
    
    for (let pid in arenaPlayers) {
        if (pid === playerId) continue;
        const ap = arenaPlayers[pid];
        if (ap.team === arenaTeam || ap.hp <= 0) continue;
        
        const dx = ap.x - myPos.x;
        const dy = ap.y - myPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < nearestDist) {
            nearestDist = dist;
            nearestEnemy = pid;
        }
    }
    
    // 如果有敌人在攻击范围内
    const attackRange = getAttackRange() + 30;
    if (nearestEnemy && nearestDist <= attackRange) {
        socket.send(JSON.stringify({
            type: 'arena_attack',
            targetId: nearestEnemy
        }));
        return true;
    }
    
    return false;
}

// 竞技场内移动处理
function sendArenaMove() {
    if (!inArena || arenaState !== 'fighting') return;
    if (!players[playerId]) return;
    
    socket.send(JSON.stringify({
        type: 'arena_move',
        x: players[playerId].x,
        y: players[playerId].y
    }));
}

// 显示比赛结果
function showArenaMatchResult(winningTeam) {
    if (!currentScene) return;
    
    const cam = currentScene.cameras.main;
    const isWinner = arenaTeam === winningTeam;
    
    const resultText = currentScene.add.text(cam.width / 2, cam.height / 2, 
        isWinner ? '🏆 胜利! 🏆' : '💀 失败 💀', 
        { fontSize: '48px', fill: isWinner ? '#ffd700' : '#ff0000', fontStyle: 'bold' }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(3000);
    
    const subText = currentScene.add.text(cam.width / 2, cam.height / 2 + 60, 
        '5秒后返回主世界...', 
        { fontSize: '18px', fill: '#aaa' }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(3000);
    
    currentScene.time.delayedCall(5000, () => {
        resultText.destroy();
        subText.destroy();
    });
}

// 关闭竞技场UI
function closeArenaUI() {
    if (arenaPanel) {
        if (arenaPanel.externalButtons) {
            arenaPanel.externalButtons.forEach(btn => btn && btn.destroy());
        }
        arenaPanel.destroy();
        arenaPanel = null;
    }
    
    if (arenaRecordsPanel) {
        arenaRecordsPanel.destroy();
        arenaRecordsPanel = null;
    }
    
    if (arenaInvitePanel) {
        arenaInvitePanel.destroy();
        arenaInvitePanel = null;
    }
    
    // 清理竞技场背景
    if (arenaBackground) {
        arenaBackground.destroy();
        arenaBackground = null;
    }
    
    // 清理竞技场标题
    if (arenaTitleText) {
        arenaTitleText.destroy();
        arenaTitleText = null;
    }
    
    // 清理竞技场玩家精灵
    for (let pid in arenaPlayerSprites) {
        const sprites = arenaPlayerSprites[pid];
        if (sprites.sprite) sprites.sprite.destroy();
        if (sprites.nameText) sprites.nameText.destroy();
        if (sprites.hpBar) sprites.hpBar.destroy();
        if (sprites.hpBg) sprites.hpBg.destroy();
    }
    arenaPlayerSprites = {};
    
    // 清理竞技场UI容器
    if (arenaUIContainer) {
        arenaUIContainer.destroy();
        arenaUIContainer = null;
    }
    
    // 恢复玩家位置和缩放
    if (players[playerId]) {
        if (arenaOriginalPos) {
            players[playerId].x = arenaOriginalPos.x;
            players[playerId].y = arenaOriginalPos.y;
            arenaOriginalPos = null;
        }
        // 恢复原始缩放
        players[playerId].setScale(arenaOriginalScale);
        if (players[playerId].weaponSprite) {
            players[playerId].weaponSprite.setScale(arenaOriginalScale);
        }
        arenaOriginalScale = 1;
    }
    
    // 恢复主世界元素显示
    showMainWorldElements();
}


// 显示竞技场弹丸特效
function showArenaProjectile(startX, startY, angle, skill) {
    if (!currentScene) return;
    
    const range = (skill.range || 100) * 3;
    const endX = startX + Math.cos(angle) * range;
    const endY = startY + Math.sin(angle) * range;
    
    // 获取技能颜色
    const color = getSkillColor(skill.element);
    const colorHex = parseInt(color.replace('#', ''), 16);
    
    // 创建弹丸
    const projectile = currentScene.add.circle(startX, startY, 12, colorHex, 1);
    projectile.setDepth(200);
    
    // 弹丸拖尾
    const trail = currentScene.add.graphics();
    trail.setDepth(199);
    
    // 弹丸飞行动画
    currentScene.tweens.add({
        targets: projectile,
        x: endX,
        y: endY,
        duration: 400,
        ease: 'Linear',
        onUpdate: () => {
            // 绘制拖尾
            trail.clear();
            trail.lineStyle(8, colorHex, 0.5);
            trail.lineBetween(startX, startY, projectile.x, projectile.y);
        },
        onComplete: () => {
            // 爆炸效果
            const explosion = currentScene.add.circle(projectile.x, projectile.y, 20, colorHex, 0.8);
            explosion.setDepth(200);
            currentScene.tweens.add({
                targets: explosion,
                scaleX: 2,
                scaleY: 2,
                alpha: 0,
                duration: 200,
                onComplete: () => explosion.destroy()
            });
            
            projectile.destroy();
            trail.destroy();
        }
    });
}
