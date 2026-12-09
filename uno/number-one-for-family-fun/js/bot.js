/**
 * UNO Digital Edition — Bot AI (Easy / Normal / Hard)
 */

import { getCardPoints } from './config.js';

export class BotAI {
  /**
   * Chooses an action for the bot's turn.
   * Returns { action: 'play', cardId, chosenColor } | { action: 'draw' } | { action: 'pass' }
   */
  static decideTurn(engine, botIndex) {
    const bot = engine.players[botIndex];
    const playable = bot.hand.filter((c) => engine.canPlayCard(botIndex, c.id));

    if (playable.length === 0) {
      if (engine.drawnCardId) return { action: 'pass' };
      return { action: 'draw' };
    }

    const difficulty = bot.botDifficulty || 'normal';
    let chosenCard = playable[0];

    if (difficulty === 'easy') {
      chosenCard = playable[Math.floor(Math.random() * playable.length)];
    } else {
      // Normal & Hard: prefer non-wild cards first, highest point value first
      const nonWilds = playable.filter((c) => c.type !== 'wild' && c.type !== 'wild4');
      const pool = nonWilds.length > 0 ? nonWilds : playable;
      pool.sort((a, b) => getCardPoints(b) - getCardPoints(a));
      chosenCard = pool[0];
    }

    let chosenColor = null;
    if (chosenCard.type === 'wild' || chosenCard.type === 'wild4') {
      chosenColor = BotAI.pickBestColor(bot.hand, engine.availableColors);
    }

    return { action: 'play', cardId: chosenCard.id, chosenColor };
  }

  static pickBestColor(hand, availableColors) {
    const counts = {};
    for (const col of availableColors) counts[col] = 0;
    for (const card of hand) {
      if (counts[card.color] !== undefined) counts[card.color]++;
    }
    let best = availableColors[0];
    let max = -1;
    for (const col of availableColors) {
      if (counts[col] > max) {
        max = counts[col];
        best = col;
      }
    }
    return best;
  }

  /**
   * Decides whether the bot should challenge a Wild Draw 4.
   */
  static decideWild4Challenge(difficulty = 'normal') {
    if (difficulty === 'easy') return Math.random() < 0.25;
    if (difficulty === 'hard') return Math.random() < 0.45;
    return Math.random() < 0.35;
  }

  /**
   * Easy bots sometimes forget to call UNO so human players can use Catch!
   */
  static shouldCallUno(difficulty = 'normal') {
    if (difficulty === 'easy') return Math.random() < 0.55;
    if (difficulty === 'normal') return Math.random() < 0.88;
    return true;
  }
}
