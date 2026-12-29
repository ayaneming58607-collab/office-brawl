/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》UI 流程、大頭照上傳裁切與跨裝置主迴圈 (js/ui.js)
 * ========================================================================== */
(function (global) {
  'use strict';

  const DATA = global.BRAWL_DATA;
  const AUDIO = global.BRAWL_AUDIO;
  const INPUT = global.BRAWL_INPUT;
  const NET = global.BRAWL_NET;

  const $ = (id) => document.getElementById(id);

  const state = {
    selectedCharId: 'ironman',
    selectedArenaId: 'charging',
    myNick: '',
    customAvatarDataUrl: null,
    avatarMode: 'photo',
    inGame: false,
    rafId: null,
    lastTs: 0,
    accum: 0,
    snapAccum: 0,
    resultShown: false
  };

  const sim = new global.BRAWL_SIM();
  const renderer = new global.BRAWL_RENDERER($('game-canvas'));

  function init() {
    // 偵測觸控裝置以顯示橫向虛擬手把
    if (INPUT.isTouchDevice) {
      document.body.classList.add('touch-ui');
    }

    INPUT.bindMobileControls($('joy-zone'), $('joy-knob'), {
      punch: $('m-btn-punch'),
      kick: $('m-btn-kick'),
      jump: $('m-btn-jump'),
      guard: $('m-btn-guard'),
      special: $('m-btn-special')
    });

    renderCharGrid();
    renderArenaList();
    renderRoadmap();
    updateProfilePreview();
    bindUIEvents();
    bindNetEvents();

    // 檢查網址是否帶有 ?room=XXXX 邀請連結
    try {
      const params = new URLSearchParams(window.location.search);
      const r = params.get('room');
      if (r) {
        $('input-room-code').value = r.replace(/\D/g, '').slice(0, 4);
        $('net-status').textContent = `偵測到邀請房號 ${r}，選好角色後按「加入房間」即可開打！`;
      }
    } catch (e) {}
  }

  // ── 角色網格渲染 ──
  function renderCharGrid() {
    const grid = $('char-grid');
    grid.innerHTML = '';
    for (const c of DATA.CHARACTERS) {
      const card = document.createElement('div');
      card.className = 'char-card' + (c.id === state.selectedCharId ? ' selected' : '');
      card.dataset.id = c.id;

      const thumbWrap = document.createElement('div');
      if (c.portrait) {
        const img = document.createElement('img');
        img.className = 'char-thumb';
        img.src = c.portrait + '?v=2';
        img.alt = c.name;
        img.onerror = () => {
          img.replaceWith(makeFallbackBadge(c));
        };
        thumbWrap.appendChild(img);
      } else {
        thumbWrap.appendChild(makeFallbackBadge(c));
      }

      card.innerHTML = '';
      card.appendChild(thumbWrap);
      const nameEl = document.createElement('div');
      nameEl.className = 'char-name';
      nameEl.textContent = c.name;
      const roleEl = document.createElement('div');
      roleEl.className = 'char-role';
      roleEl.textContent = c.title;
      card.appendChild(nameEl);
      card.appendChild(roleEl);

      card.addEventListener('click', () => {
        state.selectedCharId = c.id;
        renderCharGrid();
        updateProfilePreview();
        NET.updateMyProfile({ charId: c.id });
      });
      grid.appendChild(card);
    }
  }

  function makeFallbackBadge(c) {
    const div = document.createElement('div');
    div.className = 'char-thumb-fallback';
    div.style.background = c.pixel.shirt || '#0f766e';
    div.textContent = c.name.slice(0, 1);
    return div;
  }

  function updateProfilePreview() {
    const c = DATA.getChar(state.selectedCharId);
    const prev = $('my-avatar-preview');
    if (state.customAvatarDataUrl) {
      prev.src = state.customAvatarDataUrl;
      $('btn-clear-avatar').classList.remove('hidden');
    } else if (c.portrait) {
      prev.src = c.portrait + '?v=2';
      prev.onerror = () => {
        prev.removeAttribute('src');
      };
      $('btn-clear-avatar').classList.add('hidden');
    } else {
      prev.removeAttribute('src');
      $('btn-clear-avatar').classList.add('hidden');
    }

    const sp = DATA.getSpecial(c.special.type);
    $('char-detail-box').innerHTML =
      `<strong>${c.name}</strong>（${c.title}・${c.role}）<br>` +
      `HP ${c.stats.hp} ｜ 攻 ${c.stats.atk} ｜ 速 ${c.stats.spd} ｜ 防 ${c.stats.def}<br>` +
      `<span style="color:#facc15">⚡ 必殺：${c.special.name}</span> — ${sp.desc}`;
  }

  // ── 主場列表渲染 ──
  function renderArenaList() {
    const box = $('arena-list');
    box.innerHTML = '';
    for (const a of DATA.ARENAS) {
      const card = document.createElement('div');
      card.className = 'arena-card' + (a.id === state.selectedArenaId ? ' selected' : '');
      card.innerHTML =
        `<div class="arena-card-title">${a.num}. ${a.name}</div>` +
        `<div class="arena-card-sub">${a.subtitle}</div>` +
        `<div class="arena-card-desc">${a.desc}</div>`;
      card.addEventListener('click', () => {
        state.selectedArenaId = a.id;
        renderArenaList();
        if (NET.role === 'host') NET.updateMyProfile({ arenaId: a.id });
      });
      box.appendChild(card);
    }
  }

  function renderRoadmap() {
    const list = $('roadmap-list');
    list.innerHTML = '';
    for (const ev of DATA.MARCH_EVENTS) {
      const div = document.createElement('div');
      div.className = 'roadmap-item ' + (ev.status === 'ready' ? 'ready' : '');
      div.textContent = `${ev.status === 'ready' ? '✅' : '🔜'} ${ev.num}. ${ev.name}`;
      div.title = ev.desc;
      list.appendChild(div);
    }
  }

  // ── 上傳大頭照 → 前端自動居中裁切為 128x128 JPEG（約 10KB，極速 P2P 同步） ──
  function handleAvatarUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = Math.max(0, (img.height - minSide) * 0.25); // 稍微偏上保留臉部
        g.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = c.toDataURL('image/jpeg', 0.82);
        state.customAvatarDataUrl = dataUrl;
        renderer.setCustomAvatar('local', dataUrl);
        if (NET.myPeerId) renderer.setCustomAvatar(NET.myPeerId, dataUrl);
        updateProfilePreview();
        NET.updateMyProfile({ hasCustomAvatar: true }, dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function bindUIEvents() {
    $('input-avatar-file').addEventListener('change', (e) => {
      handleAvatarUpload(e.target.files && e.target.files[0]);
      e.target.value = '';
    });

    $('btn-clear-avatar').addEventListener('click', () => {
      state.customAvatarDataUrl = null;
      renderer.setCustomAvatar('local', null);
      if (NET.myPeerId) renderer.setCustomAvatar(NET.myPeerId, null);
      updateProfilePreview();
    });

    $('input-nick').addEventListener('input', (e) => {
      state.myNick = e.target.value.trim();
      NET.updateMyProfile({ nick: state.myNick });
    });

    $('btn-avatar-mode').addEventListener('click', () => {
      state.avatarMode = state.avatarMode === 'photo' ? 'pixel' : 'photo';
      renderer.setAvatarMode(state.avatarMode);
      $('btn-avatar-mode').textContent = state.avatarMode === 'photo' ? '👤 頭像：照片' : '👾 頭像：像素';
    });

    $('btn-bgm').addEventListener('click', () => {
      const on = AUDIO.toggleBgm();
      $('btn-bgm').textContent = on ? '🎵 BGM：開' : '🎵 BGM：關';
    });

    $('btn-mute').addEventListener('click', () => {
      AUDIO.setMuted(!AUDIO.muted);
      $('btn-mute').textContent = AUDIO.muted ? '🔇 音效：關' : '🔊 音效：開';
    });

    $('btn-fullscreen').addEventListener('click', toggleFullscreen);
    $('btn-force-play').addEventListener('click', () => {
      $('rotate-overlay').classList.add('dismissed');
    });

    $('btn-start-single').addEventListener('click', () => startSingleMatch());
    $('btn-create-room').addEventListener('click', () => {
      NET.createRoom({
        nick: state.myNick || DATA.getChar(state.selectedCharId).name,
        charId: state.selectedCharId,
        arenaId: state.selectedArenaId,
        device: INPUT.isTouchDevice ? '手機' : 'PC'
      }, state.customAvatarDataUrl);
    });

    $('btn-join-room').addEventListener('click', () => {
      NET.joinRoom($('input-room-code').value, {
        nick: state.myNick || DATA.getChar(state.selectedCharId).name,
        charId: state.selectedCharId,
        device: INPUT.isTouchDevice ? '手機' : 'PC'
      }, state.customAvatarDataUrl);
    });

    $('btn-copy-link').addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?room=${NET.roomCode}`;
      if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
      $('net-status').textContent = `已複製邀請連結（房號 ${NET.roomCode}）！貼給同事用 PC 或手機都能直連！`;
    });

    $('btn-leave-room').addEventListener('click', () => {
      NET.disconnect();
      $('online-panel').classList.add('hidden');
      $('net-status').textContent = '已離開連線房間。';
    });

    $('btn-host-start').addEventListener('click', () => startOnlineHostMatch());

    $('btn-skip-intro').addEventListener('click', () => sim.skipIntro());
    $('btn-game-bgm').addEventListener('click', () => {
      const on = AUDIO.toggleBgm();
      if (on && state.inGame) AUDIO.startBgm(sim.arena.bgmTempo);
      $('btn-game-bgm').textContent = on ? '🎵' : '🔇';
    });
    $('btn-game-exit').addEventListener('click', exitToLobby);
    $('btn-back-lobby').addEventListener('click', exitToLobby);
    $('btn-rematch').addEventListener('click', () => {
      if (NET.role === 'host') startOnlineHostMatch();
      else if (NET.role === 'offline') startSingleMatch();
    });
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        document.exitFullscreen().catch(() => {});
      }
    } catch (e) {}
  }

  // ── P2P 連線事件綁定 ──
  function bindNetEvents() {
    NET.on('status', (msg) => { $('net-status').textContent = msg; });
    NET.on('error', (msg) => { $('net-status').textContent = '⚠️ ' + msg; });
    NET.on('avatar', ({ peerId, url }) => {
      renderer.setCustomAvatar(peerId, url);
    });
    NET.on('room_ready', ({ code, role, lobby }) => {
      $('online-panel').classList.remove('hidden');
      $('lbl-room-code').textContent = code;
      $('btn-host-start').classList.toggle('hidden', role !== 'host');
      $('lbl-wait-host').classList.toggle('hidden', role === 'host');
      $('net-status').textContent = role === 'host'
        ? `房間 ${code} 已建立！傳連結給同事（PC/手機皆可），最多 4 人！`
        : `已連線至房間 ${code}！`;
      renderRoomMembers(lobby);
    });
    NET.on('lobby_update', (lobby) => {
      renderRoomMembers(lobby);
      if (lobby.arenaId && NET.role === 'client') {
        state.selectedArenaId = lobby.arenaId;
        renderArenaList();
      }
    });
    NET.on('remote_input', ({ slotIdx, input }) => {
      sim.setInput(slotIdx, input);
    });
    NET.on('member_left', (m) => {
      const f = sim.fighters[m.slotIdx];
      if (f && state.inGame) {
        f.isHuman = false;
        sim.addFloat(f.x, f.z, 76, `${f.nick} 斷線，AI 無縫接手！`, '#38bdf8', 13);
      }
    });
    NET.on('match_start', (msg) => {
      sim.localIdx = NET.getMySlotIdx();
      enterGameScreen(msg.arenaId);
    });
    NET.on('snapshot', (snap) => {
      if (NET.role === 'client') {
        sim.applySnapshot(snap);
      }
    });
    NET.on('sfx', (evList) => {
      for (const e of evList) AUDIO.play(e.type);
    });
  }

  function renderRoomMembers(lobby) {
    const box = $('room-members');
    box.innerHTML = '';
    const bySlot = {};
    for (const m of Object.values(lobby.members || {})) bySlot[m.slotIdx] = m;
    for (let i = 0; i < 4; i++) {
      const m = bySlot[i];
      const div = document.createElement('div');
      div.className = 'member-pill';
      if (m) {
        const ch = DATA.getChar(m.charId);
        div.innerHTML = `<span>P${i + 1} <strong>${m.nick}</strong> (${ch.name})</span><span>${m.device}</span>`;
      } else {
        div.innerHTML = `<span style="color:#64748b">P${i + 1} 空位</span><span style="color:#64748b">AI 補齊</span>`;
      }
      box.appendChild(div);
    }
  }

  // ── 啟動單人 4 人大亂鬥（預設帶入老油條 Hank 與其他隨機同事！） ──
  function startSingleMatch() {
    const myChar = DATA.getChar(state.selectedCharId);
    const others = DATA.CHARACTERS.filter(c => c.id !== myChar.id);
    // 若玩家沒選 Hank，確保 Hank 優先在場上一起大亂鬥！
    const aiChars = [];
    const hank = others.find(c => c.id === 'hank');
    if (hank) aiChars.push(hank);
    const pool = others.filter(c => c.id !== 'hank').sort(() => Math.random() - 0.5);
    while (aiChars.length < 3 && pool.length) aiChars.push(pool.shift());

    const slots = [
      { charId: myChar.id, nick: state.myNick || myChar.name, isHuman: true, peerId: 'local' },
      ...aiChars.map(c => ({ charId: c.id, nick: c.name, isHuman: false, peerId: null }))
    ];

    if (state.customAvatarDataUrl) renderer.setCustomAvatar('local', state.customAvatarDataUrl);

    sim.initMatch({
      mode: 'single',
      arenaId: state.selectedArenaId,
      slots,
      localIdx: 0
    });
    enterGameScreen(state.selectedArenaId);
  }

  function startOnlineHostMatch() {
    if (NET.role !== 'host') return;
    const bySlot = {};
    const usedIds = new Set();
    for (const m of Object.values(NET.lobby.members)) {
      bySlot[m.slotIdx] = m;
      usedIds.add(m.charId);
    }
    const aiPool = DATA.CHARACTERS.filter(c => !usedIds.has(c.id)).sort(() => Math.random() - 0.5);
    const slots = [];
    for (let i = 0; i < 4; i++) {
      const m = bySlot[i];
      if (m) {
        slots.push({ charId: m.charId, nick: m.nick, isHuman: true, peerId: m.peerId });
      } else {
        const ai = aiPool.shift() || DATA.CHARACTERS[i];
        slots.push({ charId: ai.id, nick: ai.name, isHuman: false, peerId: null });
      }
    }

    sim.initMatch({
      mode: 'online',
      arenaId: state.selectedArenaId,
      slots,
      localIdx: NET.getMySlotIdx()
    });
    NET.broadcast({ t: 'start', arenaId: state.selectedArenaId });
    enterGameScreen(state.selectedArenaId);
  }

  function enterGameScreen(arenaId) {
    state.inGame = true;
    state.resultShown = false;
    document.body.classList.add('in-game');
    $('top-bar').classList.add('hidden');
    $('screen-lobby').classList.add('hidden');
    $('screen-game').classList.remove('hidden');
    $('result-modal').classList.add('hidden');

    const arena = DATA.getArena(arenaId);
    $('hud-arena-name').textContent = arena.shortName;
    AUDIO.startBgm(arena.bgmTempo);

    state.lastTs = performance.now();
    state.accum = 0;
    state.snapAccum = 0;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(gameLoop);
  }

  function exitToLobby() {
    state.inGame = false;
    document.body.classList.remove('in-game');
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = null;
    AUDIO.stopBgm();
    $('screen-game').classList.add('hidden');
    $('top-bar').classList.remove('hidden');
    $('screen-lobby').classList.remove('hidden');
  }

  // ── 60Hz 權威模擬與渲染主迴圈 ──
  function gameLoop(ts) {
    if (!state.inGame) return;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;

    const myInput = INPUT.poll();

    if (NET.role === 'client') {
      NET.sendInputToHost(myInput);
    } else {
      sim.setInput(sim.localIdx, myInput);
      state.accum += dt;
      const STEP = 1 / 60;
      while (state.accum >= STEP) {
        sim.step(STEP);
        state.accum -= STEP;
      }

      const evs = sim.drainEvents();
      if (evs.length) {
        for (const e of evs) AUDIO.play(e.type);
        if (NET.role === 'host') NET.broadcast({ t: 'sfx', e: evs });
      }

      if (NET.role === 'host') {
        state.snapAccum += dt;
        if (state.snapAccum >= 0.042) { // ~24Hz 狀態快照廣播
          state.snapAccum = 0;
          NET.broadcast({ t: 'snap', s: sim.getSnapshot() });
        }
      }
    }

    renderer.render(sim);
    syncHUD();

    state.rafId = requestAnimationFrame(gameLoop);
  }

  function syncHUD() {
    $('hud-timer').textContent = Math.ceil(sim.timeLeft);

    // 更新 4 人頂部血條
    const container = $('hud-fighters');
    if (container.children.length !== sim.fighters.length) {
      container.innerHTML = '';
      for (const f of sim.fighters) {
        const slot = document.createElement('div');
        slot.className = 'hud-slot';
        slot.id = 'hud-slot-' + f.idx;
        slot.innerHTML =
          `<img class="hud-avatar" id="hud-av-${f.idx}" style="border-color:${f.slotColor}" alt="" />` +
          `<div class="hud-info">` +
            `<div class="hud-name-row"><span id="hud-nm-${f.idx}"></span><span id="hud-sc-${f.idx}" style="color:#facc15">0分</span></div>` +
            `<div class="hud-hp-track"><div class="hud-hp-fill" id="hud-hp-${f.idx}" style="width:100%"></div></div>` +
          `</div>`;
        container.appendChild(slot);
      }
    }

    for (const f of sim.fighters) {
      const slot = $('hud-slot-' + f.idx);
      if (!slot) continue;
      slot.classList.toggle('dead', !f.alive);
      const av = $('hud-av-' + f.idx);
      const custom = (f.peerId && NET.avatars[f.peerId]) || (f.peerId === 'local' && state.customAvatarDataUrl);
      const desiredSrc = custom || (f.char.portrait ? f.char.portrait + '?v=1' : '');
      if (av && desiredSrc && av.dataset.src !== desiredSrc) {
        av.dataset.src = desiredSrc;
        av.src = desiredSrc;
      }
      $('hud-nm-' + f.idx).textContent = (f.idx === sim.localIdx ? '★' : '') + (f.nick || f.char.name);
      $('hud-sc-' + f.idx).textContent = `${f.score}分`;
      const pct = Math.max(0, Math.min(100, (f.hp / f.maxHp) * 100));
      const fill = $('hud-hp-' + f.idx);
      fill.style.width = pct.toFixed(1) + '%';
      fill.classList.toggle('low', pct < 32);
    }

    // 政治突發事件橫幅
    const evBanner = $('event-banner');
    if (sim.activeEvent) {
      evBanner.classList.remove('hidden');
      evBanner.style.borderColor = sim.activeEvent.color || '#f97316';
      $('event-title').textContent = sim.activeEvent.title;
      $('event-sub').textContent = sim.activeEvent.subtitle;
    } else {
      evBanner.classList.add('hidden');
    }

    // 賽前宮鬥對話框
    const introBox = $('intro-box');
    if (sim.phase === 'intro' && sim.introLines[sim.introIdx]) {
      const line = sim.introLines[sim.introIdx];
      introBox.classList.remove('hidden');
      $('intro-name').textContent = line.name;
      $('intro-text').textContent = line.text;
      const custom = (line.peerId && NET.avatars[line.peerId]) || (line.peerId === 'local' && state.customAvatarDataUrl);
      const ch = DATA.getChar(line.charId);
      $('intro-avatar').src = custom || (ch.portrait + '?v=1');
    } else {
      introBox.classList.add('hidden');
    }

    // 賽後宮鬥頒獎台
    if (sim.phase === 'over' && !state.resultShown) {
      state.resultShown = true;
      showResultModal();
    }
  }

  function showResultModal() {
    $('result-modal').classList.remove('hidden');
    const rk = $('result-rankings');
    rk.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉', '4️⃣'];
    sim.rankings.forEach((f, i) => {
      const row = document.createElement('div');
      row.className = 'rank-row' + (i === 0 ? ' first' : '');
      row.innerHTML =
        `<span>${medals[i] || ''} <strong>${f.nick || f.char.name}</strong> ${f.alive ? '（存活）' : '（下班）'}</span>` +
        `<span>KO: ${f.kos} ｜ <strong style="color:#facc15">${f.score} 分</strong></span>`;
      rk.appendChild(row);
    });

    const aw = $('result-awards');
    aw.innerHTML = '';
    for (const a of (sim.awards || [])) {
      const row = document.createElement('div');
      row.className = 'award-row';
      row.innerHTML = `${a.badge} <strong>【${a.title}】${a.name}</strong>：${a.desc}`;
      aw.appendChild(row);
    }
    $('btn-rematch').classList.toggle('hidden', NET.role === 'client');
  }

  init();
})(window);
