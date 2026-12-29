/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》零外掛 Web Audio 8-bit/16-bit 音效與進行曲 BGM (js/audio.js)
 * ========================================================================== */
(function (global) {
  'use strict';

  class BrawlAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.bgmOn = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmTempo = 1.0;
      this._unlocked = false;

      const unlock = () => this._unlock();
      window.addEventListener('pointerdown', unlock, { once: true, capture: true });
      window.addEventListener('keydown', unlock, { once: true, capture: true });
    }

    _unlock() {
      if (this._unlocked && this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.48;
        this.master.connect(this.ctx.destination);
        this._unlocked = true;
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (e) {}
    }

    _ensure(fn) {
      if (this.muted) return;
      if (!this.ctx) this._unlock();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => fn()).catch(() => {});
      } else {
        fn();
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.48;
      if (this.muted) this.stopBgm();
    }

    toggleBgm() {
      this.bgmOn = !this.bgmOn;
      if (!this.bgmOn) this.stopBgm();
      return this.bgmOn;
    }

    _tone(type, f1, f2, dur, vol, delay) {
      this._ensure(() => {
        const t0 = this.ctx.currentTime + (delay || 0);
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f1, t0);
        if (f2 && f2 !== f1) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(24, f2), t0 + dur);
        }
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });
    }

    _noise(dur, vol, filterFreq, delay) {
      this._ensure(() => {
        const t0 = this.ctx.currentTime + (delay || 0);
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(filterFreq || 900, t0);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.master);
        src.start(t0);
        src.stop(t0 + dur + 0.02);
      });
    }

    play(sfx) {
      switch (sfx) {
        case 'punch':
          this._noise(0.07, 0.32, 1400);
          this._tone('square', 280, 95, 0.075, 0.25);
          break;
        case 'kick':
          this._noise(0.11, 0.42, 900);
          this._tone('sawtooth', 220, 62, 0.12, 0.32);
          break;
        case 'heavy':
          this._noise(0.18, 0.55, 650);
          this._tone('triangle', 170, 40, 0.19, 0.48);
          this._tone('square', 420, 120, 0.12, 0.22);
          break;
        case 'guard':
          this._tone('square', 680, 520, 0.07, 0.24);
          this._tone('triangle', 980, 740, 0.06, 0.18, 0.02);
          break;
        case 'jump':
          this._tone('square', 220, 560, 0.11, 0.18);
          break;
        case 'dash':
          this._noise(0.08, 0.20, 2200);
          this._tone('triangle', 320, 480, 0.07, 0.14);
          break;
        case 'grab':
          this._tone('square', 300, 420, 0.08, 0.24);
          break;
        case 'throw':
          this._tone('sawtooth', 460, 180, 0.15, 0.28);
          this._noise(0.10, 0.26, 1600);
          break;
        case 'weapon':
          this._noise(0.12, 0.46, 1100);
          this._tone('square', 520, 130, 0.14, 0.32);
          break;
        case 'pickup':
          this._tone('square', 520, 780, 0.08, 0.20);
          break;
        case 'special':
          this._tone('square', 330, 660, 0.10, 0.26);
          this._tone('square', 440, 880, 0.12, 0.26, 0.07);
          this._tone('sawtooth', 587, 1174, 0.18, 0.30, 0.14);
          break;
        case 'ringout':
          this._tone('sawtooth', 520, 110, 0.32, 0.32);
          this._noise(0.22, 0.45, 500, 0.18);
          break;
        case 'ko':
          this._noise(0.32, 0.60, 420);
          this._tone('sawtooth', 260, 55, 0.38, 0.42);
          this._tone('square', 190, 48, 0.42, 0.32, 0.08);
          break;
        case 'alarm':
          this._tone('square', 880, 880, 0.10, 0.22, 0);
          this._tone('square', 660, 660, 0.10, 0.22, 0.12);
          this._tone('square', 880, 880, 0.12, 0.24, 0.24);
          break;
        case 'stamp':
          this._noise(0.14, 0.50, 700);
          this._tone('triangle', 160, 52, 0.16, 0.45);
          break;
        case 'explode':
          this._noise(0.38, 0.65, 360);
          this._tone('sawtooth', 140, 32, 0.40, 0.50);
          break;
        case 'win':
          [523, 659, 784, 1046].forEach((f, i) => {
            this._tone('square', f, f, 0.16, 0.24, i * 0.11);
          });
          break;
        default:
          break;
      }
    }

    // ── 熱血進行曲風 8-bit 輕快進軍旋律 ──
    startBgm(tempo) {
      this.bgmTempo = tempo || 1.0;
      if (this.muted || !this.bgmOn) return;
      this.stopBgm();
      // 經典熱血大運動會感 16 拍循環（C 大調元氣進行曲）
      const lead = [
        523, 0, 659, 784, 880, 784, 659, 523,
        587, 0, 698, 880, 784, 659, 587, 0,
        523, 659, 784, 1046, 987, 880, 784, 659,
        587, 659, 698, 784, 523, 0, 392, 0
      ];
      const bass = [
        131, 196, 131, 196, 175, 220, 175, 220,
        147, 220, 147, 220, 196, 247, 196, 147,
        131, 196, 165, 196, 175, 220, 196, 247,
        147, 196, 196, 247, 131, 196, 131, 0
      ];
      this.bgmStep = 0;
      const intervalMs = Math.max(95, Math.round(145 / this.bgmTempo));
      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.bgmOn || !this.ctx || this.ctx.state !== 'running') return;
        const i = this.bgmStep % lead.length;
        const lf = lead[i];
        const bf = bass[i];
        if (lf) this._tone('square', lf, lf, 0.11, 0.085);
        if (bf) this._tone('triangle', bf, bf, 0.12, 0.11);
        if (i % 4 === 0) this._noise(0.035, 0.055, 2800);
        this.bgmStep++;
      }, intervalMs);
    }

    stopBgm() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }
  }

  global.BRAWL_AUDIO = new BrawlAudio();
})(window);
