/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》跨裝置統一輸入層 (js/input.js)
 * 支援：PC 鍵盤（WASD/方向鍵 + J/K/L/U）與 手機橫向多點觸控虛擬搖桿＋4大鍵
 * 不支援同機雙打：每台裝置固定輸出單一標準化控制封包
 * ========================================================================== */
(function (global) {
  'use strict';

  class InputManager {
    constructor() {
      this.keys = {};
      this.edge = { punch: false, kick: false, jump: false, special: false };
      this.dashActive = false;
      this.lastTapDir = 0;
      this.lastTapTime = 0;

      // 手機觸控虛擬狀態
      this.touchMove = { dx: 0, dz: 0, dash: false };
      this.touchBtns = { punch: false, kick: false, jump: false, guard: false };
      this.joyPointerId = null;
      this.joyOrigin = { x: 0, y: 0 };
      this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

      this._bindKeyboard();
    }

    _bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        // 避免在輸入暱稱/房號時攔截鍵盤
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        const code = e.code;
        if ([
          'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
          'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'NumpadEnter'
        ].includes(code)) {
          e.preventDefault();
        }
        const wasDown = !!this.keys[code];
        this.keys[code] = true;

        if (!wasDown) {
          // 雙擊左右鍵觸發熱血衝刺
          if (code === 'KeyA' || code === 'ArrowLeft') this._checkDoubleTap(-1);
          if (code === 'KeyD' || code === 'ArrowRight') this._checkDoubleTap(1);

          // 右側數字鍵盤（Numpad 1~6, 0）為主，並相容 J/K/L/I/Space
          if (code === 'Numpad1' || code === 'KeyJ' || code === 'KeyZ') this.edge.punch = true;
          if (code === 'Numpad2' || code === 'KeyK' || code === 'KeyX') this.edge.kick = true;
          if (code === 'Numpad3' || code === 'Numpad0' || code === 'Space' || code === 'KeyL' || code === 'KeyC') this.edge.jump = true;
          if (code === 'Numpad5' || code === 'NumpadEnter' || code === 'KeyI' || code === 'KeyE') this.edge.special = true;
        }
      });

      window.addEventListener('keyup', (e) => {
        const code = e.code;
        this.keys[code] = false;
        if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyD' || code === 'ArrowRight') {
          const left = this.keys.KeyA || this.keys.ArrowLeft;
          const right = this.keys.KeyD || this.keys.ArrowRight;
          if (!left && !right) this.dashActive = false;
        }
      });

      window.addEventListener('blur', () => {
        this.keys = {};
        this.dashActive = false;
        this.touchMove = { dx: 0, dz: 0, dash: false };
        this.touchBtns = { punch: false, kick: false, jump: false, guard: false };
      });
    }

    _checkDoubleTap(dir) {
      const now = performance.now();
      if (this.lastTapDir === dir && now - this.lastTapTime < 260) {
        this.dashActive = true;
      }
      this.lastTapDir = dir;
      this.lastTapTime = now;
    }

    _vibrate(ms) {
      try {
        if (navigator.vibrate) navigator.vibrate(ms || 14);
      } catch (e) {}
    }

    bindMobileControls(joyZone, joyKnob, btnMap) {
      if (!joyZone || !joyKnob) return;
      const maxR = 46;

      const updateJoy = (clientX, clientY) => {
        const dx = clientX - this.joyOrigin.x;
        const dy = clientY - this.joyOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxR, dist);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

        if (dist < 10) {
          this.touchMove.dx = 0;
          this.touchMove.dz = 0;
          this.touchMove.dash = false;
        } else {
          this.touchMove.dx = Math.max(-1, Math.min(1, kx / maxR));
          this.touchMove.dz = Math.max(-1, Math.min(1, ky / maxR));
          // 外推到底自動觸發衝刺（手機橫向最順手！）
          this.touchMove.dash = dist >= maxR * 0.86 && Math.abs(this.touchMove.dx) > 0.55;
        }
      };

      joyZone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.joyPointerId !== null) return;
        this.joyPointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        const rect = joyZone.getBoundingClientRect();
        this.joyOrigin.x = rect.left + rect.width / 2;
        this.joyOrigin.y = rect.top + rect.height / 2;
        updateJoy(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        updateJoy(e.clientX, e.clientY);
      });

      const resetJoy = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyPointerId = null;
        this.touchMove.dx = 0;
        this.touchMove.dz = 0;
        this.touchMove.dash = false;
        joyKnob.style.transform = 'translate(0px, 0px)';
      };
      joyZone.addEventListener('pointerup', resetJoy);
      joyZone.addEventListener('pointercancel', resetJoy);

      const bindBtn = (el, key, edgeKey) => {
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          el.classList.add('pressed');
          this._vibrate(14);
          if (key) this.touchBtns[key] = true;
          if (edgeKey) this.edge[edgeKey] = true;
        });
        const up = (e) => {
          e.preventDefault();
          el.classList.remove('pressed');
          if (key) this.touchBtns[key] = false;
        };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('pointerleave', up);
      };

      bindBtn(btnMap.punch, 'punch', 'punch');
      bindBtn(btnMap.kick, 'kick', 'kick');
      bindBtn(btnMap.jump, 'jump', 'jump');
      bindBtn(btnMap.guard, 'guard', null);
      bindBtn(btnMap.special, null, 'special');
    }

    // 每個模擬 tick 讀取一次標準化輸入並清除邊緣觸發
    poll() {
      let dx = 0;
      let dz = 0;
      if (this.keys.KeyA || this.keys.ArrowLeft) dx -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) dx += 1;
      if (this.keys.KeyW || this.keys.ArrowUp) dz -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) dz += 1;

      if (Math.abs(this.touchMove.dx) > 0.1 || Math.abs(this.touchMove.dz) > 0.1) {
        dx = this.touchMove.dx;
        dz = this.touchMove.dz;
      }

      const len = Math.hypot(dx, dz);
      if (len > 1) {
        dx /= len;
        dz /= len;
      }

      const dash = this.dashActive || !!this.keys.ShiftLeft || !!this.keys.ShiftRight || !!this.keys.Numpad6 || this.touchMove.dash;
      const guard = !!this.keys.Numpad4 || !!this.keys.KeyU || !!this.keys.KeyQ || this.touchBtns.guard;

      const pkt = {
        dx: Math.round(dx * 100) / 100,
        dz: Math.round(dz * 100) / 100,
        dash: !!dash,
        guard: !!guard,
        punch: !!this.edge.punch,
        kick: !!this.edge.kick,
        jump: !!this.edge.jump,
        special: !!this.edge.special
      };

      this.edge.punch = false;
      this.edge.kick = false;
      this.edge.jump = false;
      this.edge.special = false;
      return pkt;
    }
  }

  global.BRAWL_INPUT = new InputManager();
})(window);
