/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》資料核心 (js/data.js)
 * 11 位可選角色（7 位同事主角含老油條 Hank + 4 位原創 NPC）、社畜武器庫、3 大亂鬥主場
 * ========================================================================== */
(function (global) {
  'use strict';

  // ── 必殺技類型定義（致敬 FC 熱血行進曲經典格鬥招式） ──
  const SPECIAL_MOVES = {
    mach_punch: {
      id: 'mach_punch',
      style: '馬赫連打拳',
      color: '#38bdf8',
      glow: '#e0f2fe',
      dmg: 18,
      hits: 4,
      range: 76,
      knockback: 360,
      cooldown: 5.5,
      desc: '超高速連環拳影，瞬間把前方對手轟飛！'
    },
    mach_kick: {
      id: 'mach_kick',
      style: '馬赫旋風踢',
      color: '#2dd4bf',
      glow: '#ccfbf1',
      dmg: 17,
      hits: 3,
      range: 84,
      knockback: 400,
      cooldown: 5.2,
      desc: '殘影級高速連續踢擊，中距離搶攻神技！'
    },
    taiji_deflect: {
      id: 'taiji_deflect',
      style: '太極推手・四兩撥千斤',
      color: '#fbbf24',
      glow: '#fef3c7',
      dmg: 16,
      hits: 1,
      range: 92,
      knockback: 490,
      cooldown: 5.0,
      deflects: true,
      desc: '擺出沉穩太極架勢震開周圍所有人與武器，順勢化解攻勢！'
    },
    oily_slide: {
      id: 'oily_slide',
      style: '身法滑步・靈巧閃避',
      color: '#f59e0b',
      glow: '#fef08a',
      dmg: 14,
      hits: 1,
      range: 110,
      knockback: 340,
      cooldown: 4.8,
      dashSpeed: 540,
      invuln: 0.45,
      desc: '低身位高速滑步並附帶短暫無敵，靈巧穿梭全場！'
    },
    human_torpedo: {
      id: 'human_torpedo',
      style: '人間魚雷・推進衝撞',
      color: '#f97316',
      glow: '#ffedd5',
      dmg: 22,
      hits: 1,
      range: 96,
      knockback: 520,
      cooldown: 6.0,
      dashSpeed: 580,
      desc: '水平噴射突進，把路徑上的目標全數撞飛出場！'
    },
    stamp_drop: {
      id: 'stamp_drop',
      style: '駁回紅印・天降重壓',
      color: '#e11d48',
      glow: '#ffe4e6',
      dmg: 21,
      hits: 1,
      range: 108,
      knockback: 440,
      cooldown: 5.8,
      aoe: true,
      stampText: '駁回！',
      desc: '躍起後重壓蓋下巨大紅印，震飛周圍所有對手！'
    },
    giant_swing: {
      id: 'giant_swing',
      style: '鐵人旋風・人體風車',
      color: '#eab308',
      glow: '#fef9c3',
      dmg: 23,
      hits: 2,
      range: 98,
      knockback: 500,
      cooldown: 6.0,
      aoe: true,
      desc: '猛力迴旋掃蕩四周，靠太近的同事全部被捲飛！'
    },
    tiger_upper: {
      id: 'tiger_upper',
      style: '猛虎昇龍・跨國重拳',
      color: '#fb923c',
      glow: '#ffedd5',
      dmg: 20,
      hits: 2,
      range: 80,
      knockback: 460,
      cooldown: 5.5,
      launchY: 420,
      desc: '伴隨虎嘯上鉤重拳，把對手高高打飛至半空！'
    },
    tactical_burst: {
      id: 'tactical_burst',
      style: '軍師神算・氣場震爆',
      color: '#8b5cf6',
      glow: '#ede9fe',
      dmg: 19,
      hits: 1,
      range: 118,
      knockback: 450,
      cooldown: 5.6,
      aoe: true,
      desc: '精準預判周遭彈道，釋放360度戰術衝擊波反制圍攻！'
    },
    packet_shock: {
      id: 'packet_shock',
      style: 'RJ45・高壓電網衝擊',
      color: '#06b6d4',
      glow: '#cffafe',
      dmg: 18,
      hits: 2,
      range: 115,
      knockback: 410,
      cooldown: 5.6,
      aoe: true,
      desc: '機房超載放電，麻痺並震退範圍內所有對手！'
    },
    invoice_cyclone: {
      id: 'invoice_cyclone',
      style: '退件旋風・統編龍捲',
      color: '#ec4899',
      glow: '#fce7f3',
      dmg: 19,
      hits: 3,
      range: 102,
      knockback: 430,
      cooldown: 5.5,
      aoe: true,
      stampText: '補統編！',
      desc: '旋轉揮舞退件資料夾，把四周對手捲進行政風暴！'
    },
    caffeine_blitz: {
      id: 'caffeine_blitz',
      style: '三倍濃縮・音速亂舞',
      color: '#fde047',
      glow: '#ffffff',
      dmg: 17,
      hits: 4,
      range: 86,
      knockback: 380,
      cooldown: 4.9,
      dashSpeed: 520,
      desc: '咖啡因過載極速突刺連打，快到讓人看不清殘影！'
    },
    cat_stomp: {
      id: 'cat_stomp',
      style: '霸道貓掌・泰山壓頂',
      color: '#ea580c',
      glow: '#ffedd5',
      dmg: 24,
      hits: 1,
      range: 116,
      knockback: 510,
      cooldown: 6.2,
      aoe: true,
      desc: '橘貓部長全力起跳重砸地面，激起全場大震動！'
    }
  };

  // ── 11 位可選角色（7 同事含 Hank + 4 原創 NPC） ──
  const CHARACTERS = [
    {
      id: 'ironman',
      code: 'A',
      name: '赤紅戰神',
      title: '赤紅機甲騎士',
      role: '烈焰重甲型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_ironman_pixel.png',
      spriteSheet: 'assets/sprites/sheet_ironman.png',
      sheetCol3Mode: 'action',
      stats: { hp: 112, atk: 15, spd: 13, def: 14, grab: 14 },
      special: { type: 'human_torpedo', name: '赤紅烈焰・光束戰斧斬' },
      pixel: {
        skin: '#f2c4a2', hair: '#3b2417', hairStyle: 'short',
        glasses: 'none', shirt: '#b91c1c', shirtStyle: 'ironman',
        tie: null, pants: '#991b1b', shoes: '#eab308',
        accent: '#f97316', isIronMan: false
      },
      quotes: {
        special: ['全功率輸出——光束戰斧開斬！', '烈焰推進超載——衝啊！'],
        ko: ['現場結案，完美收官！', '重裝盾擊，輕鬆搞定！'],
        hit: ['裝甲完整度下降 10%！', '舉起紅金大盾，穩住！'],
        win: ['赤紅機甲出陣，全場無人能敵！']
      }
    },
    {
      id: 'hank',
      code: 'K',
      name: 'Hank',
      title: '資深前輩',
      role: '太極反擊型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_hank_pixel.png',
      spriteSheet: 'assets/sprites/sheet_hank.png',
      sheetCol3Mode: 'action',
      stats: { hp: 108, atk: 12, spd: 14, def: 15, grab: 15 },
      special: { type: 'taiji_deflect', name: '太極推手・四兩撥千斤' },
      altSpecial: { type: 'oily_slide', name: '身法滑步・靈巧閃避' },
      pixel: {
        skin: '#ecc19c', hair: '#27272a', hairStyle: 'slick_oily',
        glasses: 'tinted', shirt: '#0f766e', shirtStyle: 'polo',
        tie: null, pants: '#334155', shoes: '#78350f',
        accent: '#fbbf24', hasThermos: true
      },
      quotes: {
        special: ['照 SOP 走就好，四兩撥千斤！', '別急，先喝口茶冷靜一下～'],
        ko: ['穩紮穩打，順手收官！', '經驗就是最好的防禦！'],
        hit: ['慢一點，有話好好說嘛！', '這招力道挺紮實的！'],
        win: ['沉住氣慢慢打，笑到最後才是贏家！']
      }
    },
    {
      id: 'vdong',
      code: 'E',
      name: 'V董',
      title: '人妻戰士',
      role: '狡猾控場型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_vdong_pixel.png',
      spriteSheet: 'assets/sprites/sheet_vdong.png',
      stats: { hp: 104, atk: 13, spd: 14, def: 12, grab: 15 },
      special: { type: 'stamp_drop', name: '嘴上核准・天降駁回印' },
      pixel: {
        skin: '#f2c4a2', hair: '#1e1e24', hairStyle: 'parted',
        glasses: 'halfrim', shirt: '#2b2d38', shirtStyle: 'suit',
        tie: '#1d4ed8', pants: '#1f2937', shoes: '#111827',
        accent: '#e11d48', grin: true
      },
      quotes: {
        special: ['笑著說好，背面直接蓋駁回！', '想得美～吃我一記大紅印！'],
        ko: ['這案子駁回，下一位！', '公文夾收好囉～'],
        hit: ['喂！今晚團本不能遲到啊！', '眼鏡差點飛出去！'],
        win: ['人妻戰士從不加班，輕鬆拿下！']
      }
    },
    {
      id: 'he',
      code: 'D',
      name: '和董',
      title: '南霸天',
      role: '極速連踢型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_he_pixel.png',
      spriteSheet: 'assets/sprites/sheet_he.png',
      sheetCol3Mode: 'action',
      stats: { hp: 98, atk: 13, spd: 16, def: 11, grab: 13 },
      special: { type: 'mach_kick', name: '南國極速・馬赫旋風踢' },
      pixel: {
        skin: '#eab994', hair: '#232329', hairStyle: 'cap_back',
        glasses: 'square', hat: '#4b5563', shirt: '#1e6b52', shirtStyle: 'tee_strap',
        sleeves: '#111827', pants: '#374151', shoes: '#10b981',
        accent: '#2dd4bf'
      },
      quotes: {
        special: ['南霸天出手，連車尾燈都看不到！', '追得上海風再說吧！'],
        ko: ['太慢啦！直接送你出場！', '速度就是正義！'],
        hit: ['靠！鴨舌帽差點飛走！', '誰偷踢我腳踝！'],
        win: ['南部海風所向披靡，全場最速！']
      }
    },
    {
      id: 'tian',
      code: 'B',
      name: '田廠長',
      title: '草根硬漢',
      role: '重裝坦克型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_tian_pixel.png',
      spriteSheet: 'assets/sprites/sheet_tian.png',
      sheetCol3Mode: 'action',
      stats: { hp: 122, atk: 14, spd: 11, def: 16, grab: 15 },
      special: { type: 'giant_swing', name: '苦幹實幹・廠長旋風掃' },
      pixel: {
        skin: '#e7b690', hair: '#1c1917', hairStyle: 'spiky_up',
        glasses: 'thick', shirt: '#eab308', shirtStyle: 'plaid',
        backpack: '#1f2937', pants: '#4b5563', shoes: '#78350f',
        accent: '#f59e0b'
      },
      quotes: {
        special: ['苦幹實幹！現場通通讓開！', '腳踏實地，看我全場橫掃！'],
        ko: ['現場熬過來的，沒在怕啦！', '一拳送你去巡廠！'],
        hit: ['就這點力道？抓癢而已！', '背包還在，撐得住！'],
        win: ['實戰才是硬道理，穩穩奪冠！']
      }
    },
    {
      id: 'chou',
      code: 'C',
      name: '周董',
      title: '跨國猛虎 PM',
      role: '均衡格鬥型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_chou_pixel.png',
      spriteSheet: 'assets/sprites/sheet_chou.png',
      sheetCol3Mode: 'action',
      stats: { hp: 108, atk: 14, spd: 13, def: 13, grab: 14 },
      special: { type: 'tiger_upper', name: '跨國猛虎・昇龍重拳' },
      pixel: {
        skin: '#eab896', hair: '#18181b', hairStyle: 'slick',
        glasses: 'none', shirt: '#18181b', shirtStyle: 'black_suit',
        pants: '#09090b', shoes: '#27272a',
        accent: '#fb923c'
      },
      quotes: {
        special: ['哪國窗口我都搞得定，接招！', '猛虎 PM 親自對接！'],
        ko: ['Excuse me？這案子我結案了！', '優雅收尾！'],
        hit: ['喂！別弄皺我的全黑西裝！', '這需求變更太突然了吧！'],
        win: ['跨國格局，全場輕鬆拿捏！']
      }
    },
    {
      id: 'lee',
      code: 'F',
      name: '李執行長',
      title: '智力天花板',
      role: '戰術控場型',
      isNpc: false,
      featured: true,
      portrait: 'assets/portraits/char_lee_pixel.png',
      spriteSheet: 'assets/sprites/sheet_lee.png',
      sheetCol3Mode: 'action',
      stats: { hp: 104, atk: 14, spd: 13, def: 12, grab: 13 },
      special: { type: 'tactical_burst', name: '軍師神算・氣場震爆' },
      pixel: {
        skin: '#e6b492', hair: '#18181b', hairStyle: 'short',
        glasses: 'none', shirt: '#1f2937', shirtStyle: 'tactical',
        pants: '#111827', shoes: '#374151',
        accent: '#8b5cf6'
      },
      quotes: {
        special: ['一切都在我的計算之中！', '這個站位我三秒前就算透了！'],
        ko: ['勝負早在開局就已底定！', '精準控場！'],
        hit: ['嗯…這個變數有點意外！', '看來得重新建模了！'],
        win: ['用智商輾壓大亂鬥，剛剛好而已。']
      }
    },
    {
      id: 'itnerd',
      code: 'G',
      name: '機房阿宅',
      title: '機房夜神',
      role: '範圍電擊型',
      isNpc: true,
      portrait: 'assets/portraits/char_itnerd.png',
      stats: { hp: 100, atk: 13, spd: 13, def: 11, grab: 12 },
      special: { type: 'packet_shock', name: 'RJ45・高壓電網衝擊' },
      pixel: {
        skin: '#f0c8a8', hair: '#1e1b24', hairStyle: 'curly',
        glasses: 'thick', shirt: '#1e293b', shirtStyle: 'hoodie',
        pants: '#334155', shoes: '#0ea5e9',
        accent: '#06b6d4'
      },
      quotes: {
        special: ['誰又拔我機櫃網路線？！', 'Ping 值 9999，通通斷線！'],
        ko: ['目標已強制登出！'],
        hit: ['伺服器過載啦——！'],
        win: ['維護視窗結束，全場重開機！']
      }
    },
    {
      id: 'meifeng',
      code: 'H',
      name: '美鳳姐',
      title: '行政大姐',
      role: '茶水間霸主',
      isNpc: true,
      portrait: 'assets/portraits/char_meifeng.png',
      stats: { hp: 112, atk: 14, spd: 12, def: 14, grab: 14 },
      special: { type: 'invoice_cyclone', name: '退件旋風・統編龍捲' },
      pixel: {
        skin: '#f5ccb0', hair: '#2e1f1b', hairStyle: 'bob',
        glasses: 'red', shirt: '#d97706', shirtStyle: 'cardigan',
        pants: '#44403c', shoes: '#991b1b',
        accent: '#ec4899'
      },
      quotes: {
        special: ['發票沒打統編？退件重跑！', '茶水間剛拖地不准亂跑！'],
        ko: ['表單沒簽完不准走！'],
        hit: ['哎呀！我的保溫杯差點灑了！'],
        win: ['行政流程不可違逆！']
      }
    },
    {
      id: 'kevin',
      code: 'I',
      name: '凱文',
      title: '咖啡狂魔',
      role: '高速突襲型',
      isNpc: true,
      portrait: 'assets/portraits/char_kevin.png',
      stats: { hp: 96, atk: 13, spd: 16, def: 10, grab: 12 },
      special: { type: 'caffeine_blitz', name: '三倍濃縮・音速亂舞' },
      pixel: {
        skin: '#f3c6a5', hair: '#5c3a21', hairStyle: 'spiky',
        glasses: 'none', shirt: '#06b6d4', shirtStyle: 'street',
        pants: '#1e293b', shoes: '#eab308',
        accent: '#fde047'
      },
      quotes: {
        special: ['48 小時沒睡，手速超頻啦！', '再來一杯特濃冰美式！'],
        ko: ['咖啡因就是力量！'],
        hit: ['哇啊！血糖驟降——！'],
        win: ['通宵改版還能拿第一，我無敵了！']
      }
    },
    {
      id: 'catboss',
      code: 'J',
      name: '胖虎部長',
      title: '鎮社橘貓',
      role: '重裝霸體型',
      isNpc: true,
      portrait: 'assets/portraits/char_catboss.png',
      stats: { hp: 120, atk: 15, spd: 12, def: 15, grab: 13 },
      special: { type: 'cat_stomp', name: '霸道貓掌・泰山壓頂' },
      pixel: {
        skin: '#f59e0b', hair: '#d97706', hairStyle: 'cat',
        glasses: 'none', shirt: '#f59e0b', shirtStyle: 'cat_tie',
        tie: '#dc2626', pants: '#ea580c', shoes: '#fef3c7',
        accent: '#f97316', isCat: true
      },
      quotes: {
        special: ['喵——！（罐罐預算別想砍！）', '本部長親自壓場喵！'],
        ko: ['區區鏟屎官，不堪一擊喵！'],
        hit: ['嘶哈！！敢碰本部長？！'],
        win: ['全體起立，開罐慶祝喵！']
      }
    }
  ];

  // ── 社畜大亂鬥武器庫 ──
  const WEAPONS = {
    cable: {
      id: 'cable',
      name: '快充槍線',
      color: '#0ea5e9',
      accent: '#1e293b',
      dmg: 14,
      throwDmg: 18,
      range: 86,
      knockback: 380,
      durability: 5,
      explosive: false,
      desc: '中距離鞭抽，甩起來像流星錘！'
    },
    clipboard: {
      id: 'clipboard',
      name: '稽核缺失夾板',
      color: '#b45309',
      accent: '#ef4444',
      dmg: 12,
      throwDmg: 16,
      range: 64,
      knockback: 320,
      durability: 5,
      stampText: '重大缺失！',
      desc: '拍頭直接蓋紅色缺失印章！'
    },
    cone: {
      id: 'cone',
      name: '安全三角錐',
      color: '#f97316',
      accent: '#f8fafc',
      dmg: 11,
      throwDmg: 19,
      range: 60,
      knockback: 350,
      durability: 4,
      desc: '砸人超痛的現場安全錐！'
    },
    extinguisher: {
      id: 'extinguisher',
      name: '站點滅火器',
      color: '#dc2626',
      accent: '#facc15',
      dmg: 15,
      throwDmg: 24,
      range: 62,
      knockback: 460,
      durability: 3,
      explosive: true,
      desc: '丟出去噴白煙爆破，範圍擊飛！'
    },
    chair: {
      id: 'chair',
      name: '會議摺疊椅',
      color: '#475569',
      accent: '#cbd5e1',
      dmg: 16,
      throwDmg: 22,
      range: 74,
      knockback: 440,
      durability: 4,
      desc: '摔角經典神兵，重擊必倒！'
    },
    keyboard: {
      id: 'keyboard',
      name: '機械青軸鍵盤',
      color: '#1e293b',
      accent: '#38bdf8',
      dmg: 13,
      throwDmg: 17,
      range: 68,
      knockback: 340,
      durability: 5,
      desc: '敲起來喀噠響的社畜利器！'
    },
    coffee: {
      id: 'coffee',
      name: '滾燙美式壺',
      color: '#78350f',
      accent: '#fb923c',
      dmg: 12,
      throwDmg: 23,
      range: 58,
      knockback: 420,
      durability: 2,
      explosive: true,
      desc: '投擲引爆滾燙咖啡衝擊波！'
    },
    pipe: {
      id: 'pipe',
      name: '機房鐵管',
      color: '#94a3b8',
      accent: '#e2e8f0',
      dmg: 15,
      throwDmg: 20,
      range: 78,
      knockback: 410,
      durability: 5,
      desc: '熱血系列經典定番鐵管！'
    }
  };

  // ── 3 大亂鬥主場（EVOASIS 充電站首發第一主場！） ──
  const ARENAS = [
    {
      id: 'charging',
      num: 1,
      name: 'EVOASIS 充電站・場所稽核找毛病',
      shortName: '充電站稽核',
      subtitle: '首發主場・快充槍線與缺失區大亂鬥',
      bgImg: 'assets/arenas/arena_charging.png',
      // 2.5D 可行走區域（精準對齊實景像素版水泥停車格地坪）
      bounds: { xMin: 56, xMax: 904, zMin: 405, zMax: 512 },
      ringOutEdges: true, // 左右邊界車道紅線被打飛會扣血彈回
      ringOutLabel: '衝出車道紅線！',
      ringOutDmg: 10,
      weapons: ['cable', 'clipboard', 'cone', 'extinguisher'],
      signatureEvent: 'audit',
      floorAccent: '#06b6d4',
      bgmTempo: 1.04,
      desc: '陽光燦爛的 24hr 超充站！撿起快充槍線、三角錐與稽核夾板大亂鬥，小心突擊稽核缺失區！'
    },
    {
      id: 'boardroom',
      num: 2,
      name: 'EVOASIS 綠能展場・參展大亂鬥',
      shortName: '綠能展場擂台',
      subtitle: '展場焦點・摺疊椅與貴賓巡攤',
      bgImg: 'assets/arenas/arena_boardroom.png',
      bounds: { xMin: 72, xMax: 888, zMin: 418, zMax: 514 },
      ringOutEdges: true,
      ringOutLabel: '衝出展場紅線！',
      ringOutDmg: 12,
      weapons: ['chair', 'cable', 'clipboard', 'coffee'],
      signatureEvent: 'boss_patrol',
      floorAccent: '#f59e0b',
      bgmTempo: 1.08,
      desc: '萬眾矚目的 GREEN ENERGY 綠能大展主攤位！在超充展示機前展開無差別對決，小心老闆與貴賓隨時巡攤！'
    },
    {
      id: 'pool',
      num: 3,
      name: '高空無邊際泳池・員旅慶功夜戰',
      shortName: '無邊際泳池夜戰',
      subtitle: '高空夜景・泳池落水與躺椅混戰',
      bgImg: 'assets/arenas/arena_pool.png',
      bounds: { xMin: 64, xMax: 896, zMin: 390, zMax: 512 },
      ringOutEdges: true,
      ringOutLabel: '摔進無邊際泳池！',
      ringOutDmg: 13,
      weapons: ['chair', 'coffee', 'cone', 'extinguisher'],
      signatureEvent: 'hot_potato',
      floorAccent: '#2dd4bf',
      bgmTempo: 1.10,
      desc: '奢華飯店高空夜景與無邊際泳池！員工旅遊慶功宴演變成無差別落水大亂鬥！'
    },
    {
      id: 'shalun',
      num: 4,
      name: '台南沙崙車站・出差趕高鐵亂鬥',
      shortName: '沙崙車站趕車',
      subtitle: '出差現場・區間車倒數與站前車道混戰',
      bgImg: 'assets/arenas/arena_shalun.png',
      bounds: { xMin: 64, xMax: 896, zMin: 350, zMax: 512 },
      ringOutEdges: true,
      ringOutLabel: '衝出沙崙站前紅線！',
      ringOutDmg: 13,
      weapons: ['cone', 'clipboard', 'cable', 'pipe'],
      signatureEvent: 'audit',
      floorAccent: '#3b82f6',
      bgmTempo: 1.12,
      desc: '台南沙崙車站出差實景！區間車就要開了，誰能搶先衝進閘門、誰會被留在歸仁？'
    },
    {
      id: 'rooftop',
      num: 5,
      name: '公司頂樓黃昏天台',
      shortName: '黃昏頂樓天台',
      subtitle: '終極決戰・高空強風與全武器混戰',
      bgImg: 'assets/arenas/arena_rooftop.png',
      bounds: { xMin: 64, xMax: 896, zMin: 280, zMax: 500 },
      ringOutEdges: true,
      ringOutLabel: '撞上天台護欄！',
      ringOutDmg: 14,
      weapons: ['pipe', 'chair', 'extinguisher', 'coffee'],
      signatureEvent: 'hot_potato',
      floorAccent: '#fb923c',
      bgmTempo: 1.14,
      desc: '夕陽西下的高樓天台，下班前的最後一場社畜尊嚴之戰！小心燙手 P0 客訴炸彈！'
    }
  ];

  // ── 賽事藍圖（Phase 1 啟用大亂鬥，預留 Phase 2~4 進行曲項目清單） ──
  const MARCH_EVENTS = [
    { id: 'brawl', num: 1, name: '無差別大亂鬥', status: 'ready', desc: '4 人 FFA 自由混戰（充電站稽核／會議室／天台）' },
    { id: 'crosscountry', num: 2, name: '上班遲到越野賽', status: 'planned', desc: 'Phase 2 擴充：橫向捲軸障礙賽跑＋沿途互毆' },
    { id: 'obstacle', num: 3, name: '辦公室機關闖關', status: 'planned', desc: 'Phase 3 擴充：多房間機關陷阱與抓人往後丟' },
    { id: 'ballbreak', num: 4, name: '年終大彩球爭奪戰', status: 'planned', desc: 'Phase 4 擴充：雙柱攀爬扯後腿、尾刀搶爆彩球' }
  ];

  const ASSET_MANIFEST = CHARACTERS.map(c => ({
    id: 'char_' + c.id,
    label: `${c.name}（${c.title}）`,
    src: c.portrait,
    optional: c.id === 'hank' // Hank 支援直接上傳照片或使用像素臉
  })).concat(ARENAS.map(a => ({
    id: 'arena_' + a.id,
    label: a.name,
    src: a.bgImg,
    optional: false
  })));

  function getChar(id) {
    return CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
  }

  function getArena(id) {
    return ARENAS.find(a => a.id === id) || ARENAS[0];
  }

  function getWeapon(id) {
    return WEAPONS[id] || WEAPONS.pipe;
  }

  function getSpecial(type) {
    return SPECIAL_MOVES[type] || SPECIAL_MOVES.mach_punch;
  }

  global.BRAWL_DATA = {
    SPECIAL_MOVES,
    CHARACTERS,
    WEAPONS,
    ARENAS,
    MARCH_EVENTS,
    ASSET_MANIFEST,
    getChar,
    getArena,
    getWeapon,
    getSpecial
  };
})(window);
