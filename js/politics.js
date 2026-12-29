/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》辦公室政治戲份模組 (js/politics.js)
 * 全員通用、點到為止的高級職場暗諷：宮鬥過場對話、場內動態突發事件、賽後毒舌稱號
 * ========================================================================== */
(function (global) {
  'use strict';

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // ── 1. 賽前通用宮鬥對話劇本（自動套入 4 位參戰者，絕不點名針對特定人） ──
  const INTRO_SCRIPTS = {
    charging: [
      [
        { slot: 0, text: '今天是 24hr 超充站場所稽核！現場看起來 100 分…欸等等，誰的槍線沒掛好？' },
        { slot: 1, text: '大太陽底下巡站最考驗默契了～要不我們先去旁邊吹個冷氣再討論？' },
        { slot: 2, text: '別想溜！稽核表單都印好了，今天誰摸魚就誰扛缺失單！' },
        { slot: 3, text: '公司嚴禁小團體——廢話少說，直接用拳頭決定誰最負責任！' }
      ],
      [
        { slot: 0, text: '歡迎來到超充站突擊檢查！地坪、槍線、三角錐通通給我立正站好！' },
        { slot: 2, text: '照 SOP 走的話…這區好像不是我負責的耶，先別算我頭上喔～' },
        { slot: 1, text: '甩鍋速度比快充還快！今天在場四位一個都別想全身而退！' }
      ]
    ],
    boardroom: [
      [
        { slot: 0, text: '歡迎來到綠能大展主攤位！展場佈置這麼氣派，先別管簡報了——開打！' },
        { slot: 1, text: '旁邊就是展示機跟白色展場椅，大家動手記得別撞壞樣品啊！' },
        { slot: 2, text: '提醒一下，等一下老闆跟貴賓可能會路過巡攤，記得隨時防禦裝忙喔～' }
      ],
      [
        { slot: 0, text: '才剛開展第一天，怎麼攤位前面已經打成一團了？！' },
        { slot: 3, text: '這叫吸引展場人潮！今天沒有小團體，站到最後的才算值班冠軍！' }
      ]
    ],
    pool: [
      [
        { slot: 0, text: '難得員工旅遊住到高空無邊際泳池飯店，今晚不談公事——誰先把誰丟下水！' },
        { slot: 1, text: '這夜景配冷風真舒服…欸等等，你們幹嘛都往泳池邊把我擠過去？！' },
        { slot: 2, text: '公司嚴禁小團體！今晚沒有前輩後輩，全憑實力留在岸上！' }
      ]
    ],
    shalun: [
      [
        { slot: 0, text: '台南沙崙車站到了！下一班高鐵還有 5 分鐘，誰先搶到車票誰就能準時回家！' },
        { slot: 1, text: '出差報帳的單據都收好了沒？等一下現場直接順便驗收喔！' },
        { slot: 2, text: '別廢話了，區間車都進站了——沙崙站前無差別衝刺開打！' }
      ]
    ],
    rooftop: [
      [
        { slot: 0, text: '夕陽西下，下班前的最後一場頂樓尊嚴之戰！贏的人準時打卡！' },
        { slot: 1, text: '聽說等一下會有緊急 P0 客訴工單空降，誰接到記得快點甩出去！' },
        { slot: 2, text: '職場上沒有永遠的朋友，只有永遠的考績競爭——開打！' }
      ]
    ]
  };

  function buildIntroLines(arenaId, fighters) {
    const pool = INTRO_SCRIPTS[arenaId] || INTRO_SCRIPTS.charging;
    const template = pick(pool);
    return template.map(line => {
      const f = fighters[line.slot % fighters.length] || fighters[0];
      return {
        fighterIndex: f.idx,
        name: f.nick || f.char.name,
        charId: f.char.id,
        peerId: f.peerId || null,
        text: line.text
      };
    });
  }

  // ── 2. 場內動態辦公室政治事件清單 ──
  const EVENTS = {
    audit: {
      id: 'audit',
      title: '🚨 場所稽核！現場缺失大抓漏！',
      subtitle: '把對手打進或丟進紅框「缺失區」，直接開重大缺失單扣血！',
      duration: 10.5,
      color: '#ef4444'
    },
    hot_potato: {
      id: 'hot_potato',
      title: '🔥 緊急 P0 客訴工單！快甩鍋！',
      subtitle: '頭上有炸彈的人快打中別人把鍋甩出去，倒數歸零會自爆！',
      duration: 8.5,
      color: '#f97316'
    },
    boss_patrol: {
      id: 'boss_patrol',
      title: '👀 老闆巡堂！快按防禦裝忙！',
      subtitle: '警示結束後，沒按住「防禦裝忙」的同事將被記過扣血！',
      warnTime: 1.9,
      duration: 5.2,
      color: '#eab308'
    },
    public_enemy: {
      id: 'public_enemy',
      title: '🎯 考績 A+ 全場公敵懸賞！',
      subtitle: '目前領先者成為眼紅目標，擊中與擊倒他獲得雙倍積分！',
      duration: 11.0,
      color: '#ec4899'
    },
    supply_drop: {
      id: 'supply_drop',
      title: '☕ 茶水間＆現場物資空投！',
      subtitle: '大量社畜神兵空降場地，搶武器互扁啦！',
      duration: 4.0,
      color: '#06b6d4'
    }
  };

  function pickNextEvent(arena, lastEventId) {
    const all = ['audit', 'hot_potato', 'boss_patrol', 'public_enemy', 'supply_drop'];
    // 提高當前場地招牌事件的出現機率
    const weighted = [];
    for (const id of all) {
      if (id === lastEventId) continue;
      weighted.push(id);
      if (arena && arena.signatureEvent === id) {
        weighted.push(id, id);
      }
    }
    return EVENTS[pick(weighted)] || EVENTS.audit;
  }

  // ── 3. 賽後「社畜宮鬥毒舌稱號」計算器 ──
  function computeAwards(fighters) {
    if (!fighters || !fighters.length) return [];
    const awards = [];
    const used = new Set();

    const addBest = (statKey, minVal, title, badge, descFn) => {
      let best = null;
      for (const f of fighters) {
        const v = (f.statsLog && f.statsLog[statKey]) || 0;
        if (v >= minVal && (!best || v > ((best.statsLog && best.statsLog[statKey]) || 0))) {
          best = f;
        }
      }
      if (best && !used.has(best.idx)) {
        used.add(best.idx);
        awards.push({
          fighterIdx: best.idx,
          name: best.nick || best.char.name,
          badge,
          title,
          desc: descFn(best.statsLog[statKey])
        });
      }
    };

    addBest('potatoPasses', 1, '最佳甩鍋王', '🔥', n => `成功把 P0 工單甩給別人 ${n} 次，堪稱職場太極大師！`);
    addBest('auditSlams', 1, '稽核抓漏達人', '📋', n => `害對手在缺失區吃下 ${n} 張重大缺失單！`);
    addBest('ringOuts', 1, '地板常客獎', '💫', n => `被轟出場外 ${n} 次，跟場地邊線感情最好！`);
    addBest('weaponsUsed', 2, '全武行裝備王', '🪑', n => `整場抄起現場武器狂揮 ${n} 次，絕不赤手空拳！`);
    addBest('bossGuards', 1, '專業裝忙影帝', '👀', n => `老闆巡堂時完美裝忙 ${n} 次，毫髮無傷！`);
    addBest('throws', 1, '舉人過肩摔狂魔', '🤼', n => `把同事當沙包舉起來摔了 ${n} 次！`);

    // 補齊至少 2 個趣味副獎
    for (const f of fighters) {
      if (awards.length >= 3) break;
      if (used.has(f.idx)) continue;
      used.add(f.idx);
      const dmg = Math.round((f.statsLog && f.statsLog.dmgDealt) || 0);
      awards.push({
        fighterIdx: f.idx,
        name: f.nick || f.char.name,
        badge: dmg > 80 ? '🥊' : '🍵',
        title: dmg > 80 ? '高績效輸出王' : '職場養生老江湖',
        desc: dmg > 80 ? `累計造成 ${dmg} 點傷害，溝通力滿點！` : '深諳明哲保身之道，低調保存實力！'
      });
    }
    return awards;
  }

  global.BRAWL_POLITICS = {
    EVENTS,
    buildIntroLines,
    pickNextEvent,
    computeAwards
  };
})(window);
