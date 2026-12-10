/**
 * UNO Digital Edition — "Number 1 for Family Fun!"
 * Pure Game State Machine & Official Rules Arbiter
 */

import {
  createDeck,
  getCardPoints,
  getAvailableColors,
  formatCardLabel,
} from './config.js';
import { getColorLabel, t } from './i18n.js?v=2';

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Validates whether 1 pack (54 cards) is sufficient or if 2 packs (108 cards) are required.
 */
export function validatePackConfig(playerCount, initialCards = 7, packs = 'both', minDrawPile = 10) {
  const needed = playerCount * initialCards + 1 + minDrawPile;
  if (packs !== 'both' && needed > 54) {
    return {
      valid: false,
      requiredPacks: 'both',
      needed,
      available: 54,
      reason: t('err.pack1NotEnough', {
        players: playerCount,
        cards: initialCards,
        minDraw: minDrawPile,
        needed,
      }),
    };
  }
  if (needed > 108) {
    return {
      valid: false,
      requiredPacks: 'both',
      needed,
      available: 108,
      reason: t('err.pack2Exceeded', { needed }),
    };
  }
  return { valid: true, requiredPacks: packs, needed, available: packs === 'both' ? 108 : 54 };
}

export function getPartnersTournamentAssignment(playerCount, roundNumber) {
  const r = Math.max(1, Number(roundNumber) || 1);
  if (playerCount === 8) {
    const phase = Math.floor((r - 1) / 4) % 7;
    const base = [1, 2, 3, 4, 5, 6, 7];
    const ring = base.map((_, i) => base[(i + phase) % 7]);
    const p1 = [0, ring[0]];
    const p2 = [ring[1], ring[6]];
    const p3 = [ring[2], ring[5]];
    const p4 = [ring[3], ring[4]];
    return {
      totalRounds: 28,
      phase: phase + 1,
      totalPhases: 7,
      tables: [
        [p1[0], p2[0], p1[1], p2[1]],
        [p3[0], p4[0], p3[1], p4[1]],
      ],
    };
  }
  const phase = Math.floor((r - 1) / 4) % 3;
  const seatings = [
    [0, 1, 2, 3],
    [0, 2, 1, 3],
    [0, 1, 3, 2],
  ];
  return {
    totalRounds: 12,
    phase: phase + 1,
    totalPhases: 3,
    tables: [seatings[phase]],
  };
}

export class UnoEngine {
  constructor(options = {}) {
    this.config = {
      packs: options.packs || 'both', // 'red' | 'blue' | 'both'
      initialCards: options.initialCards ?? 7,
      minDrawPile: options.minDrawPile ?? 10,
      variation: options.variation || 'standard', // 'standard' | 'partners' | 'challenge'
      scoringMode: options.scoringMode || 'standard', // 'standard' (500 wins) | 'alternative' (lowest at 500 wins)
      challengeLimit: options.challengeLimit ?? 500,
      partnersTournament: Boolean(options.partnersTournament),
      micMode: Boolean(options.micMode),
      continueAfterOut: Boolean(options.continueAfterOut),
    };

    const allPlayers = (options.players || []).map((p, idx) => ({
      id: p.id || `p${idx + 1}`,
      name: p.name || `Player ${idx + 1}`,
      isBot: Boolean(p.isBot),
      botDifficulty: p.botDifficulty || 'normal',
      disconnected: false,
      team: p.team ?? (idx % 2), // Used in 4-player Partners (0 & 2 vs 1 & 3)
      hand: [],
      score: p.score ?? 0,
      eliminated: false,
      finishedRank: null,
      unoCalled: false,
    }));

    if (this.config.partnersTournament && (allPlayers.length === 4 || allPlayers.length === 8)) {
      this.roster = allPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        score: p.score,
      }));
      this.tournamentTotalRounds = allPlayers.length === 8 ? 28 : 12;
      const assign = getPartnersTournamentAssignment(this.roster.length, 1);
      this.players = assign.tables[0].map((rosterIdx, seatIdx) => ({
        ...allPlayers[rosterIdx],
        team: seatIdx % 2,
      }));
    } else {
      this.roster = null;
      this.tournamentTotalRounds = 0;
      this.players = allPlayers;
    }

    this.phase = 'idle'; // 'idle' | 'dealer_draw' | 'playing' | 'awaiting_wild4_challenge' | 'round_over' | 'match_over'
    this.dealerIndex = 0;
    this.currentPlayerIndex = 0;
    this.direction = 1; // 1 = clockwise/left, -1 = counter-clockwise/right
    this.drawPile = [];
    this.discardPile = [];
    this.activeColor = 'red';
    this.drawnCardId = null; // Reneging: if player drew this turn, only this card may be played
    this.pendingWild4 = null; // { challengerIndex, offenderIndex, previousColor, wasIllegal }
    this.catchWindow = null; // { targetIndex } — active until next player draws or plays
    this.dealerDraws = []; // [{ playerIndex, card, points }]
    this.roundNumber = 0;
    this.roundFinishOrder = [];
    this.lastRoundSummary = null;
    this.lastPlayMeta = null;
    this.pendingReshuffleCount = 0;
    this.lastPlayMeta = null;
    this.logs = [];
  }

  get availableColors() {
    return getAvailableColors(this.config.packs);
  }

  get activePlayers() {
    return this.players.filter((p) => !p.eliminated);
  }

  get inRoundPlayers() {
    return this.players.filter((p) => !p.eliminated && p.finishedRank == null);
  }

  get isTwoPlayerRules() {
    return this.activePlayers.length === 2;
  }

  addLog(msg) {
    this.logs.unshift({ time: Date.now(), msg });
    if (this.logs.length > 40) this.logs.pop();
  }

  _nextActiveIndex(fromIndex, steps = 1) {
    const total = this.players.length;
    let idx = fromIndex;
    let moved = 0;
    let guard = 0;
    while (moved < steps && guard < total * 3) {
      idx = (idx + this.direction + total) % total;
      if (!this.players[idx].eliminated && this.players[idx].finishedRank == null) moved++;
      guard++;
    }
    return idx;
  }

  // =========================================================================
  // DEALER SELECTION (Visual 1-Card Draw with Tie-Breaker)
  // =========================================================================
  startDealerDraw(candidateIndices = null) {
    this.phase = 'dealer_draw';
    const deck = shuffleArray(createDeck(this.config.packs));
    const indices = candidateIndices || this.players.map((_, i) => i).filter((i) => !this.players[i].eliminated);
    this.dealerDraws = indices.map((pIdx, i) => {
      const card = deck[i];
      return {
        playerIndex: pIdx,
        card,
        points: getCardPoints(card),
      };
    });
    return this.dealerDraws;
  }

  resolveDealerDraw(silent = false) {
    if (!this.dealerDraws.length) return { tiedIndices: [], dealerIndex: 0 };
    const maxPts = Math.max(...this.dealerDraws.map((d) => d.points));
    const tied = this.dealerDraws.filter((d) => d.points === maxPts).map((d) => d.playerIndex);
    if (tied.length > 1) {
      if (!silent) this.addLog(t('log.dealerTie', { pts: maxPts }));
      return { tiedIndices: tied, dealerIndex: null };
    }
    this.dealerIndex = tied[0];
    if (!silent) this.addLog(t('log.dealerWon', { name: this.players[this.dealerIndex].name, pts: maxPts }));
    return { tiedIndices: [], dealerIndex: this.dealerIndex };
  }

  // =========================================================================
  // ROUND START & FIRST DISCARD CARD
  // =========================================================================
  startRound() {
    this.roundNumber++;
    this.phase = 'playing';
    this.direction = 1;
    this.drawnCardId = null;
    this.pendingWild4 = null;
    this.catchWindow = null;
    this.roundFinishOrder = [];
    this.lastRoundSummary = null;
    this.lastPlayMeta = null;

    if (this.config.partnersTournament && this.roster) {
      const assign = getPartnersTournamentAssignment(this.roster.length, this.roundNumber);
      this.players = assign.tables[0].map((rosterIdx, seatIdx) => {
        const rp = this.roster[rosterIdx];
        return {
          id: rp.id,
          name: rp.name,
          isBot: rp.isBot,
          botDifficulty: rp.botDifficulty,
          disconnected: false,
          team: seatIdx % 2,
          hand: [],
          score: rp.score,
          eliminated: false,
          finishedRank: null,
          unoCalled: false,
        };
      });
    }

    let deck = shuffleArray(createDeck(this.config.packs));
    for (const p of this.players) {
      p.hand = [];
      p.finishedRank = null;
      p.unoCalled = false;
      if (!p.eliminated) {
        p.hand = deck.splice(0, this.config.initialCards);
      }
    }

    // Flip first card; if Wild Draw 4, return to deck, shuffle, and pick another
    let firstCard = deck.shift();
    while (firstCard && firstCard.type === 'wild4') {
      deck.push(firstCard);
      deck = shuffleArray(deck);
      firstCard = deck.shift();
    }

    this.drawPile = deck;
    this.discardPile = [firstCard];
    this.activeColor = firstCard.color === 'wild' ? null : firstCard.color;

    // Player to the left of the dealer plays first
    let firstPlayer = this._nextActiveIndex(this.dealerIndex, 1);
    this.currentPlayerIndex = firstPlayer;

    this.addLog(t('log.roundStarted', { round: this.roundNumber, card: formatCardLabel(firstCard) }));

    // Apply official first-card effects
    if (firstCard.type === 'draw2') {
      this._drawCardsInternal(firstPlayer, 2);
      this.addLog(t('log.startDraw2', { name: this.players[firstPlayer].name }));
      this.currentPlayerIndex = this._nextActiveIndex(firstPlayer, 1);
    } else if (firstCard.type === 'skip') {
      this.addLog(t('log.startSkip', { name: this.players[firstPlayer].name }));
      this.currentPlayerIndex = this._nextActiveIndex(firstPlayer, 1);
    } else if (firstCard.type === 'reverse') {
      this.direction = -1;
      if (this.isTwoPlayerRules) {
        this.currentPlayerIndex = this.dealerIndex;
      } else {
        this.currentPlayerIndex = this._nextActiveIndex(this.dealerIndex, 1);
      }
      this.addLog(t('log.startReverse', { name: this.players[this.currentPlayerIndex].name }));
    } else if (firstCard.type === 'wild') {
      this.phase = 'awaiting_first_wild_color';
    }
  }

  chooseFirstWildColor(playerIndex, color) {
    if (this.phase !== 'awaiting_first_wild_color' || playerIndex !== this.currentPlayerIndex) {
      return { ok: false };
    }
    const validColors = this.availableColors;
    this.activeColor = validColors.includes(color) ? color : validColors[0];
    this.phase = 'playing';
    this.addLog(
      t('log.startWild', {
        name: this.players[playerIndex].name,
        color: getColorLabel(this.activeColor),
      })
    );
    return { ok: true, color: this.activeColor };
  }

  getTopDiscard() {
    return this.discardPile[this.discardPile.length - 1] || null;
  }

  // =========================================================================
  // PLAY VALIDATION & RENEGING
  // =========================================================================
  canPlayCard(playerIndex, cardId) {
    if (this.phase !== 'playing' || playerIndex !== this.currentPlayerIndex) return false;
    const player = this.players[playerIndex];
    const card = player.hand.find((c) => c.id === cardId);
    if (!card) return false;

    // Reneging rule: after drawing, only the newly drawn card may be played
    if (this.drawnCardId && card.id !== this.drawnCardId) return false;

    if (card.type === 'wild' || card.type === 'wild4') return true;
    const top = this.getTopDiscard();
    if (!top) return true;
    if (card.color === this.activeColor) return true;
    if (card.type === 'number' && top.type === 'number' && card.value === top.value) return true;
    if (card.type !== 'number' && card.type === top.type) return true;
    return false;
  }

  hasMatchingColorInHand(playerIndex, color) {
    return this.players[playerIndex].hand.some((c) => c.color === color);
  }

  _drawCardsInternal(playerIndex, count) {
    const drawn = [];
    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) {
        if (this.discardPile.length <= 1) {
          this.addLog(t('log.pileExhausted'));
          break;
        }
        const top = this.discardPile.pop();
        this.drawPile = shuffleArray(this.discardPile);
        this.discardPile = [top];
        this.pendingReshuffleCount = this.drawPile.length;
        this.addLog(t('log.reshuffled'));
      }
      const card = this.drawPile.shift();
      if (card) {
        this.players[playerIndex].hand.push(card);
        this.players[playerIndex].unoCalled = false;
        drawn.push(card);
      }
    }
    return drawn;
  }

  // =========================================================================
  // PLAYER ACTIONS: DRAW, PASS, PLAY, UNO, CATCH
  // =========================================================================
  drawCard(playerIndex) {
    if (this.phase !== 'playing' || playerIndex !== this.currentPlayerIndex) {
      return { ok: false, reason: t('err.notYourTurn') };
    }
    if (this.drawnCardId) {
      return { ok: false, reason: t('err.alreadyDrew') };
    }

    // Beginning a turn closes any previous Catch Window
    this.catchWindow = null;

    const drawn = this._drawCardsInternal(playerIndex, 1);
    if (drawn.length === 0) {
      // Auto-pass when no cards can be drawn
      this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
      return { ok: true, drawn: [], autoPassed: true };
    }

    const card = drawn[0];
    this.drawnCardId = card.id;
    const playable = this.canPlayCard(playerIndex, card.id);
    this.addLog(t('log.drewCard', { name: this.players[playerIndex].name }));

    if (!playable) {
      // Automatically advance turn if drawn card is not playable
      this.drawnCardId = null;
      this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
    }

    return { ok: true, drawn: [card], playable };
  }

  passTurn(playerIndex) {
    if (this.phase !== 'playing' || playerIndex !== this.currentPlayerIndex || !this.drawnCardId) {
      return { ok: false };
    }
    this.drawnCardId = null;
    this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
    this.addLog(t('log.passedTurn', { name: this.players[playerIndex].name }));
    return { ok: true };
  }

  playCard(playerIndex, cardId, chosenColor = null) {
    if (!this.canPlayCard(playerIndex, cardId)) {
      return { ok: false, reason: t('err.cannotPlay') };
    }

    // Beginning a turn closes any previous Catch Window
    this.catchWindow = null;

    const player = this.players[playerIndex];
    const cardIdx = player.hand.findIndex((c) => c.id === cardId);
    this.lastPlayMeta = {
      playerIndex,
      cardId,
      cardIndex: cardIdx,
      handSizeBefore: player.hand.length,
    };
    const prevColor = this.activeColor;
    const hadMatchingColor = this.hasMatchingColorInHand(playerIndex, prevColor);

    const [card] = player.hand.splice(cardIdx, 1);
    this.discardPile.push(card);
    this.drawnCardId = null;

    if (card.type === 'wild' || card.type === 'wild4') {
      const validColors = this.availableColors;
      this.activeColor = validColors.includes(chosenColor) ? chosenColor : validColors[0];
    } else {
      this.activeColor = card.color;
    }

    const colorSuffix = card.color === 'wild' ? ` (${getColorLabel(this.activeColor)})` : '';
    this.addLog(t('log.playedCard', { name: player.name, card: formatCardLabel(card), colorSuffix }));

    // Check UNO Catch Window if player now has 1 card left
    if (player.hand.length === 1 && !player.unoCalled) {
      this.catchWindow = { targetIndex: playerIndex };
    } else if (player.hand.length !== 1) {
      player.unoCalled = false;
    }

    // Check Going Out (0 cards left)
    if (player.hand.length === 0) {
      if (this.config.continueAfterOut && this.inRoundPlayers.length > 2) {
        player.finishedRank = this.roundFinishOrder.length + 1;
        this.roundFinishOrder.push(playerIndex);
        this.addLog(t('log.playerFinished', { name: player.name, rank: player.finishedRank }));

        if (card.type === 'draw2') {
          const victim = this._nextActiveIndex(playerIndex, 1);
          this._drawCardsInternal(victim, 2);
          this.addLog(t('log.drew2LostTurn', { name: this.players[victim].name }));
          this.currentPlayerIndex = this._nextActiveIndex(victim, 1);
        } else if (card.type === 'wild4') {
          const victim = this._nextActiveIndex(playerIndex, 1);
          this._drawCardsInternal(victim, 4);
          this.addLog(t('log.finalWild4', { name: this.players[victim].name }));
          this.currentPlayerIndex = this._nextActiveIndex(victim, 1);
        } else if (card.type === 'skip') {
          const skipped = this._nextActiveIndex(playerIndex, 1);
          this.addLog(t('log.skipped', { name: this.players[skipped].name }));
          this.currentPlayerIndex = this._nextActiveIndex(skipped, 1);
        } else if (card.type === 'reverse') {
          this.direction *= -1;
          this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
        } else {
          this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
        }
        return { ok: true, playerFinished: true, rank: player.finishedRank };
      }

      if (this.config.continueAfterOut && player.finishedRank == null) {
        player.finishedRank = this.roundFinishOrder.length + 1;
        this.roundFinishOrder.push(playerIndex);
      }

      const nextIdx = this._nextActiveIndex(playerIndex, 1);
      if (card.type === 'draw2') {
        this._drawCardsInternal(nextIdx, 2);
        this.addLog(t('log.finalDraw2', { name: this.players[nextIdx].name }));
      } else if (card.type === 'wild4') {
        this._drawCardsInternal(nextIdx, 4);
        this.addLog(t('log.finalWild4', { name: this.players[nextIdx].name }));
      }
      this._finishRound(this.roundFinishOrder[0] ?? playerIndex);
      return { ok: true, roundOver: true };
    }

    // Apply Action Card effects
    if (card.type === 'skip') {
      if (this.isTwoPlayerRules) {
        // In 2-player UNO, Skip lets you play again immediately
        this.currentPlayerIndex = playerIndex;
      } else {
        const skipped = this._nextActiveIndex(playerIndex, 1);
        this.addLog(t('log.skipped', { name: this.players[skipped].name }));
        this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 2);
      }
    } else if (card.type === 'reverse') {
      this.direction *= -1;
      if (this.isTwoPlayerRules) {
        // In 2-player UNO, Reverse acts like Skip
        this.currentPlayerIndex = playerIndex;
      } else {
        this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
      }
    } else if (card.type === 'draw2') {
      const victim = this._nextActiveIndex(playerIndex, 1);
      this._drawCardsInternal(victim, 2);
      this.addLog(t('log.drew2LostTurn', { name: this.players[victim].name }));
      if (this.isTwoPlayerRules) {
        this.currentPlayerIndex = playerIndex;
      } else {
        this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 2);
      }
    } else if (card.type === 'wild4') {
      const challengerIndex = this._nextActiveIndex(playerIndex, 1);
      this.phase = 'awaiting_wild4_challenge';
      this.pendingWild4 = {
        offenderIndex: playerIndex,
        challengerIndex,
        previousColor: prevColor,
        wasIllegal: hadMatchingColor,
      };
      return { ok: true, awaitingWild4Challenge: true, challengerIndex };
    } else {
      this.currentPlayerIndex = this._nextActiveIndex(playerIndex, 1);
    }

    return { ok: true };
  }

  /**
   * Resolves Wild Draw 4 Challenge.
   * @param {boolean} challenge - true if next player challenges, false if they accept drawing 4.
   */
  respondToWild4(challenge, actorIndex = null) {
    if (this.phase !== 'awaiting_wild4_challenge' || !this.pendingWild4) {
      return { ok: false };
    }
    const { offenderIndex, challengerIndex, wasIllegal } = this.pendingWild4;
    if (actorIndex !== null && actorIndex !== challengerIndex) {
      return { ok: false };
    }
    const offender = this.players[offenderIndex];
    const challenger = this.players[challengerIndex];

    this.phase = 'playing';
    this.pendingWild4 = null;

    if (!challenge) {
      this._drawCardsInternal(challengerIndex, 4);
      if (this.catchWindow?.targetIndex === offenderIndex && (offender.hand.length !== 1 || offender.unoCalled)) {
        this.catchWindow = null;
      }
      this.addLog(t('log.acceptedWild4', { name: challenger.name }));
      this.currentPlayerIndex = this.isTwoPlayerRules
        ? offenderIndex
        : this._nextActiveIndex(challengerIndex, 1);
      return { ok: true, challenged: false };
    }

    if (wasIllegal) {
      this._drawCardsInternal(offenderIndex, 4);
      this.catchWindow = null;
      this.addLog(t('log.challengeSuccess', { offender: offender.name }));
      this.currentPlayerIndex = challengerIndex;
      return { ok: true, challenged: true, guilty: true };
    } else {
      this._drawCardsInternal(challengerIndex, 6);
      if (this.catchWindow?.targetIndex === offenderIndex && (offender.hand.length !== 1 || offender.unoCalled)) {
        this.catchWindow = null;
      }
      this.addLog(t('log.challengeFail', { offender: offender.name, challenger: challenger.name }));
      this.currentPlayerIndex = this.isTwoPlayerRules
        ? offenderIndex
        : this._nextActiveIndex(challengerIndex, 1);
      return { ok: true, challenged: true, guilty: false };
    }
  }

  callUno(playerIndex) {
    const player = this.players[playerIndex];
    if (!player || player.eliminated) return { ok: false };
    // Allowed when holding 2 cards on own turn (pre-call) or 1 card (self-catch during Catch Window)
    const canPreCall = player.hand.length === 2 && playerIndex === this.currentPlayerIndex;
    const canSelfCatch = player.hand.length === 1 && this.catchWindow?.targetIndex === playerIndex;
    if (canPreCall || canSelfCatch) {
      player.unoCalled = true;
      if (this.catchWindow && this.catchWindow.targetIndex === playerIndex) {
        this.catchWindow = null;
      }
      this.addLog(t('log.shoutedUno', { name: player.name }));
      return { ok: true };
    }
    return { ok: false };
  }

  catchPlayer(catcherIndex, targetIndex) {
    if (catcherIndex === targetIndex) {
      return { ok: false };
    }
    if (!this.catchWindow || this.catchWindow.targetIndex !== targetIndex) {
      return { ok: false, reason: t('err.noCatchWindow') };
    }
    const target = this.players[targetIndex];
    if (target.unoCalled || target.hand.length !== 1) {
      this.catchWindow = null;
      return { ok: false };
    }
    this.catchWindow = null;
    this._drawCardsInternal(targetIndex, 2);
    this.addLog(t('log.caughtUno', { catcher: this.players[catcherIndex].name, target: target.name }));
    return { ok: true };
  }

  // =========================================================================
  // SCORING & MATCH PROGRESSION
  // =========================================================================
  _finishRound(winnerIndex) {
    this.phase = 'round_over';
    this.catchWindow = null;
    const winner = this.players[winnerIndex];

    const handPoints = this.players.map((p) =>
      p.hand.reduce((sum, c) => sum + getCardPoints(c), 0)
    );

    if (this.config.partnersTournament && this.roster) {
      const winTeam = winner.team;
      const oppPoints = this.players.reduce(
        (sum, p, i) => (p.team !== winTeam ? sum + handPoints[i] : sum),
        0
      );
      this.players.forEach((p) => {
        if (p.team === winTeam) {
          p.score += oppPoints;
          const rp = this.roster.find((r) => r.id === p.id);
          if (rp) rp.score = p.score;
        }
      });
    } else if (this.config.variation === 'partners' && this.players.length >= 4 && this.players.length % 2 === 0) {
      if (this.config.scoringMode === 'alternative') {
        const teamPoints = new Map();
        this.players.forEach((p, i) => {
          const team = p.team ?? (i % 2);
          teamPoints.set(team, (teamPoints.get(team) || 0) + handPoints[i]);
        });
        this.players.forEach((p, i) => {
          const team = p.team ?? (i % 2);
          p.score += teamPoints.get(team) || 0;
        });
      } else {
        const winTeam = winner.team;
        const oppPoints = this.players.reduce(
          (sum, p, i) => (p.team !== winTeam ? sum + handPoints[i] : sum),
          0
        );
        this.players.forEach((p) => {
          if (p.team === winTeam) p.score += oppPoints;
        });
      }
    } else if (this.config.scoringMode === 'alternative' || this.config.variation === 'challenge') {
      // Running total of points each player is caught holding
      this.players.forEach((p, i) => {
        if (!p.eliminated) p.score += handPoints[i];
      });
    } else {
      // Standard Win Condition: winner scores sum of all opponents' remaining cards
      const totalOpp = handPoints.reduce((sum, pts, i) => (i !== winnerIndex ? sum + pts : sum), 0);
      winner.score += totalOpp;
    }

    // Check elimination for Challenge UNO
    const newlyEliminated = [];
    if (this.config.variation === 'challenge') {
      for (const p of this.players) {
        if (!p.eliminated && p.score >= this.config.challengeLimit) {
          p.eliminated = true;
          newlyEliminated.push(p.name);
        }
      }
    }

    // Check Match Winner
    let matchWinner = null;
    if (this.config.partnersTournament && this.roster) {
      if (this.roundNumber >= this.tournamentTotalRounds) {
        const maxScore = Math.max(...this.roster.map((p) => p.score));
        const tiedWinners = this.roster.filter((p) => p.score === maxScore);
        matchWinner = { name: tiedWinners.map((p) => p.name).join(' & ') };
      }
    } else if (this.config.variation === 'challenge') {
      const remaining = this.activePlayers;
      if (remaining.length === 1) matchWinner = remaining[0];
      else if (remaining.length === 0) matchWinner = winner;
    } else if (this.config.scoringMode === 'alternative') {
      const hit500 = this.players.some((p) => p.score >= 500);
      if (hit500) {
        const minScore = Math.min(...this.players.map((p) => p.score));
        const tiedWinners = this.players.filter((p) => p.score === minScore);
        matchWinner = { name: tiedWinners.map((p) => p.name).join(' & ') };
      }
    } else if (this.config.variation === 'partners') {
      const reached500 = this.players.find((p) => p.score >= 500);
      if (reached500) {
        const teamMembers = this.players.filter((p) => p.team === reached500.team);
        matchWinner = { name: teamMembers.map((p) => p.name).join(' & ') };
      }
    } else {
      const reached500 = this.players.find((p) => p.score >= 500);
      if (reached500) matchWinner = reached500;
    }

    if (matchWinner) {
      this.phase = 'match_over';
    }

    // Rotate dealer to next non-eliminated player for next round
    const total = this.players.length;
    for (let step = 1; step <= total; step++) {
      const nextDealer = (this.dealerIndex + this.direction * step + total * 2) % total;
      if (!this.players[nextDealer].eliminated) {
        this.dealerIndex = nextDealer;
        break;
      }
    }

    this.lastRoundSummary = {
      roundNumber: this.roundNumber,
      winnerName: winner.name,
      winnerIndex,
      handPoints,
      newlyEliminated,
      finishOrder: [...this.roundFinishOrder],
      matchWinner: matchWinner ? matchWinner.name : null,
    };
  }
}

export function simulateParallelTableRound(roster, tableIndices, config, BotAIClass) {
  const tablePlayers = tableIndices.map((rosterIdx, seatIdx) => ({
    ...roster[rosterIdx],
    team: seatIdx % 2,
    score: 0,
  }));
  const sim = new UnoEngine({
    players: tablePlayers,
    packs: config.packs,
    initialCards: config.initialCards,
    minDrawPile: config.minDrawPile,
    variation: 'partners',
    scoringMode: 'standard',
    partnersTournament: false,
    continueAfterOut: false,
  });
  sim.startRound();

  let safety = 0;
  while (sim.phase !== 'round_over' && sim.phase !== 'match_over' && safety < 400) {
    safety++;
    if (sim.phase === 'awaiting_first_wild_color') {
      const idx = sim.currentPlayerIndex;
      sim.chooseFirstWildColor(idx, BotAIClass.pickBestColor(sim.players[idx].hand, sim.availableColors));
      continue;
    }
    if (sim.phase === 'awaiting_wild4_challenge') {
      const challenger = sim.players[sim.pendingWild4?.challengerIndex];
      const challenge = BotAIClass.decideWild4Challenge(challenger?.botDifficulty);
      sim.respondToWild4(challenge);
      continue;
    }
    const idx = sim.currentPlayerIndex;
    if (sim.catchWindow && sim.catchWindow.targetIndex !== idx && Math.random() < 0.65) {
      sim.catchPlayer(idx, sim.catchWindow.targetIndex);
    }
    const dec = BotAIClass.decideTurn(sim, idx);
    if (dec.action === 'play') {
      if (sim.players[idx]?.hand.length === 2 && BotAIClass.shouldCallUno(sim.players[idx]?.botDifficulty)) {
        sim.callUno(idx);
      }
      sim.playCard(idx, dec.cardId, dec.chosenColor);
    } else if (dec.action === 'draw') {
      sim.drawCard(idx);
    } else {
      sim.passTurn(idx);
    }
  }

  const s = sim.lastRoundSummary;
  let pointsEarned = 0;
  let teamNames = [];
  if (s) {
    const winTeam = sim.players[s.winnerIndex].team;
    sim.players.forEach((p, seatIdx) => {
      if (p.team === winTeam) {
        pointsEarned = p.score;
        teamNames.push(p.name);
        const rp = roster[tableIndices[seatIdx]];
        if (rp) rp.score += p.score;
      }
    });
  }
  return {
    tableNumber: 2,
    winnerName: s ? s.winnerName : tablePlayers[0].name,
    teamNames,
    pointsEarned,
  };
}
