/**
 * UNO Digital Edition — UI Rendering Helpers
 */

import {
  COLOR_HEX,
  getCardAssetPath,
  getSpecialAssetPath,
  formatCardLabel,
} from './config.js?v=23';
import { getPartnersTournamentAssignment } from './engine.js';
import { getColorLabel, t } from './i18n.js?v=2';
import { getCardRestPose, attachCardDragPhysics, clearActiveCardDrag } from './physics.js?v=19';

export function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach((el) => {
    el.classList.toggle('hidden', el.id !== screenId);
  });
}

export function renderRulesTab(tab, visualMode = 'vector') {
  document.querySelectorAll('#dlg-rules [data-rule-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.ruleTab === tab);
  });
  const container = document.getElementById('rules-content');
  if (!container) return;

  if (tab === 'basics') {
    container.innerHTML = t('rules.basicsHtml');
  } else if (tab === 'actions') {
    container.innerHTML = t('rules.actionsHtml');
  } else {
    const pages = ['guideCover', 'guidePage2', 'guidePage3', 'guidePage4'];
    container.innerHTML = `
      <div class="guide-gallery">
        ${pages
          .map((key) => `<img src="${getSpecialAssetPath(key, visualMode)}" alt="${key}" loading="lazy" />`)
          .join('')}
      </div>
    `;
  }
}

export function renderDealerDraws(engine, visualMode) {
  const grid = document.getElementById('dealer-cards-grid');
  const status = document.getElementById('dealer-status');
  grid.innerHTML = '';

  for (const d of engine.dealerDraws) {
    const p = engine.players[d.playerIndex];
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;';
    wrap.innerHTML = `
      <strong>${p.name}</strong>
      <div class="uno-card">
        <img src="${getCardAssetPath(d.card, visualMode)}" alt="${formatCardLabel(d.card)}" />
      </div>
      <span style="font-size:0.82rem;color:var(--text-muted);">${d.points} ${t('common.pts')}</span>
    `;
    grid.appendChild(wrap);
  }

  const res = engine.resolveDealerDraw(true);
  if (res.tiedIndices.length > 0) {
    const names = res.tiedIndices.map((i) => engine.players[i].name).join(', ');
    status.textContent = t('dealer.tie', { names });
  } else {
    status.textContent = t('dealer.winner', { name: engine.players[res.dealerIndex].name });
  }
  return res;
}

export function renderGameTable(engine, localPlayerIndex, visualMode, onPlayCard, onReorderCard) {
  const topDiscard = engine.getTopDiscard();
  const isTournament = Boolean(engine.config.partnersTournament && engine.roster);
  const assign = isTournament
    ? getPartnersTournamentAssignment(engine.roster.length, engine.roundNumber)
    : null;
  document.getElementById('hud-round').textContent = isTournament
    ? `${t('game.round', { n: engine.roundNumber })}/${assign.totalRounds}`
    : t('game.round', { n: engine.roundNumber });
  document.getElementById('hud-variation').textContent = isTournament
    ? t(engine.roster.length === 8 ? 'game.varPartnersT8' : 'game.varPartnersT4', { phase: assign.phase })
    : engine.config.variation === 'partners'
      ? t('game.varPartners')
      : engine.config.variation === 'challenge'
      ? t('game.varChallenge', { limit: engine.config.challengeLimit })
      : engine.isTwoPlayerRules
      ? t('game.var2p')
      : t('game.varStandard');

  document.getElementById('hud-draw-count').textContent = String(engine.drawPile.length);

  const drawStackEl = document.getElementById('draw-pile-stack');
  if (drawStackEl) {
    drawStackEl.innerHTML = '';
    const layers = engine.drawPile.length === 0 ? 0 : Math.min(12, Math.max(1, Math.ceil(engine.drawPile.length / 8)));
    const backSrc = getSpecialAssetPath('cardBack', visualMode);
    for (let i = 0; i < layers; i++) {
      const layer = document.createElement('div');
      layer.className = 'uno-card pile-layer';
      layer.style.transform = `translate(${(-i * 0.4).toFixed(1)}px, ${(-i * 1.2).toFixed(1)}px)`;
      layer.innerHTML = `<img src="${backSrc}" alt="Draw Pile" />`;
      drawStackEl.appendChild(layer);
    }
  }

  const discardStackEl = document.getElementById('discard-pile-stack');
  if (discardStackEl) {
    discardStackEl.innerHTML = '';
    const visibleDiscard = engine.discardPile.slice(-8);
    visibleDiscard.forEach((c) => {
      const pose = getCardRestPose(c.id);
      const layer = document.createElement('div');
      layer.className = 'uno-card pile-layer';
      layer.style.transform = `translate(${pose.dx}px, ${pose.dy}px) rotate(${pose.rot}deg)`;
      layer.innerHTML = `<img src="${getCardAssetPath(c, visualMode)}" alt="${formatCardLabel(c)}" />`;
      discardStackEl.appendChild(layer);
    });
  }

  const dot = document.getElementById('hud-color-dot');
  dot.style.background = COLOR_HEX[engine.activeColor] || '#fff';
  document.getElementById('hud-color-name').textContent = engine.activeColor
    ? getColorLabel(engine.activeColor).toUpperCase()
    : 'WILD';
  document.getElementById('hud-direction').textContent = engine.direction === 1 ? t('game.dirCW') : t('game.dirCCW');

  const currentPlayer = engine.players[engine.currentPlayerIndex];
  const isMyTurn = engine.phase === 'playing' && engine.currentPlayerIndex === localPlayerIndex;
  document.getElementById('hud-turn-label').textContent = isMyTurn
    ? t('game.yourTurn')
    : t('game.otherTurn', { name: currentPlayer?.name || '' });

  // Opponents (circular clockwise order from local player so partner sits across in 4P)
  const oppRow = document.getElementById('opponents-row');
  oppRow.innerHTML = '';
  const isPartners = engine.config.variation === 'partners';
  oppRow.classList.toggle('partners-layout', isPartners);
  const backSrc = getSpecialAssetPath('cardBack', visualMode);
  const totalPlayers = engine.players.length;
  const partnerIdx = (localPlayerIndex + Math.floor(totalPlayers / 2)) % totalPlayers;
  const localTeam = engine.players[localPlayerIndex]?.team;

  const buildSeat = (idx) => {
    const p = engine.players[idx];
    const isPartner = isPartners && idx === partnerIdx;
    const seat = document.createElement('div');
    seat.className = 'opponent-seat';
    seat.dataset.playerIndex = String(idx);
    if (isPartner) seat.classList.add('is-partner');
    else if (isPartners) seat.classList.add('is-opposing-team');
    if (idx === engine.currentPlayerIndex && engine.phase === 'playing') seat.classList.add('active-turn');
    if (p.eliminated) seat.classList.add('eliminated');
    if (p.disconnected) seat.classList.add('is-disconnected');

    const fanCards = p.hand
      .map((_, i) => {
        const mid = (p.hand.length - 1) / 2;
        const angle = ((i - mid) * 3.5).toFixed(1);
        return `<div class="mini-card-back" data-card-index="${i}" style="transform: rotate(${angle}deg)"><img src="${backSrc}" alt="Card" /></div>`;
      })
      .join('');

    seat.innerHTML = `
      <div class="seat-name">
        ${isPartner ? '<span class="partner-icon" title="Partner">🤝</span> ' : ''}${p.name}
        ${p.finishedRank != null ? `<span class="badge badge-partner">#${p.finishedRank}</span>` : ''}
        ${p.isBot ? '<span class="badge badge-bot">BOT</span>' : ''}
        ${p.disconnected ? `<span class="badge badge-disconnected">${t('game.disconnectedBot')}</span>` : ''}
        ${p.unoCalled && p.hand.length === 1 ? '<span class="badge badge-uno">UNO</span>' : ''}
      </div>
      <div class="opponent-hand-fan">${fanCards}</div>
      <div class="seat-meta">${t('game.seatMeta', { cards: p.hand.length, score: p.score })}</div>
    `;
    return seat;
  };

  if (isPartners) {
    const teamGroups = new Map();
    for (let offset = 1; offset < totalPlayers; offset++) {
      const idx = (localPlayerIndex + offset) % totalPlayers;
      const teamKey = engine.players[idx].team ?? idx;
      if (!teamGroups.has(teamKey)) teamGroups.set(teamKey, []);
      teamGroups.get(teamKey).push(idx);
    }
    teamGroups.forEach((indices, teamKey) => {
      const groupEl = document.createElement('div');
      groupEl.className = `team-group ${teamKey === localTeam ? 'is-partner-group' : 'is-opposing-team'}`;
      indices.forEach((idx) => groupEl.appendChild(buildSeat(idx)));
      oppRow.appendChild(groupEl);
    });
  } else {
    for (let offset = 1; offset < totalPlayers; offset++) {
      const idx = (localPlayerIndex + offset) % totalPlayers;
      oppRow.appendChild(buildSeat(idx));
    }
  }

  const activeSeat = oppRow.querySelector('.opponent-seat.active-turn');
  activeSeat?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

  // Local player dock
  const localPlayer = engine.players[localPlayerIndex];
  document.querySelector('.player-dock')?.classList.toggle('is-partner-team', isPartners);
  document.getElementById('hud-player-name').textContent = localPlayer.name;
  document.getElementById('hud-player-score').textContent = String(localPlayer.score);

  const passBtn = document.getElementById('btn-pass-turn');
  passBtn.classList.toggle('hidden', !(isMyTurn && engine.drawnCardId));

  const catchBtn = document.getElementById('btn-catch-uno');
  const canCatch =
    engine.catchWindow &&
    engine.catchWindow.targetIndex !== localPlayerIndex &&
    engine.players[engine.catchWindow.targetIndex]?.hand.length === 1;
  catchBtn.classList.toggle('hidden', !canCatch);

  const handEl = document.getElementById('player-hand');
  clearActiveCardDrag();
  handEl.innerHTML = '';
  localPlayer.hand.forEach((card, idx) => {
    const playable = isMyTurn && engine.canPlayCard(localPlayerIndex, card.id);
    const cardDiv = document.createElement('div');
    cardDiv.className = `uno-card ${playable ? 'playable' : 'unplayable'}`;
    cardDiv.title = formatCardLabel(card);
    cardDiv.innerHTML = `<img src="${getCardAssetPath(card, visualMode)}" alt="${formatCardLabel(card)}" />`;
    attachCardDragPhysics(cardDiv, {
      imgSrc: getCardAssetPath(card, visualMode),
      playable,
      index: idx,
      getDropTargetEl: () => document.getElementById('discard-pile-stack'),
      getHandEl: () => handEl,
      onPlay: (el, releaseRect) => onPlayCard(card, el, releaseRect),
      onReorder: (fromIdx, toIdx) => onReorderCard?.(fromIdx, toIdx),
    });
    handEl.appendChild(cardDiv);
  });

  // Logs
  const logBox = document.getElementById('game-log');
  logBox.innerHTML = engine.logs.slice(0, 8).map((l) => `<div>• ${l.msg}</div>`).join('');
}
