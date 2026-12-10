/**
 * UNO Digital Edition — WebRTC P2P Manager via PeerJS (Host-as-Arbiter)
 * Uses short room codes (e.g. UNO-4829) over PeerJS Cloud signaling.
 */

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

const PEER_PREFIX = 'uno-n1ff-';

function normalizeRoomCode(raw) {
  let str = String(raw || '').trim();
  const match = str.match(/(?:^|[?#&])room=([^&#\s]+)/i);
  if (match) {
    str = decodeURIComponent(match[1]);
  }
  const clean = str.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^UNO/, '');
  if (!clean || clean.length < 4) {
    throw new Error('Kode ruang tidak valid. Masukkan 4 digit kode (mis. UNO-4829).');
  }
  return {
    display: `UNO-${clean}`,
    peerId: `${PEER_PREFIX}${clean}`,
  };
}

export class WebRTCManager {
  constructor({ onPeerMessage, onPeerConnected, onPeerDisconnected, onRoomCodeChanged } = {}) {
    this.isHost = false;
    this.peer = null;
    this.roomCode = '';
    this.localPeerId = null;
    this.peers = new Map(); // peerId -> { conn, name, connected }
    this.hostConn = null;
    this.hostName = 'Host';
    this._hostingActive = false;
    this._recreatingRoom = false;
    this._closing = false;
    this._reconnectTimer = null;
    this._heartbeatInterval = null;
    this._heartbeatTimeout = null;
    this._iceDisconnectTimer = null;
    this._guestDropHandler = null;
    this.onPeerMessage = onPeerMessage || (() => {});
    this.onPeerConnected = onPeerConnected || (() => {});
    this.onPeerDisconnected = onPeerDisconnected || (() => {});
    this.onRoomCodeChanged = onRoomCodeChanged || (() => {});

    if (typeof window !== 'undefined') {
      const checkHostHealth = () => {
        if (!this.isHost || !this._hostingActive || this._closing) return;
        if (!this.peer || this.peer.destroyed) {
          this._renewHostRoom();
        } else if (this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            // Ignore reconnect error; fallback timer will renew
          }
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = setTimeout(() => {
            if (!this._closing && this.isHost && this._hostingActive && (!this.peer || this.peer.disconnected || this.peer.destroyed)) {
              this._renewHostRoom();
            }
          }, 4000);
        }
      };
      window.addEventListener('online', checkHostHealth);
      window.addEventListener('offline', () => {
        if (!this.isHost && this.hostConn && !this._closing && this._guestDropHandler) {
          this._guestDropHandler('offline');
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkHostHealth();
          this._probeHostConnection();
        }
      });
    }
  }

  static isBluetoothSupported() {
    return Boolean(navigator.bluetooth);
  }

  async _openHostPeer(preferredCode = null) {
    let preferred = null;
    if (preferredCode) {
      try {
        preferred = normalizeRoomCode(preferredCode);
      } catch {
        preferred = null;
      }
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      let peerId;
      let display;
      if (attempt === 0 && preferred) {
        peerId = preferred.peerId;
        display = preferred.display;
      } else {
        const digits = String(Math.floor(1000 + Math.random() * 9000));
        peerId = `${PEER_PREFIX}${digits}`;
        display = `UNO-${digits}`;
      }

      try {
        const peer = await new Promise((resolve, reject) => {
          const p = new window.Peer(peerId, { config: RTC_CONFIG });
          const timer = setTimeout(() => {
            p.destroy();
            reject(new Error('Timeout menghubungkan ke server signaling.'));
          }, 10000);
          p.on('open', () => {
            clearTimeout(timer);
            resolve(p);
          });
          p.on('error', (err) => {
            clearTimeout(timer);
            p.destroy();
            reject(err);
          });
        });
        return { peer, display };
      } catch (err) {
        if (err?.type === 'unavailable-id' && attempt < 4) continue;
        throw err;
      }
    }
    throw new Error('Gagal membuat kode ruang unik. Silakan coba lagi.');
  }

  _attachHostPeerListeners(peer) {
    peer.on('connection', (conn) => this._handleIncomingPeer(conn));
    peer.on('disconnected', () => {
      if (this._closing || !this.isHost || !this._hostingActive || this.peer !== peer) return;
      if (!peer.destroyed) {
        try {
          peer.reconnect();
        } catch {
          // Ignore
        }
      }
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = setTimeout(() => {
        if (!this._closing && this.isHost && this._hostingActive && this.peer === peer && (peer.disconnected || peer.destroyed)) {
          this._renewHostRoom();
        }
      }, 5000);
    });
    peer.on('close', () => {
      if (this._closing || !this.isHost || !this._hostingActive || this.peer !== peer) return;
      this._renewHostRoom();
    });
    peer.on('error', (err) => {
      if (this._closing || !this.isHost || !this._hostingActive || this.peer !== peer) return;
      const fatalTypes = ['unavailable-id', 'invalid-id', 'server-error', 'socket-error', 'socket-closed', 'network'];
      if (fatalTypes.includes(err?.type)) {
        this._renewHostRoom();
      }
    });
  }

  async _renewHostRoom() {
    if (this._recreatingRoom || this._closing || !this.isHost || !this._hostingActive) return;
    this._recreatingRoom = true;
    clearTimeout(this._reconnectTimer);
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    try {
      const { peer, display } = await this._openHostPeer(null);
      if (this._closing || !this.isHost) {
        peer.destroy();
        return;
      }
      this.peer = peer;
      this.roomCode = display;
      this._attachHostPeerListeners(peer);
      this.onRoomCodeChanged(display);
    } catch {
      this.roomCode = '';
      this.onRoomCodeChanged('');
    } finally {
      this._recreatingRoom = false;
    }
  }

  async createRoom(hostName = 'Host', preferredCode = null) {
    this.closeAll();
    if (typeof window === 'undefined' || !window.Peer) {
      throw new Error('PeerJS belum termuat. Periksa koneksi internet Anda.');
    }
    this.isHost = true;
    this.hostName = hostName;
    this._hostingActive = true;

    const { peer, display } = await this._openHostPeer(preferredCode);
    this.peer = peer;
    this.roomCode = display;
    this._attachHostPeerListeners(peer);
    return { code: display, hostName };
  }

  _handleIncomingPeer(conn) {
    const peerId = `p${this.peers.size + 2}`;
    const name = String(conn.metadata?.name || `Player ${peerId}`).slice(0, 24);
    const entry = { conn, name, connected: false };
    this.peers.set(peerId, entry);

    conn.on('open', () => {
      entry.connected = true;
      conn.send({ type: '__welcome', peerId });
      this.onPeerConnected(peerId, entry.name);
    });
    conn.on('data', (data) => {
      if (data?.type === '__ping') {
        if (conn.open) conn.send({ type: '__pong', t: data.t });
        return;
      }
      this.onPeerMessage(peerId, data);
    });
    const onDrop = () => {
      if (entry.connected) {
        entry.connected = false;
        this.onPeerDisconnected(peerId);
      }
    };
    conn.on('close', onDrop);
    conn.on('error', onDrop);
  }

  async joinRoom(rawCode, peerName = 'Player') {
    this.closeAll();
    if (typeof window === 'undefined' || !window.Peer) {
      throw new Error('PeerJS belum termuat. Periksa koneksi internet Anda.');
    }
    const { display, peerId: hostPeerId } = normalizeRoomCode(rawCode);
    this.isHost = false;
    this._hostingActive = false;
    this.roomCode = display;

    const peer = await new Promise((resolve, reject) => {
      const p = new window.Peer({ config: RTC_CONFIG });
      const timer = setTimeout(() => {
        p.destroy();
        reject(new Error('Timeout menghubungkan ke server signaling.'));
      }, 10000);
      p.on('open', () => {
        clearTimeout(timer);
        resolve(p);
      });
      p.on('error', (err) => {
        clearTimeout(timer);
        p.destroy();
        reject(err);
      });
    });

    this.peer = peer;

    const conn = await new Promise((resolve, reject) => {
      const c = peer.connect(hostPeerId, {
        reliable: true,
        metadata: { name: peerName },
      });
      const timer = setTimeout(() => {
        c.close();
        reject(new Error(`Ruang ${display} tidak ditemukan atau Tuan Rumah belum siap.`));
      }, 12000);
      c.on('open', () => {
        clearTimeout(timer);
        resolve(c);
      });
      c.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      peer.on('error', (err) => {
        if (err?.type === 'peer-unavailable') {
          clearTimeout(timer);
          reject(new Error(`Ruang ${display} tidak ditemukan.`));
        }
      });
    });

    this.hostConn = conn;
    conn.on('data', (data) => {
      if (this._heartbeatTimeout) {
        clearTimeout(this._heartbeatTimeout);
        this._heartbeatTimeout = null;
      }
      if (data?.type === '__pong') return;
      if (data?.type === '__welcome') {
        this.localPeerId = data.peerId;
        return;
      }
      this.onPeerMessage('host', data);
    });
    let dropped = false;
    const onDrop = (reason = 'host') => {
      if (dropped || this._closing) return;
      dropped = true;
      this._clearGuestTimers();
      this._guestDropHandler = null;
      this.hostConn = null;
      this.onPeerDisconnected('host', reason);
    };
    this._guestDropHandler = onDrop;
    const dropWithReason = () => onDrop(navigator.onLine === false ? 'offline' : 'host');
    conn.on('close', dropWithReason);
    conn.on('error', dropWithReason);
    peer.on('close', dropWithReason);
    if (conn.peerConnection) {
      conn.peerConnection.addEventListener('iceconnectionstatechange', () => {
        const state = conn.peerConnection?.iceConnectionState;
        if (state === 'failed' || state === 'closed') {
          dropWithReason();
        } else if (state === 'disconnected') {
          clearTimeout(this._iceDisconnectTimer);
          this._iceDisconnectTimer = setTimeout(() => {
            const current = conn.peerConnection?.iceConnectionState;
            if (current === 'disconnected' || current === 'failed' || current === 'closed') {
              dropWithReason();
            }
          }, 4000);
        } else if (state === 'connected' || state === 'completed') {
          clearTimeout(this._iceDisconnectTimer);
          this._iceDisconnectTimer = null;
        }
      });
    }
    this._heartbeatInterval = setInterval(() => this._probeHostConnection(), 4000);

    this.onPeerConnected('host', 'Host');
    return { code: display };
  }

  sendToPeer(peerId, payload) {
    const entry = this.peers.get(peerId);
    if (entry?.conn?.open) {
      entry.conn.send(payload);
    }
  }

  broadcast(payload) {
    for (const entry of this.peers.values()) {
      if (entry.conn?.open) {
        entry.conn.send(payload);
      }
    }
  }

  sendToHost(payload) {
    if (this.hostConn?.open) {
      this.hostConn.send(payload);
    }
  }

  _clearGuestTimers() {
    clearInterval(this._heartbeatInterval);
    this._heartbeatInterval = null;
    clearTimeout(this._heartbeatTimeout);
    this._heartbeatTimeout = null;
    clearTimeout(this._iceDisconnectTimer);
    this._iceDisconnectTimer = null;
  }

  _probeHostConnection() {
    if (this.isHost || !this.hostConn || this._closing || !this._guestDropHandler) return;
    if (!this.hostConn.open) {
      this._guestDropHandler(navigator.onLine === false ? 'offline' : 'host');
      return;
    }
    try {
      this.hostConn.send({ type: '__ping', t: Date.now() });
    } catch {
      this._guestDropHandler('host');
      return;
    }
    if (!this._heartbeatTimeout) {
      this._heartbeatTimeout = setTimeout(() => {
        this._guestDropHandler?.(navigator.onLine === false ? 'offline' : 'host');
      }, 5000);
    }
  }

  closeAll() {
    this._closing = true;
    clearTimeout(this._reconnectTimer);
    this._clearGuestTimers();
    this._guestDropHandler = null;
    this._hostingActive = false;
    for (const entry of this.peers.values()) {
      try {
        entry.conn?.close();
      } catch {
        // Ignore
      }
    }
    this.peers.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.roomCode = '';
    this.localPeerId = null;
    this._closing = false;
  }
}
