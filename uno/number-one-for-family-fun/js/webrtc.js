/**
 * UNO Digital Edition — Serverless WebRTC P2P Manager (Host-as-Arbiter)
 * Uses manual SDP Offer/Answer exchange via base64 room codes (zero signaling server).
 */

const RTC_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  let normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  while (normalized.length % 4 !== 0) {
    normalized += '=';
  }
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function decompressBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

function extractCodeFromInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/(?:^|[?#&])(?:offer|answer)=([^&#\s]+)/i);
  if (match) {
    return decodeURIComponent(match[1]);
  }
  return trimmed.replace(/\s+/g, '');
}

function normalizeSignal(data) {
  if (data && (data.t === 'o' || data.t === 'a')) {
    const type = data.t === 'o' ? 'offer' : 'answer';
    return {
      type,
      peerId: data.p,
      hostName: type === 'offer' ? data.n : undefined,
      peerName: type === 'answer' ? data.n : undefined,
      sdp: { type, sdp: data.s },
    };
  }
  return data;
}

export async function encodeSignal(obj) {
  const compact = {
    t: obj.type === 'offer' ? 'o' : 'a',
    p: obj.peerId,
    n: obj.type === 'offer' ? obj.hostName : obj.peerName,
    s: obj.sdp?.sdp || obj.sdp,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  try {
    const compressed = await compressBytes(bytes);
    if (compressed && compressed.length < bytes.length) {
      return `z:${toBase64Url(compressed)}`;
    }
  } catch {
    // Fall back to uncompressed base64url
  }
  return toBase64Url(bytes);
}

export async function decodeSignal(str) {
  const cleaned = extractCodeFromInput(str);
  if (!cleaned) {
    throw new Error('Room code is empty. Please paste the full Offer/Answer code.');
  }
  try {
    let jsonBytes;
    if (cleaned.startsWith('z:')) {
      const compressed = fromBase64Url(cleaned.slice(2));
      jsonBytes = await decompressBytes(compressed);
    } else {
      jsonBytes = fromBase64Url(cleaned);
    }
    const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
    return normalizeSignal(parsed);
  } catch {
    throw new Error('Invalid room code. Make sure you copied the complete Offer/Answer code without extra text.');
  }
}

export class WebRTCManager {
  constructor({ onPeerMessage, onPeerConnected, onPeerDisconnected } = {}) {
    this.isHost = false;
    this.peers = new Map(); // peerId -> { pc, dc, name, connected }
    this.hostConnection = null; // For client: { pc, dc }
    this.onPeerMessage = onPeerMessage || (() => {});
    this.onPeerConnected = onPeerConnected || (() => {});
    this.onPeerDisconnected = onPeerDisconnected || (() => {});
  }

  static isBluetoothSupported() {
    return Boolean(navigator.bluetooth);
  }

  /**
   * Host creates an Offer code for a joining peer.
   */
  async createOffer(peerId, hostName = 'Host') {
    this.isHost = true;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const dc = pc.createDataChannel('uno-game');

    this._setupDataChannel(peerId, dc);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        const entry = this.peers.get(peerId);
        if (entry && entry.connected) {
          entry.connected = false;
          this.onPeerDisconnected(peerId);
        }
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this._waitForIceComplete(pc);

    this.peers.set(peerId, { pc, dc, name: `Player ${peerId}`, connected: false });
    return await encodeSignal({ type: 'offer', peerId, hostName, sdp: pc.localDescription });
  }

  /**
   * Host accepts the Answer code from the joining peer.
   */
  async acceptAnswer(answerCode) {
    const data = await decodeSignal(answerCode);
    if (data.type !== 'answer' || !data.peerId) {
      throw new Error('Invalid Answer code.');
    }
    const entry = this.peers.get(data.peerId);
    if (!entry) throw new Error('Peer slot not found.');
    entry.name = data.peerName || entry.name;
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
  }

  /**
   * Client joins using Host's Offer code and returns an Answer code.
   */
  async joinWithOffer(offerCode, peerName = 'Player') {
    this.isHost = false;
    const data = await decodeSignal(offerCode);
    if (data.type !== 'offer' || !data.sdp) {
      throw new Error('Invalid Offer code.');
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pc.ondatachannel = (event) => {
      this._setupDataChannel('host', event.channel);
      if (this.hostConnection) this.hostConnection.dc = event.channel;
    };

    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this._waitForIceComplete(pc);

    this.hostConnection = { pc, dc: null, peerId: data.peerId };
    return {
      peerId: data.peerId,
      hostName: data.hostName,
      answerCode: await encodeSignal({ type: 'answer', peerId: data.peerId, peerName, sdp: pc.localDescription }),
    };
  }

  _setupDataChannel(peerId, dc) {
    dc.onopen = () => {
      if (this.isHost) {
        const entry = this.peers.get(peerId);
        if (entry) {
          entry.connected = true;
          this.onPeerConnected(peerId, entry.name);
        }
      } else {
        this.onPeerConnected('host', 'Host');
      }
    };
    dc.onclose = () => {
      if (this.isHost) {
        const entry = this.peers.get(peerId);
        if (entry && entry.connected) {
          entry.connected = false;
          this.onPeerDisconnected(peerId);
        }
      } else {
        this.onPeerDisconnected('host');
      }
    };
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.onPeerMessage(peerId, msg);
      } catch {
        // Ignore malformed JSON
      }
    };
  }

  _waitForIceComplete(pc) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const timeout = setTimeout(resolve, 2500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  sendToPeer(peerId, payload) {
    const entry = this.peers.get(peerId);
    if (entry?.dc?.readyState === 'open') {
      entry.dc.send(JSON.stringify(payload));
    }
  }

  broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const entry of this.peers.values()) {
      if (entry.dc?.readyState === 'open') {
        entry.dc.send(raw);
      }
    }
  }

  sendToHost(payload) {
    if (this.hostConnection?.dc?.readyState === 'open') {
      this.hostConnection.dc.send(JSON.stringify(payload));
    }
  }

  closeAll() {
    for (const entry of this.peers.values()) {
      try {
        entry.dc?.close();
        entry.pc?.close();
      } catch {
        // Ignore
      }
    }
    this.peers.clear();
    if (this.hostConnection) {
      try {
        this.hostConnection.dc?.close();
        this.hostConnection.pc?.close();
      } catch {
        // Ignore
      }
      this.hostConnection = null;
    }
  }
}
