/* ============================================================================
 * 《熱血社畜行進曲：大亂鬥》跨裝置 WebRTC P2P 多人連線模組 (js/net.js)
 * 支援 PC 對 PC 對手機（最多 4 人純 FFA 大亂鬥，空位 AI 補齊、掉線 AI 接手、大頭照同步）
 * ========================================================================== */
(function (global) {
  'use strict';

  const ROOM_PREFIX = 'obwl-2026-room-';

  const DEFAULT_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  class BrawlNet {
    constructor() {
      this.peer = null;
      this.role = 'offline'; // 'offline' | 'host' | 'client'
      this.roomCode = '';
      this.myPeerId = 'local';
      this.conns = {}; // peerId -> DataConnection (host)
      this.hostConn = null; // DataConnection (client)
      this.lobby = {
        arenaId: 'charging',
        members: {} // peerId -> { peerId, nick, charId, slotIdx, device, hasCustomAvatar }
      };
      this.avatars = {}; // peerId -> dataUrl
      this.callbacks = {};
    }

    on(ev, fn) {
      this.callbacks[ev] = fn;
    }

    _emit(ev, data) {
      if (this.callbacks[ev]) this.callbacks[ev](data);
    }

    _getIceConfig() {
      let extra = [];
      try {
        const saved = localStorage.getItem('obwl_custom_turn') || localStorage.getItem('osdb_custom_turn');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) extra = parsed;
        }
      } catch (e) {}
      return { iceServers: DEFAULT_ICE_SERVERS.concat(extra) };
    }

    isReady() {
      return typeof global.Peer === 'function';
    }

    createRoom(profile, avatarUrl) {
      if (!this.isReady()) {
        this._emit('error', 'PeerJS 連線模組尚未載入（請確認網路連線或使用 HTTPS / GitHub Pages）。');
        return;
      }
      this.disconnect();
      const code = String(Math.floor(1000 + Math.random() * 9000));
      this.roomCode = code;
      this.role = 'host';
      this._emit('status', `正在建立亂鬥房 ${code}…`);

      this.peer = new global.Peer(ROOM_PREFIX + code, {
        debug: 1,
        config: this._getIceConfig()
      });

      this.peer.on('open', (id) => {
        this.myPeerId = id;
        this.lobby = {
          arenaId: profile.arenaId || 'charging',
          members: {}
        };
        this.lobby.members[id] = {
          peerId: id,
          nick: profile.nick || '房主',
          charId: profile.charId || 'ironman',
          slotIdx: 0,
          device: profile.device || 'PC',
          hasCustomAvatar: !!avatarUrl
        };
        if (avatarUrl) this.avatars[id] = avatarUrl;
        this._emit('room_ready', { code, role: 'host', lobby: this.lobby });
      });

      this.peer.on('connection', (conn) => this._onHostConn(conn));
      this.peer.on('error', (err) => {
        this._emit('error', `連線錯誤：${err.type || err.message}`);
      });
    }

    joinRoom(code, profile, avatarUrl) {
      if (!this.isReady()) {
        this._emit('error', 'PeerJS 連線模組尚未載入。');
        return;
      }
      const clean = String(code || '').replace(/\D/g, '').slice(0, 4);
      if (clean.length !== 4) {
        this._emit('error', '請輸入 4 碼房號！');
        return;
      }
      this.disconnect();
      this.roomCode = clean;
      this.role = 'client';
      this._emit('status', `正在加入房間 ${clean}…`);

      this.peer = new global.Peer({
        debug: 1,
        config: this._getIceConfig()
      });

      this.peer.on('open', (id) => {
        this.myPeerId = id;
        const conn = this.peer.connect(ROOM_PREFIX + clean, { reliable: false });
        this.hostConn = conn;

        conn.on('open', () => {
          conn.send({
            t: 'join',
            nick: profile.nick || '同事',
            charId: profile.charId || 'hank',
            device: profile.device || 'Mobile',
            hasCustomAvatar: !!avatarUrl
          });
          if (avatarUrl) {
            this.avatars[id] = avatarUrl;
            conn.send({ t: 'avatar', peerId: id, url: avatarUrl });
          }
          this._emit('room_ready', { code: clean, role: 'client', lobby: this.lobby });
        });

        conn.on('data', (msg) => this._onClientMsg(msg));
        conn.on('close', () => {
          this._emit('error', '與房主斷開連線。');
          this.disconnect();
        });
      });

      this.peer.on('error', (err) => {
        this._emit('error', `加入失敗（請確認房號 ${clean}）：${err.type || err.message}`);
      });
    }

    _onHostConn(conn) {
      conn.on('open', () => {
        this.conns[conn.peer] = conn;
      });
      conn.on('data', (msg) => {
        if (!msg || !msg.t) return;
        if (msg.t === 'join') {
          const used = new Set(Object.values(this.lobby.members).map(m => m.slotIdx));
          let freeSlot = -1;
          for (let i = 0; i < 4; i++) {
            if (!used.has(i)) { freeSlot = i; break; }
          }
          if (freeSlot === -1) {
            conn.send({ t: 'full' });
            return;
          }
          this.lobby.members[conn.peer] = {
            peerId: conn.peer,
            nick: (msg.nick || '同事').slice(0, 12),
            charId: msg.charId || 'hank',
            slotIdx: freeSlot,
            device: msg.device || 'PC',
            hasCustomAvatar: !!msg.hasCustomAvatar
          };
          // 同步既有所有大頭照給新加入玩家
          for (const pid of Object.keys(this.avatars)) {
            conn.send({ t: 'avatar', peerId: pid, url: this.avatars[pid] });
          }
          this.broadcastLobby();
        } else if (msg.t === 'update_profile') {
          const m = this.lobby.members[conn.peer];
          if (m) {
            if (msg.nick) m.nick = msg.nick.slice(0, 12);
            if (msg.charId) m.charId = msg.charId;
            this.broadcastLobby();
          }
        } else if (msg.t === 'avatar' && msg.url) {
          this.avatars[conn.peer] = msg.url;
          this._emit('avatar', { peerId: conn.peer, url: msg.url });
          this.broadcast({ t: 'avatar', peerId: conn.peer, url: msg.url }, conn.peer);
        } else if (msg.t === 'input') {
          const m = this.lobby.members[conn.peer];
          if (m) this._emit('remote_input', { slotIdx: m.slotIdx, input: msg.d });
        }
      });
      conn.on('close', () => {
        const m = this.lobby.members[conn.peer];
        delete this.conns[conn.peer];
        delete this.lobby.members[conn.peer];
        if (m) this._emit('member_left', m);
        this.broadcastLobby();
      });
    }

    _onClientMsg(msg) {
      if (!msg || !msg.t) return;
      if (msg.t === 'full') {
        this._emit('error', '房間已滿（上限 4 人大亂鬥）！');
        this.disconnect();
      } else if (msg.t === 'lobby') {
        this.lobby = msg.lobby;
        this._emit('lobby_update', this.lobby);
      } else if (msg.t === 'avatar') {
        this.avatars[msg.peerId] = msg.url;
        this._emit('avatar', { peerId: msg.peerId, url: msg.url });
      } else if (msg.t === 'start') {
        this._emit('match_start', msg);
      } else if (msg.t === 'snap') {
        this._emit('snapshot', msg.s);
      } else if (msg.t === 'sfx') {
        this._emit('sfx', msg.e);
      }
    }

    updateMyProfile(patch, avatarUrl) {
      if (this.role === 'host') {
        const m = this.lobby.members[this.myPeerId];
        if (m) Object.assign(m, patch);
        if (patch.arenaId) this.lobby.arenaId = patch.arenaId;
        if (avatarUrl) {
          this.avatars[this.myPeerId] = avatarUrl;
          this.broadcast({ t: 'avatar', peerId: this.myPeerId, url: avatarUrl });
        }
        this.broadcastLobby();
      } else if (this.role === 'client' && this.hostConn && this.hostConn.open) {
        this.hostConn.send(Object.assign({ t: 'update_profile' }, patch));
        if (avatarUrl) {
          this.avatars[this.myPeerId] = avatarUrl;
          this.hostConn.send({ t: 'avatar', peerId: this.myPeerId, url: avatarUrl });
        }
      }
    }

    broadcast(payload, skipPeerId) {
      if (this.role !== 'host') return;
      for (const pid of Object.keys(this.conns)) {
        if (pid === skipPeerId) continue;
        const c = this.conns[pid];
        if (c && c.open) {
          try { c.send(payload); } catch (e) {}
        }
      }
    }

    broadcastLobby() {
      this._emit('lobby_update', this.lobby);
      this.broadcast({ t: 'lobby', lobby: this.lobby });
    }

    sendInputToHost(pkt) {
      if (this.role === 'client' && this.hostConn && this.hostConn.open) {
        try { this.hostConn.send({ t: 'input', d: pkt }); } catch (e) {}
      }
    }

    getMySlotIdx() {
      const m = this.lobby.members[this.myPeerId];
      return m ? m.slotIdx : 0;
    }

    disconnect() {
      try {
        if (this.hostConn) this.hostConn.close();
        for (const pid of Object.keys(this.conns)) this.conns[pid].close();
        if (this.peer) this.peer.destroy();
      } catch (e) {}
      this.peer = null;
      this.hostConn = null;
      this.conns = {};
      this.role = 'offline';
      this.roomCode = '';
      this.myPeerId = 'local';
    }
  }

  global.BRAWL_NET = new BrawlNet();
})(window);
