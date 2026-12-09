/**
 * UNO Digital Edition — Main Application Controller
 */

import { COLOR_HEX, PACK_COLORS, getCardAssetPath, getSpecialAssetPath } from './config.js?v=22';
import { getLang, setLang, t, getColorLabel, applyTranslations } from './i18n.js';
import {
  animateCardDrawAndFlip,
  animateCardFlight,
  animateDealSequence,
  animateDiscardReshuffle,
  animateUnoBoxToggle,
  attachDrawPileDragPhysics,
  getCardRestPose,
  setCardRestPose,
} from './physics.js?v=19';
import { SoundManager, MicUnoDetector } from './audio.js?v=33';
import { UnoEngine, validatePackConfig } from './engine.js';
import { BotAI } from './bot.js';
import { WebRTCManager } from './webrtc.js?v=23';
import { renderQRCode, isScannerSupported, startQRScanner } from './qr.js?v=20';
import { showScreen, renderRulesTab, renderDealerDraws, renderGameTable } from './ui.js?v=29';

const sound = new SoundManager();
const SESSION_STORAGE_KEY = 'uno_active_session_v1';
let visualMode = localStorage.getItem('uno_visual_mode') || 'scanned';
let engine = null;
let localPlayerIndex = 0;
let isMultiplayer = false;
let isMpHost = false;
let botTimer = null;
let mpVotes = new Map();
let mpBoxOpen = false;

function serializeEngine() {
  return {
    config: engine.config,
    players: engine.players,
    phase: engine.phase,
    dealerIndex: engine.dealerIndex,
    currentPlayerIndex: engine.currentPlayerIndex,
    direction: engine.direction,
    drawPile: engine.drawPile,
    discardPile: engine.discardPile,
    activeColor: engine.activeColor,
    drawnCardId: engine.drawnCardId,
    pendingWild4: engine.pendingWild4,
    catchWindow: engine.catchWindow,
    dealerDraws: engine.dealerDraws,
    roundNumber: engine.roundNumber,
    lastRoundSummary: engine.lastRoundSummary,
    logs: engine.logs,
  };
}

function broadcastState() {
  if (isMultiplayer && isMpHost && engine) {
    rtc.broadcast({ type: 'sync', snapshot: serializeEngine() });
  }
}

function saveSession() {
  if ((isMultiplayer && !isMpHost) || !engine || engine.phase === 'idle' || engine.phase === 'match_over') return;
  try {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ localPlayerIndex, isMultiplayer, isMpHost, snapshot: serializeEngine() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved?.snapshot?.players?.length) return;
    engine = new UnoEngine({ players: saved.snapshot.players, ...saved.snapshot.config });
    Object.assign(engine, saved.snapshot);
    localPlayerIndex = saved.localPlayerIndex ?? 0;
    isMultiplayer = Boolean(saved.isMultiplayer);
    isMpHost = Boolean(saved.isMpHost);
    if (isMultiplayer && isMpHost) {
      engine.players.forEach((p, idx) => {
        if (idx !== localPlayerIndex && !p.isBot) {
          p.disconnected = true;
        }
      });
    }
    if (engine.phase === 'dealer_draw') {
      renderDealerDraws(engine, visualMode);
      showScreen('screen-dealer');
    } else if (engine.phase !== 'idle' && engine.phase !== 'match_over') {
      showScreen('screen-game');
      refreshTable();
    }
  } catch {
    clearSession();
  }
}

function applySnapshot(snapshot) {
  isMultiplayer = true;
  isMpHost = false;
  const prevPhase = engine?.phase || null;
  const prevDiscardId = engine?.discardPile?.[engine.discardPile.length - 1]?.id || null;
  const prevCounts = engine?.players?.map((p) => p.hand.length) || [];

  if (!engine) {
    engine = new UnoEngine({ players: snapshot.players, ...snapshot.config });
  }
  Object.assign(engine, snapshot);
  const myPeerId = rtc.localPeerId;
  const idx = engine.players.findIndex((p) => p.id === myPeerId);
  if (idx !== -1) localPlayerIndex = idx;

  if (engine.phase === 'dealer_draw') {
    renderDealerDraws(engine, visualMode);
    document.getElementById('btn-dealer-next').classList.add('hidden');
    const st = document.getElementById('dealer-status');
    if (st && !st.textContent.includes('Menunggu Tuan Rumah')) {
      st.textContent += ' — Menunggu Tuan Rumah melanjutkan...';
    }
    showScreen('screen-dealer');
    return;
  }

  const summaryDlg = document.getElementById('dlg-round-summary');
  if (summaryDlg?.open && engine.phase === 'playing') {
    summaryDlg.close();
  }
  const wild4Dlg = document.getElementById('dlg-wild4-challenge');
  if (wild4Dlg?.open && engine.phase !== 'awaiting_wild4_challenge') {
    wild4Dlg.close();
  }
  showScreen('screen-game');

  if (prevPhase !== 'playing' && engine.phase === 'playing') {
    renderGameTable(engine, localPlayerIndex, visualMode, handleHumanPlayCard, handleReorderCard);
    const handEl = document.getElementById('player-hand');
    if (handEl) handEl.style.visibility = 'hidden';
    requestAnimationFrame(() =>
      animateRoundDeal(() => {
        if (handEl) handEl.style.visibility = '';
        refreshTable();
      })
    );
    return;
  }

  const newDiscard = engine.discardPile?.[engine.discardPile.length - 1];
  const discardChanged = Boolean(newDiscard && newDiscard.id !== prevDiscardId);
  const actorIdx = discardChanged
    ? engine.players.findIndex((p, i) => (prevCounts[i] ?? 0) > p.hand.length)
    : -1;
  const grewIdx = engine.players.findIndex((p, i) => p.hand.length > (prevCounts[i] ?? p.hand.length));

  let animated = false;
  if (discardChanged && actorIdx !== -1) {
    const fromRect = getPlayerTargetRect(actorIdx);
    const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
    if (fromRect && discardRect) {
      animated = true;
      sound.playCard();
      animateCardFlight({
        imgSrc: getCardAssetPath(newDiscard, visualMode),
        fromRect,
        toRect: discardRect,
        targetRot: getCardRestPose(newDiscard.id).rot,
        arcHeight: 65,
        onLand: () => {
          if (grewIdx === -1) refreshTable();
        },
      });
    }
  }

  if (grewIdx !== -1) {
    const delta = engine.players[grewIdx].hand.length - (prevCounts[grewIdx] ?? 0);
    if (delta > 0) {
      animated = true;
      sound.drawCard();
      animateMultiDraw(grewIdx, delta, () => refreshTable());
    }
  }

  if (!animated) {
    refreshTable();
  }
}

const micDetector = new MicUnoDetector({
  onUnoDetected: () => {
    if (engine && engine.phase === 'playing') {
      const res = engine.callUno(localPlayerIndex);
      if (res.ok) {
        sound.uno();
        refreshTable();
      }
    }
  },
  onStatusChange: (status) => {
    const badge = document.getElementById('hud-mic-status');
    badge.classList.toggle('hidden', status === 'off');
    badge.textContent = t('game.micStatus', { status });
  },
});

const AVATAR_COLORS = ['#e52521', '#0072ce', '#43b047', '#d97706', '#7c3aed', '#0891b2'];

function showMpStep(stepId) {
  ['mp-step-entry', 'mp-step-host-pair', 'mp-step-join', 'mp-step-lobby'].forEach((id) => {
    document.getElementById(id)?.classList.toggle('hidden', id !== stepId);
  });
}

function renderMpPeerAvatars() {
  const container = document.getElementById('mp-peers-avatars');
  const pairCountEl = document.getElementById('mp-pair-count');
  const list = [];

  if (rtc.isHost) {
    const hostName = document.getElementById('mp-name').value.trim() || 'Host';
    list.push({ name: hostName, isHost: true });
    for (const entry of rtc.peers.values()) {
      if (entry.connected) {
        list.push({ name: entry.name || 'Player', isHost: false });
      }
    }
  } else {
    const myName = document.getElementById('mp-name').value.trim() || 'Player';
    list.push({ name: 'Host', isHost: true });
    list.push({ name: myName, isHost: false });
  }

  if (pairCountEl) {
    pairCountEl.textContent = `Pemain terhubung: ${list.length}`;
  }
  if (!container) return;

  container.innerHTML = list
    .map((p, i) => {
      const initials = p.name.slice(0, 2).toUpperCase();
      const bg = AVATAR_COLORS[i % AVATAR_COLORS.length];
      return `
        <div class="peer-avatar-card">
          <div class="peer-avatar-circle" style="background:${bg};">${initials}</div>
          <div class="peer-avatar-name">${p.name}${p.isHost ? ' 👑' : ''}</div>
        </div>
      `;
    })
    .join('');
}

const btBtn = document.getElementById('btn-mp-bt');
if (btBtn && !WebRTCManager.isBluetoothSupported()) {
  btBtn.classList.add('hidden');
}

const rtc = new WebRTCManager({
  onPeerConnected: (peerId, name) => {
    renderMpPeerAvatars();
    const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
    document.getElementById('btn-mp-start').disabled = !rtc.isHost || connectedPeers < 1;
    if (isMultiplayer && isMpHost && engine) {
      const seat =
        engine.players.find((p) => p.disconnected && p.name === name) ||
        engine.players.find((p) => p.disconnected && !p.isBot);
      if (seat) {
        seat.id = peerId;
        seat.disconnected = false;
        refreshTable();
      }
    }
  },
  onPeerDisconnected: (peerId) => {
    renderMpPeerAvatars();
    const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
    document.getElementById('btn-mp-start').disabled = !rtc.isHost || connectedPeers < 1;
    if (isMultiplayer && isMpHost && engine) {
      const p = engine.players.find((pl) => pl.id === peerId);
      if (p) {
        p.disconnected = true;
        refreshTable();
      }
    }
  },
  onPeerMessage: (peerId, msg) => {
    if (msg.type === 'vote') {
      mpVotes.set(peerId, msg.cards);
      renderVoteResult();
      rtc.broadcast({
        type: 'vote_sync',
        winningCards: tallyVotedCards(),
        totalVotes: mpVotes.size,
      });
    } else if (msg.type === 'vote_sync') {
      renderVoteResult(msg.winningCards, msg.totalVotes);
    } else if (msg.type === 'sync' && !isMpHost) {
      isMultiplayer = true;
      applySnapshot(msg.snapshot);
    } else if (msg.type === 'action' && isMpHost && engine) {
      const pIdx = engine.players.findIndex((p) => p.id === peerId);
      if (pIdx === -1) return;
      if (msg.action === 'play') engine.playCard(pIdx, msg.cardId, msg.chosenColor);
      else if (msg.action === 'draw') engine.drawCard(pIdx);
      else if (msg.action === 'pass') engine.passTurn(pIdx);
      else if (msg.action === 'uno') engine.callUno(pIdx);
      else if (msg.action === 'catch' && engine.catchWindow) {
        engine.catchPlayer(pIdx, engine.catchWindow.targetIndex);
      } else if (msg.action === 'wild4') {
        engine.respondToWild4(Boolean(msg.challenge));
      } else if (msg.action === 'reorder') {
        const hand = engine.players[pIdx]?.hand;
        if (hand && msg.fromIndex >= 0 && msg.toIndex >= 0 && msg.fromIndex < hand.length && msg.toIndex < hand.length) {
          const [moved] = hand.splice(msg.fromIndex, 1);
          hand.splice(msg.toIndex, 0, moved);
        }
      }
      refreshTable();
    }
  },
});

// ============================================================================
// NAVIGATION & SETTINGS
// ============================================================================
document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.click();
    showScreen(btn.dataset.nav);
  });
});

document.getElementById('btn-start').addEventListener('click', () => {
  sound.click();
  showScreen('screen-mode');
});

document.getElementById('btn-mode-bot').addEventListener('click', () => {
  sound.click();
  updateSpValidation();
  showScreen('screen-bot-setup');
});

document.getElementById('btn-mode-mp').addEventListener('click', () => {
  sound.click();
  showMpStep('mp-step-entry');
  showScreen('screen-mp-lobby');
});

document.getElementById('btn-settings').addEventListener('click', () => {
  sound.click();
  document.getElementById('set-lang').value = getLang();
  document.getElementById('set-visual-mode').value = visualMode;
  document.getElementById('set-muted').checked = sound.muted;
  document.getElementById('set-volume').value = String(sound.volume);
  document.getElementById('dlg-settings').showModal();
});

document.getElementById('set-lang').addEventListener('change', (e) => {
  setLang(e.target.value);
  applyTranslations();
  updateSpValidation();
  if (engine && engine.phase === 'dealer_draw') renderDealerDraws(engine, visualMode);
  if (engine && engine.phase === 'playing') refreshTable();
});

document.getElementById('set-visual-mode').addEventListener('change', (e) => {
  visualMode = e.target.value;
  localStorage.setItem('uno_visual_mode', visualMode);
  document.getElementById('uno-box-img').src = getSpecialAssetPath(
    mpBoxOpen ? 'boxTopOpen' : 'boxFront',
    visualMode
  );
  if (engine && engine.phase === 'playing') refreshTable();
});

document.getElementById('set-muted').addEventListener('change', (e) => {
  sound.setMuted(e.target.checked);
});

document.getElementById('set-volume').addEventListener('input', (e) => {
  sound.setVolume(e.target.value);
});

document.getElementById('btn-about').addEventListener('click', () => {
  sound.click();
  document.getElementById('dlg-about').showModal();
});

function openRules() {
  sound.click();
  renderRulesTab('basics', visualMode);
  document.getElementById('dlg-rules').showModal();
}

document.getElementById('btn-rules').addEventListener('click', openRules);
document.getElementById('btn-game-rules').addEventListener('click', openRules);

document.querySelectorAll('[data-rule-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.click();
    renderRulesTab(btn.dataset.ruleTab, visualMode);
  });
});

// ============================================================================
// SINGLE-PLAYER SETUP
// ============================================================================
function updateSpValidation() {
  const count = Number(document.getElementById('sp-players').value) || 4;
  const cards = Number(document.getElementById('sp-cards').value) || 7;
  const minDraw = Number(document.getElementById('sp-mindraw').value) || 10;
  const packs = document.getElementById('sp-packs').value;
  const res = validatePackConfig(count, cards, packs, minDraw);
  const msgEl = document.getElementById('sp-validation-msg');
  msgEl.textContent = res.valid ? '' : res.reason;
  document.getElementById('btn-sp-start').disabled = !res.valid;
}

['sp-players', 'sp-cards', 'sp-mindraw', 'sp-packs'].forEach((id) => {
  document.getElementById(id).addEventListener('change', updateSpValidation);
});

document.getElementById('btn-sp-start').addEventListener('click', async () => {
  sound.shuffle();
  const count = Math.max(2, Math.min(10, Number(document.getElementById('sp-players').value) || 4));
  const diff = document.getElementById('sp-difficulty').value;
  const humanName = document.getElementById('sp-name').value.trim() || t('common.you');
  const micMode = document.getElementById('sp-mic').checked;

  const players = [{ id: 'p1', name: humanName, isBot: false }];
  for (let i = 2; i <= count; i++) {
    players.push({ id: `p${i}`, name: `Bot ${i - 1}`, isBot: true, botDifficulty: diff });
  }

  engine = new UnoEngine({
    players,
    packs: document.getElementById('sp-packs').value,
    initialCards: Number(document.getElementById('sp-cards').value) || 7,
    minDrawPile: Number(document.getElementById('sp-mindraw').value) || 10,
    variation: document.getElementById('sp-variation').value,
    scoringMode: document.getElementById('sp-scoring').value,
    micMode,
  });
  localPlayerIndex = 0;

  if (micMode) {
    await micDetector.start();
  } else {
    micDetector.stop();
  }

  engine.startDealerDraw();
  renderDealerDraws(engine, visualMode);
  document.getElementById('btn-dealer-next').classList.remove('hidden');
  saveSession();
  showScreen('screen-dealer');
});

// ============================================================================
// MULTIPLAYER LOBBY (WEBRTC + 3D BOX + VOTING)
// ============================================================================
document.getElementById('btn-mp-host').addEventListener('click', async () => {
  sound.click();
  showMpStep('mp-step-host-pair');
  document.getElementById('btn-mp-start').classList.remove('hidden');
  document.getElementById('btn-mp-start').disabled = true;
  const codeEl = document.getElementById('mp-room-code');
  codeEl.textContent = '...';
  try {
    const hostName = document.getElementById('mp-name').value.trim() || 'Host';
    const { code } = await rtc.createRoom(hostName);
    codeEl.textContent = code;
    renderMpPeerAvatars();
    const shareUrl = buildRoomShareUrl(code);
    try {
      renderQRCode(document.getElementById('mp-offer-qr'), shareUrl, { size: 280 });
      document.getElementById('mp-offer-qr-wrap').classList.remove('hidden');
    } catch {
      document.getElementById('mp-offer-qr-wrap').classList.add('hidden');
    }
  } catch (err) {
    codeEl.textContent = 'ERR';
    alert(err.message);
  }
});

document.getElementById('btn-mp-pair-done').addEventListener('click', () => {
  sound.click();
  showMpStep('mp-step-lobby');
  renderMpPeerAvatars();
});

document.getElementById('btn-mp-join-view').addEventListener('click', () => {
  sound.click();
  showMpStep('mp-step-join');
  document.getElementById('btn-mp-start').classList.add('hidden');
});

document.getElementById('btn-mp-bt').addEventListener('click', () => {
  sound.click();
  alert(t('mp.btUnsupported'));
});

function buildRoomShareUrl(roomCode) {
  return `${window.location.origin}${window.location.pathname}#room=${encodeURIComponent(roomCode)}`;
}

function flashButtonText(btn, tempText) {
  const orig = btn.textContent;
  btn.textContent = tempText;
  setTimeout(() => {
    btn.textContent = orig;
  }, 1500);
}

let stopActiveScanner = null;

async function openQRScanner(targetInputId, onScanned = null) {
  if (!isScannerSupported()) {
    alert(t('mp.qrUnsupported'));
    return;
  }
  const dlg = document.getElementById('dlg-qr-scanner');
  const video = document.getElementById('qr-video');
  const status = document.getElementById('qr-status');
  status.textContent = t('mp.qrScanning');
  dlg.showModal();

  stopActiveScanner = await startQRScanner(
    video,
    (rawValue) => {
      document.getElementById(targetInputId).value = rawValue;
      dlg.close();
      stopActiveScanner = null;
      onScanned?.(rawValue);
    },
    () => {
      status.textContent = t('mp.qrCameraError');
    }
  );
}

document.getElementById('btn-qr-close').addEventListener('click', () => {
  stopActiveScanner?.();
  stopActiveScanner = null;
  document.getElementById('dlg-qr-scanner').close();
});

document.getElementById('btn-mp-copy-code').addEventListener('click', async (e) => {
  const code = rtc.roomCode || document.getElementById('mp-room-code').textContent;
  if (!code || code === '...' || code === '----') return;
  await navigator.clipboard?.writeText(code);
  flashButtonText(e.currentTarget, t('mp.codeCopied'));
});

document.getElementById('btn-mp-share-room').addEventListener('click', async (e) => {
  const code = rtc.roomCode || document.getElementById('mp-room-code').textContent;
  if (!code || code === '...' || code === '----') return;
  const url = buildRoomShareUrl(code);
  if (navigator.share) {
    try {
      await navigator.share({ title: `UNO Room ${code}`, url });
      return;
    } catch {
      // User cancelled or share failed; fall back to clipboard
    }
  }
  await navigator.clipboard?.writeText(url);
  flashButtonText(e.currentTarget, t('mp.linkCopied'));
});

document.getElementById('btn-mp-scan-room').addEventListener('click', () => {
  openQRScanner('mp-room-in', () => {
    document.getElementById('btn-mp-join-room').click();
  });
});

document.getElementById('btn-mp-join-room').addEventListener('click', async () => {
  const btn = document.getElementById('btn-mp-join-room');
  const statusEl = document.getElementById('mp-join-status');
  const rawCode = document.getElementById('mp-room-in').value;
  const name = document.getElementById('mp-name').value.trim() || t('common.player');
  btn.disabled = true;
  statusEl.textContent = 'Menghubungkan ke ruang...';
  try {
    const { code } = await rtc.joinRoom(rawCode, name);
    statusEl.textContent = `Terhubung ke ruang ${code}!`;
    showMpStep('mp-step-lobby');
    renderMpPeerAvatars();
  } catch (err) {
    statusEl.textContent = '';
    alert(err.message);
  } finally {
    btn.disabled = false;
  }
});

function renderMpBoxCardsPreview() {
  const container = document.getElementById('mp-box-cards-preview');
  const packs = document.getElementById('mp-packs').value;
  const colors = PACK_COLORS[packs] || PACK_COLORS.both;
  const wildCount = packs === 'both' ? 4 : 2;

  const items = [
    { card: { color: 'wild', type: 'wild' }, count: wildCount },
    { card: { color: 'wild', type: 'wild4' }, count: wildCount },
  ];

  for (const color of colors) {
    for (const type of ['skip', 'reverse', 'draw2']) {
      items.push({ card: { color, type }, count: 2 });
    }
    items.push({ card: { color, type: 'number', value: 0 }, count: 1 });
    for (let value = 1; value <= 9; value++) {
      items.push({ card: { color, type: 'number', value }, count: 2 });
    }
  }

  container.innerHTML = items
    .map(
      ({ card, count }) =>
        `<div class="mp-preview-card"><img src="${getCardAssetPath(card, visualMode)}" alt="${card.color} ${card.type}" loading="lazy" /><span class="mp-preview-badge">&times;${count}</span></div>`
    )
    .join('');
}

document.getElementById('uno-box-3d').addEventListener('click', () => {
  mpBoxOpen = !mpBoxOpen;
  if (mpBoxOpen) {
    sound.shuffle();
  } else {
    sound.click();
  }
  const box = document.getElementById('uno-box-3d');
  const preview = document.getElementById('mp-box-cards-preview');
  if (mpBoxOpen) {
    box.classList.add('is-open');
  }

  animateUnoBoxToggle({
    boxEl: box,
    previewEl: preview,
    isOpening: mpBoxOpen,
    onMidpoint: () => {
      if (!mpBoxOpen) {
        box.classList.remove('is-open');
      }
      document.getElementById('uno-box-img').src = getSpecialAssetPath(
        mpBoxOpen ? 'boxTopOpen' : 'boxFront',
        visualMode
      );
      if (mpBoxOpen) {
        preview.classList.remove('hidden');
        renderMpBoxCardsPreview();
      }
    },
    onDone: () => {
      if (!mpBoxOpen) {
        preview.classList.add('hidden');
      }
    },
  });
});

document.getElementById('mp-packs').addEventListener('change', () => {
  if (mpBoxOpen) {
    renderMpBoxCardsPreview();
  }
});

function renderVoteResult(cards = tallyVotedCards(), votes = mpVotes.size) {
  const el = document.getElementById('mp-vote-result');
  if (el) {
    el.textContent = t('mp.voteResult', { cards, votes });
  }
}

document.getElementById('mp-vote-cards').addEventListener('change', () => {
  sound.click();
  const cards = Number(document.getElementById('mp-vote-cards').value) || 7;
  mpVotes.set('local', cards);
  renderVoteResult();
  if (rtc.isHost) {
    rtc.broadcast({
      type: 'vote_sync',
      winningCards: tallyVotedCards(),
      totalVotes: mpVotes.size,
    });
  } else {
    rtc.sendToHost({ type: 'vote', cards });
  }
});

document.getElementById('btn-mp-leave').addEventListener('click', () => {
  rtc.closeAll();
  isMultiplayer = false;
  isMpHost = false;
  showScreen('screen-mode');
});

function tallyVotedCards() {
  if (mpVotes.size === 0) return 7;
  const counts = new Map();
  for (const val of mpVotes.values()) {
    counts.set(val, (counts.get(val) || 0) + 1);
  }
  let best = 7;
  let max = 0;
  for (const [cards, c] of counts.entries()) {
    if (c > max) {
      max = c;
      best = cards;
    }
  }
  return best;
}

document.getElementById('btn-mp-start').addEventListener('click', () => {
  if (!rtc.isHost) return;
  sound.shuffle();
  const hostName = document.getElementById('mp-name').value.trim() || 'Host';
  const players = [{ id: 'host', name: hostName, isBot: false }];
  for (const [peerId, entry] of rtc.peers.entries()) {
    if (entry.connected) {
      players.push({ id: peerId, name: entry.name || peerId, isBot: false });
    }
  }
  if (players.length < 2) {
    alert(t('mp.needTwoPlayers'));
    return;
  }

  const initialCards = tallyVotedCards();
  let packs = document.getElementById('mp-packs').value;
  const check = validatePackConfig(players.length, initialCards, packs, 10);
  if (!check.valid) packs = 'both';

  isMultiplayer = true;
  isMpHost = true;
  localPlayerIndex = 0;
  engine = new UnoEngine({ players, packs, initialCards });
  engine.startDealerDraw();
  renderDealerDraws(engine, visualMode);
  document.getElementById('btn-dealer-next').classList.remove('hidden');
  saveSession();
  showScreen('screen-dealer');
  broadcastState();
});

// ============================================================================
// DEALER SELECTION -> GAME START
// ============================================================================
document.getElementById('btn-dealer-next').addEventListener('click', () => {
  sound.click();
  if (isMultiplayer && !isMpHost) return;
  const res = engine.resolveDealerDraw();
  if (res.tiedIndices.length > 0) {
    engine.startDealerDraw(res.tiedIndices);
    renderDealerDraws(engine, visualMode);
    broadcastState();
    return;
  }
  engine.startRound();
  showScreen('screen-game');
  renderGameTable(engine, localPlayerIndex, visualMode, handleHumanPlayCard, handleReorderCard);
  const handEl = document.getElementById('player-hand');
  if (handEl) handEl.style.visibility = 'hidden';
  requestAnimationFrame(() =>
    animateRoundDeal(() => {
      if (handEl) handEl.style.visibility = '';
      refreshTable();
    })
  );
});

// ============================================================================
// GAME TABLE ACTIONS & BOT LOOP
// ============================================================================
function getPlayerTargetRect(playerIndex) {
  if (playerIndex === localPlayerIndex) {
    return document.getElementById('player-hand')?.getBoundingClientRect();
  }
  const oppIndex = playerIndex > localPlayerIndex ? playerIndex - 1 : playerIndex;
  const seats = document.querySelectorAll('#opponents-row .opponent-seat');
  return seats[oppIndex]?.getBoundingClientRect();
}

function maybeAnimateReshuffle(onDone) {
  if (!engine || !engine.pendingReshuffleCount) {
    onDone?.();
    return;
  }
  clearTimeout(botTimer);
  const count = engine.pendingReshuffleCount;
  engine.pendingReshuffleCount = 0;
  const fromRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
  const toRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  if (!fromRect || !toRect) {
    onDone?.();
    return;
  }
  animateDiscardReshuffle({
    fromRect,
    toRect,
    backImgSrc: getSpecialAssetPath('cardBack', visualMode),
    cardCount: count,
    onLaunch: () => sound.shuffle(),
    onDone: () => onDone?.(),
  });
}

function animateMultiDraw(targetPlayerIndex, count, onDone) {
  clearTimeout(botTimer);
  maybeAnimateReshuffle(() => {
    const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
    const toRect = getPlayerTargetRect(targetPlayerIndex);
    if (!drawRect || !toRect || count <= 0) {
      onDone?.();
      return;
    }
    const items = Array.from({ length: count }, () => ({ toRect, arcHeight: 55 }));
    animateDealSequence({
      items,
      imgSrc: getSpecialAssetPath('cardBack', visualMode),
      fromRect: drawRect,
      staggerMs: 130,
      onEachLaunch: () => sound.drawCard(),
      onAllLand: () => onDone?.(),
    });
  });
}

function animateRoundDeal(onDone) {
  clearTimeout(botTimer);
  const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  const activeIndices = engine.players
    .map((p, i) => (p.eliminated ? -1 : i))
    .filter((i) => i !== -1);
  const cardsPerPlayer = engine.config.initialCards || 7;
  const items = [];
  for (let c = 0; c < cardsPerPlayer; c++) {
    for (const pIdx of activeIndices) {
      const toRect = getPlayerTargetRect(pIdx);
      if (toRect) items.push({ toRect, arcHeight: 50 });
    }
  }
  if (!drawRect || items.length === 0) {
    onDone?.();
    return;
  }
  animateDealSequence({
    items,
    imgSrc: getSpecialAssetPath('cardBack', visualMode),
    fromRect: drawRect,
    staggerMs: 65,
    onEachLaunch: () => sound.drawCard(),
    onAllLand: () => onDone?.(),
  });
}

function refreshTable() {
  if (!engine) return;
  if (engine.pendingReshuffleCount > 0) {
    maybeAnimateReshuffle(() => refreshTable());
    return;
  }
  renderGameTable(engine, localPlayerIndex, visualMode, handleHumanPlayCard, handleReorderCard);
  const hudRoomBtn = document.getElementById('hud-room-code');
  if (hudRoomBtn) {
    if (isMultiplayer && rtc.roomCode) {
      hudRoomBtn.textContent = rtc.roomCode;
      hudRoomBtn.classList.remove('hidden');
    } else {
      hudRoomBtn.classList.add('hidden');
    }
  }
  broadcastState();
  saveSession();

  if (engine.phase === 'round_over' || engine.phase === 'match_over') {
    clearTimeout(botTimer);
    showRoundSummary();
    return;
  }

  if (engine.phase === 'awaiting_wild4_challenge') {
    const { challengerIndex } = engine.pendingWild4;
    if (challengerIndex === localPlayerIndex) {
      openWild4Dialog();
    } else if (!isMultiplayer || isMpHost) {
      const challenger = engine.players[challengerIndex];
      if (challenger?.isBot || challenger?.disconnected) {
        clearTimeout(botTimer);
        botTimer = setTimeout(() => {
          const offenderIndex = engine.pendingWild4?.offenderIndex ?? localPlayerIndex;
          const challenge = BotAI.decideWild4Challenge(challenger.botDifficulty);
          const res = engine.respondToWild4(challenge);
          const target = res.challenged && res.guilty ? offenderIndex : challengerIndex;
          const count = res.challenged && !res.guilty ? 6 : 4;
          animateMultiDraw(target, count, () => refreshTable());
        }, 900);
      }
    }
    return;
  }

  if (engine.phase === 'playing' && engine.currentPlayerIndex !== localPlayerIndex) {
    const active = engine.players[engine.currentPlayerIndex];
    if (active.isBot || active.disconnected) {
      clearTimeout(botTimer);
      botTimer = setTimeout(() => runBotTurn(engine.currentPlayerIndex), 750);
    }
  }
}

function runBotTurn(botIndex) {
  if (!engine || engine.phase !== 'playing' || engine.currentPlayerIndex !== botIndex) return;
  const bot = engine.players[botIndex];

  // Bot catches human if human forgot UNO
  if (engine.catchWindow && engine.catchWindow.targetIndex !== botIndex && Math.random() < 0.65) {
    const caughtIdx = engine.catchWindow.targetIndex;
    engine.catchPlayer(botIndex, caughtIdx);
    sound.catch();
    animateMultiDraw(caughtIdx, 2, () => refreshTable());
    return;
  }

  const decision = BotAI.decideTurn(engine, botIndex);
  const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
  const seatEl = document.querySelectorAll('#opponents-row .opponent-seat')[
    botIndex > localPlayerIndex ? botIndex - 1 : botIndex
  ];
  const seatRect = seatEl?.getBoundingClientRect();

  if (decision.action === 'draw') {
    engine.drawCard(botIndex);
    maybeAnimateReshuffle(() => {
      sound.drawCard();
      animateCardFlight({
        imgSrc: getSpecialAssetPath('cardBack', visualMode),
        fromRect: drawRect,
        toRect: seatRect,
        arcHeight: 45,
        stiffness: 105,
        damping: 15,
        onLand: () => refreshTable(),
      });
    });
  } else if (decision.action === 'pass') {
    engine.passTurn(botIndex);
    refreshTable();
  } else if (decision.action === 'play') {
    const playedIdx = bot.hand.findIndex((c) => c.id === decision.cardId);
    const playedCard = bot.hand[playedIdx];
    const slotEl = seatEl?.querySelector(`.mini-card-back[data-card-index="${playedIdx}"]`);
    const draw2Victim = playedCard?.type === 'draw2' ? engine._nextActiveIndex(botIndex, 1) : null;
    if (bot.hand.length === 2 && BotAI.shouldCallUno(bot.botDifficulty)) {
      engine.callUno(botIndex);
      sound.uno();
    }
    engine.playCard(botIndex, decision.cardId, decision.chosenColor);
    slotEl?.classList.add('is-pulling');
    setTimeout(() => {
      const fromSlotRect = slotEl?.getBoundingClientRect() || seatRect;
      if (slotEl) slotEl.style.opacity = '0';
      sound.playCard();
      animateCardFlight({
        imgSrc: getCardAssetPath(playedCard, visualMode),
        fromRect: fromSlotRect,
        toRect: discardRect,
        targetRot: getCardRestPose(decision.cardId).rot,
        arcHeight: 75,
        stiffness: 95,
        damping: 14,
        onLand: () => {
          if (draw2Victim !== null) {
            animateMultiDraw(draw2Victim, 2, () => refreshTable());
          } else {
            refreshTable();
          }
        },
      });
    }, 220);
  }
}

function handleReorderCard(fromIndex, toIndex) {
  if (!engine) return;
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'reorder', fromIndex, toIndex });
    return;
  }
  const hand = engine.players[localPlayerIndex]?.hand;
  if (!hand || fromIndex < 0 || toIndex < 0 || fromIndex >= hand.length || toIndex >= hand.length) return;
  const [moved] = hand.splice(fromIndex, 1);
  hand.splice(toIndex, 0, moved);
  refreshTable();
}

function handleHumanPlayCard(card, cardEl = null, customRelease = null) {
  const fromRect = customRelease?.rect || cardEl?.getBoundingClientRect();
  const startRot = customRelease ? customRelease.rot : 0;
  const arcHeight = customRelease ? 18 : 70;
  const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();

  let pose = getCardRestPose(card.id);
  if (customRelease?.rect && discardRect) {
    const relDx =
      customRelease.rect.left + customRelease.rect.width / 2 - (discardRect.left + discardRect.width / 2);
    const relDy =
      customRelease.rect.top + customRelease.rect.height / 2 - (discardRect.top + discardRect.height / 2);
    setCardRestPose(card.id, { dx: relDx, dy: relDy, rot: customRelease.rot });
    pose = getCardRestPose(card.id);
  }

  const targetRect = discardRect
    ? {
        left: discardRect.left + pose.dx,
        top: discardRect.top + pose.dy,
        width: discardRect.width,
        height: discardRect.height,
      }
    : null;
  const targetRot = pose.rot;

  const executePlay = (chosenColor = null) => {
    if (isMultiplayer && !isMpHost) {
      rtc.sendToHost({ type: 'action', action: 'play', cardId: card.id, chosenColor });
      return;
    }
    const draw2Victim = card.type === 'draw2' ? engine._nextActiveIndex(localPlayerIndex, 1) : null;
    engine.playCard(localPlayerIndex, card.id, chosenColor);
    if (cardEl) {
      cardEl.style.opacity = '0';
      cardEl.style.visibility = 'hidden';
    }
    animateCardFlight({
      imgSrc: getCardAssetPath(card, visualMode),
      fromRect,
      toRect: targetRect,
      startRot,
      targetRot,
      arcHeight,
      onLand: () => {
        if (draw2Victim !== null) {
          animateMultiDraw(draw2Victim, 2, () => refreshTable());
        } else {
          refreshTable();
        }
      },
    });
  };

  if (card.type === 'wild' || card.type === 'wild4') {
    const grid = document.getElementById('color-picker-grid');
    grid.innerHTML = '';
    engine.availableColors.forEach((col) => {
      const btn = document.createElement('button');
      btn.className = 'color-choice';
      btn.style.background = COLOR_HEX[col];
      btn.style.color = col === 'yellow' ? '#111' : '#fff';
      btn.textContent = getColorLabel(col);
      btn.addEventListener('click', () => {
        document.getElementById('dlg-color-picker').close();
        sound.wild();
        executePlay(col);
      });
      grid.appendChild(btn);
    });
    document.getElementById('dlg-color-picker').showModal();
    return;
  }

  if (card.type === 'skip') sound.skip();
  else if (card.type === 'reverse') sound.reverse();
  else sound.playCard();

  executePlay(null);
}

function getRightmostHandSlotRect() {
  const handEl = document.getElementById('player-hand');
  if (!handEl) return null;
  handEl.scrollLeft = handEl.scrollWidth;
  const hr = handEl.getBoundingClientRect();
  const cards = handEl.querySelectorAll('.uno-card');
  const cardW = 88;
  const cardH = cardW * (86 / 56);
  if (cards.length === 0) {
    return { left: hr.left + 8, top: hr.top + 16, width: cardW, height: cardH };
  }
  const lastRect = cards[cards.length - 1].getBoundingClientRect();
  const left = Math.min(hr.right - cardW - 4, lastRect.right + 8);
  return { left, top: lastRect.top, width: lastRect.width || cardW, height: lastRect.height || cardH };
}

attachDrawPileDragPhysics(document.getElementById('btn-draw-pile'), {
  getCardBackSrc: () => getSpecialAssetPath('cardBack', visualMode),
  canDraw: () =>
    Boolean(engine && engine.phase === 'playing' && engine.currentPlayerIndex === localPlayerIndex && !engine.drawnCardId),
  getHandEl: () => document.getElementById('player-hand'),
  onDraw: (customFromRect) => {
    if (isMultiplayer && !isMpHost) {
      sound.drawCard();
      rtc.sendToHost({ type: 'action', action: 'draw' });
      return;
    }
    const drawRect = customFromRect || document.getElementById('draw-pile-stack')?.getBoundingClientRect();
    const toRect = getRightmostHandSlotRect();
    const res = engine.drawCard(localPlayerIndex);
    const drawnCard = res.drawn?.[0];
    maybeAnimateReshuffle(() => {
      sound.drawCard();
      if (drawnCard && toRect) {
        animateCardDrawAndFlip({
          backImgSrc: getSpecialAssetPath('cardBack', visualMode),
          frontImgSrc: getCardAssetPath(drawnCard, visualMode),
          fromRect: drawRect,
          toRect,
          arcHeight: 55,
          onComplete: () => refreshTable(),
        });
      } else {
        refreshTable();
      }
    });
  },
});

document.getElementById('btn-pass-turn').addEventListener('click', () => {
  if (!engine) return;
  sound.click();
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'pass' });
    return;
  }
  engine.passTurn(localPlayerIndex);
  refreshTable();
});

document.getElementById('btn-call-uno').addEventListener('click', () => {
  if (!engine) return;
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'uno' });
    sound.uno();
    return;
  }
  const res = engine.callUno(localPlayerIndex);
  if (res.ok) {
    sound.uno();
    refreshTable();
  }
});

document.getElementById('btn-catch-uno').addEventListener('click', () => {
  if (!engine || !engine.catchWindow) return;
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'catch' });
    sound.catch();
    return;
  }
  const caughtIdx = engine.catchWindow.targetIndex;
  const res = engine.catchPlayer(localPlayerIndex, caughtIdx);
  if (res.ok) {
    sound.catch();
    animateMultiDraw(caughtIdx, 2, () => refreshTable());
  }
});

function openWild4Dialog() {
  const { offenderIndex } = engine.pendingWild4;
  document.getElementById('wild4-desc').textContent = t('wild4.desc', {
    name: engine.players[offenderIndex].name,
    color: getColorLabel(engine.pendingWild4.chosenColor || engine.activeColor),
  });
  const dlg = document.getElementById('dlg-wild4-challenge');
  if (!dlg.open) dlg.showModal();
}

document.getElementById('btn-wild4-accept').addEventListener('click', () => {
  document.getElementById('dlg-wild4-challenge').close();
  if (isMultiplayer && !isMpHost) {
    sound.drawCard();
    rtc.sendToHost({ type: 'action', action: 'wild4', challenge: false });
    return;
  }
  const victim = engine.pendingWild4?.challengerIndex ?? localPlayerIndex;
  engine.respondToWild4(false);
  animateMultiDraw(victim, 4, () => refreshTable());
});

document.getElementById('btn-wild4-challenge').addEventListener('click', () => {
  document.getElementById('dlg-wild4-challenge').close();
  sound.catch();
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'wild4', challenge: true });
    return;
  }
  const offender = engine.pendingWild4?.offenderIndex ?? localPlayerIndex;
  const challenger = engine.pendingWild4?.challengerIndex ?? localPlayerIndex;
  const res = engine.respondToWild4(true);
  const target = res.guilty ? offender : challenger;
  const count = res.guilty ? 4 : 6;
  animateMultiDraw(target, count, () => refreshTable());
});

function showRoundSummary() {
  const s = engine.lastRoundSummary;
  if (!s) return;
  sound.win();
  document.getElementById('summary-title').textContent = s.matchWinner
    ? `${t('summary.matchOver')} ${t('summary.winner', { name: s.matchWinner })}`
    : `${t('summary.roundOver', { n: s.roundNumber })} — ${s.winnerName}`;
  document.getElementById('summary-body').textContent = s.newlyEliminated.length
    ? t('summary.eliminated', { names: s.newlyEliminated.join(', ') })
    : '';
  document.getElementById('summary-scores').innerHTML = engine.players
    .map((p) => `<div><strong>${p.name}</strong>: ${p.score} ${t('common.pts')} ${p.eliminated ? '❌' : ''}</div>`)
    .join('');
  const nextBtn = document.getElementById('btn-next-round');
  nextBtn.textContent = s.matchWinner
    ? t('summary.backToMenu')
    : t('summary.nextRound');
  nextBtn.classList.toggle('hidden', isMultiplayer && !isMpHost && !s.matchWinner);
  document.getElementById('dlg-round-summary').showModal();
}

document.getElementById('btn-next-round').addEventListener('click', () => {
  document.getElementById('dlg-round-summary').close();
  if (engine.phase === 'match_over') {
    engine = null;
    isMultiplayer = false;
    isMpHost = false;
    clearSession();
    micDetector.stop();
    showScreen('screen-landing');
  } else {
    engine.startRound();
    renderGameTable(engine, localPlayerIndex, visualMode, handleHumanPlayCard, handleReorderCard);
    const handEl = document.getElementById('player-hand');
    if (handEl) handEl.style.visibility = 'hidden';
    requestAnimationFrame(() =>
      animateRoundDeal(() => {
        if (handEl) handEl.style.visibility = '';
        refreshTable();
      })
    );
  }
});

document.getElementById('hud-room-code').addEventListener('click', async (e) => {
  if (!rtc.roomCode) return;
  await navigator.clipboard?.writeText(rtc.roomCode);
  flashButtonText(e.currentTarget, t('mp.codeCopied'));
});

document.getElementById('btn-toggle-log').addEventListener('click', () => {
  sound.click();
  document.getElementById('game-log').classList.toggle('hidden');
});

document.getElementById('btn-game-quit').addEventListener('click', () => {
  clearTimeout(botTimer);
  engine = null;
  isMultiplayer = false;
  isMpHost = false;
  clearSession();
  micDetector.stop();
  rtc.closeAll();
  showScreen('screen-landing');
});

window.addEventListener('beforeunload', () => saveSession());

applyTranslations();
renderVoteResult();
restoreSession();

// Auto-fill room code if opened via Share Link (#room=...)
if (window.location.hash.includes('room=')) {
  const match = window.location.hash.match(/room=([^&]+)/);
  if (match && match[1]) {
    const roomCode = decodeURIComponent(match[1]);
    showScreen('screen-mp-lobby');
    showMpStep('mp-step-join');
    document.getElementById('btn-mp-start').classList.add('hidden');
    document.getElementById('mp-room-in').value = roomCode;
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

// ============================================================================
// PWA SERVICE WORKER & INSTALL PROMPT
// ============================================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Ignore registration errors on unsupported/insecure contexts
    });
  });
}

let deferredInstallPrompt = null;
const installPwaBtn = document.getElementById('btn-install-pwa');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  installPwaBtn?.classList.remove('hidden');
});

installPwaBtn?.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installPwaBtn.classList.add('hidden');
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  installPwaBtn?.classList.add('hidden');
});
