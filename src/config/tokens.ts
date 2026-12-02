/**
 * Single source of truth for BLADE BUDDY identity & palette tokens.
 */
export const GAME_TITLE = 'BLADE BUDDY';
export const GAME_VERSION = 'v1.0.0';

export const TOKENS = {
  skyTop: '#5BB8FF',
  skyBottom: '#C9ECFF',
  grass: '#7ED957',
  grassDark: '#5EB83B',
  plazaGold: '#FFC83D',
  plazaRim: '#E59A1A',
  uiNavy: '#141B3A',
  uiNavyLight: '#1E2A5A',
  outline: '#0B0F26',
  actionGreen: '#3DDC5A',
  primaryOrange: '#FF9F1C',
  blue: '#2E9BFF',
  dangerPink: '#FF4D8D',
  rewardGold: '#FFD23F',
  epicPurple: '#8B5CF6',
  cyan: '#3FE6FF',
  white: '#FFFFFF',
  mutedText: '#CBD5F5',

  rarity: {
    common: '#FFFFFF',
    rare: '#2E9BFF',
    epic: '#8B5CF6',
    legendary: '#FF9F1C',
  },

  hex: {
    skyTop: 0x5bb8ff,
    skyBottom: 0xc9ecff,
    grass: 0x7ed957,
    grassDark: 0x5eb83b,
    plazaGold: 0xffc83d,
    outline: 0x0b0f26,
    actionGreen: 0x3ddc5a,
    primaryOrange: 0xff9f1c,
    blue: 0x2e9bff,
    dangerPink: 0xff4d8d,
    rewardGold: 0xffd23f,
    epicPurple: 0x8b5cf6,
    cyan: 0x3fe6ff,
    stone: 0x9aa6b8,
    stoneDark: 0x6f7b8f,
    wood: 0xb46a34,
    woodDark: 0x7d441b,
    bannerRed: 0xe63946,
    heroSkin: 0xffcfa4,
  },
} as const;
