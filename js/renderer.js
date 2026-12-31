/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》16-bit 2.5D 渲染引擎 (js/renderer.js)
 * 包含：實景還原 16-bit EVOASIS 超充站、會議室擂台、黃昏頂樓天台、
 * 二頭身熱血動作骨架（支援上傳大頭照 / 同事照片 / 像素臉）、社畜武器與政治事件特效
 * ========================================================================== */
(function (global) {
  'use strict';

  class BrawlRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.avatarMode = 'photo'; // 'photo' | 'pixel'
      this.portraitImgs = {};
      this.sheetImgs = {};
      this.arenaImgs = {};
      this.customAvatars = {}; // key ('local' or peerId or charId) -> HTMLImageElement
      // 離屏畫布：用於 100% 精準純白輪廓閃白（Hit Flash）
      this._flashCanvas = document.createElement('canvas');
      this._flashCanvas.width = 128;
      this._flashCanvas.height = 128;
      this._flashCtx = this._flashCanvas.getContext('2d');
      this._preload();
    }

    _preload() {
      for (const c of global.BRAWL_DATA.CHARACTERS) {
        if (c.portrait) {
          const img = new Image();
          img.src = c.portrait + '?v=10';
          this.portraitImgs[c.id] = img;
        }
        if (c.spriteSheet) {
          const s = new Image();
          s.src = c.spriteSheet + '?v=10';
          this.sheetImgs[c.id] = s;
        }
      }
      for (const a of global.BRAWL_DATA.ARENAS) {
        if (a.bgImg) {
          const img = new Image();
          img.src = a.bgImg + '?v=5';
          this.arenaImgs[a.id] = img;
        }
      }
    }

    setAvatarMode(mode) {
      this.avatarMode = mode === 'pixel' ? 'pixel' : 'photo';
    }

    setCustomAvatar(key, dataUrl) {
      if (!dataUrl) {
        delete this.customAvatars[key];
        return;
      }
      const img = new Image();
      img.src = dataUrl;
      this.customAvatars[key] = img;
    }

    _getAvatarImg(fighter) {
      if (fighter.peerId && this.customAvatars[fighter.peerId] && this.customAvatars[fighter.peerId].complete && this.customAvatars[fighter.peerId].naturalWidth > 0) {
        return this.customAvatars[fighter.peerId];
      }
      if (this.customAvatars[fighter.char.id] && this.customAvatars[fighter.char.id].complete && this.customAvatars[fighter.char.id].naturalWidth > 0) {
        return this.customAvatars[fighter.char.id];
      }
      if (this.avatarMode === 'photo') {
        const p = this.portraitImgs[fighter.char.id];
        if (p && p.complete && p.naturalWidth > 0) return p;
      }
      return null;
    }

    render(sim) {
      const ctx = this.ctx;
      const W = 960;
      const H = 540;
      ctx.save();

      // 螢幕震動
      if (sim.shake > 0.3) {
        const sx = (Math.random() - 0.5) * sim.shake * 1.4;
        const sy = (Math.random() - 0.5) * sim.shake * 1.4;
        ctx.translate(sx, sy);
      }

      // 1. 繪製場地背景
      this._drawArena(ctx, sim.arena, sim.tick);

      // 2. 繪製場地政治事件地面圖層（如：場所稽核缺失紅圈）
      if (sim.activeEvent && sim.activeEvent.id === 'audit') {
        this._drawAuditZones(ctx, sim.activeEvent, sim.tick);
      }

      // 3. 收集角色與武器並依 Z 軸由後往前排序（2.5D 景深）
      const drawList = [];
      for (const w of sim.weapons) {
        if (!w.removed) drawList.push({ kind: 'weapon', z: w.z, obj: w });
      }
      for (const f of sim.fighters) {
        drawList.push({ kind: 'fighter', z: f.z, obj: f });
      }
      drawList.sort((a, b) => a.z - b.z);

      for (const item of drawList) {
        if (item.kind === 'weapon') this._drawGroundWeapon(ctx, item.obj, sim.tick);
        else this._drawFighter(ctx, item.obj, sim);
      }

      // 4. 爆炸、刀光軌跡（Layer 5）、火花（Layer 6）、飛散辦公紙片與碎片（Layer 7）
      for (const ex of sim.explosions) {
        const p = 1 - ex.life / ex.maxLife;
        const r = ex.r * (0.4 + p * 0.9);
        ctx.save();
        ctx.globalAlpha = Math.max(0, ex.life / ex.maxLife);
        ctx.fillStyle = ex.color;
        ctx.beginPath();
        ctx.arc(ex.x, ex.z - 22, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }

      // Layer 5: Slash / Impact Arc VFX
      for (const sl of (sim.slashes || [])) {
        const p = 1 - sl.life / sl.maxLife;
        const alpha = Math.max(0, sl.life / sl.maxLife);
        ctx.save();
        ctx.translate(sl.x, sl.z - sl.y);
        ctx.rotate(sl.angle);
        ctx.scale(sl.dir || 1, 1);
        ctx.globalAlpha = alpha;
        // 發光弧形刀光/拳風軌跡
        ctx.strokeStyle = sl.color || '#fef08a';
        ctx.lineWidth = (sl.starburst ? 10 : 6) * (1 - p * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-sl.radius * 0.35, 0, sl.radius * (0.75 + p * 0.35), -1.05, 1.05);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (sl.starburst ? 4 : 2.5) * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(-sl.radius * 0.35, 0, sl.radius * (0.75 + p * 0.35), -0.85, 0.85);
        ctx.stroke();
        // 重擊／必殺漫畫星芒衝擊點
        if (sl.starburst) {
          ctx.fillStyle = '#ffffff';
          const sr = sl.radius * 0.52 * (1 - p * 0.4);
          ctx.beginPath();
          for (let k = 0; k < 12; k++) {
            const a = (Math.PI * 2 * k) / 12;
            const rad = k % 2 === 0 ? sr : sr * 0.34;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Layer 6: High-velocity Sparks
      for (const sp of (sim.sparks || [])) {
        const alpha = Math.max(0, Math.min(1, sp.life / 0.18));
        const spd = Math.hypot(sp.vx, sp.vy) || 1;
        const dx = (sp.vx / spd) * sp.len;
        const dy = (-sp.vy / spd) * sp.len;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sp.color || '#fef08a';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.z - sp.y);
        ctx.lineTo(sp.x - dx, sp.z - sp.y - dy);
        ctx.stroke();
        ctx.restore();
      }

      // Layer 7: Debris（飛散辦公文件 A4 紙片 / 護盾碎片 / KO 金星）
      for (const d of (sim.debris || [])) {
        const alpha = Math.max(0, Math.min(1, d.life / 0.35));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(d.x, d.z - d.y);
        ctx.rotate(d.rot);
        if (d.kind === 'paper') {
          // 社畜飛散 A4 文件紙（帶細字線）
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1;
          ctx.fillRect(-7, -9, 14, 18);
          ctx.strokeRect(-7, -9, 14, 18);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(-4, -5, 8, 2);
          ctx.fillRect(-4, -1, 6, 2);
          ctx.fillRect(-4, 3, 7, 2);
        } else if (d.kind === 'star') {
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const a = (Math.PI * 2 * k) / 10 - Math.PI / 2;
            const rad = k % 2 === 0 ? 7 : 3.2;
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = d.color || '#38bdf8';
          ctx.fillRect(-4, -4, 8, 8);
        }
        ctx.restore();
      }

      // Layer 8: 彈跳傷害數字與垃圾話浮字（Scale Bounce + 分級配色）
      for (const fl of sim.floats) {
        const elapsed = fl.maxLife - fl.life;
        const alpha = Math.min(1, fl.life / (fl.maxLife * 0.4));
        const popScale = elapsed < 0.14
          ? (1 + Math.sin((elapsed / 0.14) * Math.PI) * (fl.tier === 'crit' ? 0.65 : (fl.tier === 'heavy' ? 0.42 : 0.22)))
          : 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(fl.x, fl.z - fl.y);
        ctx.scale(popScale, popScale);
        ctx.font = `900 ${fl.size || 14}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = fl.tier === 'crit' ? 5 : 4;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(fl.text, 0, 0);
        ctx.fillStyle = fl.color || '#ffffff';
        ctx.fillText(fl.text, 0, 0);
        ctx.restore();
      }

      // 6. 老闆巡堂頂部掃描警示條
      if (sim.activeEvent && sim.activeEvent.id === 'boss_patrol') {
        this._drawBossPatrolOverlay(ctx, sim.activeEvent, sim.tick);
      }

      // 7. 必殺技 Cut-In 特寫橫幅
      if (sim.cutIn) {
        this._drawCutIn(ctx, sim.cutIn);
      }

      ctx.restore();
    }

    // ── 場地繪製（優先使用高畫質 16-bit 像素圖，未載入時才顯示備援繪製） ──
    _drawArena(ctx, arena, tick) {
      const img = this.arenaImgs[arena.id];
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 0, 960, 540);
        this._drawEdgeLines(ctx, arena);
        return;
      }
      if (arena.id === 'charging') {
        this._drawChargingStation(ctx, tick);
        return;
      }
      if (arena.id === 'boardroom') {
        this._drawBoardroom(ctx, tick);
        return;
      }
      this._drawRooftopFallback(ctx);
      this._drawEdgeLines(ctx, arena);
    }

    // ── 首發主打：16-bit EVOASIS 24hr 超充站（忠實還原實景照） ──
    _drawChargingStation(ctx, tick) {
      // 1. 晴朗藍天與像素雲
      const sky = ctx.createLinearGradient(0, 0, 0, 210);
      sky.addColorStop(0, '#38bdf8');
      sky.addColorStop(1, '#bae6fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 960, 230);

      // 像素白雲
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      const drift = (tick * 0.12) % 1020;
      const drawCloud = (cx, cy, s) => {
        ctx.fillRect(cx, cy, 48 * s, 12 * s);
        ctx.fillRect(cx + 10 * s, cy - 8 * s, 28 * s, 10 * s);
      };
      drawCloud((120 + drift) % 1020 - 60, 32, 1.1);
      drawCloud((560 + drift * 0.7) % 1020 - 60, 22, 1.3);
      drawCloud((820 + drift * 0.9) % 1020 - 60, 48, 0.9);

      // 2. 背景現代高樓大樓（深灰左棟＋米白右棟，還原照片構圖）
      // 左側深炭灰大樓
      ctx.fillStyle = '#33363f';
      ctx.fillRect(28, 0, 220, 215);
      ctx.fillStyle = '#262930';
      ctx.fillRect(212, 0, 36, 215);
      // 陽台格柵窗
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 5; col++) {
          ctx.fillStyle = '#181a20';
          ctx.fillRect(42 + col * 34, 10 + row * 32, 22, 18);
          ctx.fillStyle = '#525866';
          ctx.fillRect(42 + col * 34, 24 + row * 32, 22, 4);
        }
      }
      // 中後排灰白社區大樓
      ctx.fillStyle = '#64748b';
      ctx.fillRect(260, 42, 170, 170);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 4; c++) ctx.fillRect(274 + c * 36, 54 + r * 28, 22, 14);
      }
      // 右側米白高樓
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(775, 0, 175, 205);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(775, 0, 18, 205);
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(804 + c * 34, 12 + r * 26, 22, 14);
        }
      }

      // 3. 圍牆後綠樹
      const treeCols = [16, 86, 152, 222, 290, 355];
      for (const tx of treeCols) {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(tx, 142, 48, 56);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(tx + 6, 132, 34, 34);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(tx + 12, 136, 16, 12);
      }

      // 4. 標誌性湖水藍圍牆（SUPER OASIS. / 24hr）
      ctx.fillStyle = '#0891b2';
      ctx.fillRect(0, 192, 960, 76);
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(0, 192, 960, 12);
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(0, 256, 960, 12);
      // 圍牆字樣（精準像素字）
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.font = '900 18px "Noto Sans TC", sans-serif';
      ctx.fillText('SUPER OASIS.', 24, 236);
      ctx.fillText('24 hr', 710, 234);

      // 5. 銀灰太陽能雨遮棚頂 + 頂部 EVOASIS 招牌
      // 棚柱
      ctx.fillStyle = '#334155';
      ctx.fillRect(368, 166, 14, 102);
      ctx.fillRect(622, 166, 14, 102);
      ctx.fillRect(872, 166, 14, 102);
      // 棚頂斜面結構
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(315, 168);
      ctx.lineTo(942, 126);
      ctx.lineTo(942, 154);
      ctx.lineTo(315, 186);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(322, 168);
      ctx.lineTo(936, 129);
      ctx.lineTo(936, 140);
      ctx.lineTo(322, 176);
      ctx.closePath();
      ctx.fill();

      // 棚頂發光 EVOASIS 招牌
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(470, 118, 174, 34);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.strokeRect(470, 118, 174, 34);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(492, 135, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 19px "Noto Sans TC", sans-serif';
      ctx.fillText('EVOASIS', 510, 142);

      // 6. 白色 DC 快充樁（3 座）
      const chargerXs = [428, 608, 810];
      for (const cx of chargerXs) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx, 198, 28, 68);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 22, 198, 6, 68);
        // 螢幕與狀態燈
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx + 5, 210, 14, 18);
        ctx.fillStyle = (tick % 60 < 30) ? '#22d3ee' : '#4ade80';
        ctx.fillRect(cx + 7, 212, 10, 4);
        // 黑色充電線弧線
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + 26, 224);
        ctx.quadraticCurveTo(cx + 38, 250, cx + 26, 260);
        ctx.stroke();
      }

      // 7. 停放中的白色電動車與 EVOASIS 公務車（背景裝飾）
      this._drawPixelCar(ctx, 195, 232, true);
      this._drawPixelCar(ctx, 472, 230, false);

      // 8. 寬闊水泥停車場格鬥地坪
      const floor = ctx.createLinearGradient(0, 268, 0, 540);
      floor.addColorStop(0, '#cbd5e1');
      floor.addColorStop(1, '#94a3b8');
      ctx.fillStyle = floor;
      ctx.fillRect(0, 268, 960, 272);

      // 藍白停車格線（透視斜線）
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      for (let i = 0; i < 5; i++) {
        const topX = 120 + i * 185;
        const botX = 40 + i * 225;
        ctx.beginPath();
        ctx.moveTo(topX, 276);
        ctx.lineTo(botX, 515);
        ctx.stroke();
      }
      // 橫向車位底線
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(30, 512);
      ctx.lineTo(930, 512);
      ctx.stroke();

      // 黃色防撞車擋
      ctx.fillStyle = '#facc15';
      for (const bx of [170, 360, 560, 755]) {
        ctx.fillRect(bx, 274, 54, 7);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(bx + 14, 274, 8, 7);
        ctx.fillRect(bx + 34, 274, 8, 7);
        ctx.fillStyle = '#facc15';
      }

      this._drawEdgeLines(ctx, global.BRAWL_DATA.getArena('charging'));
    }

    _drawPixelCar(ctx, x, y, isServiceCar) {
      // 車影
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(x + 4, y + 32, 114, 8);
      // 車身
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, y + 12, 120, 22);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 22, y, 68, 15);
      // 車窗
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 28, y + 3, 28, 10);
      ctx.fillRect(x + 60, y + 3, 24, 10);
      // 公務車湖水藍塗裝
      if (isServiceCar) {
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(x + 68, y + 14, 42, 16);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText('OASIS', x + 28, y + 26);
      }
      // 輪胎
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 18, y + 26, 18, 12);
      ctx.fillRect(x + 84, y + 26, 18, 12);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 22, y + 29, 10, 6);
      ctx.fillRect(x + 88, y + 29, 10, 6);
    }

    // ── 第二主場：16-bit 會議室長桌擂台 ──
    _drawBoardroom(ctx) {
      // 窗外城市藍天
      const sky = ctx.createLinearGradient(0, 0, 0, 230);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 960, 250);

      // 遠景摩天大樓剪影
      ctx.fillStyle = '#38bdf8';
      [60, 150, 240, 660, 740, 830].forEach((bx, i) => {
        ctx.fillRect(bx, 60 + (i % 3) * 24, 58, 190);
      });

      // 會議室落地窗框與牆壁
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, 960, 24);
      ctx.fillRect(0, 224, 960, 44);
      for (const px of [0, 260, 680, 932]) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(px, 0, 28, 268);
      }

      // 中央大白板（寫滿會議圖表線條）
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(300, 38, 360, 158);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 6;
      ctx.strokeRect(300, 38, 360, 158);
      // 簡報長條圖裝飾
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(330, 130, 28, 42);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(370, 105, 28, 67);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(410, 82, 28, 90);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(450, 142, 28, 30);
      ctx.fillStyle = '#334155';
      ctx.font = '900 18px "Noto Sans TC", sans-serif';
      ctx.fillText('KPI 季度檢討擂台', 498, 102);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(498, 118, 130, 8);
      ctx.fillRect(498, 136, 100, 8);
      ctx.fillRect(498, 154, 118, 8);

      // 深藍地毯底層
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 268, 960, 272);

      // 巨大原木會議長桌擂台
      const table = ctx.createLinearGradient(0, 270, 0, 515);
      table.addColorStop(0, '#b45309');
      table.addColorStop(1, '#78350f');
      ctx.fillStyle = table;
      ctx.fillRect(58, 270, 844, 240);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.strokeRect(58, 270, 844, 240);

      // 桌面木紋與中央電源線孔
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let y = 296; y < 500; y += 34) {
        ctx.fillRect(66, y, 828, 3);
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(410, 382, 140, 16);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(410, 382, 140, 16);

      this._drawEdgeLines(ctx, global.BRAWL_DATA.getArena('boardroom'));
    }

    _drawRooftopFallback(ctx) {
      const sky = ctx.createLinearGradient(0, 0, 0, 265);
      sky.addColorStop(0, '#581c87');
      sky.addColorStop(0.5, '#ea580c');
      sky.addColorStop(1, '#fde047');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 960, 268);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 268, 960, 272);
    }

    _drawEdgeLines(ctx, arena) {
      const b = arena.bounds;
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(b.xMin, b.zMin);
      ctx.lineTo(b.xMin, b.zMax);
      ctx.moveTo(b.xMax, b.zMin);
      ctx.lineTo(b.xMax, b.zMax);
      ctx.stroke();
      ctx.restore();
    }

    // ── 場所稽核缺失紅圈 ──
    _drawAuditZones(ctx, ev, tick) {
      const pulse = 0.55 + 0.35 * Math.sin(tick * 0.22);
      for (const z of ev.zones) {
        ctx.save();
        ctx.fillStyle = `rgba(239, 68, 68, ${(0.22 + pulse * 0.14).toFixed(2)})`;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.ellipse(z.x, z.z, z.r, z.r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '900 12px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 3;
        ctx.strokeText(`🚨 ${z.label}`, z.x, z.z + 4);
        ctx.fillText(`🚨 ${z.label}`, z.x, z.z + 4);
        ctx.restore();
      }
    }

    // ── 老闆巡堂頂部警戒 ──
    _drawBossPatrolOverlay(ctx, ev, tick) {
      const isScanning = ev.elapsed >= ev.warnTime;
      const blink = Math.floor(tick / 8) % 2 === 0;
      ctx.save();
      ctx.fillStyle = isScanning ? 'rgba(220, 38, 38, 0.22)' : 'rgba(234, 179, 8, 0.18)';
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = isScanning ? '#dc2626' : '#ca8a04';
      ctx.fillRect(220, 54, 520, 40);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.strokeRect(220, 54, 520, 40);
      ctx.fillStyle = blink ? '#ffffff' : '#fef08a';
      ctx.font = '900 17px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      const msg = isScanning
        ? '👀 老闆正在巡堂掃描！沒防禦裝忙的人扣血！'
        : `👀 老闆巡堂倒數 ${(Math.max(0, ev.warnTime - ev.elapsed)).toFixed(1)}s — 快按【防禦】裝忙！`;
      ctx.fillText(msg, 480, 80);
      ctx.restore();
    }

    // ── 快打旋風 ZERO 風格：角色眼神長條特寫 Cut-In（0.5s 定格＋1.45s 華麗演出） ──
    _drawCutIn(ctx, c) {
      const elapsed = c.maxLife - c.life;
      const enterP = Math.min(1, elapsed / 0.12); // 0.12s 極速切入
      const exitP = Math.min(1, c.life / 0.20);   // 最後 0.20s 俐落收束
      const alpha = Math.min(1, enterP) * exitP;
      const bandH = 148 * (0.25 + 0.75 * exitP);
      const midY = 215;
      const topY = midY - bandH / 2;

      ctx.save();
      // 1. 全畫面超必殺暗轉＋閃白（前 0.5 秒定格時最濃）
      if (elapsed < 0.55) {
        const dim = elapsed < 0.08 ? 0.80 : 0.62 * (1 - Math.max(0, elapsed - 0.35) / 0.20);
        ctx.fillStyle = elapsed < 0.06 ? 'rgba(255, 255, 255, 0.55)' : `rgba(2, 6, 23, ${dim.toFixed(2)})`;
        ctx.fillRect(0, 0, 960, 540);
      }

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      // 2. 斜角長條特寫裁切遮罩
      const skew = 26;
      const slideX = (1 - enterP) * -520;
      ctx.save();
      ctx.translate(slideX, 0);
      ctx.beginPath();
      ctx.moveTo(0, topY + skew * 0.45);
      ctx.lineTo(960, topY - skew * 0.45);
      ctx.lineTo(960, topY + bandH - skew * 0.45);
      ctx.lineTo(0, topY + bandH + skew * 0.45);
      ctx.closePath();
      ctx.clip();

      // 高飽和背景底＋角色主題色
      const bg = ctx.createLinearGradient(0, topY, 960, topY + bandH);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.5, c.color || '#f97316');
      bg.addColorStop(1, '#020617');
      ctx.fillStyle = bg;
      ctx.fillRect(0, topY - 24, 960, bandH + 48);

      // 高速動態速度線
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
      const offset = (elapsed * 2200) % 240;
      for (let i = 0; i < 18; i++) {
        const ly = topY + ((i * 17) % Math.max(10, bandH));
        const lx = ((i * 157 + offset) % 1180) - 200;
        const lw = 110 + (i % 4) * 65;
        ctx.fillRect(lx, ly, lw, i % 3 === 0 ? 5 : 2);
      }

      // 3. 角色「眉眼特寫」長條超大清晰截圖！
      let img = null;
      if (c.peerId && this.customAvatars[c.peerId] && this.customAvatars[c.peerId].complete && this.customAvatars[c.peerId].naturalWidth > 0) {
        img = this.customAvatars[c.peerId];
      } else if (this.portraitImgs[c.charId] && this.portraitImgs[c.charId].complete && this.portraitImgs[c.charId].naturalWidth > 0) {
        img = this.portraitImgs[c.charId];
      }

      if (img) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        // 精準鎖定眉眼區（y: 26% ~ 53%），橫向大圖清晰呈現銳利眼神！
        const sx = iw * 0.14;
        const sw = iw * 0.72;
        const sy = ih * 0.26;
        const sh = ih * 0.27;
        const eyeBoxW = 420;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, sx, sy, sw, sh, 16, topY - 6, eyeBoxW, bandH + 12);
        // 眼神框右側斜切白光分隔線
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(16 + eyeBoxW + 8, topY - 12);
        ctx.lineTo(16 + eyeBoxW - 14, topY + bandH + 12);
        ctx.stroke();
        ctx.restore();
      }

      // 4. 右側超必殺技大字招牌
      ctx.textAlign = 'left';
      const textX = img ? 454 : 64;
      ctx.font = '900 17px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 4;
      ctx.strokeText(`★ SUPER COMBO — ${c.name}`, textX, topY + 46);
      ctx.fillText(`★ SUPER COMBO — ${c.name}`, textX, topY + 46);

      ctx.font = 'italic 900 34px "Noto Sans TC", sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#020617';
      ctx.strokeText(`⚡ ${c.moveName}！`, textX, topY + 98);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`⚡ ${c.moveName}！`, textX, topY + 98);

      ctx.restore();

      // 上下雙層白金發光邊框
      ctx.save();
      ctx.translate(slideX, 0);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, topY + skew * 0.45);
      ctx.lineTo(960, topY - skew * 0.45);
      ctx.moveTo(0, topY + bandH + skew * 0.45);
      ctx.lineTo(960, topY + bandH - skew * 0.45);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    // ── 繪製地上／飛行武器 ──
    _drawGroundWeapon(ctx, w, tick) {
      const def = global.BRAWL_DATA.getWeapon(w.id);
      const drawY = w.z - w.y;
      ctx.save();
      // 影子
      ctx.fillStyle = 'rgba(15,23,42,0.32)';
      ctx.beginPath();
      ctx.ellipse(w.x, w.z + 2, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(w.x, drawY - 8);
      if (w.thrown) ctx.rotate(tick * 0.45);
      this._drawWeaponShape(ctx, w.id, def);
      ctx.restore();

      // 地上武器閃爍小標籤
      if (!w.thrown && w.y < 10) {
        ctx.save();
        ctx.font = '700 10px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(def.name, w.x, drawY - 22);
        ctx.fillText(def.name, w.x, drawY - 22);
        ctx.restore();
      }
    }

    _drawWeaponShape(ctx, id, def) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0f172a';
      if (id === 'cable') {
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-14, 4);
        ctx.quadraticCurveTo(0, -10, 14, 2);
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(10, -4, 10, 10);
      } else if (id === 'clipboard') {
        ctx.fillStyle = def.color;
        ctx.fillRect(-10, -12, 20, 24);
        ctx.strokeRect(-10, -12, 20, 24);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-7, -7, 14, 16);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-4, -2, 8, 5);
      } else if (id === 'cone') {
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(12, 10);
        ctx.lineTo(-12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -2, 12, 5);
      } else if (id === 'extinguisher') {
        ctx.fillStyle = def.color;
        ctx.fillRect(-8, -12, 16, 22);
        ctx.strokeRect(-8, -12, 16, 22);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-4, -16, 8, 4);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-5, -4, 10, 6);
      } else if (id === 'chair') {
        ctx.fillStyle = def.color;
        ctx.fillRect(-12, -14, 24, 10);
        ctx.fillRect(-10, -4, 4, 16);
        ctx.fillRect(6, -4, 4, 16);
        ctx.strokeRect(-12, -14, 24, 10);
      } else if (id === 'keyboard') {
        ctx.fillStyle = def.color;
        ctx.fillRect(-16, -6, 32, 12);
        ctx.strokeRect(-16, -6, 32, 12);
        ctx.fillStyle = def.accent;
        for (let kx = -12; kx <= 10; kx += 6) ctx.fillRect(kx, -3, 4, 6);
      } else if (id === 'coffee') {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-9, -10, 18, 20);
        ctx.strokeRect(-9, -10, 18, 20);
        ctx.fillStyle = def.color;
        ctx.fillRect(-7, -2, 14, 10);
      } else {
        ctx.fillStyle = def.color;
        ctx.fillRect(-18, -3, 36, 6);
        ctx.strokeRect(-18, -3, 36, 6);
      }
    }

    // ── 繪製 16-bit 二頭身熱血同事角色 ──
    _drawFighter(ctx, f, sim) {
      const px = f.char.pixel;
      const drawX = f.x;
      const drawY = f.z - f.y;

      // 無敵閃爍
      if (f.invulnTimer > 0 && Math.floor(sim.tick / 3) % 2 === 0) return;

      ctx.save();
      // 1. 地面陰影
      if (f.alive) {
        const shadowScale = Math.max(0.45, 1 - f.y / 280);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.beginPath();
        ctx.ellipse(f.x, f.z + 2, 20 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. K.O. 升天小天使
      if (!f.alive) {
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(drawX, drawY - 58, 12, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        // 翅膀
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(drawX - 24, drawY - 36, 12, 8);
        ctx.fillRect(drawX + 12, drawY - 36, 12, 8);
      }

      ctx.translate(drawX, drawY);

      // 必殺技氣場光環
      if (f.state === 'special') {
        const sp = global.BRAWL_DATA.getSpecial(f.char.special.type);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.arc(0, -28, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // ── 若角色配備專屬 4x2 多動作精靈表（如 V董安全帽精靈表），直接渲染高精細動畫！ ──
      const sheetImg = this.sheetImgs[f.char.id];
      const hasCustomOverride = f.peerId && this.customAvatars[f.peerId] && this.customAvatars[f.peerId].complete && this.customAvatars[f.peerId].naturalWidth > 0;
      if (sheetImg && sheetImg.complete && sheetImg.naturalWidth > 0 && !hasCustomOverride) {
        let col = 1, row = 0; // 預設 3/4 帥氣站姿
        const col3IsAction = f.char.sheetCol3Mode === 'action';
        let tiltHurt = false;
        if (f.state === 'hurt' || f.state === 'launched' || f.state === 'down' || f.state === 'ko' || f.state === 'grabbed') {
          if (col3IsAction) { col = 0; row = 0; tiltHurt = true; }
          else { col = 3; row = 1; } // 專屬受擊搞笑姿勢（如 80kg 壺鈴壓頭）
        } else if (f.state === 'special' || (f.state === 'jump' && col3IsAction)) {
          col = col3IsAction ? 3 : 2;
          row = 1; // 專屬跳躍/必殺大招姿勢（如球棒躍擊！）
        } else if (f.state === 'punch' || f.state === 'kick' || f.state === 'weapon_swing' || (f.state === 'jump' && f.hitDone === 'air_kick')) {
          col = 2; row = 1; // 猛力重拳！
        } else if (f.state === 'walk' || f.state === 'dash' || f.state === 'jump') {
          const speed = f.state === 'dash' ? 14 : 9;
          col = (Math.floor(f.animTimer * speed) % 2 === 0) ? 0 : 1;
          row = 1; // 兩幀狂奔動畫！
        } else if (f.state === 'guard') {
          col = 0; row = 0; // 正面防禦裝忙
        } else if (f.state === 'grabbing') {
          col = 2; row = 0;
        }

        const cw = sheetImg.naturalWidth / 4;
        const ch = sheetImg.naturalHeight / 2;
        const drawSize = 90;
        ctx.save();
        if (tiltHurt) {
          ctx.translate(0, f.state === 'down' ? -14 : -34);
          ctx.rotate(f.state === 'down' ? f.facing * Math.PI * 0.45 : -f.facing * 0.35);
          ctx.translate(0, 34);
        }
        ctx.scale(f.facing, 1);
        if (f.hitFlashTimer > 0) {
          // Layer 2: 離屏純白剪影閃白（Hit Flash 85~120ms）
          const fc = this._flashCtx;
          fc.clearRect(0, 0, 128, 128);
          fc.globalCompositeOperation = 'source-over';
          fc.drawImage(sheetImg, col * cw, row * ch, cw, ch, 0, 0, 128, 128);
          fc.globalCompositeOperation = 'source-atop';
          fc.fillStyle = '#ffffff';
          fc.fillRect(0, 0, 128, 128);
          fc.globalCompositeOperation = 'source-over';
          ctx.drawImage(this._flashCanvas, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
        } else {
          ctx.drawImage(sheetImg, col * cw, row * ch, cw, ch, -drawSize / 2, -drawSize + 4, drawSize, drawSize);
        }
        if (f.state === 'guard') {
          ctx.strokeStyle = '#38bdf8';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, -40, 38, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (f.weapon) {
          const wDef = global.BRAWL_DATA.getWeapon(f.weapon.id);
          ctx.save();
          ctx.translate(22, -34);
          ctx.rotate(f.state === 'weapon_swing' ? 0.95 : -0.4);
          this._drawWeaponShape(ctx, f.weapon.id, wDef);
          ctx.restore();
        }
        ctx.restore();
        ctx.restore();
        this._drawOverheadTags(ctx, f, sim, drawX, drawY);
        return;
      }

      // 倒地 / 擊飛旋轉
      if (f.state === 'down') {
        ctx.translate(0, -8);
        ctx.rotate(f.facing * Math.PI * 0.48);
      } else if (f.state === 'launched' || f.state === 'grabbed') {
        ctx.translate(0, -24);
        ctx.rotate(f.state === 'launched' ? sim.tick * 0.25 * f.facing : Math.PI * 0.5);
      }

      // 左右翻轉身體（臉部大頭照不倒置）
      const bob = (f.state === 'walk' || f.state === 'dash') ? Math.abs(Math.sin(f.animTimer * 16)) * 4 : 0;
      const stride = (f.state === 'walk' || f.state === 'dash') ? Math.sin(f.animTimer * 16) * 8 : 0;

      ctx.save();
      ctx.scale(f.facing, 1);

      // ── 雙腿與鞋子 ──
      ctx.fillStyle = px.pants || '#1f2937';
      if (f.state === 'kick' || (f.state === 'jump' && f.hitDone === 'air_kick')) {
        // 飛踢伸腿！
        ctx.fillRect(-6, -16, 10, 14);
        ctx.fillRect(4, -20, 22, 9);
        ctx.fillStyle = px.shoes || '#111827';
        ctx.fillRect(22, -21, 9, 10);
      } else {
        ctx.fillRect(-10 + stride * 0.5, -16 - bob, 9, 14);
        ctx.fillRect(2 - stride * 0.5, -16 - bob, 9, 14);
        ctx.fillStyle = px.shoes || '#111827';
        ctx.fillRect(-11 + stride * 0.5, -5 - bob, 11, 6);
        ctx.fillRect(1 - stride * 0.5, -5 - bob, 11, 6);
      }

      // ── 軀幹（上衣） ──
      ctx.fillStyle = px.shirt || '#2563eb';
      ctx.fillRect(-13, -36 - bob, 26, 22);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-13, -36 - bob, 26, 22);
      // 鋼鐵人方舟反應爐 / 領帶
      if (px.isIronMan) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, -26 - bob, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (px.tie) {
        ctx.fillStyle = px.tie;
        ctx.fillRect(-2, -34 - bob, 4, 14);
      }

      // ── 手臂與拳擊／武器／防禦姿勢 ──
      ctx.fillStyle = px.skin || '#f2c4a2';
      if (f.state === 'punch') {
        ctx.fillRect(10, -32 - bob, 22, 8);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(34, -28 - bob, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.state === 'guard') {
        // 裝忙交叉防禦護盾
        ctx.fillStyle = '#93c5fd';
        ctx.fillRect(8, -36 - bob, 8, 20);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.strokeRect(10, -38 - bob, 10, 24);
      } else if (f.state === 'grabbing') {
        // 雙手高舉過頭
        ctx.fillRect(-14, -46 - bob, 7, 16);
        ctx.fillRect(7, -46 - bob, 7, 16);
      } else {
        ctx.fillRect(-17, -33 - bob, 6, 13);
        ctx.fillRect(11, -33 - bob, 6, 13);
      }

      // 手持武器繪製
      if (f.weapon) {
        const wDef = global.BRAWL_DATA.getWeapon(f.weapon.id);
        ctx.save();
        ctx.translate(16, -28 - bob);
        ctx.rotate(f.state === 'weapon_swing' ? 0.9 : -0.45);
        this._drawWeaponShape(ctx, f.weapon.id, wDef);
        ctx.restore();
      }
      ctx.restore();

      // ── 頭部（圓形大頭照 或 16-bit 熱血像素頭） ──
      const headY = -50 - bob;
      const headR = 17;
      const avImg = this._getAvatarImg(f);

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = px.skin || '#f2c4a2';
      ctx.fill();
      if (avImg) {
        ctx.save();
        ctx.clip();
        ctx.drawImage(avImg, -headR, headY - headR, headR * 2, headR * 2);
        ctx.restore();
      } else {
        this._drawPixelFace(ctx, 0, headY, headR, px, f.facing);
      }
      // 彩色玩家邊框（清楚分辨 P1~P4！）
      ctx.strokeStyle = f.slotColor;
      ctx.lineWidth = 3;
      ctx.stroke();
      // 非精靈表角色的受擊純白閃光（Layer 2 Hit Flash）
      if (f.hitFlashTimer > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(0, headY, headR + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-14, -37 - bob, 28, 24);
      }
      ctx.restore();

      ctx.restore();
      this._drawOverheadTags(ctx, f, sim, drawX, drawY);
    }

    _drawOverheadTags(ctx, f, sim, drawX, drawY) {
      // ── 頭頂指示器（名字、P0 炸彈、全場公敵皇冠） ──
      if (f.alive) {
        const topY = drawY - 88;
        ctx.save();
        ctx.textAlign = 'center';

        // 緊急 P0 客訴炸彈倒數
        if (sim.activeEvent && sim.activeEvent.id === 'hot_potato' && sim.activeEvent.holderIdx === f.idx) {
          const left = Math.max(0, sim.activeEvent.duration - sim.activeEvent.elapsed).toFixed(1);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(drawX - 42, topY - 26, 84, 20);
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 12px "Noto Sans TC", sans-serif';
          ctx.fillText(`🔥 P0 ${left}s`, drawX, topY - 12);
        }

        // 考績 A+ 全場公敵標記
        if (sim.activeEvent && sim.activeEvent.id === 'public_enemy' && sim.activeEvent.leaderIdx === f.idx) {
          ctx.fillStyle = '#ec4899';
          ctx.font = '900 12px "Noto Sans TC", sans-serif';
          ctx.fillText('🎯 公敵 2x', drawX, topY - 12);
        }

        // 玩家標記（本地玩家特別亮顯 YOU）
        const tag = f.idx === sim.localIdx ? `▼ YOU` : (f.isHuman ? `P${f.idx + 1}` : f.nick);
        ctx.font = '900 11px "Noto Sans TC", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(tag, drawX, topY);
        ctx.fillStyle = f.idx === sim.localIdx ? '#facc15' : f.slotColor;
        ctx.fillText(tag, drawX, topY);
        ctx.restore();
      }
    }

    _drawPixelFace(ctx, cx, cy, r, px, facing) {
      // 髮型
      ctx.fillStyle = px.hair || '#1e1e24';
      ctx.fillRect(cx - r, cy - r, r * 2, 11);
      if (px.hairStyle === 'slick_oily') {
        // 老油條油亮側分頭反光
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 8, cy - r + 3, 14, 3);
      } else if (px.isIronMan) {
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 11, cy - 10, 22, 22);
      }
      // 眼睛
      const ex = facing * 3;
      ctx.fillStyle = px.isIronMan ? '#38bdf8' : '#0f172a';
      ctx.fillRect(cx - 6 + ex, cy - 2, 4, 4);
      ctx.fillRect(cx + 3 + ex, cy - 2, 4, 4);
      // 墨鏡 / 眼鏡
      if (px.glasses && px.glasses !== 'none') {
        ctx.fillStyle = px.glasses === 'tinted' ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.25)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx - 9 + ex, cy - 4, 8, 6);
        ctx.fillRect(cx + 1 + ex, cy - 4, 8, 6);
        ctx.strokeRect(cx - 9 + ex, cy - 4, 8, 6);
        ctx.strokeRect(cx + 1 + ex, cy - 4, 8, 6);
      }
      // 熱血嘴型
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(cx - 3 + ex, cy + 6, 7, 3);
    }
  }

  global.BRAWL_RENDERER = BrawlRenderer;
})(window);
