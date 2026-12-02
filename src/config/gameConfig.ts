export type QualityTier = 'high' | 'balanced' | 'low';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ZoneId = 'meadow' | 'sugar' | 'lava';
export type EnemyTypeId = 'gloop' | 'sprout' | 'boulder' | 'splitty' | 'zippy' | 'drake' | 'knight' | 'golem' | 'pinata';
export type FoodTypeId = 'apple' | 'drumstick' | 'pie';
export type EnchantId = 'none' | 'inferno' | 'tesla' | 'vampire';

export interface EnchantDef {
  id: EnchantId;
  name: string;
  description: string;
  costCoins: number;
  costGems: number;
  colorHex: number;
  cssColor: string;
}

export interface BountyDef {
  id: string;
  kind: 'kills' | 'tnt' | 'combo' | 'castle' | 'chest' | 'dragon';
  title: string;
  goal: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface WheelSliceDef {
  id: 'coins_big' | 'gems_jackpot' | 'ticket_food' | 'level_up' | 'fury_rush' | 'coins_mid';
  label: string;
  color: string;
  textColor: string;
}

export interface FoodDef {
  id: FoodTypeId;
  name: string;
  healHp: number;
  buffDurationSec: number;
  buffDamageBonus: number;
  buffSpeedBonus: number;
  colorHex: number;
  cssColor: string;
  costCoins: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  perkLabel: string;
  costCoins: number;
  costGems: number;
  hairColor: number;
  shirtColor: number;
  pantsColor: number;
  capeColor: number;
  skinColor: number;
  hasCrown?: boolean;
  hasHood?: boolean;
  isFrog?: boolean;
  cssAccent: string;
  speedBonus: number;
  critBonus: number;
  coinBonus: number;
  hpBonus: number;
  rangeBonus: number;
}

export interface BladeWeaponDef {
  id: string;
  name: string;
  bonusLabel: string;
  costCoins: number;
  colorHex: number;
  shape: 'shuriken' | 'sword' | 'chakram';
  damageMult: number;
  fireRateMult: number;
}

export interface ForgeUpgradeDef {
  id: 'damage' | 'fireRate' | 'maxHp' | 'coinBonus' | 'speed';
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  growth: number;
  perLevelLabel: string;
}

export interface PerkDef {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  maxStacks: number;
  icon: 'boot' | 'shuriken' | 'crown' | 'flame' | 'frost' | 'magnet' | 'heart' | 'bolt' | 'shield';
}

export interface SidekickDef {
  id: string;
  name: string;
  perkText: string;
  colorHex: number;
  cssColor: string;
  costCoins: number;
}

export interface ZoneDef {
  id: ZoneId;
  worldCode: string;
  name: string;
  unlockLevel: number;
  groundColor: string;
  groundShade: string;
  groundHighlight: string;
  skyTop: string;
  skyBottom: string;
  golemName: string;
  dragonName: string;
  dragonColor: number;
  dragonBellyColor: number;
  wavesBeforeCastle: number;
}

export const SIM_CONFIG = {
  fixedDt: 1 / 60,
  maxFrameDelta: 0.1,
  maxDpr: 1.5,

  maxEnemies: 120,
  maxProjectiles: 60,
  maxEnemyProjectiles: 48,
  maxCoins: 120,
  maxParticles: 240,
  maxDamageNumbers: 48,

  camera: {
    fov: 48,
    distance: 13.4,
    height: 7.8,
    lookAheadZ: -4.2,
    followSmooth: 10,
  },

  hero: {
    baseSpeed: 8.4,
    baseMaxHp: 120,
    baseDamage: 22,
    critChance: 0.14,
    critMult: 1.9,
    throwCooldown: 0.35,
    throwRange: 17,
    bladeSpeed: 26,
    pickupRadius: 4.2,
    momentumFadeSec: 1.5,
    dashCooldown: 2.6,
    dashDuration: 0.24,
    dashSpeedMult: 2.75,
    superCooldown: 4.5,
    cycloneCooldown: 3.4,
  },
} as const;

export const FOODS: Record<FoodTypeId, FoodDef> = {
  apple: {
    id: 'apple',
    name: 'Crisp Apple',
    healHp: 30,
    buffDurationSec: 0,
    buffDamageBonus: 0,
    buffSpeedBonus: 0,
    colorHex: 0xff4d4d,
    cssColor: '#FF4D8D',
    costCoins: 40,
  },
  drumstick: {
    id: 'drumstick',
    name: 'Roast Feast',
    healHp: 55,
    buffDurationSec: 10,
    buffDamageBonus: 0.2,
    buffSpeedBonus: 0.15,
    colorHex: 0xff9f1c,
    cssColor: '#FF9F1C',
    costCoins: 90,
  },
  pie: {
    id: 'pie',
    name: 'Royal Berry Pie',
    healHp: 90,
    buffDurationSec: 14,
    buffDamageBonus: 0.35,
    buffSpeedBonus: 0.25,
    colorHex: 0x8b5cf6,
    cssColor: '#8B5CF6',
    costCoins: 150,
  },
};

export const CHARACTERS: readonly CharacterDef[] = [
  {
    id: 'blade_kid',
    name: 'Blade Kid',
    perkLabel: 'Balanced Hero • +10% Momentum',
    costCoins: 0,
    costGems: 0,
    hairColor: 0x7a3e1d,
    shirtColor: 0x263259,
    pantsColor: 0x1b2442,
    capeColor: 0xe63946,
    skinColor: 0xffcfa4,
    cssAccent: '#FF9F1C',
    speedBonus: 0,
    critBonus: 0,
    coinBonus: 0,
    hpBonus: 0,
    rangeBonus: 0,
  },
  {
    id: 'shadow_ninja',
    name: 'Shadow Ninja',
    perkLabel: '+15% Crit Chance',
    costCoins: 220,
    costGems: 0,
    hairColor: 0x1d243b,
    shirtColor: 0x181c30,
    pantsColor: 0x111424,
    capeColor: 0x8b5cf6,
    skinColor: 0xf7caa2,
    hasHood: true,
    cssAccent: '#8B5CF6',
    speedBonus: 0.08,
    critBonus: 0.15,
    coinBonus: 0,
    hpBonus: 0,
    rangeBonus: 0,
  },
  {
    id: 'frost_knight',
    name: 'Frost Knight',
    perkLabel: '+20% Throw Range',
    costCoins: 420,
    costGems: 0,
    hairColor: 0x3fe6ff,
    shirtColor: 0x2e9bff,
    pantsColor: 0xdbeafe,
    capeColor: 0x3fe6ff,
    skinColor: 0xffd7b5,
    cssAccent: '#3FE6FF',
    speedBonus: 0,
    critBonus: 0.05,
    coinBonus: 0,
    hpBonus: 15,
    rangeBonus: 0.2,
  },
  {
    id: 'royal_king',
    name: 'King Buddy',
    perkLabel: '+35% Bonus Coins',
    costCoins: 0,
    costGems: 15,
    hairColor: 0xf59e0b,
    shirtColor: 0xdc2626,
    pantsColor: 0x7f1d1d,
    capeColor: 0xffd23f,
    skinColor: 0xffcfa4,
    hasCrown: true,
    cssAccent: '#FFD23F',
    speedBonus: 0,
    critBonus: 0.05,
    coinBonus: 0.35,
    hpBonus: 20,
    rangeBonus: 0,
  },
  {
    id: 'frog_buddy',
    name: 'Frog Buddy',
    perkLabel: '+45 Max HP',
    costCoins: 600,
    costGems: 0,
    hairColor: 0x3ddc5a,
    shirtColor: 0x3ddc5a,
    pantsColor: 0x1e6b34,
    capeColor: 0x86efac,
    skinColor: 0xffcfa4,
    isFrog: true,
    cssAccent: '#3DDC5A',
    speedBonus: 0.05,
    critBonus: 0,
    coinBonus: 0.1,
    hpBonus: 45,
    rangeBonus: 0,
  },
  {
    id: 'ember_rogue',
    name: 'Ember Rogue',
    perkLabel: '+18% Move Speed',
    costCoins: 0,
    costGems: 20,
    hairColor: 0x141b3a,
    shirtColor: 0x991b1b,
    pantsColor: 0x1c1917,
    capeColor: 0xff9f1c,
    skinColor: 0xf7caa2,
    hasHood: true,
    cssAccent: '#FF4D8D',
    speedBonus: 0.18,
    critBonus: 0.1,
    coinBonus: 0.1,
    hpBonus: 0,
    rangeBonus: 0.1,
  },
];

export const BLADE_WEAPONS: readonly BladeWeaponDef[] = [
  {
    id: 'shuriken',
    name: 'Cyclone Shuriken',
    bonusLabel: 'Balanced spinning star blades',
    costCoins: 0,
    colorHex: 0x3fe6ff,
    shape: 'shuriken',
    damageMult: 1.0,
    fireRateMult: 1.0,
  },
  {
    id: 'knights_blade',
    name: "Knight's Blade",
    bonusLabel: '+25% Attack Speed',
    costCoins: 280,
    colorHex: 0xffd23f,
    shape: 'sword',
    damageMult: 1.12,
    fireRateMult: 1.25,
  },
  {
    id: 'frost_chakram',
    name: 'Glacier Chakram',
    bonusLabel: '+28% Damage',
    costCoins: 700,
    colorHex: 0x2e9bff,
    shape: 'chakram',
    damageMult: 1.28,
    fireRateMult: 1.15,
  },
  {
    id: 'solar_edge',
    name: 'Solar Greatsword',
    bonusLabel: '+48% Damage & +20% Speed',
    costCoins: 1350,
    colorHex: 0xff9f1c,
    shape: 'sword',
    damageMult: 1.48,
    fireRateMult: 1.2,
  },
];

export const FORGE_UPGRADES: readonly ForgeUpgradeDef[] = [
  {
    id: 'damage',
    name: 'Blade Power',
    description: '+15% Blade Damage per level',
    maxLevel: 20,
    baseCost: 80,
    growth: 1.38,
    perLevelLabel: '+15% DMG',
  },
  {
    id: 'fireRate',
    name: 'Quick Throw',
    description: '+10% Attack Speed per level',
    maxLevel: 20,
    baseCost: 90,
    growth: 1.4,
    perLevelLabel: '+10% SPD',
  },
  {
    id: 'maxHp',
    name: 'Thick Armor',
    description: '+20 Max HP per level',
    maxLevel: 20,
    baseCost: 70,
    growth: 1.34,
    perLevelLabel: '+20 HP',
  },
  {
    id: 'coinBonus',
    name: 'Treasure Magnet',
    description: '+15% Coin Value per level',
    maxLevel: 20,
    baseCost: 100,
    growth: 1.42,
    perLevelLabel: '+15% COINS',
  },
  {
    id: 'speed',
    name: 'Turbo Boots',
    description: '+6% Move Speed per level',
    maxLevel: 20,
    baseCost: 75,
    growth: 1.35,
    perLevelLabel: '+6% MOVE',
  },
];

export function getForgeCost(def: ForgeUpgradeDef, level: number): number {
  return Math.round(def.baseCost * Math.pow(def.growth, level));
}

export const PERKS: readonly PerkDef[] = [
  { id: 'twin_blades', name: 'Twin Throw', description: 'Throw +1 extra spinning blade per volley!', rarity: 'epic', maxStacks: 3, icon: 'shuriken' },
  { id: 'swift_step', name: 'Swift Step', description: 'Move 18% faster & boost Momentum.', rarity: 'rare', maxStacks: 4, icon: 'boot' },
  { id: 'kings_grace', name: "King's Grace", description: 'Gain +45% more Coins from monsters!', rarity: 'legendary', maxStacks: 3, icon: 'crown' },
  { id: 'piercing', name: 'Piercing Spin', description: 'Blades slice through +1 extra enemy.', rarity: 'rare', maxStacks: 3, icon: 'bolt' },
  { id: 'ricochet', name: 'Ricochet Bounce', description: 'Blades bounce to a nearby foe on hit!', rarity: 'epic', maxStacks: 2, icon: 'shuriken' },
  { id: 'orbit_blade', name: 'Orbiting Guard', description: 'Summons a protective blade spinning around you.', rarity: 'epic', maxStacks: 3, icon: 'shield' },
  { id: 'frost_edge', name: 'Frost Edge', description: 'Chills monsters on hit, slowing them by 40%.', rarity: 'common', maxStacks: 3, icon: 'frost' },
  { id: 'magnet', name: 'Coin Vortex', description: '+55% pickup magnet range.', rarity: 'common', maxStacks: 3, icon: 'magnet' },
  { id: 'thick_skin', name: 'Heart Boost', description: '+30 Max HP & heal 40 HP right now.', rarity: 'common', maxStacks: 4, icon: 'heart' },
  { id: 'quick_hands', name: 'Quick Hands', description: '+22% Throw Speed.', rarity: 'rare', maxStacks: 4, icon: 'flame' },
  { id: 'big_blades', name: 'Giant Blades', description: '+30% Blade Size & +20% Damage.', rarity: 'rare', maxStacks: 3, icon: 'shuriken' },
  { id: 'chain_zap', name: 'Chain Lightning', description: 'Hits arc electric bolts to up to 3 nearby foes!', rarity: 'epic', maxStacks: 3, icon: 'bolt' },
  { id: 'blast_pop', name: 'Pop Rockets', description: 'Defeated enemies explode in a damaging star burst!', rarity: 'epic', maxStacks: 2, icon: 'flame' },
  { id: 'boomerang', name: 'Boomerang', description: 'Thrown blades curve back, hitting twice!', rarity: 'legendary', maxStacks: 1, icon: 'bolt' },
];

export const SIDEKICKS: readonly SidekickDef[] = [
  { id: 'pup_bot', name: 'Sparky Pup', perkText: '+12% Move Speed & Coin Magnet', colorHex: 0x3fe6ff, cssColor: '#3FE6FF', costCoins: 0 },
  { id: 'gold_slime', name: 'Lucky Gloop', perkText: '+25% Bonus Coins', colorHex: 0xffd23f, cssColor: '#FFD23F', costCoins: 380 },
  { id: 'ember_sprite', name: 'Blaze Wisp', perkText: '+20% Blade Damage', colorHex: 0xff9f1c, cssColor: '#FF9F1C', costCoins: 600 },
  { id: 'frost_owl', name: 'Cryo Owl', perkText: '+20% Cooldown Speed', colorHex: 0x2e9bff, cssColor: '#2E9BFF', costCoins: 850 },
];

export const ZONES: readonly ZoneDef[] = [
  {
    id: 'meadow',
    worldCode: 'World 1-1',
    name: 'Meadow Mayhem',
    unlockLevel: 1,
    groundColor: '#7ED957',
    groundShade: '#5EB83B',
    groundHighlight: '#A7F17E',
    skyTop: '#5BB8FF',
    skyBottom: '#C9ECFF',
    golemName: 'Mossy Gate Golem',
    dragonName: 'IGNIS THE SKY DRAGON',
    dragonColor: 0xe63946,
    dragonBellyColor: 0xffd23f,
    wavesBeforeCastle: 2,
  },
  {
    id: 'sugar',
    worldCode: 'World 2-1',
    name: 'Sugar Canyon',
    unlockLevel: 3,
    groundColor: '#FF9ECF',
    groundShade: '#E06BA8',
    groundHighlight: '#FFC6E4',
    skyTop: '#FF85C8',
    skyBottom: '#FFE3F3',
    golemName: 'Wafer Guardian',
    dragonName: 'SUGARFROST WYRM',
    dragonColor: 0x8b5cf6,
    dragonBellyColor: 0x3fe6ff,
    wavesBeforeCastle: 3,
  },
  {
    id: 'lava',
    worldCode: 'World 3-1',
    name: 'Lava Lagoon',
    unlockLevel: 6,
    groundColor: '#FF8B3D',
    groundShade: '#C95414',
    groundHighlight: '#FFC278',
    skyTop: '#FF5E3A',
    skyBottom: '#FFD199',
    golemName: 'Obsidian Sentinel',
    dragonName: 'MAGMA APEX DRAGON',
    dragonColor: 0xff4500,
    dragonBellyColor: 0xff9f1c,
    wavesBeforeCastle: 3,
  },
];

export const DAILY_REWARD_DAYS = [
  { day: 1, type: 'coins', amount: 120, label: '120' },
  { day: 2, type: 'gems', amount: 5, label: '5' },
  { day: 3, type: 'coins', amount: 260, label: '260' },
  { day: 4, type: 'gems', amount: 10, label: '10' },
  { day: 5, type: 'coins', amount: 450, label: '450' },
  { day: 6, type: 'gems', amount: 18, label: '18' },
  { day: 7, type: 'chest', amount: 800, label: '800 + 25' },
] as const;

export const ENEMY_STATS: Record<
  EnemyTypeId,
  {
    name: string;
    radius: number;
    hp: number;
    speed: number;
    damage: number;
    coinValue: number;
    xpValue: number;
    colorHex: number;
  }
> = {
  gloop: { name: 'Gloop', radius: 0.9, hp: 34, speed: 3.6, damage: 10, coinValue: 14, xpValue: 14, colorHex: 0x4de067 },
  sprout: { name: 'Sprout', radius: 0.72, hp: 22, speed: 5.5, damage: 8, coinValue: 15, xpValue: 16, colorHex: 0xa3e635 },
  boulder: { name: 'Boulder', radius: 1.25, hp: 115, speed: 2.3, damage: 18, coinValue: 32, xpValue: 32, colorHex: 0x94a3b8 },
  splitty: { name: 'Splitty', radius: 1.05, hp: 58, speed: 3.2, damage: 12, coinValue: 22, xpValue: 22, colorHex: 0x38bdf8 },
  zippy: { name: 'Zippy', radius: 0.8, hp: 38, speed: 4.1, damage: 14, coinValue: 24, xpValue: 24, colorHex: 0xff4d8d },
  drake: { name: 'Baby Wyvern', radius: 0.95, hp: 48, speed: 4.6, damage: 14, coinValue: 28, xpValue: 26, colorHex: 0xf97316 },
  knight: { name: 'Castle Knight', radius: 1.18, hp: 135, speed: 3.1, damage: 18, coinValue: 45, xpValue: 38, colorHex: 0x3b82f6 },
  golem: { name: 'Stone Gatekeeper', radius: 2.1, hp: 360, speed: 2.3, damage: 22, coinValue: 160, xpValue: 90, colorHex: 0x64748b },
  pinata: { name: 'Loot Pinata', radius: 1.15, hp: 95, speed: 5.2, damage: 0, coinValue: 220, xpValue: 65, colorHex: 0xffd23f },
};

export const ENCHANT_DEFS: readonly EnchantDef[] = [
  {
    id: 'none',
    name: 'Pure Steel',
    description: 'Clean razor-sharp classic blades.',
    costCoins: 0,
    costGems: 0,
    colorHex: 0x3fe6ff,
    cssColor: '#3FE6FF',
  },
  {
    id: 'inferno',
    name: 'Inferno Edge',
    description: 'Every hit splashes blazing fire AoE around monsters!',
    costCoins: 350,
    costGems: 0,
    colorHex: 0xff9f1c,
    cssColor: '#FF9F1C',
  },
  {
    id: 'tesla',
    name: 'Tesla Core',
    description: 'Every 3rd throw blasts automatic Chain Lightning!',
    costCoins: 550,
    costGems: 0,
    colorHex: 0x3fe6ff,
    cssColor: '#3FE6FF',
  },
  {
    id: 'vampire',
    name: 'Vampire Fang',
    description: 'Every monster defeat heals +4 HP immediately!',
    costCoins: 0,
    costGems: 12,
    colorHex: 0xff4d8d,
    cssColor: '#FF4D8D',
  },
];

export const BOUNTY_DEFS: readonly BountyDef[] = [
  { id: 'b_kills', kind: 'kills', title: 'Defeat 12 Monsters', goal: 12, rewardCoins: 140, rewardGems: 2 },
  { id: 'b_tnt', kind: 'tnt', title: 'Detonate 2 TNT Barrels', goal: 2, rewardCoins: 180, rewardGems: 3 },
  { id: 'b_combo', kind: 'combo', title: 'Reach 15x Hit Combo', goal: 15, rewardCoins: 220, rewardGems: 4 },
  { id: 'b_castle', kind: 'castle', title: 'Step Inside Castle Hall', goal: 1, rewardCoins: 200, rewardGems: 3 },
  { id: 'b_chest', kind: 'chest', title: 'Smash 2 Castle Chests', goal: 2, rewardCoins: 280, rewardGems: 6 },
  { id: 'b_dragon', kind: 'dragon', title: 'Slay the Zone Dragon!', goal: 1, rewardCoins: 500, rewardGems: 12 },
];

export const WHEEL_SLICES: readonly WheelSliceDef[] = [
  { id: 'coins_big', label: '500 COINS', color: '#FFD23F', textColor: '#0B0F26' },
  { id: 'gems_jackpot', label: '12 GEMS', color: '#3FE6FF', textColor: '#0B0F26' },
  { id: 'ticket_food', label: '2 PIES', color: '#FF4D8D', textColor: '#FFFFFF' },
  { id: 'level_up', label: 'INSTANT LV+', color: '#8B5CF6', textColor: '#FFFFFF' },
  { id: 'fury_rush', label: 'FEVER 15s', color: '#FF9F1C', textColor: '#0B0F26' },
  { id: 'coins_mid', label: '220 COINS', color: '#3DDC5A', textColor: '#0B0F26' },
];

export const OUTPOST_DEFS = [
  { id: 'woods', name: 'Crystal Woods Beacon', x: -42, z: 6, colorHex: 0x3fe6ff, rewardCoins: 220, rewardGems: 5 },
  { id: 'river', name: 'River Bridge Camp', x: 42, z: -24, colorHex: 0xffd23f, rewardCoins: 260, rewardGems: 6 },
  { id: 'ruins', name: 'Ancient Ruins Gate', x: -42, z: -38, colorHex: 0x8b5cf6, rewardCoins: 300, rewardGems: 8 },
  { id: 'north', name: 'Citadel Vanguard', x: 16, z: -48, colorHex: 0xff4d8d, rewardCoins: 340, rewardGems: 8 },
] as const;

export const SPIRE_THEMES = [
  { name: 'SKY CLOUD CITADEL', floorHex: '#60A5FA', shadeHex: '#3B82F6', skyTop: '#38BDF8', skyBottom: '#E0F2FE', bossKind: 'golem' as const },
  { name: 'EMERALD STORM TOWER', floorHex: '#4ADE80', shadeHex: '#16A34A', skyTop: '#059669', skyBottom: '#A7F3D0', bossKind: 'dragon' as const },
  { name: 'CRYSTAL PRISM PEAK', floorHex: '#C084FC', shadeHex: '#9333EA', skyTop: '#6D28D9', skyBottom: '#F3E8FF', bossKind: 'golem' as const },
  { name: 'MAGMA INFERNO SPIRE', floorHex: '#FB923C', shadeHex: '#EA580C', skyTop: '#DC2626', skyBottom: '#FED7AA', bossKind: 'dragon' as const },
  { name: 'COSMIC APEX SUMMIT', floorHex: '#334155', shadeHex: '#1E293B', skyTop: '#0F172A', skyBottom: '#4338CA', bossKind: 'dragon' as const },
] as const;
