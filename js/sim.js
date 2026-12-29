/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》60Hz 權威模擬排程器 (js/sim.js)
 * 整合 2.5D 格鬥角色、武器投擲爆破、辦公室政治事件、宮鬥過場與 P2P 狀態同步
 * ========================================================================== */
(function (global) {
  'use strict';

  const { Fighter, GRAVITY } = global.BRAWL_FIGHTER;

  function pick(arr) {
    return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '';
  }

  class BrawlSim {
    constructor() {
      this.arena = global.BRAWL_DATA.getArena('charging');
      this.mode = 'single'; // 'single' | 'online'
      this.phase = 'idle'; // 'idle' | 'intro' | 'playing' | 'over'
      this.fighters = [];
      this.weapons = [];
      this.weaponSeq = 0;
      this.floats = [];
      this.explosions = [];
      this.events = []; // transient audio/FX events
      this.activeEvent = null;
      this.introLines = [];
      this.introIdx = 0;
      this.introTimer = 0;
      this.cutIn = null;
      this.hitstop = 0;
      this.shake = 0;
      this.tick = 0;
      this.timeLeft = 90;
      this.humanSlots = {}; // peerId -> fighterIdx
      this.inputs = {}; // fighterIdx -> inputPkt
      this.localIdx = 0;
      this.rankings = [];
      this.awards = [];
      this.brawlMode = new global.BRAWL_MODE(this);
    }

    initMatch(opts) {
      const data = global.BRAWL_DATA;
      this.mode = opts.mode || 'single';
      this.arena = data.getArena(opts.arenaId || 'charging');
      this.fighters = [];
      this.weapons = [];
      this.weaponSeq = 0;
      this.floats = [];
      this.explosions = [];
      this.events = [];
      this.activeEvent = null;
      this.cutIn = null;
      this.hitstop = 0;
      this.shake = 0;
      this.tick = 0;
      this.timeLeft = opts.duration || 90;
      this.humanSlots = Object.assign({}, opts.humanSlots || {});
      this.inputs = {};
      this.localIdx = opts.localIdx || 0;
      this.rankings = [];
      this.awards = [];

      const slots = opts.slots || [
        { charId: 'ironman', nick: '鋼鐵人', isHuman: true, peerId: 'local' },
        { charId: 'hank', nick: 'Hank', isHuman: false, peerId: null },
        { charId: 'vdong', nick: 'V董', isHuman: false, peerId: null },
        { charId: 'he', nick: '和董', isHuman: false, peerId: null }
      ];

      const b = this.arena.bounds;
      const zTop = Math.round(b.zMin + (b.zMax - b.zMin) * 0.25);
      const zBot = Math.round(b.zMin + (b.zMax - b.zMin) * 0.78);
      const spawnPos = [
        { x: 210, z: zTop },
        { x: 750, z: zTop },
        { x: 290, z: zBot },
        { x: 670, z: zBot }
      ];

      for (let i = 0; i < 4; i++) {
        const s = slots[i];
        const ch = data.getChar(s.charId);
        const f = new Fighter(i, ch, {
          nick: s.nick || ch.name,
          isHuman: !!s.isHuman,
          peerId: s.peerId || null,
          x: spawnPos[i].x,
          z: spawnPos[i].z
        });
        this.fighters.push(f);
      }

      this.brawlMode.init();

      if (opts.skipIntro) {
        this.phase = 'playing';
      } else {
        this.introLines = global.BRAWL_POLITICS.buildIntroLines(this.arena.id, this.fighters);
        this.introIdx = 0;
        this.introTimer = 2.8;
        this.phase = 'intro';
      }
    }

    skipIntro() {
      if (this.phase === 'intro') {
        this.phase = 'playing';
      }
    }

    setInput(fighterIdx, pkt) {
      this.inputs[fighterIdx] = pkt;
    }

    emit(type, payload) {
      this.events.push({ type, payload });
    }

    drainEvents() {
      const out = this.events.slice();
      this.events.length = 0;
      return out;
    }

    addShake(amt) {
      this.shake = Math.max(this.shake, amt);
    }

    addFloat(x, z, y, text, color, size) {
      if (!text) return;
      this.floats.push({
        x, z, y,
        text,
        color: color || '#ffffff',
        size: size || 14,
        life: 1.05,
        maxLife: 1.05
      });
    }

    addExplosion(x, z, color, radius) {
      this.explosions.push({
        x, z,
        color: color || '#f97316',
        r: radius || 54,
        life: 0.42,
        maxLife: 0.42
      });
      this.addShake(11);
    }

    showCutIn(fighter, moveName, color) {
      this.hitstop = Math.max(this.hitstop, 0.50); // 快打旋風 ZERO 超必殺 0.5 秒暗轉定格！
      this.addShake(9);
      this.cutIn = {
        fighterIdx: fighter.idx,
        charId: fighter.char.id,
        peerId: fighter.peerId,
        facing: fighter.facing || 1,
        name: fighter.nick || fighter.char.name,
        moveName,
        color: color || '#38bdf8',
        life: 1.45,
        maxLife: 1.45
      };
    }

    step(dt) {
      this.tick++;

      // 過場宮鬥對話
      if (this.phase === 'intro') {
        this.introTimer -= dt;
        if (this.introTimer <= 0) {
          this.introIdx++;
          if (this.introIdx >= this.introLines.length) {
            this.phase = 'playing';
          } else {
            this.introTimer = 2.7;
          }
        }
        return;
      }

      if (this.phase !== 'playing') return;

      // 更新浮字、爆炸、震動與 Cut-in
      if (this.shake > 0) this.shake = Math.max(0, this.shake - 34 * dt);
      if (this.cutIn) {
        this.cutIn.life -= dt;
        if (this.cutIn.life <= 0) this.cutIn = null;
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const fl = this.floats[i];
        fl.life -= dt;
        fl.y += 28 * dt;
        if (fl.life <= 0) this.floats.splice(i, 1);
      }
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        const ex = this.explosions[i];
        ex.life -= dt;
        if (ex.life <= 0) this.explosions.splice(i, 1);
      }

      // Hitstop 打擊頓幀
      if (this.hitstop > 0) {
        this.hitstop -= dt;
        return;
      }

      this.timeLeft = Math.max(0, this.timeLeft - dt);

      // 更新每位角色
      for (const f of this.fighters) {
        let inp;
        if (f.isHuman) {
          inp = this.inputs[f.idx] || { dx: 0, dz: 0, dash: false, guard: false, punch: false, kick: false, jump: false, special: false };
          // 消費邊緣按鈕避免重覆觸發
          if (this.inputs[f.idx]) {
            this.inputs[f.idx] = Object.assign({}, inp, { punch: false, kick: false, jump: false, special: false });
          }
        } else {
          inp = f.computeAI(dt, this);
        }
        f.update(dt, inp, this);
      }

      // 更新場地與飛行中武器
      this._updateWeapons(dt);

      // 更新大亂鬥模式（武器補充、政治事件、勝負）
      this.brawlMode.update(dt);
    }

    findGrabbableTarget(actor) {
      let best = null;
      let bestD = 62;
      for (const other of this.fighters) {
        if (other.idx === actor.idx || !other.alive) continue;
        if (other.invulnTimer > 0 || other.grabImmuneTimer > 0) continue;
        if (other.state !== 'down') continue;
        const d = Math.hypot(other.x - actor.x, (other.z - actor.z) * 1.6);
        if (d < bestD) {
          bestD = d;
          best = other;
        }
      }
      return best;
    }

    findPickupWeapon(actor) {
      let best = null;
      let bestD = 54;
      for (const w of this.weapons) {
        if (w.removed || w.thrown || w.y > 20) continue;
        const d = Math.hypot(w.x - actor.x, (w.z - actor.z) * 1.6);
        if (d < bestD) {
          bestD = d;
          best = w;
        }
      }
      return best;
    }

    throwGrabbedVictim(holder, victim) {
      holder.grabTargetIdx = -1;
      holder.enterState('kick', 0.24);
      holder.hitDone = true;
      holder.statsLog.throws++;

      victim.grabbedByIdx = -1;
      victim.lastAttackerIdx = holder.idx;
      victim.grabImmuneTimer = 5.0; // 被摔後 5 秒內絕對免疫再次被抓，徹底杜絕無限連摔！
      victim.enterState('launched', 0.72);
      victim.vx = holder.facing * 480;
      victim.vy = 340;
      victim.vz = 0;

      this.emit('throw', { idx: holder.idx });
      this.addFloat(victim.x, victim.z, 76, '飛出去啦！', '#f97316', 15);
      this.damageFighter(victim, 11, holder.idx, { launch: false, silent: true });
    }

    throwWeapon(actor) {
      const wp = actor.weapon;
      if (!wp) return;
      actor.weapon = null;
      actor.enterState('weapon_swing', 0.22);
      actor.hitDone = true;
      actor.statsLog.weaponsUsed++;

      this.weapons.push({
        uid: ++this.weaponSeq,
        id: wp.id,
        x: actor.x + actor.facing * 24,
        y: 34,
        z: actor.z,
        vx: actor.facing * 560,
        vy: 120,
        vz: 0,
        durability: wp.durability,
        thrown: true,
        ownerIdx: actor.idx,
        removed: false
      });
      this.emit('throw', { idx: actor.idx });
    }

    _updateWeapons(dt) {
      const b = this.arena.bounds;
      for (let i = this.weapons.length - 1; i >= 0; i--) {
        const w = this.weapons[i];
        if (w.removed) {
          this.weapons.splice(i, 1);
          continue;
        }
        w.x += w.vx * dt;
        w.z += w.vz * dt;
        if (w.y > 0 || w.vy > 0) {
          w.y += w.vy * dt;
          w.vy -= GRAVITY * dt;
          if (w.y <= 0) {
            w.y = 0;
            w.vy = 0;
            w.vx *= 0.4;
            if (w.thrown) {
              const def = global.BRAWL_DATA.getWeapon(w.id);
              if (def.explosive) {
                this._detonateWeapon(w, def);
                w.removed = true;
              } else {
                w.thrown = false;
                w.ownerIdx = -1;
                w.durability--;
                if (w.durability <= 0) w.removed = true;
              }
            }
          }
        } else {
          w.vx *= Math.pow(0.05, dt);
        }

        if (w.thrown) {
          const def = global.BRAWL_DATA.getWeapon(w.id);
          for (const target of this.fighters) {
            if (!target.alive || target.idx === w.ownerIdx || target.invulnTimer > 0) continue;
            if (Math.abs(target.x - w.x) < 34 && Math.abs(target.z - w.z) < 28 && Math.abs(target.y + 24 - w.y) < 38) {
              if (def.explosive) {
                this._detonateWeapon(w, def);
                w.removed = true;
              } else {
                this.damageFighter(target, def.throwDmg, w.ownerIdx, {
                  launch: true,
                  kbX: (w.vx >= 0 ? 1 : -1) * def.knockback,
                  kbY: 290,
                  label: def.stampText || `${def.name}直擊！`
                });
                w.thrown = false;
                w.vx = -w.vx * 0.25;
                w.vy = 180;
                w.durability--;
                if (w.durability <= 0) w.removed = true;
              }
              break;
            }
          }
          if (w.x < b.xMin - 60 || w.x > b.xMax + 60) w.removed = true;
        }
      }
    }

    _detonateWeapon(w, def) {
      this.addExplosion(w.x, w.z, def.color, 86);
      this.emit('explode', {});
      for (const t of this.fighters) {
        if (!t.alive || t.invulnTimer > 0) continue;
        const d = Math.hypot(t.x - w.x, (t.z - w.z) * 1.4);
        if (d < 92) {
          const dir = t.x >= w.x ? 1 : -1;
          this.damageFighter(t, def.throwDmg, w.ownerIdx, {
            launch: true,
            kbX: dir * def.knockback,
            kbY: 340,
            label: `${def.name}爆破！`
          });
        }
      }
    }

    resolveMeleeHit(actor) {
      const isWeapon = actor.state === 'weapon_swing' && actor.weapon;
      const isKick = actor.state === 'kick';
      const isFinisher = actor.state === 'punch' && actor.comboStep === 3;
      const wDef = isWeapon ? global.BRAWL_DATA.getWeapon(actor.weapon.id) : null;

      const range = isWeapon ? wDef.range : (isKick ? 70 : 60);
      const baseDmg = isWeapon ? Math.round(wDef.dmg * 0.78) : (isKick ? 9 : (isFinisher ? 8 : 5));
      const dmg = Math.round(baseDmg * actor.getAtkMul());
      const launch = isKick || isFinisher || (isWeapon && wDef.knockback >= 380);
      const kb = isWeapon ? wDef.knockback : (isKick ? 390 : (isFinisher ? 340 : 120));

      let hitAny = false;
      for (const target of this.fighters) {
        if (target.idx === actor.idx || !target.alive || target.invulnTimer > 0) continue;
        if (target.state === 'down' || target.state === 'grabbed') continue;
        const dx = (target.x - actor.x) * actor.facing;
        const dz = Math.abs(target.z - actor.z);
        if (dx >= -14 && dx <= range && dz <= 32 && Math.abs(target.y - actor.y) < 42) {
          hitAny = true;
          this.damageFighter(target, dmg, actor.idx, {
            launch,
            kbX: actor.facing * kb,
            kbY: launch ? 310 : 0,
            label: wDef && wDef.stampText ? wDef.stampText : null,
            stamp: !!(wDef && wDef.stampText)
          });
        }
      }

      if (hitAny && isWeapon) {
        actor.weapon.durability--;
        if (actor.weapon.durability <= 0) {
          actor.weapon = null;
          this.addFloat(actor.x, actor.z, 62, '武器打壞啦！', '#94a3b8', 12);
        }
      }
    }

    resolveAirKickHit(actor) {
      for (const target of this.fighters) {
        if (target.idx === actor.idx || !target.alive || target.invulnTimer > 0) continue;
        if (target.state === 'down' || target.state === 'grabbed') continue;
        const dx = (target.x - actor.x) * actor.facing;
        const dz = Math.abs(target.z - actor.z);
        if (dx >= -12 && dx <= 64 && dz <= 30 && Math.abs(target.y - actor.y) < 44) {
          actor.hitDone = true;
          this.damageFighter(target, Math.round(9 * actor.getAtkMul()), actor.idx, {
            launch: true,
            kbX: actor.facing * 410,
            kbY: 300,
            label: '飛踢！'
          });
          break;
        }
      }
    }

    resolveSpecialHit(actor, sp) {
      const dmg = Math.round(sp.dmg * 0.78 * actor.getAtkMul());
      for (const target of this.fighters) {
        if (target.idx === actor.idx || !target.alive || target.invulnTimer > 0) continue;
        if (target.state === 'grabbed') continue;
        const dx = target.x - actor.x;
        const dz = Math.abs(target.z - actor.z);
        const inRange = sp.aoe || sp.deflects
          ? (Math.hypot(dx, dz * 1.4) <= sp.range)
          : (dx * actor.facing >= -16 && dx * actor.facing <= sp.range && dz <= 40);

        if (inRange) {
          const dir = dx === 0 ? actor.facing : (dx > 0 ? 1 : -1);
          this.damageFighter(target, dmg, actor.idx, {
            launch: true,
            kbX: dir * sp.knockback,
            kbY: sp.launchY || 350,
            label: sp.stampText || `${sp.style}！`,
            stamp: !!sp.stampText,
            breakGuard: true
          });
        }
      }
      if (sp.aoe || sp.deflects) {
        this.addExplosion(actor.x, actor.z, sp.color, sp.range * 0.85);
      }
    }

    damageFighter(target, rawDmg, attackerIdx, opts) {
      opts = opts || {};
      if (!target.alive) return;

      // 防禦減傷（裝忙姿勢擋住 75% 傷害）
      if (target.state === 'guard' && !opts.breakGuard) {
        const chip = Math.max(1, Math.round(rawDmg * 0.25));
        target.hp = Math.max(1, target.hp - chip);
        target.vx = (opts.kbX ? Math.sign(opts.kbX) : -target.facing) * 110;
        this.emit('guard', { idx: target.idx });
        this.addFloat(target.x, target.z, target.y + 56, `防禦 -${chip}`, '#93c5fd', 12);
        return;
      }

      const finalDmg = Math.max(2, Math.round(rawDmg * target.getDefMul()));
      target.hp = Math.max(0, target.hp - finalDmg);

      const attacker = attackerIdx >= 0 ? this.fighters[attackerIdx] : null;
      if (attacker && attacker.idx !== target.idx) {
        target.lastAttackerIdx = attacker.idx;
        target.lastHitTime = this.tick;
        attacker.statsLog.dmgDealt += finalDmg;

        // 考績 A+ 全場公敵加倍分！
        const isPublicEnemy = this.activeEvent && this.activeEvent.id === 'public_enemy' && this.activeEvent.leaderIdx === target.idx;
        attacker.score += Math.round(finalDmg * (isPublicEnemy ? 1.2 : 0.6));

        // 緊急 P0 客訴工單：打中別人直接把鍋甩出去！
        if (this.activeEvent && this.activeEvent.id === 'hot_potato' && this.activeEvent.holderIdx === attacker.idx) {
          this.activeEvent.holderIdx = target.idx;
          attacker.statsLog.potatoPasses++;
          attacker.score += 18;
          this.addFloat(target.x, target.z, target.y + 82, '甩鍋成功！接好 P0！', '#fb923c', 14);
        }
      }

      // 受擊反應與打擊感
      if (target.hp <= 0) {
        target.alive = false;
        target.enterState('ko', 0);
        this.hitstop = 0.085;
        this.addShake(12);
        this.emit('ko', { idx: target.idx });
        this.addExplosion(target.x, target.z, '#ef4444', 64);
        this.addFloat(target.x, target.z, target.y + 68, 'K.O. 下班啦！', '#facc15', 17);
        if (attacker && attacker.idx !== target.idx) {
          const isPublicEnemy = this.activeEvent && this.activeEvent.id === 'public_enemy' && this.activeEvent.leaderIdx === target.idx;
          const bonus = isPublicEnemy ? 100 : 50;
          attacker.kos++;
          attacker.score += bonus;
          attacker.hp = Math.min(attacker.maxHp, attacker.hp + 30);
          this.addFloat(attacker.x, attacker.z, 76, `擊倒 +${bonus}！回血+30`, '#4ade80', 15);
        }
        return;
      }

      if (!opts.silent) {
        // 連吃 3 下自動觸發吹飛保護，防止被牆角或多人圍毆無限連死
        target.hurtStreak = (target.hurtStreak || 0) + 1;
        const forceLaunch = opts.launch || target.hurtStreak >= 3;
        if (forceLaunch) {
          target.hurtStreak = 0;
          target.enterState('launched', 0.62);
          target.vx = opts.kbX || (-target.facing * 320);
          target.vy = opts.kbY || 300;
          this.hitstop = 0.042;
          this.addShake(6);
          this.emit(opts.stamp ? 'stamp' : 'heavy', { idx: target.idx });
        } else {
          target.enterState('hurt', 0.22);
          target.vx = opts.kbX ? opts.kbX * 0.45 : (-target.facing * 90);
          this.emit(opts.stamp ? 'stamp' : 'punch', { idx: target.idx });
        }
        this.addFloat(target.x, target.z, target.y + 58, opts.label || `-${finalDmg}`, forceLaunch ? '#fde047' : '#ffffff', forceLaunch ? 15 : 13);
      }
    }

    applyRingOut(target) {
      const dmg = this.arena.ringOutDmg || 10;
      this.emit('ringout', { idx: target.idx });
      this.addShake(9);
      this.addFloat(target.x, target.z, 78, `${this.arena.ringOutLabel} -${dmg}`, '#f43f5e', 15);
      if (target.lastAttackerIdx >= 0 && target.lastAttackerIdx !== target.idx) {
        const att = this.fighters[target.lastAttackerIdx];
        if (att) att.score += 20;
      }
      this.damageFighter(target, dmg, target.lastAttackerIdx, { launch: false, silent: true });
    }

    finishMatch() {
      if (this.phase === 'over') return;
      this.phase = 'over';
      this.activeEvent = null;
      this.rankings = this.fighters.slice().sort((a, b) => {
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        return (b.score - a.score) || (b.hp - a.hp);
      });
      this.awards = global.BRAWL_POLITICS.computeAwards(this.fighters);
      this.emit('win', { winnerIdx: this.rankings[0].idx });
    }

    // ── P2P 房主狀態快照（精簡 JSON，每秒 20~24 次同步給 PC/手機 Client） ──
    getSnapshot() {
      return {
        arenaId: this.arena.id,
        phase: this.phase,
        tick: this.tick,
        timeLeft: Math.round(this.timeLeft * 10) / 10,
        introIdx: this.introIdx,
        introLines: this.phase === 'intro' ? this.introLines : null,
        shake: Math.round(this.shake),
        cutIn: this.cutIn,
        activeEvent: this.activeEvent ? {
          id: this.activeEvent.id,
          title: this.activeEvent.title,
          subtitle: this.activeEvent.subtitle,
          color: this.activeEvent.color,
          elapsed: Math.round(this.activeEvent.elapsed * 10) / 10,
          duration: this.activeEvent.duration,
          warnTime: this.activeEvent.warnTime,
          zones: this.activeEvent.zones.map(z => ({ x: Math.round(z.x), z: Math.round(z.z), r: z.r, label: z.label })),
          holderIdx: this.activeEvent.holderIdx,
          leaderIdx: this.activeEvent.leaderIdx
        } : null,
        fighters: this.fighters.map(f => ({
          idx: f.idx,
          charId: f.char.id,
          nick: f.nick,
          peerId: f.peerId,
          isHuman: f.isHuman,
          hp: f.hp,
          maxHp: f.maxHp,
          alive: f.alive,
          x: Math.round(f.x),
          y: Math.round(f.y),
          z: Math.round(f.z),
          facing: f.facing,
          state: f.state,
          animTimer: Math.round(f.animTimer * 100) / 100,
          invulnTimer: Math.round(f.invulnTimer * 100) / 100,
          specialCd: Math.round(f.specialCd * 10) / 10,
          weapon: f.weapon,
          score: f.score,
          kos: f.kos
        })),
        weapons: this.weapons.map(w => ({
          uid: w.uid,
          id: w.id,
          x: Math.round(w.x),
          y: Math.round(w.y),
          z: Math.round(w.z),
          thrown: w.thrown
        })),
        floats: this.floats.map(fl => ({
          x: Math.round(fl.x), z: Math.round(fl.z), y: Math.round(fl.y),
          text: fl.text, color: fl.color, size: fl.size, life: fl.life, maxLife: fl.maxLife
        })),
        explosions: this.explosions,
        rankings: this.phase === 'over' ? this.rankings.map(f => ({
          idx: f.idx, charId: f.char.id, nick: f.nick, peerId: f.peerId, score: f.score, kos: f.kos, alive: f.alive
        })) : null,
        awards: this.phase === 'over' ? this.awards : null
      };
    }

    applySnapshot(snap) {
      if (!snap) return;
      this.arena = global.BRAWL_DATA.getArena(snap.arenaId);
      this.phase = snap.phase;
      this.tick = snap.tick;
      this.timeLeft = snap.timeLeft;
      this.introIdx = snap.introIdx || 0;
      if (snap.introLines) this.introLines = snap.introLines;
      this.shake = snap.shake || 0;
      this.cutIn = snap.cutIn || null;
      this.activeEvent = snap.activeEvent || null;
      this.weapons = snap.weapons || [];
      this.floats = snap.floats || [];
      this.explosions = snap.explosions || [];

      const data = global.BRAWL_DATA;
      this.fighters = (snap.fighters || []).map(sf => {
        const f = new Fighter(sf.idx, data.getChar(sf.charId), {
          nick: sf.nick,
          isHuman: sf.isHuman,
          peerId: sf.peerId,
          x: sf.x,
          z: sf.z
        });
        Object.assign(f, sf);
        f.char = data.getChar(sf.charId);
        return f;
      });

      if (snap.rankings) {
        this.rankings = snap.rankings.map(r => {
          const f = this.fighters.find(x => x.idx === r.idx);
          return f || Object.assign({ char: data.getChar(r.charId) }, r);
        });
      }
      if (snap.awards) this.awards = snap.awards;
    }
  }

  global.BRAWL_SIM = BrawlSim;
})(window);
