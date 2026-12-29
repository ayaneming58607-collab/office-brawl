/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》Phase 1 賽事模組：4 人無差別大亂鬥 (js/modes/mode_brawl.js)
 * 負責武器生成、辦公室政治突發事件執行、勝負與積分結算
 * ========================================================================== */
(function (global) {
  'use strict';

  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
  }

  class BrawlMode {
    constructor(sim) {
      this.sim = sim;
      this.weaponSpawnTimer = 3.0;
      this.eventCooldown = 11.0;
      this.lastEventId = '';
    }

    init() {
      this.weaponSpawnTimer = 2.5;
      this.eventCooldown = 10.0;
      this.lastEventId = '';
      // 開局先在場地放 2 把現場武器讓大家搶！
      this.spawnWeapon();
      this.spawnWeapon();
    }

    spawnWeapon(forcedX, forcedZ) {
      const sim = this.sim;
      const groundCount = sim.weapons.filter(w => !w.removed && !w.thrown).length;
      if (groundCount >= 5) return;
      const b = sim.arena.bounds;
      const id = pick(sim.arena.weapons) || 'pipe';
      const def = global.BRAWL_DATA.getWeapon(id);
      sim.weapons.push({
        uid: ++sim.weaponSeq,
        id,
        x: forcedX !== undefined ? forcedX : randRange(b.xMin + 90, b.xMax - 90),
        y: 160,
        z: forcedZ !== undefined ? forcedZ : randRange(b.zMin + 24, b.zMax - 24),
        vx: 0,
        vy: 0,
        vz: 0,
        durability: def.durability,
        thrown: false,
        ownerIdx: -1,
        removed: false
      });
    }

    update(dt) {
      const sim = this.sim;

      // 1. 定期補充武器
      this.weaponSpawnTimer -= dt;
      if (this.weaponSpawnTimer <= 0) {
        this.weaponSpawnTimer = randRange(7.5, 11.0);
        this.spawnWeapon();
      }

      // 2. 動態辦公室政治事件排程
      if (!sim.activeEvent) {
        this.eventCooldown -= dt;
        if (this.eventCooldown <= 0 && sim.timeLeft > 10) {
          this._startRandomEvent();
        }
      } else {
        this._updateActiveEvent(dt);
      }

      // 3. 檢查勝負條件（只剩 1 位存活者 或 90 秒時間到）
      const alive = sim.fighters.filter(f => f.alive);
      if (alive.length <= 1 || sim.timeLeft <= 0) {
        if (alive.length === 1) {
          alive[0].score += 60;
          sim.addFloat(alive[0].x, alive[0].z, 76, '最後存活 +60！', '#facc15', 16);
        }
        sim.finishMatch();
      }
    }

    _startRandomEvent() {
      const sim = this.sim;
      const evDef = global.BRAWL_POLITICS.pickNextEvent(sim.arena, this.lastEventId);
      this.lastEventId = evDef.id;
      const ev = {
        id: evDef.id,
        title: evDef.title,
        subtitle: evDef.subtitle,
        color: evDef.color,
        elapsed: 0,
        duration: evDef.duration,
        warnTime: evDef.warnTime || 0,
        zones: [],
        holderIdx: -1,
        leaderIdx: -1,
        patrolChecked: false
      };

      const b = sim.arena.bounds;
      if (ev.id === 'audit') {
        // 產生 2 個紅框「缺失區」
        ev.zones = [
          { x: randRange(b.xMin + 130, 440), z: randRange(b.zMin + 40, b.zMax - 40), r: 64, label: '槍線未歸位缺失區', tickCd: {} },
          { x: randRange(520, b.xMax - 130), z: randRange(b.zMin + 40, b.zMax - 40), r: 64, label: '地坪雜物缺失區', tickCd: {} }
        ];
      } else if (ev.id === 'hot_potato') {
        const alive = sim.fighters.filter(f => f.alive);
        if (alive.length) {
          ev.holderIdx = pick(alive).idx;
        }
      } else if (ev.id === 'public_enemy') {
        const alive = sim.fighters.filter(f => f.alive);
        alive.sort((a, b2) => (b2.score - a.score) || (b2.hp - a.hp));
        if (alive.length) ev.leaderIdx = alive[0].idx;
      } else if (ev.id === 'supply_drop') {
        this.spawnWeapon();
        this.spawnWeapon();
        this.spawnWeapon();
      }

      sim.activeEvent = ev;
      sim.emit('alarm', { id: ev.id });
    }

    _updateActiveEvent(dt) {
      const sim = this.sim;
      const ev = sim.activeEvent;
      ev.elapsed += dt;

      if (ev.id === 'audit') {
        // 檢查誰掉進缺失區
        for (const z of ev.zones) {
          for (const f of sim.fighters) {
            if (!f.alive || f.state === 'grabbed') continue;
            if (z.tickCd[f.idx] > 0) z.tickCd[f.idx] -= dt;
            const d = Math.hypot(f.x - z.x, (f.z - z.z) * 1.45);
            if (d < z.r && f.y < 24 && !(z.tickCd[f.idx] > 0)) {
              z.tickCd[f.idx] = 2.6;
              sim.damageFighter(f, 14, f.lastAttackerIdx, {
                launch: true,
                kbX: (f.x < z.x ? -1 : 1) * 180,
                kbY: 260,
                label: '重大缺失單！-14',
                stamp: true
              });
              if (f.lastAttackerIdx >= 0 && f.lastAttackerIdx !== f.idx) {
                const att = sim.fighters[f.lastAttackerIdx];
                if (att) {
                  att.score += 25;
                  att.statsLog.auditSlams++;
                  sim.addFloat(att.x, att.z, 74, '稽核抓漏 +25！', '#facc15', 14);
                }
              }
            }
          }
        }
      } else if (ev.id === 'boss_patrol') {
        if (!ev.patrolChecked && ev.elapsed >= ev.warnTime + 0.35) {
          ev.patrolChecked = true;
          for (const f of sim.fighters) {
            if (!f.alive) continue;
            if (f.state === 'guard') {
              f.score += 15;
              f.statsLog.bossGuards++;
              sim.addFloat(f.x, f.z, 72, '完美裝忙 +15！', '#4ade80', 14);
            } else {
              sim.damageFighter(f, 12, -1, {
                launch: false,
                label: '巡堂抓包！-12',
                stamp: true
              });
            }
          }
        }
      } else if (ev.id === 'hot_potato') {
        // 若持鍋者已陣亡，轉給存活者
        const holder = sim.fighters[ev.holderIdx];
        if (!holder || !holder.alive) {
          const alive = sim.fighters.filter(f => f.alive);
          ev.holderIdx = alive.length ? pick(alive).idx : -1;
        }
        if (ev.elapsed >= ev.duration && ev.holderIdx >= 0) {
          const victim = sim.fighters[ev.holderIdx];
          if (victim && victim.alive) {
            sim.addExplosion(victim.x, victim.z, '#f97316', 78);
            sim.emit('explode', {});
            sim.damageFighter(victim, 24, -1, {
              launch: true,
              kbX: (Math.random() < 0.5 ? -1 : 1) * 260,
              kbY: 380,
              label: 'P0 客訴爆鍋！-24',
              stamp: true
            });
          }
          sim.activeEvent = null;
          this.eventCooldown = randRange(12.0, 16.0);
          return;
        }
      }

      if (ev.elapsed >= ev.duration) {
        sim.activeEvent = null;
        this.eventCooldown = randRange(11.0, 15.5);
      }
    }
  }

  global.BRAWL_MODE = BrawlMode;
})(window);
