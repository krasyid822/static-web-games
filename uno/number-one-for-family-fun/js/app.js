/**
 * UNO Digital Edition — Main Application Controller
 */

import { COLOR_HEX, PACK_COLORS, getCardAssetPath, getSpecialAssetPath, formatCardLabel } from './config.js?v=23';
import { getLang, setLang, t, getColorLabel, applyTranslations } from './i18n.js?v=2';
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
import { SoundManager, MicUnoDetector } from './audio.js?v=35';
import { UnoEngine, validatePackConfig, getPartnersTournamentAssignment, simulateParallelTableRound } from './engine.js';
import { BotAI } from './bot.js';
import { WebRTCManager } from './webrtc.js?v=24';
import { renderQRCode, isScannerSupported, startQRScanner } from './qr.js?v=20';
import { showScreen, renderRulesTab, renderDealerDraws, renderGameTable } from './ui.js?v=33';

const sound = new SoundManager();
const SESSION_STORAGE_KEY = 'uno_active_session_v1';
const PLAYER_NAME_STORAGE_KEY = 'uno_player_name_v1';
let visualMode = localStorage.getItem('uno_visual_mode') || 'scanned';
let engine = null;
let engineTable2 = null;
let localPlayerIndex = 0;
let isMultiplayer = false;
let isMpHost = false;
let activeRoomCode = '';
let botTimer = null;
const LOBBY_VOTE_FIELDS = {
  packs: { elId: 'mp-packs', statusId: 'mp-vote-status-packs' },
  cards: { elId: 'mp-vote-cards', statusId: 'mp-vote-result' },
  variation: { elId: 'mp-variation', statusId: 'mp-vote-status-variation' },
  scoring: { elId: 'mp-scoring', statusId: 'mp-vote-status-scoring' },
  challengeLimit: { elId: 'mp-challenge-limit', statusId: 'mp-vote-status-challengeLimit' },
  partnerSlot: { elId: 'mp-partner-select', statusId: 'mp-vote-status-partnerSlot' },
  minDraw: { elId: 'mp-mindraw', statusId: 'mp-vote-status-minDraw' },
};
let mpFieldVotes = Object.fromEntries(Object.keys(LOBBY_VOTE_FIELDS).map((k) => [k, new Map()]));
let mpLobbyState = {};
let mpMicVotes = new Map();
let mpAllMicAgreed = false;
let mpContinueOutVotes = new Map();
let mpContinueOutAgreed = false;
let mpBoxSplashActive = false;
let isWild4RevealOpen = false;
let pendingWild4Continue = null;
let lastAnimatedDiscardId = null;

function serializeEngine(eng = engine) {
  return {
    config: eng.config,
    players: eng.players,
    roster: eng.roster,
    tournamentTotalRounds: eng.tournamentTotalRounds,
    phase: eng.phase,
    dealerIndex: eng.dealerIndex,
    currentPlayerIndex: eng.currentPlayerIndex,
    direction: eng.direction,
    drawPile: eng.drawPile,
    discardPile: eng.discardPile,
    activeColor: eng.activeColor,
    drawnCardId: eng.drawnCardId,
    pendingWild4: eng.pendingWild4,
    catchWindow: eng.catchWindow,
    dealerDraws: eng.dealerDraws,
    roundNumber: eng.roundNumber,
    roundFinishOrder: eng.roundFinishOrder,
    lastRoundSummary: eng.lastRoundSummary,
    lastPlayMeta: eng.lastPlayMeta,
    logs: eng.logs,
    roomCode: activeRoomCode || rtc.roomCode || '',
  };
}

function sanitizeSnapshotForPeer(eng, peerId) {
  const snap = serializeEngine(eng);
  const allowOffenderReveal =
    eng.phase === 'awaiting_wild4_challenge' &&
    eng.pendingWild4 &&
    eng.players[eng.pendingWild4.challengerIndex]?.id === peerId;
  snap.players = snap.players.map((p, idx) => {
    if (p.id === peerId) return p;
    if (allowOffenderReveal && idx === eng.pendingWild4.offenderIndex) return p;
    return {
      ...p,
      hand: p.hand.map((_, i) => ({ id: `hidden_${idx}_${i}`, hidden: true })),
    };
  });
  return snap;
}

function broadcastState() {
  if (isMultiplayer && isMpHost && engine) {
    for (const [peerId, entry] of rtc.peers.entries()) {
      if (!entry.connected) continue;
      rtc.sendToPeer(peerId, {
        type: 'sync',
        snapshot: sanitizeSnapshotForPeer(engine, peerId),
        snapshot2: engineTable2 ? sanitizeSnapshotForPeer(engineTable2, peerId) : null,
      });
    }
  }
}

function saveSession() {
  if ((isMultiplayer && !isMpHost) || !engine || engine.phase === 'idle' || engine.phase === 'match_over') return;
  try {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        localPlayerIndex,
        isMultiplayer,
        isMpHost,
        roomCode: activeRoomCode || rtc.roomCode || '',
        snapshot: serializeEngine(),
      })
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
    activeRoomCode = saved.roomCode || saved.snapshot?.roomCode || '';
    if (isMultiplayer && !isMpHost) {
      const lastCode = activeRoomCode;
      engine = null;
      isMultiplayer = false;
      isMpHost = false;
      activeRoomCode = '';
      clearSession();
      if (lastCode) {
        showScreen('screen-mp');
        showMpStep('mp-step-join');
        document.getElementById('btn-mp-start')?.classList.add('hidden');
        document.getElementById('mp-room-in').value = lastCode;
        document.getElementById('mp-join-status').textContent = t('mp.hostDisconnected');
      }
      return;
    }
    if (isMultiplayer && isMpHost) {
      engine.players.forEach((p, idx) => {
        if (idx !== localPlayerIndex && !p.isBot) {
          p.disconnected = true;
        }
      });
      if (activeRoomCode) {
        const hostName = engine.players[localPlayerIndex]?.name || 'Host';
        rtc.createRoom(hostName, activeRoomCode)
          .then(({ code }) => updateHostRoomCodeUI(code))
          .catch(() => updateHostRoomCodeUI(''));
      }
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
  if (snapshot.roomCode) activeRoomCode = snapshot.roomCode;
  const prevPhase = engine?.phase || null;
  const prevRoundNumber = engine?.roundNumber ?? 0;
  const prevDiscardId = engine?.discardPile?.[engine.discardPile.length - 1]?.id || null;
  const prevCounts = engine?.players?.map((p) => p.hand.length) || [];

  if (!engine) {
    engine = new UnoEngine({ players: snapshot.players, ...snapshot.config });
  }
  Object.assign(engine, snapshot);
  const myPeerId = rtc.localPeerId;
  const idx = engine.players.findIndex((p) => p.id === myPeerId);
  if (idx !== -1) localPlayerIndex = idx;

  const summaryDlg = document.getElementById('dlg-round-summary');
  if (summaryDlg?.open && engine.phase !== 'round_over' && engine.phase !== 'match_over') {
    summaryDlg.close();
  }

  if (engine.phase === 'dealer_draw') {
    lastAnimatedDiscardId = null;
    renderDealerDraws(engine, visualMode);
    document.getElementById('btn-dealer-next').classList.add('hidden');
    const st = document.getElementById('dealer-status');
    if (st && !st.textContent.includes('Menunggu Tuan Rumah')) {
      st.textContent += ' — Menunggu Tuan Rumah melanjutkan...';
    }
    const fromLobby = !document.getElementById('screen-mp-lobby')?.classList.contains('hidden');
    if (prevPhase !== 'dealer_draw' && fromLobby) {
      playMpBoxSplash(engine.config?.packs || 'both', () => {
        showScreen('screen-dealer');
      });
    } else {
      showScreen('screen-dealer');
    }
    return;
  }

  const wild4Dlg = document.getElementById('dlg-wild4-challenge');
  if (wild4Dlg?.open && !isWild4RevealOpen && engine.phase !== 'awaiting_wild4_challenge') {
    wild4Dlg.close();
  }
  showScreen('screen-game');

  if (engine.config?.micMode && !micDetector.active) {
    micDetector.start().then((ok) => {
      if (!ok) {
        alert('Mode Mikrofon wajib aktif, namun izin mikrofon ditolak. Tombol UI tetap tersedia sebagai cadangan.');
      }
    }).catch(() => {});
  }

  const isNewRoundTransition =
    (engine.phase === 'playing' || engine.phase === 'awaiting_first_wild_color') &&
    (prevPhase === null ||
      prevPhase === 'idle' ||
      prevPhase === 'dealer_draw' ||
      prevPhase === 'round_over' ||
      prevPhase === 'match_over' ||
      engine.roundNumber !== prevRoundNumber);
  if (isNewRoundTransition) {
    lastAnimatedDiscardId = null;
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

  const runDrawAnimation = (targetIdx, delta) => {
    if (delta === 1 && !discardChanged) {
      const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
      sound.drawCard();
      if (targetIdx === localPlayerIndex) {
        const drawnCard = engine.players[targetIdx]?.hand?.[engine.players[targetIdx].hand.length - 1];
        const toRect = getRightmostHandSlotRect();
        if (drawRect && toRect && drawnCard) {
          animateCardDrawAndFlip({
            backImgSrc: getSpecialAssetPath('cardBack', visualMode),
            frontImgSrc: getCardAssetPath(drawnCard, visualMode),
            fromRect: drawRect,
            toRect,
            arcHeight: 55,
            onComplete: () => refreshTable(),
          });
          return;
        }
      } else {
        const toRect = getPlayerTargetRect(targetIdx);
        if (drawRect && toRect) {
          animateCardFlight({
            imgSrc: getSpecialAssetPath('cardBack', visualMode),
            fromRect: drawRect,
            toRect,
            arcHeight: 45,
            stiffness: 105,
            damping: 15,
            onLand: () => refreshTable(),
          });
          return;
        }
      }
      refreshTable();
      return;
    }
    animateMultiDraw(targetIdx, delta, () => refreshTable());
  };

  let animated = false;
  const alreadyAnimated = Boolean(newDiscard && newDiscard.id === lastAnimatedDiscardId);
  if (discardChanged && actorIdx !== -1) {
    const skipVictim = newDiscard?.type === 'skip' ? engine._nextActiveIndex(actorIdx, 1) : null;
    if (alreadyAnimated) {
      announceActionCard(newDiscard, actorIdx, engine.activeColor, skipVictim);
      if (grewIdx !== -1) {
        const delta = engine.players[grewIdx].hand.length - (prevCounts[grewIdx] ?? 0);
        if (delta > 0) {
          animated = true;
          runDrawAnimation(grewIdx, delta);
        }
      }
    } else {
      const playedIdx =
        engine.lastPlayMeta?.cardId === newDiscard.id && engine.lastPlayMeta?.playerIndex === actorIdx
          ? engine.lastPlayMeta.cardIndex
          : null;
      const slotEl =
        playedIdx !== null && actorIdx !== localPlayerIndex
          ? getOpponentCardSlotEl(actorIdx, playedIdx)
          : null;
      const fromRect = slotEl ? slotEl.getBoundingClientRect() : getPlayerTargetRect(actorIdx, playedIdx);
      const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
      const pose = getCardRestPose(newDiscard.id);
      const toRect = discardRect
        ? {
            left: discardRect.left + pose.dx,
            top: discardRect.top + pose.dy,
            width: discardRect.width,
            height: discardRect.height,
          }
        : null;
      if ((slotEl || fromRect) && toRect) {
        lastAnimatedDiscardId = newDiscard.id;
        animated = true;
        if (slotEl) slotEl.classList.add('is-pulling');
        setTimeout(() => {
          const actualFromRect = slotEl?.getBoundingClientRect() || fromRect;
          if (slotEl) slotEl.style.opacity = '0';
          sound.playCard();
          animateCardFlight({
            imgSrc: getCardAssetPath(newDiscard, visualMode),
            fromRect: actualFromRect,
            toRect,
            targetRot: pose.rot,
            arcHeight: 65,
            onLand: () => {
              announceActionCard(newDiscard, actorIdx, engine.activeColor, skipVictim);
              if (grewIdx !== -1) {
                const delta = engine.players[grewIdx].hand.length - (prevCounts[grewIdx] ?? 0);
                if (delta > 0) {
                  runDrawAnimation(grewIdx, delta);
                  return;
                }
              }
              refreshTable();
            },
          });
        }, slotEl ? 220 : 0);
      }
    }
  } else if (grewIdx !== -1) {
    const delta = engine.players[grewIdx].hand.length - (prevCounts[grewIdx] ?? 0);
    if (delta > 0) {
      animated = true;
      runDrawAnimation(grewIdx, delta);
    }
  }

  if (!animated) {
    refreshTable();
  }
}

const micDetector = new MicUnoDetector({
  onUnoDetected: () => {
    if (engine && engine.phase === 'playing') {
      const canCatch = engine.catchWindow && engine.catchWindow.targetIndex !== localPlayerIndex;
      if (isMultiplayer && !isMpHost) {
        rtc.sendToHost({
          type: 'action',
          action: canCatch ? 'catch' : 'uno',
          ts: Date.now(),
        });
        if (canCatch) sound.catch();
        else sound.uno();
        return;
      }
      if (canCatch) {
        const caughtIdx = engine.catchWindow.targetIndex;
        const res = engine.catchPlayer(localPlayerIndex, caughtIdx);
        if (res.ok) {
          sound.catch();
          animateMultiDraw(caughtIdx, 2, () => refreshTable());
          return;
        }
      }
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
btBtn?.classList.add('hidden');

function updateHostRoomCodeUI(code) {
  activeRoomCode = code || '';
  const codeEl = document.getElementById('mp-room-code');
  if (codeEl) codeEl.textContent = code || '----';
  const qrWrap = document.getElementById('mp-offer-qr-wrap');
  const qrCanvas = document.getElementById('mp-offer-qr');
  if (qrWrap && qrCanvas) {
    if (code) {
      try {
        renderQRCode(qrCanvas, buildRoomShareUrl(code), { size: 280 });
        qrWrap.classList.remove('hidden');
      } catch {
        qrWrap.classList.add('hidden');
      }
    } else {
      qrWrap.classList.add('hidden');
    }
  }
  const hudRoomBtn = document.getElementById('hud-room-code');
  if (hudRoomBtn) {
    if (isMultiplayer && code) {
      hudRoomBtn.textContent = code;
      hudRoomBtn.classList.remove('hidden');
    } else {
      hudRoomBtn.classList.add('hidden');
    }
  }
  if (isMultiplayer && isMpHost && engine) {
    saveSession();
    broadcastState();
  }
}

function handleGuestDisconnected(reason = 'host') {
  const lastCode = activeRoomCode || rtc.roomCode || '';
  clearTimeout(botTimer);
  micDetector.stop();
  rtc.closeAll();
  engine = null;
  engineTable2 = null;
  isMultiplayer = false;
  isMpHost = false;
  activeRoomCode = '';
  clearSession();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  showScreen('screen-mp');
  showMpStep('mp-step-join');
  document.getElementById('btn-mp-start')?.classList.add('hidden');
  document.getElementById('mp-room-in').value = lastCode;
  document.getElementById('mp-join-status').textContent =
    reason === 'offline' ? t('mp.networkDisconnected') : t('mp.hostDisconnected');
}

const rtc = new WebRTCManager({
  onRoomCodeChanged: (code) => updateHostRoomCodeUI(code),
  onPeerConnected: (peerId, name) => {
    renderMpPeerAvatars();
    const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
    document.getElementById('btn-mp-start').disabled = !rtc.isHost || connectedPeers < 1;
    if (rtc.isHost) {
      for (const map of Object.values(mpFieldVotes)) {
        map.delete(peerId);
      }
      broadcastLobbyVotes();
    }
    if (rtc.isHost) {
      broadcastMicVoteState();
      broadcastContinueOutVoteState();
      broadcastLobbyVotes();
    }
    if (isMultiplayer && isMpHost && engine) {
      const findDisconnectedSeat = (eng) =>
        eng?.players.find((p) => p.disconnected && p.name === name) ||
        eng?.players.find((p) => p.disconnected && !p.isBot);
      const seat = findDisconnectedSeat(engine) || findDisconnectedSeat(engineTable2);
      if (seat) {
        seat.id = peerId;
        seat.disconnected = false;
        refreshTable();
      }
    }
  },
  onPeerDisconnected: (peerId, reason) => {
    if (!rtc.isHost && peerId === 'host') {
      handleGuestDisconnected(reason);
      return;
    }
    renderMpPeerAvatars();
    const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
    document.getElementById('btn-mp-start').disabled = !rtc.isHost || connectedPeers < 1;
    if (rtc.isHost) {
      for (const map of Object.values(mpFieldVotes)) {
        map.delete(peerId);
      }
      broadcastLobbyVotes();
    }
    if (isMultiplayer && isMpHost && engine) {
      const p = engine.players.find((pl) => pl.id === peerId) || engineTable2?.players.find((pl) => pl.id === peerId);
      if (p) {
        p.disconnected = true;
        refreshTable();
      }
    }
  },
  onPeerMessage: (peerId, msg) => {
    if (msg.type === 'field_vote' && rtc.isHost) {
      const map = mpFieldVotes[msg.field];
      if (map) {
        if (msg.value == null || msg.value === '') map.delete(peerId);
        else map.set(peerId, String(msg.value));
        broadcastLobbyVotes();
      }
    } else if (msg.type === 'lobby_votes_sync' && !rtc.isHost) {
      applyLobbyVotesSync(msg.summary, msg.resetFields);
    } else if (msg.type === 'mic_vote' && rtc.isHost) {
      mpMicVotes.set(peerId, Boolean(msg.agree));
      broadcastMicVoteState();
    } else if (msg.type === 'mic_vote_sync' && !rtc.isHost) {
      mpAllMicAgreed = Boolean(msg.allAgreed);
      const statusEl = document.getElementById('mp-mic-status');
      if (statusEl) statusEl.textContent = `${msg.agreedCount}/${msg.totalPlayers}`;
    } else if (msg.type === 'continue_out_vote' && rtc.isHost) {
      mpContinueOutVotes.set(peerId, Boolean(msg.agree));
      broadcastContinueOutVoteState();
    } else if (msg.type === 'continue_out_vote_sync' && !rtc.isHost) {
      mpContinueOutAgreed = Boolean(msg.allAgreed);
      const statusEl = document.getElementById('mp-continue-out-status');
      if (statusEl) statusEl.textContent = `${msg.agreedCount}/${msg.totalPlayers}`;
    } else if (msg.type === 'sync' && !isMpHost) {
      isMultiplayer = true;
      const inTable2 = msg.snapshot2?.players?.some((p) => p.id === rtc.localPeerId);
      applySnapshot(inTable2 ? msg.snapshot2 : msg.snapshot);
    } else if (msg.type === 'action' && isMpHost && engine) {
      let targetEng = engine;
      let pIdx = engine.players.findIndex((p) => p.id === peerId);
      if (pIdx === -1 && engineTable2) {
        pIdx = engineTable2.players.findIndex((p) => p.id === peerId);
        if (pIdx !== -1) targetEng = engineTable2;
      }
      if (pIdx === -1) return;

      if (msg.action === 'first_wild_color') {
        targetEng.chooseFirstWildColor(pIdx, msg.chosenColor);
        refreshTable();
        return;
      }

      if (targetEng === engine) {
        if (msg.action === 'play') {
          const playedIdx = targetEng.players[pIdx]?.hand.findIndex((c) => c.id === msg.cardId) ?? -1;
          const playedCard = playedIdx >= 0 ? targetEng.players[pIdx].hand[playedIdx] : null;
          const slotEl = playedIdx >= 0 ? getOpponentCardSlotEl(pIdx, playedIdx) : null;
          const draw2Victim = playedCard?.type === 'draw2' ? targetEng._nextActiveIndex(pIdx, 1) : null;
          const skipVictim = playedCard?.type === 'skip' ? targetEng._nextActiveIndex(pIdx, 1) : null;
          const seatRect = getPlayerTargetRect(pIdx, playedIdx >= 0 ? playedIdx : null);
          const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
          const playRes = targetEng.playCard(pIdx, msg.cardId, msg.chosenColor);
          if (playRes.ok && playedCard && (slotEl || seatRect) && discardRect) {
            const pose = getCardRestPose(playedCard.id);
            const toRect = {
              left: discardRect.left + pose.dx,
              top: discardRect.top + pose.dy,
              width: discardRect.width,
              height: discardRect.height,
            };
            slotEl?.classList.add('is-pulling');
            setTimeout(() => {
              const fromRect = slotEl?.getBoundingClientRect() || seatRect;
              if (slotEl) slotEl.style.opacity = '0';
              sound.playCard();
              animateCardFlight({
                imgSrc: getCardAssetPath(playedCard, visualMode),
                fromRect,
                toRect,
                targetRot: pose.rot,
                arcHeight: 70,
                onLand: () => {
                  announceActionCard(playedCard, pIdx, msg.chosenColor, skipVictim);
                  if (playRes.playerFinished) {
                    sound.win();
                    showSideOverlay({
                      title: t('overlay.finishedRank', { rank: playRes.rank }),
                      subtitle: targetEng.players[pIdx]?.name || '',
                      accentColor: '#22c55e',
                      holdMs: 1500,
                    });
                  }
                  if (draw2Victim !== null) {
                    animateMultiDraw(draw2Victim, 2, () => refreshTable());
                  } else {
                    refreshTable();
                  }
                },
              });
            }, slotEl ? 220 : 0);
            return;
          }
          refreshTable();
          return;
        } else if (msg.action === 'draw') {
          const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
          const seatRect = getPlayerTargetRect(pIdx);
          const res = targetEng.drawCard(pIdx);
          if (res.ok && res.drawn?.length && drawRect && seatRect) {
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
            return;
          }
          refreshTable();
          return;
        } else if (msg.action === 'catch' && targetEng.catchWindow) {
          const caughtIdx = targetEng.catchWindow.targetIndex;
          const res = targetEng.catchPlayer(pIdx, caughtIdx);
          if (res.ok) {
            sound.catch();
            showSideOverlay({
              title: t('overlay.caughtUno'),
              subtitle: t('overlay.caughtUnoSub', {
                catcher: targetEng.players[pIdx]?.name || '',
                target: targetEng.players[caughtIdx]?.name || '',
              }),
              accentColor: '#ef4444',
              holdMs: 1500,
            });
            animateMultiDraw(caughtIdx, 2, () => refreshTable());
            return;
          }
          refreshTable();
          return;
        } else if (msg.action === 'wild4') {
          const offenderIndex = targetEng.pendingWild4?.offenderIndex ?? localPlayerIndex;
          const challengerIndex = targetEng.pendingWild4?.challengerIndex ?? pIdx;
          const res = targetEng.respondToWild4(Boolean(msg.challenge), pIdx);
          if (res.ok) {
            const target = res.challenged && res.guilty ? offenderIndex : challengerIndex;
            const count = res.challenged && !res.guilty ? 6 : 4;
            animateMultiDraw(target, count, () => refreshTable());
            return;
          }
          refreshTable();
          return;
        }
      }

      if (msg.action === 'play') targetEng.playCard(pIdx, msg.cardId, msg.chosenColor);
      else if (msg.action === 'draw') targetEng.drawCard(pIdx);
      else if (msg.action === 'pass') targetEng.passTurn(pIdx);
      else if (msg.action === 'uno') targetEng.callUno(pIdx);
      else if (msg.action === 'catch' && targetEng.catchWindow) {
        targetEng.catchPlayer(pIdx, targetEng.catchWindow.targetIndex);
      } else if (msg.action === 'wild4') {
        targetEng.respondToWild4(Boolean(msg.challenge), pIdx);
      } else if (msg.action === 'reorder') {
        const hand = targetEng.players[pIdx]?.hand;
        if (hand && msg.fromIndex >= 0 && msg.toIndex >= 0 && msg.fromIndex < hand.length && msg.toIndex < hand.length) {
          const [moved] = hand.splice(msg.fromIndex, 1);
          hand.splice(msg.toIndex, 0, moved);
        }
      }
      if (targetEng === engineTable2 && engineTable2.phase === 'round_over' && engine.roster) {
        const s2 = engineTable2.lastRoundSummary;
        if (s2 && !s2.syncedToRoster) {
          s2.syncedToRoster = true;
          const winTeam = engineTable2.players[s2.winnerIndex].team;
          engineTable2.players.forEach((p) => {
            if (p.team === winTeam) {
              const rp = engine.roster.find((r) => r.id === p.id);
              if (rp) rp.score = p.score;
            }
          });
        }
        if (engine.phase === 'round_over' || engine.phase === 'match_over') {
          showRoundSummary();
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

document.getElementById('sp-variation')?.addEventListener('change', (e) => {
  const spPlayers = document.getElementById('sp-players');
  if (!spPlayers) return;
  const val = e.target.value;
  if (val === 'partners' || val === 'partners_tournament_4') {
    spPlayers.value = '4';
    spPlayers.disabled = true;
  } else if (val === 'partners_tournament_8') {
    spPlayers.value = '8';
    spPlayers.disabled = true;
  } else {
    spPlayers.disabled = false;
  }
  document.getElementById('sp-challenge-limit-field')?.classList.toggle('hidden', val !== 'challenge');
  document.getElementById('sp-partner-field')?.classList.toggle('hidden', val !== 'partners');
  updateSpValidation();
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
  const rawVar = document.getElementById('sp-variation')?.value;
  const count = rawVar === 'partners_tournament_8'
    ? 4
    : Number(document.getElementById('sp-players').value) || 4;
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

  const rawVariation = document.getElementById('sp-variation').value;
  const isPartnersT4 = rawVariation === 'partners_tournament_4';
  const isPartnersT8 = rawVariation === 'partners_tournament_8';
  const partnersTournament = isPartnersT4 || isPartnersT8;
  const variation = partnersTournament ? 'partners' : rawVariation;
  const challengeLimit = Math.max(100, Number(document.getElementById('sp-challenge-limit')?.value) || 500);

  if (rawVariation === 'partners' && players.length === 4) {
    const partnerBotNum = Number(document.getElementById('sp-partner-select')?.value) || 2;
    const chosenIdx = players.findIndex((p) => p.id === `p${partnerBotNum + 1}`);
    if (chosenIdx !== -1 && chosenIdx !== 2) {
      const others = players.filter((_, i) => i !== 0 && i !== chosenIdx);
      players.splice(0, players.length, players[0], others[0], players[chosenIdx], others[1]);
    }
  }

  engine = new UnoEngine({
    players,
    packs: document.getElementById('sp-packs').value,
    initialCards: Number(document.getElementById('sp-cards').value) || 7,
    minDrawPile: Number(document.getElementById('sp-mindraw').value) || 10,
    variation,
    partnersTournament,
    challengeLimit,
    scoringMode: document.getElementById('sp-scoring').value,
    micMode,
    continueAfterOut: Boolean(document.getElementById('sp-continue-out')?.checked),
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
    activeRoomCode = code;
    resetLobbyVotes();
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
    activeRoomCode = code;
    resetLobbyVotes();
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

function renderMpBoxCardsPreview(packs = 'both') {
  const container = document.getElementById('mp-box-cards-preview');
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

function getPackSplashLabel(packs) {
  if (packs === 'red') return 'Paket Merah (54)';
  if (packs === 'blue') return 'Paket Biru (54)';
  return 'Kedua Paket (108)';
}

function playMpBoxSplash(packs = 'both', onComplete) {
  if (mpBoxSplashActive) return;
  const splash = document.getElementById('mp-box-splash');
  const box = document.getElementById('uno-box-3d');
  const img = document.getElementById('uno-box-img');
  const preview = document.getElementById('mp-box-cards-preview');
  const label = document.getElementById('mp-box-splash-label');
  if (!splash || !box || !img) {
    onComplete?.();
    return;
  }

  mpBoxSplashActive = true;
  img.src = getSpecialAssetPath('boxFront', visualMode);
  box.classList.remove('is-open');
  preview?.classList.add('hidden');
  if (label) label.textContent = getPackSplashLabel(packs);
  splash.classList.remove('hidden', 'is-fading-out');

  setTimeout(() => {
    sound.shuffle();
    box.classList.add('is-open');
    animateUnoBoxToggle({
      boxEl: box,
      previewEl: preview,
      isOpening: true,
      onMidpoint: () => {
        img.src = getSpecialAssetPath('boxTopOpen', visualMode);
        if (preview) {
          preview.classList.remove('hidden');
          renderMpBoxCardsPreview(packs);
        }
      },
      onDone: () => {
        setTimeout(() => {
          splash.classList.add('is-fading-out');
          setTimeout(() => {
            splash.classList.add('hidden');
            splash.classList.remove('is-fading-out');
            mpBoxSplashActive = false;
            onComplete?.();
          }, 350);
        }, 750);
      },
    });
  }, 180);
}

function tallyField(fieldKey, totalPlayers) {
  const map = mpFieldVotes[fieldKey];
  const counts = new Map();
  let totalVotes = 0;
  for (const val of map.values()) {
    if (val == null || val === '') continue;
    totalVotes++;
    counts.set(val, (counts.get(val) || 0) + 1);
  }
  if (totalVotes === 0) {
    return { status: 'pending', winner: null, totalVotes: 0, totalPlayers };
  }
  let best = null;
  let max = 0;
  let isTie = false;
  for (const [val, c] of counts.entries()) {
    if (c > max) {
      max = c;
      best = val;
      isTie = false;
    } else if (c === max) {
      isTie = true;
    }
  }
  if (totalVotes >= totalPlayers && isTie) {
    map.clear();
    return { status: 'revote', winner: null, totalVotes: 0, totalPlayers, reset: true };
  }
  if (totalVotes >= totalPlayers && !isTie) {
    return { status: 'decided', winner: best, totalVotes, totalPlayers };
  }
  return { status: 'voting', winner: isTie ? null : best, isTie, totalVotes, totalPlayers };
}

function broadcastLobbyVotes() {
  if (!rtc.isHost) return;
  const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
  const totalPlayers = 1 + connectedPeers;
  const summary = {};
  const resetFields = [];
  for (const fieldKey of Object.keys(LOBBY_VOTE_FIELDS)) {
    const res = tallyField(fieldKey, totalPlayers);
    summary[fieldKey] = res;
    if (res.reset) resetFields.push(fieldKey);
  }
  applyLobbyVotesSync(summary, resetFields);
  rtc.broadcast({ type: 'lobby_votes_sync', summary, resetFields });
}

function applyLobbyVotesSync(summary, resetFields = []) {
  mpLobbyState = summary || {};
  for (const fieldKey of resetFields) {
    const cfg = LOBBY_VOTE_FIELDS[fieldKey];
    const el = cfg && document.getElementById(cfg.elId);
    if (el) el.value = '';
  }
  for (const [fieldKey, cfg] of Object.entries(LOBBY_VOTE_FIELDS)) {
    const st = mpLobbyState[fieldKey];
    const statusEl = document.getElementById(cfg.statusId);
    if (!statusEl || !st) continue;
    if (st.status === 'decided') {
      statusEl.textContent = `✓ ${st.winner} (${st.totalVotes}/${st.totalPlayers})`;
    } else if (st.status === 'revote') {
      statusEl.textContent = 'Seri! Semua pemain wajib vote ulang';
    } else if (st.status === 'voting') {
      statusEl.textContent = `${st.totalVotes}/${st.totalPlayers} suara${st.isTie ? ' (seri sementara)' : ''}`;
    } else {
      statusEl.textContent = `0/${st.totalPlayers} suara`;
    }
  }
  const chosenVar = mpLobbyState.variation?.winner;
  document.getElementById('mp-challenge-limit-field')?.classList.toggle('hidden', chosenVar !== 'challenge');
  document.getElementById('mp-partner-field')?.classList.toggle('hidden', chosenVar !== 'partners');
  updateMpValidation();
}

function resetLobbyVotes() {
  for (const [fieldKey, cfg] of Object.entries(LOBBY_VOTE_FIELDS)) {
    mpFieldVotes[fieldKey].clear();
    const el = document.getElementById(cfg.elId);
    if (el) el.value = '';
    const statusEl = document.getElementById(cfg.statusId);
    if (statusEl) statusEl.textContent = '';
  }
  mpLobbyState = {};
  mpContinueOutVotes.clear();
  mpContinueOutAgreed = false;
  const continueOutEl = document.getElementById('mp-continue-out');
  if (continueOutEl) continueOutEl.checked = false;
  const continueOutStatus = document.getElementById('mp-continue-out-status');
  if (continueOutStatus) continueOutStatus.textContent = '0/1';
}

function updateMpValidation() {
  const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
  const totalPlayers = 1 + connectedPeers;
  const msgEl = document.getElementById('mp-validation-msg');
  const startBtn = document.getElementById('btn-mp-start');

  const rawVar = mpLobbyState.variation?.winner || '';
  const requiredFields = ['packs', 'cards', 'variation', 'scoring', 'minDraw'];
  if (rawVar === 'challenge') requiredFields.push('challengeLimit');
  if (rawVar === 'partners') requiredFields.push('partnerSlot');

  const undecided = requiredFields.some((f) => mpLobbyState[f]?.status !== 'decided');
  if (undecided) {
    if (msgEl) msgEl.textContent = 'Semua pemain harus menyelesaikan vote (dan vote ulang jika seri) untuk semua pengaturan.';
    if (startBtn && rtc.isHost) startBtn.disabled = true;
    return false;
  }

  if ((rawVar === 'partners' || rawVar === 'partners_tournament_4') && totalPlayers !== 4) {
    if (msgEl) msgEl.textContent = t('mp.needPlayersForVar', { n: 4 });
    if (startBtn && rtc.isHost) startBtn.disabled = true;
    return false;
  }
  if (rawVar === 'partners_tournament_8' && totalPlayers !== 8) {
    if (msgEl) msgEl.textContent = t('mp.needPlayersForVar', { n: 8 });
    if (startBtn && rtc.isHost) startBtn.disabled = true;
    return false;
  }
  const cards = Number(mpLobbyState.cards?.winner) || 7;
  const minDraw = Number(mpLobbyState.minDraw?.winner) || 10;
  const packs = mpLobbyState.packs?.winner || 'both';
  const tableCount = rawVar === 'partners_tournament_8' ? 4 : Math.max(2, totalPlayers);
  const res = validatePackConfig(tableCount, cards, packs, minDraw);
  if (msgEl) msgEl.textContent = res.valid ? '' : res.reason;
  if (startBtn && rtc.isHost) startBtn.disabled = !res.valid || connectedPeers < 1;
  return res.valid;
}

function broadcastMicVoteState() {
  if (!rtc.isHost) return;
  const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
  const totalPlayers = 1 + connectedPeers;
  let agreedCount = 0;
  if (mpMicVotes.get('host')) agreedCount++;
  for (const [peerId, entry] of rtc.peers.entries()) {
    if (entry.connected && mpMicVotes.get(peerId)) agreedCount++;
  }
  mpAllMicAgreed = agreedCount === totalPlayers && totalPlayers >= 2;
  const statusEl = document.getElementById('mp-mic-status');
  if (statusEl) statusEl.textContent = `${agreedCount}/${totalPlayers}`;
  rtc.broadcast({ type: 'mic_vote_sync', agreedCount, totalPlayers, allAgreed: mpAllMicAgreed });
}

function broadcastContinueOutVoteState() {
  if (!rtc.isHost) return;
  const connectedPeers = Array.from(rtc.peers.values()).filter((p) => p.connected).length;
  const totalPlayers = 1 + connectedPeers;
  let agreedCount = 0;
  if (mpContinueOutVotes.get('host')) agreedCount++;
  for (const [peerId, entry] of rtc.peers.entries()) {
    if (entry.connected && mpContinueOutVotes.get(peerId)) agreedCount++;
  }
  mpContinueOutAgreed = agreedCount === totalPlayers && totalPlayers >= 2;
  const statusEl = document.getElementById('mp-continue-out-status');
  if (statusEl) statusEl.textContent = `${agreedCount}/${totalPlayers}`;
  rtc.broadcast({ type: 'continue_out_vote_sync', agreedCount, totalPlayers, allAgreed: mpContinueOutAgreed });
}

for (const [fieldKey, cfg] of Object.entries(LOBBY_VOTE_FIELDS)) {
  document.getElementById(cfg.elId)?.addEventListener('change', (e) => {
    sound.click();
    const val = String(e.target.value || '').trim();
    if (rtc.isHost) {
      if (!val) mpFieldVotes[fieldKey].delete('host');
      else mpFieldVotes[fieldKey].set('host', val);
      broadcastLobbyVotes();
    } else {
      rtc.sendToHost({ type: 'field_vote', field: fieldKey, value: val });
    }
  });
}

document.getElementById('mp-mic-agree')?.addEventListener('change', (e) => {
  const agree = Boolean(e.target.checked);
  if (rtc.isHost) {
    mpMicVotes.set('host', agree);
    broadcastMicVoteState();
  } else {
    rtc.sendToHost({ type: 'mic_vote', agree });
  }
});

document.getElementById('mp-continue-out')?.addEventListener('change', (e) => {
  const agree = Boolean(e.target.checked);
  if (rtc.isHost) {
    mpContinueOutVotes.set('host', agree);
    broadcastContinueOutVoteState();
  } else {
    rtc.sendToHost({ type: 'continue_out_vote', agree });
  }
});

document.getElementById('btn-mp-leave').addEventListener('click', () => {
  rtc.closeAll();
  engineTable2 = null;
  isMultiplayer = false;
  isMpHost = false;
  activeRoomCode = '';
  resetLobbyVotes();
  showScreen('screen-mode');
});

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

  const initialCards = Number(mpLobbyState.cards?.winner) || 7;
  const minDrawPile = Math.max(4, Number(mpLobbyState.minDraw?.winner) || 10);
  let packs = mpLobbyState.packs?.winner || 'both';
  const rawVar = mpLobbyState.variation?.winner || 'standard';
  const partnersTournament = rawVar === 'partners_tournament_4' || rawVar === 'partners_tournament_8';
  const variation = partnersTournament ? 'partners' : rawVar;
  const scoringMode = mpLobbyState.scoring?.winner || 'standard';
  const challengeLimit = Math.max(100, Number(mpLobbyState.challengeLimit?.winner) || 500);
  const check = validatePackConfig(rawVar === 'partners_tournament_8' ? 4 : players.length, initialCards, packs, minDrawPile);
  if (!check.valid) packs = 'both';

  if (rawVar === 'partners' && players.length === 4) {
    const partnerSlot = Number(mpLobbyState.partnerSlot?.winner) || 2;
    if (partnerSlot !== 2 && players[partnerSlot]) {
      const chosen = players[partnerSlot];
      const others = players.filter((_, i) => i !== 0 && i !== partnerSlot);
      players.splice(0, players.length, players[0], others[0], chosen, others[1]);
    }
  }

  isMultiplayer = true;
  isMpHost = true;
  localPlayerIndex = 0;
  engine = new UnoEngine({
    players,
    packs,
    initialCards,
    minDrawPile,
    variation,
    partnersTournament,
    scoringMode,
    challengeLimit,
    micMode: mpAllMicAgreed,
    continueAfterOut: mpContinueOutAgreed,
  });
  engineTable2 = null;
  if (partnersTournament && players.length === 8) {
    const assign = getPartnersTournamentAssignment(8, 1);
    engineTable2 = new UnoEngine({
      players: assign.tables[1].map((idx, seatIdx) => ({ ...engine.roster[idx], team: seatIdx % 2 })),
      packs,
      initialCards,
      minDrawPile,
      variation: 'partners',
      scoringMode: 'standard',
      partnersTournament: false,
      micMode: mpAllMicAgreed,
    });
    engineTable2.dealerIndex = Math.floor(Math.random() * 4);
  }
  if (mpAllMicAgreed) {
    micDetector.start().then((ok) => {
      if (!ok) {
        alert('Mode Mikrofon wajib aktif, namun izin mikrofon ditolak. Tombol UI tetap tersedia sebagai cadangan.');
      }
    }).catch(() => {});
  }
  engine.startDealerDraw();
  renderDealerDraws(engine, visualMode);
  document.getElementById('btn-dealer-next').classList.remove('hidden');
  saveSession();
  broadcastState();
  playMpBoxSplash(packs, () => {
    showScreen('screen-dealer');
  });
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
  if (engineTable2 && engine.roster?.length === 8) {
    const assign = getPartnersTournamentAssignment(8, engine.roundNumber);
    engineTable2.players = assign.tables[1].map((idx, seatIdx) => ({
      ...engine.roster[idx],
      team: seatIdx % 2,
      hand: [],
      eliminated: false,
      finishedRank: null,
      unoCalled: false,
    }));
    engineTable2.startRound();
  }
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
function getOpponentCardSlotEl(playerIndex, cardIndex) {
  if (cardIndex == null || cardIndex < 0) return null;
  return document.querySelector(
    `#opponents-row .opponent-seat[data-player-index="${playerIndex}"] .mini-card-back[data-card-index="${cardIndex}"]`
  );
}

function getPlayerTargetRect(playerIndex, cardIndex = null) {
  if (playerIndex === localPlayerIndex) {
    return document.getElementById('player-hand')?.getBoundingClientRect();
  }
  const byData = document.querySelector(`#opponents-row .opponent-seat[data-player-index="${playerIndex}"]`);
  if (byData) {
    const miniCards = byData.querySelectorAll('.opponent-hand-fan .mini-card-back');
    if (miniCards.length > 0) {
      const targetCard =
        cardIndex !== null && miniCards[cardIndex]
          ? miniCards[cardIndex]
          : miniCards[Math.floor(miniCards.length / 2)];
      const r = targetCard.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
    const fanEl = byData.querySelector('.opponent-hand-fan');
    if (fanEl) {
      const fr = fanEl.getBoundingClientRect();
      if (fr.width > 0 && fr.height > 0) return fr;
    }
    return byData.getBoundingClientRect();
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

function getOverlayCenterY() {
  const oppRect = document.getElementById('opponents-row')?.getBoundingClientRect();
  const centerRect = document.querySelector('.table-center')?.getBoundingClientRect();
  const isPortrait = window.innerHeight >= window.innerWidth;
  if (isPortrait) {
    if (centerRect && centerRect.height > 0) {
      return centerRect.top + centerRect.height / 2;
    }
    return window.innerHeight * 0.45;
  }
  if (oppRect && centerRect && centerRect.height > 0) {
    return (oppRect.bottom + centerRect.top) / 2;
  }
  return window.innerHeight * 0.34;
}

const activeOverlays = [];

function layoutActiveOverlays() {
  const visible = activeOverlays.filter((o) => !o.closing);
  if (visible.length === 0) return;
  if (visible.length === 1) {
    visible[0].setTargetX(0);
    return;
  }
  const widths = visible.map((o) =>
    Math.max(140, (o.el.offsetWidth || 180) + (o.el.classList.contains('draw-hit-overlay') ? 44 : 32))
  );
  const gap = 14;
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * (visible.length - 1);
  const maxRowW = Math.max(260, window.innerWidth - 24);
  const ratio = totalW > maxRowW ? maxRowW / totalW : 1;
  let cursor = -(totalW * ratio) / 2;
  for (let i = 0; i < visible.length; i++) {
    const slotW = widths[i] * ratio;
    visible[i].setTargetX(cursor + slotW / 2);
    cursor += slotW + gap * ratio;
  }
}

function registerOverlay(el, setTargetX) {
  const entry = { el, setTargetX, closing: false };
  activeOverlays.push(entry);
  layoutActiveOverlays();
  return entry;
}

function markOverlayClosing(entry) {
  entry.closing = true;
  const idx = activeOverlays.indexOf(entry);
  if (idx !== -1) activeOverlays.splice(idx, 1);
  layoutActiveOverlays();
}

function createDrawHitOverlay(targetName) {
  const el = document.createElement('div');
  el.className = 'draw-hit-overlay';
  el.style.top = `${getOverlayCenterY()}px`;
  el.innerHTML = `
    <svg class="overlay-svg-bg" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="hitBurstGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#dc2626" stop-opacity="0.96" />
          <stop offset="55%" stop-color="#991b1b" stop-opacity="0.96" />
          <stop offset="100%" stop-color="#0f172a" stop-opacity="0.98" />
        </linearGradient>
      </defs>
      <polygon points="14,22 52,6 88,16 128,2 162,18 194,10 182,48 198,74 176,102 140,114 102,104 62,118 28,100 4,76 18,46"
        fill="url(#hitBurstGrad)" stroke="#fef08a" stroke-width="3" stroke-linejoin="round" />
      <polygon points="24,26 56,14 90,22 126,10 156,24 182,18 172,48 186,72 168,94 138,104 102,96 64,108 36,92 14,72 26,46"
        fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" stroke-linejoin="round" />
    </svg>
  `;
  const svgEl = el.querySelector('.overlay-svg-bg');

  const countEl = document.createElement('div');
  countEl.className = 'draw-hit-count';
  el.appendChild(countEl);

  if (targetName) {
    const targetEl = document.createElement('div');
    targetEl.className = 'draw-hit-target';
    targetEl.textContent = targetName;
    el.appendChild(targetEl);
  }

  document.body.appendChild(el);

  const enterX = Math.max(360, window.innerWidth * 0.6);
  const exitX = -Math.max(360, window.innerWidth * 0.62);
  let x = enterX;
  let vx = 0;
  let targetX = 0;
  let scale = 1;
  let vScale = 0;
  let closing = false;
  let rafId = 0;
  let lastTime = performance.now();

  const overlayEntry = registerOverlay(el, (tx) => {
    if (!closing) targetX = tx;
  });

  const step = (now) => {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const posStiff = closing ? 190 : 220;
    const posDamp = closing ? 20 : 18;
    const ax = (targetX - x) * posStiff - vx * posDamp;
    vx += ax * dt;
    x += vx * dt;

    const aScale = (1 - scale) * 320 - vScale * 16;
    vScale += aScale * dt;
    scale += vScale * dt;

    el.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), -50%, 0) scale(${scale.toFixed(3)})`;

    if (closing && x < exitX) {
      el.remove();
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);

  return {
    hit(n) {
      countEl.textContent = `+${n}`;
      vScale += 6.5;
      vx -= 160;
      if (svgEl) {
        svgEl.style.transform = `rotate(${(n % 2 === 0 ? 1 : -1) * 3.5}deg)`;
      }
    },
    finish() {
      setTimeout(() => {
        closing = true;
        markOverlayClosing(overlayEntry);
        targetX = -Math.max(420, window.innerWidth * 0.72);
        vx = 180;
      }, 260);
    },
  };
}

function showSideOverlay({ title, subtitle = '', accentColor = '#f59e0b', holdMs = 1150 }) {
  const el = document.createElement('div');
  el.className = 'action-side-overlay';
  el.style.top = `${getOverlayCenterY()}px`;
  el.style.setProperty('--overlay-accent', accentColor);
  el.innerHTML = `
    <svg class="overlay-svg-bg" viewBox="0 0 280 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="24,6 276,6 256,94 4,94"
        fill="rgba(15, 23, 42, 0.94)" stroke="${accentColor}" stroke-width="3" stroke-linejoin="round" />
      <polygon points="10,16 26,16 14,84 0,84" fill="${accentColor}" opacity="0.92" />
      <polygon points="262,14 272,14 260,86 250,86" fill="${accentColor}" opacity="0.55" />
    </svg>
  `;

  const titleEl = document.createElement('div');
  titleEl.className = 'action-side-title';
  titleEl.textContent = title;
  el.appendChild(titleEl);

  if (subtitle) {
    const subEl = document.createElement('div');
    subEl.className = 'action-side-subtitle';
    subEl.textContent = subtitle;
    el.appendChild(subEl);
  }

  document.body.appendChild(el);

  const enterX = Math.max(380, window.innerWidth * 0.62);
  const exitX = -Math.max(360, window.innerWidth * 0.62);
  let x = enterX;
  let vx = 0;
  let targetX = 0;
  let scale = 0.88;
  let vScale = 4.5;
  let closing = false;
  let lastTime = performance.now();

  const overlayEntry = registerOverlay(el, (tx) => {
    if (!closing) targetX = tx;
  });

  const step = (now) => {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    const posStiff = closing ? 190 : 220;
    const posDamp = closing ? 20 : 18;
    const ax = (targetX - x) * posStiff - vx * posDamp;
    vx += ax * dt;
    x += vx * dt;

    const aScale = (1 - scale) * 300 - vScale * 16;
    vScale += aScale * dt;
    scale += vScale * dt;

    el.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), -50%, 0) scale(${scale.toFixed(3)})`;

    if (closing && x < exitX) {
      el.remove();
      return;
    }
    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);

  setTimeout(() => {
    closing = true;
    markOverlayClosing(overlayEntry);
    targetX = -Math.max(440, window.innerWidth * 0.72);
    vx = 160;
  }, holdMs);
}

function announceActionCard(card, actorIndex, chosenColor, skippedVictimIndex) {
  if (!card) return;
  if (card.type === 'skip') {
    sound.skip();
    const victimIdx =
      skippedVictimIndex ??
      (actorIndex != null && typeof engine?._nextActiveIndex === 'function'
        ? engine._nextActiveIndex(actorIndex, 1)
        : null);
    const targetName = victimIdx != null ? engine.players[victimIdx]?.name : '';
    showSideOverlay({
      title: t('overlay.skip'),
      subtitle: targetName || '',
      accentColor: COLOR_HEX[card.color] || '#f59e0b',
    });
  } else if (card.type === 'reverse') {
    sound.reverse();
    showSideOverlay({
      title: t('overlay.reverse'),
      subtitle: engine.direction === 1 ? t('overlay.cw') : t('overlay.ccw'),
      accentColor: COLOR_HEX[card.color] || '#38bdf8',
    });
  } else if (card.type === 'wild') {
    sound.wild();
    const col = chosenColor || engine.activeColor;
    showSideOverlay({
      title: t('overlay.wild'),
      subtitle: getColorLabel(col),
      accentColor: COLOR_HEX[col] || '#a855f7',
    });
  }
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
    const targetName = engine?.players?.[targetPlayerIndex]?.name || '';
    const hitOverlay = createDrawHitOverlay(targetName);
    let drawnSoFar = 0;
    const items = Array.from({ length: count }, () => ({ toRect, arcHeight: 55 }));
    animateDealSequence({
      items,
      imgSrc: getSpecialAssetPath('cardBack', visualMode),
      fromRect: drawRect,
      staggerMs: 130,
      onEachLaunch: () => {
        drawnSoFar += 1;
        hitOverlay.hit(drawnSoFar);
        sound.penaltyHit(drawnSoFar);
        sound.drawCard();
      },
      onAllLand: () => {
        hitOverlay.finish();
        onDone?.();
      },
    });
  });
}

function animateInitialDiscard(onDone) {
  const topCard = engine?.getTopDiscard();
  const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
  if (!topCard || !drawRect || !discardRect) {
    onDone?.();
    return;
  }
  const pose = getCardRestPose(topCard.id);
  const toRect = {
    left: discardRect.left + pose.dx,
    top: discardRect.top + pose.dy,
    width: discardRect.width,
    height: discardRect.height,
  };
  sound.playCard();
  animateCardDrawAndFlip({
    backImgSrc: getSpecialAssetPath('cardBack', visualMode),
    frontImgSrc: getCardAssetPath(topCard, visualMode),
    fromRect: drawRect,
    toRect,
    arcHeight: 65,
    onComplete: () => onDone?.(),
  });
}

function animateRoundDeal(onDone) {
  clearTimeout(botTimer);
  const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  const discardStackEl = document.getElementById('discard-pile-stack');
  if (discardStackEl) discardStackEl.style.visibility = 'hidden';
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
    if (discardStackEl) discardStackEl.style.visibility = '';
    onDone?.();
    return;
  }
  animateDealSequence({
    items,
    imgSrc: getSpecialAssetPath('cardBack', visualMode),
    fromRect: drawRect,
    staggerMs: 65,
    onEachLaunch: () => sound.drawCard(),
    onAllLand: () => {
      animateInitialDiscard(() => {
        if (discardStackEl) discardStackEl.style.visibility = '';
        onDone?.();
      });
    },
  });
}

let botTimer2 = null;

function scheduleTable2Bots() {
  if (!isMultiplayer || !isMpHost || !engineTable2) return;
  if (engineTable2.phase === 'round_over' || engineTable2.phase === 'match_over') return;
  clearTimeout(botTimer2);

  if (engineTable2.phase === 'awaiting_first_wild_color') {
    const idx = engineTable2.currentPlayerIndex;
    const p = engineTable2.players[idx];
    if (p?.isBot || p?.disconnected) {
      botTimer2 = setTimeout(() => {
        const chosen = BotAI.pickBestColor(p.hand, engineTable2.availableColors);
        engineTable2.chooseFirstWildColor(idx, chosen);
        broadcastState();
        scheduleTable2Bots();
      }, 700);
    }
    return;
  }

  if (engineTable2.phase === 'awaiting_wild4_challenge') {
    const challenger = engineTable2.players[engineTable2.pendingWild4?.challengerIndex];
    if (challenger?.isBot || challenger?.disconnected) {
      botTimer2 = setTimeout(() => {
        const challenge = BotAI.decideWild4Challenge(challenger.botDifficulty);
        engineTable2.respondToWild4(challenge);
        broadcastState();
        scheduleTable2Bots();
      }, 800);
    }
    return;
  }

  if (engineTable2.phase === 'playing') {
    const idx = engineTable2.currentPlayerIndex;
    const active = engineTable2.players[idx];
    if (active?.isBot || active?.disconnected) {
      botTimer2 = setTimeout(() => {
        if (!engineTable2 || engineTable2.phase !== 'playing' || engineTable2.currentPlayerIndex !== idx) return;
        if (engineTable2.catchWindow && engineTable2.catchWindow.targetIndex !== idx && Math.random() < 0.65) {
          engineTable2.catchPlayer(idx, engineTable2.catchWindow.targetIndex);
        }
        const dec = BotAI.decideTurn(engineTable2, idx);
        if (dec.action === 'play') {
          if (active.hand.length === 2 && BotAI.shouldCallUno(active.botDifficulty)) {
            engineTable2.callUno(idx);
          }
          engineTable2.playCard(idx, dec.cardId, dec.chosenColor);
        } else if (dec.action === 'draw') {
          engineTable2.drawCard(idx);
        } else {
          engineTable2.passTurn(idx);
        }
        if (engineTable2.phase === 'round_over' && engine.roster) {
          const s2 = engineTable2.lastRoundSummary;
          if (s2 && !s2.syncedToRoster) {
            s2.syncedToRoster = true;
            const winTeam = engineTable2.players[s2.winnerIndex].team;
            engineTable2.players.forEach((p) => {
              if (p.team === winTeam) {
                const rp = engine.roster.find((r) => r.id === p.id);
                if (rp) rp.score = p.score;
              }
            });
          }
          if (engine.phase === 'round_over' || engine.phase === 'match_over') {
            showRoundSummary();
          }
        }
        broadcastState();
        scheduleTable2Bots();
      }, 750);
    }
  }
}

function refreshTable() {
  if (!engine) return;
  if (engine.pendingReshuffleCount > 0) {
    maybeAnimateReshuffle(() => refreshTable());
    return;
  }
  renderGameTable(engine, localPlayerIndex, visualMode, handleHumanPlayCard, handleReorderCard);
  scheduleTable2Bots();
  const hudRoomBtn = document.getElementById('hud-room-code');
  if (hudRoomBtn) {
    const code = rtc.roomCode || activeRoomCode;
    if (isMultiplayer && code) {
      hudRoomBtn.textContent = code;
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

  const summaryDlg = document.getElementById('dlg-round-summary');
  if (summaryDlg?.open) {
    summaryDlg.close();
  }

  if (engine.phase === 'awaiting_first_wild_color') {
    const idx = engine.currentPlayerIndex;
    if (idx === localPlayerIndex) {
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
          if (isMultiplayer && !isMpHost) {
            rtc.sendToHost({ type: 'action', action: 'first_wild_color', chosenColor: col });
            return;
          }
          engine.chooseFirstWildColor(localPlayerIndex, col);
          refreshTable();
        });
        grid.appendChild(btn);
      });
      const dlg = document.getElementById('dlg-color-picker');
      if (!dlg.open) dlg.showModal();
    } else if (!isMultiplayer || isMpHost) {
      const p = engine.players[idx];
      if (p?.isBot || p?.disconnected) {
        clearTimeout(botTimer);
        botTimer = setTimeout(() => {
          const chosen = BotAI.pickBestColor(p.hand, engine.availableColors);
          engine.chooseFirstWildColor(idx, chosen);
          sound.wild();
          refreshTable();
        }, 700);
      }
    }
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
          if (res.challenged && res.guilty) {
            sound.guilty();
            showSideOverlay({
              title: t('overlay.guilty'),
              subtitle: t('overlay.challengedBy', {
                challenger: challenger.name,
                offender: engine.players[offenderIndex]?.name || '',
              }),
              accentColor: '#ef4444',
              holdMs: 1500,
            });
          } else if (res.challenged && !res.guilty) {
            sound.innocent();
            showSideOverlay({
              title: t('overlay.innocent'),
              subtitle: t('overlay.challengeFailedBy', { challenger: challenger.name }),
              accentColor: '#22c55e',
              holdMs: 1500,
            });
          }
          const target = res.challenged && res.guilty ? offenderIndex : challengerIndex;
          const count = res.challenged && !res.guilty ? 6 : 4;
          animateMultiDraw(target, count, () => refreshTable());
        }, 900);
      }
    }
    return;
  }

  if ((!isMultiplayer || isMpHost) && engine.phase === 'playing' && engine.currentPlayerIndex !== localPlayerIndex) {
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
    showSideOverlay({
      title: t('overlay.caughtUno'),
      subtitle: t('overlay.caughtUnoSub', {
        catcher: bot.name,
        target: engine.players[caughtIdx]?.name || '',
      }),
      accentColor: '#ef4444',
      holdMs: 1500,
    });
    animateMultiDraw(caughtIdx, 2, () => refreshTable());
    return;
  }

  const decision = BotAI.decideTurn(engine, botIndex);
  const drawRect = document.getElementById('draw-pile-stack')?.getBoundingClientRect();
  const discardRect = document.getElementById('discard-pile-stack')?.getBoundingClientRect();
  const seatEl =
    document.querySelector(`#opponents-row .opponent-seat[data-player-index="${botIndex}"]`) ||
    document.querySelectorAll('#opponents-row .opponent-seat')[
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
    const skipVictim = playedCard?.type === 'skip' ? engine._nextActiveIndex(botIndex, 1) : null;
    if (bot.hand.length === 2 && BotAI.shouldCallUno(bot.botDifficulty)) {
      engine.callUno(botIndex);
      sound.uno();
    }
    const playRes = engine.playCard(botIndex, decision.cardId, decision.chosenColor);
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
          announceActionCard(playedCard, botIndex, decision.chosenColor, skipVictim);
          if (playRes?.playerFinished) {
            sound.win();
            showSideOverlay({
              title: t('overlay.finishedRank', { rank: playRes.rank }),
              subtitle: bot.name,
              accentColor: '#22c55e',
              holdMs: 1500,
            });
          }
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
      lastAnimatedDiscardId = card.id;
      if (cardEl) {
        cardEl.style.opacity = '0';
        cardEl.style.visibility = 'hidden';
        cardEl.style.pointerEvents = 'none';
      }
      animateCardFlight({
        imgSrc: getCardAssetPath(card, visualMode),
        fromRect,
        toRect: targetRect,
        startRot,
        targetRot,
        arcHeight,
      });
      return;
    }
    const draw2Victim = card.type === 'draw2' ? engine._nextActiveIndex(localPlayerIndex, 1) : null;
    const skipVictim = card.type === 'skip' ? engine._nextActiveIndex(localPlayerIndex, 1) : null;
    const playRes = engine.playCard(localPlayerIndex, card.id, chosenColor);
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
        announceActionCard(card, localPlayerIndex, chosenColor, skipVictim);
        if (playRes?.playerFinished) {
          sound.win();
          showSideOverlay({
            title: t('overlay.finishedRank', { rank: playRes.rank }),
            subtitle: engine.players[localPlayerIndex]?.name || '',
            accentColor: '#22c55e',
            holdMs: 1500,
          });
        }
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
    showSideOverlay({
      title: t('overlay.caughtUno'),
      subtitle: t('overlay.caughtUnoSub', {
        catcher: engine.players[localPlayerIndex]?.name || '',
        target: engine.players[caughtIdx]?.name || '',
      }),
      accentColor: '#ef4444',
      holdMs: 1500,
    });
    animateMultiDraw(caughtIdx, 2, () => refreshTable());
  }
});

function openWild4Dialog() {
  const { offenderIndex } = engine.pendingWild4;
  isWild4RevealOpen = false;
  pendingWild4Continue = null;
  document.getElementById('wild4-title').textContent = t('wild4.title');
  document.getElementById('wild4-desc').textContent = t('wild4.desc', {
    name: engine.players[offenderIndex].name,
    color: getColorLabel(engine.pendingWild4.chosenColor || engine.activeColor),
    prevColor: getColorLabel(engine.pendingWild4.previousColor),
  });
  document.getElementById('wild4-reveal-label').classList.add('hidden');
  const revealHand = document.getElementById('wild4-reveal-hand');
  revealHand.classList.add('hidden');
  revealHand.innerHTML = '';
  document.getElementById('btn-wild4-accept').classList.remove('hidden');
  document.getElementById('btn-wild4-challenge').classList.remove('hidden');
  document.getElementById('btn-wild4-continue').classList.add('hidden');
  const dlg = document.getElementById('dlg-wild4-challenge');
  if (!dlg.open) dlg.showModal();
}

function showWild4Reveal({ offenderName, cards, previousColor, guilty, onContinue }) {
  isWild4RevealOpen = true;
  pendingWild4Continue = onContinue;
  const prevColorLabel = getColorLabel(previousColor);
  document.getElementById('wild4-title').textContent = t('wild4.revealTitle');
  document.getElementById('wild4-desc').textContent = t(
    guilty ? 'wild4.revealGuilty' : 'wild4.revealInnocent',
    { name: offenderName, prevColor: prevColorLabel }
  );
  const labelEl = document.getElementById('wild4-reveal-label');
  labelEl.textContent = t('wild4.revealHandLabel', {
    name: offenderName,
    prevColor: prevColorLabel,
  });
  labelEl.classList.remove('hidden');

  const revealHand = document.getElementById('wild4-reveal-hand');
  revealHand.innerHTML = cards
    .map((card) => {
      const isGuiltyCard = card.color === previousColor;
      const src = getCardAssetPath(card, visualMode);
      const alt = formatCardLabel(card);
      return `<div class="wild4-reveal-card${isGuiltyCard ? ' is-guilty' : ''}"><img src="${src}" alt="${alt}" /></div>`;
    })
    .join('');
  revealHand.classList.remove('hidden');

  document.getElementById('btn-wild4-accept').classList.add('hidden');
  document.getElementById('btn-wild4-challenge').classList.add('hidden');
  document.getElementById('btn-wild4-continue').classList.remove('hidden');

  const dlg = document.getElementById('dlg-wild4-challenge');
  if (!dlg.open) dlg.showModal();
}

function finishWild4Reveal() {
  const dlg = document.getElementById('dlg-wild4-challenge');
  if (dlg.open) dlg.close();
  isWild4RevealOpen = false;
  const cb = pendingWild4Continue;
  pendingWild4Continue = null;
  if (cb) cb();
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
  const pending = engine.pendingWild4;
  const offenderIndex = pending?.offenderIndex ?? localPlayerIndex;
  const challengerIndex = pending?.challengerIndex ?? localPlayerIndex;
  const previousColor = pending?.previousColor;
  const wasIllegal = pending?.wasIllegal;
  const offenderName = engine.players[offenderIndex]?.name || '';
  const revealedCards = [...(engine.players[offenderIndex]?.hand || [])];

  sound.catch();
  if (isMultiplayer && !isMpHost) {
    rtc.sendToHost({ type: 'action', action: 'wild4', challenge: true });
    if (wasIllegal) sound.guilty();
    else sound.innocent();
    showWild4Reveal({
      offenderName,
      cards: revealedCards,
      previousColor,
      guilty: Boolean(wasIllegal),
      onContinue: () => refreshTable(),
    });
    return;
  }
  const res = engine.respondToWild4(true);
  if (res.guilty) sound.guilty();
  else sound.innocent();
  const target = res.guilty ? offenderIndex : challengerIndex;
  const count = res.guilty ? 4 : 6;
  showWild4Reveal({
    offenderName,
    cards: revealedCards,
    previousColor,
    guilty: Boolean(res.guilty),
    onContinue: () => animateMultiDraw(target, count, () => refreshTable()),
  });
});

document.getElementById('btn-wild4-continue').addEventListener('click', () => {
  finishWild4Reveal();
});

document.getElementById('dlg-wild4-challenge').addEventListener('cancel', (e) => {
  if (isWild4RevealOpen) {
    e.preventDefault();
    finishWild4Reveal();
  }
});

// Keyboard shortcut: 'U' to call UNO!
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.toLowerCase() !== 'u') return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (document.querySelector('dialog[open]')) return;
  const gameScreen = document.getElementById('screen-game');
  if (!gameScreen || gameScreen.classList.contains('hidden')) return;
  const btnUno = document.getElementById('btn-call-uno');
  if (btnUno && !btnUno.classList.contains('hidden') && !btnUno.disabled) {
    e.preventDefault();
    btnUno.click();
  }
});

// Landing screen background music (starts on first interaction while on #screen-landing)
function syncLandingBgm() {
  const landing = document.getElementById('screen-landing');
  if (landing && !landing.classList.contains('hidden')) {
    sound.startLandingBgm();
  } else {
    sound.stopLandingBgm();
  }
}

const landingEl = document.getElementById('screen-landing');
if (landingEl) {
  new MutationObserver(syncLandingBgm).observe(landingEl, {
    attributes: true,
    attributeFilter: ['class'],
  });
}
window.addEventListener('pointerdown', syncLandingBgm, { once: true });
window.addEventListener('keydown', syncLandingBgm, { once: true });
syncLandingBgm();

function showRoundSummary() {
  const s = engine.lastRoundSummary;
  if (!s) return;
  sound.win();

  if (engine.config.partnersTournament && engine.roster?.length === 8 && !s.table2Summary) {
    if (engineTable2) {
      const s2 = engineTable2.lastRoundSummary;
      if (s2) {
        const winTeam = engineTable2.players[s2.winnerIndex]?.team;
        const winners = engineTable2.players.filter((p) => p.team === winTeam);
        s.table2Summary = {
          tableNumber: 2,
          winnerName: s2.winnerName,
          teamNames: winners.map((p) => p.name),
          pointsEarned: winners[0]?.score || 0,
        };
      }
    } else {
      const assign = getPartnersTournamentAssignment(8, engine.roundNumber);
      s.table2Summary = simulateParallelTableRound(engine.roster, assign.tables[1], engine.config, BotAI);
      if (engine.roundNumber >= engine.tournamentTotalRounds) {
        const top = [...engine.roster].sort((a, b) => b.score - a.score)[0];
        s.matchWinner = top.name;
        engine.phase = 'match_over';
      }
    }
  }

  document.getElementById('summary-title').textContent = s.matchWinner
    ? `${t('summary.matchOver')} ${t('summary.winner', { name: s.matchWinner })}`
    : `${t('summary.roundOver', { n: s.roundNumber })} — ${s.winnerName}`;
  const bodyParts = [];
  if (s.newlyEliminated.length) bodyParts.push(t('summary.eliminated', { names: s.newlyEliminated.join(', ') }));
  if (s.table2Summary) {
    bodyParts.push(
      t('summary.table2Result', {
        winner: s.table2Summary.winnerName,
        team: s.table2Summary.teamNames.join(' & '),
        pts: s.table2Summary.pointsEarned,
      })
    );
  }
  document.getElementById('summary-body').textContent = bodyParts.join(' • ');

  if (engine.config.partnersTournament && engine.roster) {
    const sorted = [...engine.roster].sort((a, b) => b.score - a.score);
    document.getElementById('summary-scores').innerHTML =
      `<div style="font-weight:700;margin-bottom:6px;">${t('summary.tournamentStandings')}</div>` +
      sorted
        .map((p, i) => `<div>#${i + 1} <strong>${p.name}</strong>: ${p.score} ${t('common.pts')}</div>`)
        .join('');
  } else {
    document.getElementById('summary-scores').innerHTML = engine.players
      .map((p, idx) => {
        const rankIdx = s.finishOrder?.indexOf(idx) ?? -1;
        const rankBadge = rankIdx !== -1 ? ` (#${rankIdx + 1})` : '';
        return `<div><strong>${p.name}${rankBadge}</strong>: ${p.score} ${t('common.pts')} ${p.eliminated ? '❌' : ''}</div>`;
      })
      .join('');
  }
  const nextBtn = document.getElementById('btn-next-round');
  const waitingTable2 = Boolean(
    isMultiplayer &&
      isMpHost &&
      engineTable2 &&
      engineTable2.phase !== 'round_over' &&
      engineTable2.phase !== 'match_over'
  );
  if (waitingTable2) {
    document.getElementById('summary-body').textContent = [
      ...bodyParts,
      'Menunggu Meja 2 menyelesaikan ronde...',
    ].join(' • ');
  }
  nextBtn.disabled = waitingTable2;
  nextBtn.textContent = s.matchWinner
    ? t('summary.backToMenu')
    : t('summary.nextRound');
  nextBtn.classList.toggle('hidden', isMultiplayer && !isMpHost && !s.matchWinner);
  if (!document.getElementById('dlg-round-summary').open) {
    document.getElementById('dlg-round-summary').showModal();
  }
}

document.getElementById('btn-next-round').addEventListener('click', () => {
  lastAnimatedDiscardId = null;
  document.getElementById('dlg-round-summary').close();
  if (engine.phase === 'match_over') {
    engine = null;
    engineTable2 = null;
    isMultiplayer = false;
    isMpHost = false;
    activeRoomCode = '';
    clearSession();
    micDetector.stop();
    showScreen('screen-landing');
  } else {
    engine.startRound();
    if (engineTable2 && engine.roster?.length === 8) {
      const assign = getPartnersTournamentAssignment(8, engine.roundNumber);
      engineTable2.players = assign.tables[1].map((idx, seatIdx) => ({
        ...engine.roster[idx],
        team: seatIdx % 2,
        hand: [],
        eliminated: false,
        finishedRank: null,
        unoCalled: false,
      }));
      engineTable2.startRound();
    }
    broadcastState();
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
  const code = rtc.roomCode || activeRoomCode;
  if (!code) return;
  await navigator.clipboard?.writeText(code);
  flashButtonText(e.currentTarget, t('mp.codeCopied'));
});

document.getElementById('btn-toggle-log').addEventListener('click', () => {
  sound.click();
  document.getElementById('game-log').classList.toggle('hidden');
});

document.getElementById('btn-game-quit').addEventListener('click', () => {
  clearTimeout(botTimer);
  engine = null;
  engineTable2 = null;
  isMultiplayer = false;
  isMpHost = false;
  activeRoomCode = '';
  clearSession();
  micDetector.stop();
  rtc.closeAll();
  showScreen('screen-landing');
});

window.addEventListener('beforeunload', () => saveSession());

applyTranslations();
restoreSession();

const savedPlayerName = localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || '';
['sp-name', 'mp-name'].forEach((id) => {
  const input = document.getElementById(id);
  if (!input) return;
  input.value = savedPlayerName;
  input.addEventListener('input', (e) => {
    const val = e.target.value;
    try {
      localStorage.setItem(PLAYER_NAME_STORAGE_KEY, val);
    } catch {
      // Ignore storage errors
    }
    const otherId = id === 'sp-name' ? 'mp-name' : 'sp-name';
    const otherInput = document.getElementById(otherId);
    if (otherInput && otherInput.value !== val) {
      otherInput.value = val;
    }
  });
});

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
