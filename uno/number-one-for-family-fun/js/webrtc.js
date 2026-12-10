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
  constructor({ onPeerMessage, onPeerConnected, onPeerDisconnected } = {}) {
    this.isHost = false;
    this.peer = null;
    this.roomCode = '';
    this.localPeerId = null;
    this.peers = new Map(); // peerId -> { conn, name, connected }
    this.hostConn = null;
    this.onPeerMessage = onPeerMessage || (() => {});
    this.onPeerConnected = onPeerConnected || (() => {});
    this.onPeerDisconnected = onPeerDisconnected || (() => {});
  }

  static isBluetoothSupported() {
    return Boolean(navigator.bluetooth);
  }

  async createRoom(hostName = 'Host', preferredCode = null) {
    this.closeAll();
    if (typeof window === 'undefined' || !window.Peer) {
      throw new Error('PeerJS belum termuat. Periksa koneksi internet Anda.');
    }
    this.isHost = true;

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

        this.peer = peer;
        this.roomCode = display;
        this.peer.on('connection', (conn) => this._handleIncomingPeer(conn));
        return { code: display, hostName };
      } catch (err) {
        if (err?.type === 'unavailable-id' && attempt < 4) continue;
        throw err;
      }
    }
    throw new Error('Gagal membuat kode ruang unik. Silakan coba lagi.');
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
      if (data?.type === '__welcome') {
        this.localPeerId = data.peerId;
        return;
      }
      this.onPeerMessage('host', data);
    });
    const onDrop = () => {
      this.onPeerDisconnected('host');
    };
    conn.on('close', onDrop);
    conn.on('error', onDrop);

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

  closeAll() {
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
  }
}
