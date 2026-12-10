/**
 * UNO Digital Edition — "Number 1 for Family Fun!"
 * Card Configuration, 2-Pack (108-card) Specification & Asset Mapping
 */

import { getColorLabel, t } from './i18n.js?v=2';

export const COLORS = ['red', 'blue', 'yellow', 'green'];

export const COLOR_LABELS = {
  red: 'Red',
  blue: 'Blue',
  yellow: 'Yellow',
  green: 'Green',
};

export const COLOR_HEX = {
  red: '#e52521',
  blue: '#0072ce',
  yellow: '#fbd000',
  green: '#43b047',
  wild: '#1e1e24',
};

export const PACK_COLORS = {
  red: ['red', 'blue'],
  blue: ['yellow', 'green'],
  both: ['red', 'blue', 'yellow', 'green'],
};

const NUMBER_FILE_NAMES = [
  'nol',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
];

const COLOR_FILE_NAMES_ID = {
  red: 'merah',
  blue: 'biru',
  green: 'hijau',
  yellow: 'kuning',
};

const ACTION_FILE_NAMES = {
  skip: 'skip-card',
  reverse: 'reverse-card',
  draw2: 'draw-2-card',
};

export const SPECIAL_ASSETS = {
  cardBack: 'belakang-kartu-2',
  boxFront: 'sampul-depan-kotak',
  boxBack: 'sampul-belakang-kotak',
  boxTopOpen: 'bagian-atas-kotak-dibuka',
  redPackContents: 'isi-paket-sampul-merah',
  guideCover: 'kartu-panduan-sampul-biru-merah',
  guidePage2: 'kartu-panduan-halaman-dua',
  guidePage3: 'kartu-panduan-halaman-tiga',
  guidePage4: 'kartu-panduan-halaman-empat',
};

/**
 * Returns the asset path for a given card object and visual mode.
 * @param {object} card - { color, type, value }
 * @param {'vector'|'scanned'} visualMode
 * @returns {string}
 */
export function getCardAssetPath(card, visualMode = 'vector') {
  const dir = visualMode === 'scanned' ? 'assets/scanned-images' : 'assets/vector-rebuild-img';
  const ext = visualMode === 'scanned' ? 'avif' : 'svg';
  const v = '?v=3';

  if (!card) {
    return `${dir}/${SPECIAL_ASSETS.cardBack}.${ext}${v}`;
  }

  if (card.type === 'wild') {
    return `${dir}/wild-card.${ext}${v}`;
  }
  if (card.type === 'wild4') {
    return `${dir}/wild-draw-4-card.${ext}${v}`;
  }
  if (card.type === 'number') {
    const numName = NUMBER_FILE_NAMES[card.value];
    const colName = COLOR_FILE_NAMES_ID[card.color];
    return `${dir}/${numName}-${colName}.${ext}${v}`;
  }
  if (card.type === 'skip' || card.type === 'reverse' || card.type === 'draw2') {
    const actName = ACTION_FILE_NAMES[card.type];
    return `${dir}/${actName}-${card.color}.${ext}${v}`;
  }

  return `${dir}/${SPECIAL_ASSETS.cardBack}.${ext}${v}`;
}

/**
 * Returns the asset path for box/guide/back special assets.
 * @param {keyof typeof SPECIAL_ASSETS} assetKey
 * @param {'vector'|'scanned'} visualMode
 * @returns {string}
 */
export function getSpecialAssetPath(assetKey, visualMode = 'vector') {
  const dir = visualMode === 'scanned' ? 'assets/scanned-images' : 'assets/vector-rebuild-img';
  const ext = visualMode === 'scanned' ? 'avif' : 'svg';
  const fileName = SPECIAL_ASSETS[assetKey] || SPECIAL_ASSETS.cardBack;
  return `${dir}/${fileName}.${ext}?v=3`;
}

/**
 * Official UNO point value for a card.
 * @param {object} card
 * @returns {number}
 */
export function getCardPoints(card) {
  if (!card) return 0;
  if (card.type === 'number') return card.value;
  if (card.type === 'skip' || card.type === 'reverse' || card.type === 'draw2') return 20;
  if (card.type === 'wild' || card.type === 'wild4') return 50;
  return 0;
}

/**
 * Returns available colors for the selected pack configuration.
 * @param {'red'|'blue'|'both'} packs
 * @returns {string[]}
 */
export function getAvailableColors(packs = 'both') {
  return PACK_COLORS[packs] || PACK_COLORS.both;
}

/**
 * Builds a single 54-card pack ('red' = Red & Blue; 'blue' = Yellow & Green).
 * @param {'red'|'blue'} packName
 * @param {number} startId
 * @returns {Array<object>}
 */
function buildSinglePack(packName, startId = 1) {
  const colors = packName === 'red' ? ['red', 'blue'] : ['yellow', 'green'];
  const cards = [];
  let id = startId;

  for (const color of colors) {
    // 1x Zero per color
    cards.push({ id: `c${id++}`, pack: packName, color, type: 'number', value: 0 });
    // 2x 1..9 per color
    for (let v = 1; v <= 9; v++) {
      cards.push({ id: `c${id++}`, pack: packName, color, type: 'number', value: v });
      cards.push({ id: `c${id++}`, pack: packName, color, type: 'number', value: v });
    }
    // 2x Skip, Reverse, Draw 2 per color
    for (const action of ['skip', 'reverse', 'draw2']) {
      cards.push({ id: `c${id++}`, pack: packName, color, type: action, value: null });
      cards.push({ id: `c${id++}`, pack: packName, color, type: action, value: null });
    }
  }

  // 2x Wild & 2x Wild Draw 4 per pack
  for (let i = 0; i < 2; i++) {
    cards.push({ id: `c${id++}`, pack: packName, color: 'wild', type: 'wild', value: null });
    cards.push({ id: `c${id++}`, pack: packName, color: 'wild', type: 'wild4', value: null });
  }

  return cards;
}

/**
 * Builds the deck for 'red' (54), 'blue' (54), or 'both' (108).
 * @param {'red'|'blue'|'both'} packs
 * @returns {Array<object>}
 */
export function createDeck(packs = 'both') {
  if (packs === 'red') return buildSinglePack('red', 1);
  if (packs === 'blue') return buildSinglePack('blue', 1);
  const redPack = buildSinglePack('red', 1);
  const bluePack = buildSinglePack('blue', redPack.length + 1);
  return [...redPack, ...bluePack];
}

/**
 * Human-readable label for a card.
 * @param {object} card
 * @returns {string}
 */
export function formatCardLabel(card) {
  if (!card) return t('common.card');
  if (card.type === 'wild') return t('card.wild');
  if (card.type === 'wild4') return t('card.wild4');
  const col = getColorLabel(card.color);
  if (card.type === 'number') return `${col} ${card.value}`;
  if (card.type === 'draw2') return `${col} ${t('card.draw2')}`;
  if (card.type === 'skip') return `${col} ${t('card.skip')}`;
  if (card.type === 'reverse') return `${col} ${t('card.reverse')}`;
  return `${col} ${card.type}`;
}
