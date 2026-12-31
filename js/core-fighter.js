/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》共用 2.5D 格鬥角色引擎 (js/core-fighter.js)
 * 支援拳腳連段、空中飛踢、武器揮舞與投擲、舉人過肩摔、防禦裝忙、必殺技與純 FFA AI
 * （Phase 2~4 越野賽、機關闖關、打彩球將直接複用此核心角色類別）
 * ========================================================================== */
(function (global) {
  'use strict';

  const GRAVITY = 1380;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function pick(arr) {
    return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '';
  }

  class Fighter {
    constructor(idx, charData, opts) {
      this.idx = idx;
      this.char = charData;
      this.nick = (opts && opts.nick) || charData.name;
      this.peerId = (opts && opts.peerId) || null;
      this.isHuman = !!(opts && opts.isHuman);
      this.slotColor = ['#38bdf8', '#f97316', '#22c55e', '#e879f9'][idx % 4];

      this.maxHp = Math.round((charData.stats.hp || 108) * 2.5);
      this.hp = this.maxHp;
      this.alive = true;

      this.x = (opts && opts.x) || (200 + idx * 180);
      this.y = 0; // altitude >= 0
      this.z = (opts && opts.z) || (340 + (idx % 2) * 80);
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.facing = idx < 2 ? 1 : -1;

      this.state = 'idle'; // idle|walk|dash|jump|punch|kick|weapon_swing|guard|grabbing|grabbed|special|hurt|launched|down|ko
      this.stateTimer = 0;
      this.animTimer = 0;
      this.comboStep = 0;
      this.comboWindow = 0;
      this.hurtStreak = 0;
      this.invulnTimer = 0;
      this.hitFlashTimer = 0;
      this.grabImmuneTimer = 0;
      this.specialCd = 0;
      this.hitDone = false;
      this.attackId = 0;

      this.weapon = null; // { id, durability }
      this.grabTargetIdx = -1;
      this.grabbedByIdx = -1;
      this.lastAttackerIdx = -1;
      this.lastHitTime = 0;

      this.score = 0;
      this.kos = 0;
      this.statsLog = {
        dmgDealt: 0,
        potatoPasses: 0,
        auditSlams: 0,
        ringOuts: 0,
        weaponsUsed: 0,
        bossGuards: 0,
        throws: 0
      };

      // AI 決策狀態
      this.aiTimer = 0;
      this.aiGoal = null;
      this.aiGuardReact = 0;
    }

    getSpeed() {
      return 155 + (this.char.stats.spd || 12) * 8.5;
    }

    getAtkMul() {
      return 0.72 + (this.char.stats.atk || 13) * 0.032;
    }

    getDefMul() {
      return Math.max(0.62, 1.18 - (this.char.stats.def || 12) * 0.025);
    }

    canAct() {
      if (!this.alive) return false;
      return ['idle', 'walk', 'dash', 'jump', 'guard'].includes(this.state);
    }

    enterState(st, dur) {
      this.state = st;
      this.stateTimer = dur || 0;
      this.hitDone = false;
    }

    update(dt, input, sim) {
      this.animTimer += dt;
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.grabImmuneTimer > 0) this.grabImmuneTimer = Math.max(0, this.grabImmuneTimer - dt);
      if (this.specialCd > 0) this.specialCd = Math.max(0, this.specialCd - dt);
      if (this.comboWindow > 0) this.comboWindow = Math.max(0, this.comboWindow - dt);
      else this.comboStep = 0;

      if (!this.alive) {
        this.state = 'ko';
        this.y += 28 * dt; // 經典熱血小天使升天
        return;
      }

      // 被人舉起狀態：位置由舉人者控制
      if (this.state === 'grabbed') {
        const holder = sim.fighters[this.grabbedByIdx];
        if (!holder || !holder.alive || holder.state !== 'grabbing' || holder.grabTargetIdx !== this.idx) {
          this.grabbedByIdx = -1;
          this.enterState('launched', 0.45);
          this.vy = 180;
        } else {
          this.x = holder.x + holder.facing * 4;
          this.z = holder.z + 1;
          this.y = holder.y + 44;
          this.vx = 0;
          this.vy = 0;
          this.vz = 0;
        }
        return;
      }

      // 狀態計時器
      if (this.stateTimer > 0) {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this._onStateEnd(sim);
        }
      }

      // 舉人狀態：可緩慢移動，按拳/腳丟出對手！
      if (this.state === 'grabbing') {
        const victim = sim.fighters[this.grabTargetIdx];
        if (!victim || !victim.alive || victim.state !== 'grabbed') {
          this.grabTargetIdx = -1;
          this.enterState('idle', 0);
        } else {
          const spd = this.getSpeed() * 0.55;
          this.vx = (input.dx || 0) * spd;
          this.vz = (input.dz || 0) * spd * 0.65;
          if (Math.abs(input.dx) > 0.15) this.facing = input.dx > 0 ? 1 : -1;
          if (input.punch || input.kick || this.stateTimer <= 0.04) {
            sim.throwGrabbedVictim(this, victim);
          }
        }
      } else if (this.canAct()) {
        this._handleActionInput(input, sim);
      }

      // 必殺技位移（如推進衝撞、油條滑壘）
      if (this.state === 'special') {
        const sp = global.BRAWL_DATA.getSpecial(this.char.special.type);
        if (sp.dashSpeed) {
          this.vx = this.facing * sp.dashSpeed;
          this.vz *= 0.85;
        } else {
          this.vx *= 0.86;
          this.vz *= 0.86;
        }
        if (!this.hitDone && this.stateTimer < 0.34) {
          this.hitDone = true;
          sim.resolveSpecialHit(this, sp);
        }
      }

      // 近戰攻擊命中判定視窗
      if ((this.state === 'punch' || this.state === 'kick' || this.state === 'weapon_swing') && !this.hitDone) {
        if (this.stateTimer < 0.16) {
          this.hitDone = true;
          sim.resolveMeleeHit(this);
        }
      }

      // 空中飛踢持續判定
      if (this.state === 'jump' && this.hitDone === 'air_kick') {
        sim.resolveAirKickHit(this);
      }

      // 物理位置積分
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      if (this.y > 0 || this.vy > 0) {
        this.y += this.vy * dt;
        this.vy -= GRAVITY * dt;
        if (this.y <= 0) {
          this.y = 0;
          this.vy = 0;
          this._onLand(sim);
        }
      }

      // 地面摩擦
      if (this.y === 0) {
        if (['hurt', 'down', 'punch', 'kick', 'weapon_swing', 'guard'].includes(this.state)) {
          this.vx *= Math.pow(0.08, dt);
          this.vz *= Math.pow(0.08, dt);
        }
      }

      // 場地邊界與「衝出邊界扣血彈回」
      const b = sim.arena.bounds;
      if (this.z < b.zMin) this.z = b.zMin;
      if (this.z > b.zMax) this.z = b.zMax;

      if (this.x < b.xMin || this.x > b.xMax) {
        const hitLeft = this.x < b.xMin;
        if (sim.arena.ringOutEdges && this.state === 'launched' && Math.abs(this.vx) > 200) {
          // 轟出邊界！扣血並帥氣彈回場內
          this.x = hitLeft ? b.xMin + 12 : b.xMax - 12;
          this.vx = hitLeft ? 230 : -230;
          this.vy = 320;
          this.statsLog.ringOuts++;
          sim.applyRingOut(this);
        } else {
          this.x = clamp(this.x, b.xMin, b.xMax);
          if (this.state === 'launched') this.vx = -this.vx * 0.45;
        }
      }
    }

    _handleActionInput(input, sim) {
      const onGround = this.y === 0;

      // 必殺技（獨立鍵，冷卻完成即可施放）
      if (input.special && this.specialCd <= 0) {
        const sp = global.BRAWL_DATA.getSpecial(this.char.special.type);
        this.specialCd = sp.cooldown || 5.5;
        this.enterState('special', 0.48);
        if (sp.invuln) this.invulnTimer = Math.max(this.invulnTimer, sp.invuln);
        if (sp.launchY) this.vy = sp.launchY * 0.55;
        sim.emit('special', { idx: this.idx, name: this.char.special.name, color: sp.color });
        sim.showCutIn(this, this.char.special.name, sp.color);
        sim.addFloat(this.x, this.z, this.y + 68, pick(this.char.quotes.special), sp.color, 13);
        return;
      }

      // 防禦（裝忙姿勢！老闆巡堂必備）
      if (input.guard && onGround) {
        this.state = 'guard';
        this.vx *= 0.7;
        this.vz *= 0.7;
        return;
      } else if (this.state === 'guard') {
        this.state = 'idle';
      }

      // 跳躍
      if (input.jump && onGround) {
        this.vy = 540;
        this.enterState('jump', 0);
        sim.emit('jump', { idx: this.idx });
        return;
      }

      // 空中飛踢
      if (!onGround) {
        if ((input.kick || input.punch) && this.hitDone !== 'air_kick') {
          this.hitDone = 'air_kick';
          this.vx = this.facing * (this.getSpeed() * 1.45);
          sim.emit('kick', { idx: this.idx });
        }
        return;
      }

      // 地面「拳 / 撿武器 / 抓倒地對手」
      if (input.punch) {
        // 1. 若有近距離倒地/暈眩對手且空手 → 直接舉起來！
        if (!this.weapon) {
          const downed = sim.findGrabbableTarget(this);
          if (downed) {
            this.grabTargetIdx = downed.idx;
            downed.grabbedByIdx = this.idx;
            downed.enterState('grabbed', 2.2);
            this.enterState('grabbing', 2.0);
            sim.emit('grab', { idx: this.idx });
            sim.addFloat(this.x, this.z, 68, '舉起來啦！', '#fde047', 14);
            return;
          }
          // 2. 若腳邊有武器 → 撿起！
          const wp = sim.findPickupWeapon(this);
          if (wp) {
            this.weapon = { id: wp.id, durability: wp.durability };
            wp.removed = true;
            sim.emit('pickup', { idx: this.idx });
            const wDef = global.BRAWL_DATA.getWeapon(wp.id);
            sim.addFloat(this.x, this.z, 64, `裝備：${wDef.name}`, '#38bdf8', 13);
            return;
          }
        }
        // 3. 揮舞武器或三連拳
        if (this.weapon) {
          this.enterState('weapon_swing', 0.27);
          this.vx = this.facing * 95;
          this.statsLog.weaponsUsed++;
          sim.emit('weapon', { idx: this.idx });
        } else {
          this.comboStep = (this.comboStep % 3) + 1;
          this.comboWindow = 0.55;
          this.enterState('punch', this.comboStep === 3 ? 0.28 : 0.20);
          this.vx = this.facing * (this.comboStep === 3 ? 130 : 70);
          sim.emit('punch', { idx: this.idx });
        }
        return;
      }

      // 地面「腳 / 投擲武器」
      if (input.kick) {
        if (this.weapon) {
          sim.throwWeapon(this);
          return;
        }
        this.enterState('kick', 0.29);
        this.vx = this.facing * 145;
        sim.emit('kick', { idx: this.idx });
        return;
      }

      // 移動與衝刺
      const moving = Math.hypot(input.dx, input.dz) > 0.12;
      if (moving) {
        const isDash = input.dash && Math.abs(input.dx) > 0.35;
        const spd = this.getSpeed() * (isDash ? 1.55 : 1.0);
        this.vx = input.dx * spd;
        this.vz = input.dz * spd * 0.68;
        if (Math.abs(input.dx) > 0.12) this.facing = input.dx > 0 ? 1 : -1;
        if (isDash && this.state !== 'dash') sim.emit('dash', { idx: this.idx });
        this.state = isDash ? 'dash' : 'walk';
      } else {
        this.vx = 0;
        this.vz = 0;
        this.state = 'idle';
      }
    }

    _onLand(sim) {
      if (this.state === 'launched') {
        this.enterState('down', this.char.id === 'hank' ? 0.85 : 1.15); // 老油條起身較滑溜！
        this.vx *= 0.35;
        sim.addShake(4);
      } else if (this.state === 'jump') {
        this.hitDone = false;
        this.enterState('idle', 0);
      }
    }

    _onStateEnd(sim) {
      if (this.state === 'down') {
        this.hurtStreak = 0;
        this.invulnTimer = this.char.id === 'hank' ? 1.65 : 1.45;
        this.grabImmuneTimer = Math.max(this.grabImmuneTimer, 3.5);
        this.enterState('idle', 0);
      } else if (this.state === 'grabbing') {
        const victim = sim.fighters[this.grabTargetIdx];
        if (victim && victim.state === 'grabbed') sim.throwGrabbedVictim(this, victim);
        else this.enterState('idle', 0);
      } else if (['punch', 'kick', 'weapon_swing', 'special', 'hurt'].includes(this.state)) {
        if (this.state !== 'hurt') this.hurtStreak = 0;
        this.enterState(this.y > 0 ? 'jump' : 'idle', 0);
      }
    }

    // ── 純 FFA 無小團體 AI（見不得別人領先、愛搶武器、會裝忙、會甩鍋） ──
    computeAI(dt, sim) {
      const out = { dx: 0, dz: 0, dash: false, guard: false, punch: false, kick: false, jump: false, special: false };
      if (!this.alive) return out;

      // 老闆巡堂時，AI 有高機率跟著防禦裝忙（但不是 100%，保留喜感）
      if (sim.activeEvent && sim.activeEvent.id === 'boss_patrol') {
        if (sim.activeEvent.elapsed > 0.7 && this.canAct()) {
          if (this.aiGuardReact <= 0) this.aiGuardReact = Math.random() < 0.78 ? 1 : -1;
          if (this.aiGuardReact > 0) {
            out.guard = true;
            return out;
          }
        }
      } else {
        this.aiGuardReact = 0;
      }

      // 舉著對手時立刻找方向丟出去！
      if (this.state === 'grabbing') {
        // 優先往最近的邊界或缺失區丟！
        const b = sim.arena.bounds;
        const midX = (b.xMin + b.xMax) / 2;
        out.dx = this.x < midX ? -1 : 1;
        out.kick = true;
        return out;
      }

      // 選擇目標：優先追公敵 / 殘血 / 最近敵人（若自己拿 P0 炸彈更會瘋狂追最近的甩鍋）
      const isHoldingPotato = sim.activeEvent && sim.activeEvent.id === 'hot_potato' && sim.activeEvent.holderIdx === this.idx;
      let target = null;
      let bestScore = -1e9;
      for (const other of sim.fighters) {
        if (other.idx === this.idx || !other.alive) continue;
        const d = Math.hypot(other.x - this.x, (other.z - this.z) * 1.4);
        let s = -d;
        if (!isHoldingPotato) {
          if (sim.activeEvent && sim.activeEvent.id === 'public_enemy' && sim.activeEvent.leaderIdx === other.idx) s += 160;
          if (other.hp < 35) s += 90;
        }
        if (s > bestScore) {
          bestScore = s;
          target = other;
        }
      }
      if (!target) return out;

      // 空手且附近有武器 → 順路去撿！
      if (!this.weapon && !isHoldingPotato) {
        let nearW = null;
        let nearD = 150;
        for (const w of sim.weapons) {
          if (w.removed || w.thrown) continue;
          const d = Math.hypot(w.x - this.x, (w.z - this.z) * 1.4);
          if (d < nearD) {
            nearD = d;
            nearW = w;
          }
        }
        if (nearW) {
          const dx = nearW.x - this.x;
          const dz = nearW.z - this.z;
          const len = Math.hypot(dx, dz) || 1;
          out.dx = dx / len;
          out.dz = dz / len;
          if (nearD < 44) out.punch = true;
          return out;
        }
      }

      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const distX = Math.abs(dx);
      const distZ = Math.abs(dz);

      // 拿武器且中距離時偶爾直接砸人
      if (this.weapon && distX > 120 && distX < 310 && distZ < 36 && Math.random() < 0.04) {
        out.dx = dx > 0 ? 1 : -1;
        out.kick = true;
        return out;
      }

      // 靠近目標
      if (distX > 56 || distZ > 28) {
        const len = Math.hypot(dx, dz) || 1;
        out.dx = dx / len;
        out.dz = dz / len;
        out.dash = distX > 170 || isHoldingPotato;
        if (distX > 110 && distX < 190 && distZ < 28 && Math.random() < 0.015) {
          out.jump = true;
        }
      } else {
        // 進入攻擊範圍！
        this.facing = dx >= 0 ? 1 : -1;
        if (target.state === 'down' && target.grabImmuneTimer <= 0 && !this.weapon && Math.random() < 0.05) {
          out.punch = true; // 偶爾抓起來摔（絕不無限連摔！）
        } else if (this.specialCd <= 0 && Math.random() < 0.025) {
          out.special = true;
        } else if (Math.random() < 0.085) {
          out.punch = true;
        } else if (Math.random() < 0.05) {
          out.kick = true;
        } else if (Math.random() < 0.03) {
          out.guard = true;
        }
      }
      return out;
    }
  }

  global.BRAWL_FIGHTER = { Fighter, GRAVITY };
})(window);
