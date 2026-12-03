import { ZoneId } from './gameConfig';

export const WORLD_STREAM_CONFIG = {
  chunkSize: 64,
  loadRadius: 3,
  unloadRadius: 5,
  minChunkCoord: -4,
  maxChunkCoord: 4,
  // Half-extent of the contiguous 9x9 chunk world (288 units from center)
  worldHalfExtent: 284,
  fastTravelCooldownSec: 10,
} as const;

export const DAY_NIGHT_CONFIG = {
  cycleDurationSec: 720, // 12 minutes real time per full day
  initialPhase: 0.28, // Start in crisp sunlit daytime
  nightStartPhase: 0.68,
  nightEndPhase: 0.94,
  nightLootMultiplier: 2,
  nightHpMultiplier: 1.25,
} as const;

export type WeatherKind = 'rain' | 'sugar' | 'ash';

export interface BiomeDef {
  id: ZoneId;
  name: string;
  shortName: string;
  mapColor: string;
  groundColor: string;
  groundShade: string;
  groundHighlight: string;
  skyTop: string;
  skyBottom: string;
  weather: WeatherKind;
  hazardKind: 'none' | 'frosting_boost' | 'lava_pool';
  accentHex: number;
  treeTopHex: number;
  treeTrunkHex: number;
  rockHex: number;
}

export const BIOME_DEFS: Record<ZoneId, BiomeDef> = {
  meadow: {
    id: 'meadow',
    name: 'Meadow Mayhem',
    shortName: 'Meadow',
    mapColor: '#5ECC46',
    groundColor: '#5ECC46',
    groundShade: '#49B035',
    groundHighlight: '#8BE863',
    skyTop: '#3AB4FF',
    skyBottom: '#B9ECFF',
    weather: 'rain',
    hazardKind: 'none',
    accentHex: 0x3fe6ff,
    treeTopHex: 0x3ddc5a,
    treeTrunkHex: 0x8b5a2b,
    rockHex: 0x94a3b8,
  },
  sugar: {
    id: 'sugar',
    name: 'Sugar Canyon',
    shortName: 'Sugar',
    mapColor: '#F472B6',
    groundColor: '#F472B6',
    groundShade: '#DB2777',
    groundHighlight: '#FBCFE8',
    skyTop: '#7C3AED',
    skyBottom: '#FDE68A',
    weather: 'sugar',
    hazardKind: 'frosting_boost',
    accentHex: 0xf472b6,
    treeTopHex: 0xff9f1c,
    treeTrunkHex: 0xfef3c7,
    rockHex: 0xfb7185,
  },
  lava: {
    id: 'lava',
    name: 'Lava Lagoon',
    shortName: 'Lava',
    mapColor: '#EA580C',
    groundColor: '#334155',
    groundShade: '#1E293B',
    groundHighlight: '#F97316',
    skyTop: '#991B1B',
    skyBottom: '#FDBA74',
    weather: 'ash',
    hazardKind: 'lava_pool',
    accentHex: 0xf97316,
    treeTopHex: 0xfb923c,
    treeTrunkHex: 0x1e293b,
    rockHex: 0x475569,
  },
};

export interface WaypointDef {
  id: string;
  name: string;
  biome: ZoneId;
  x: number;
  z: number;
  startDiscovered?: boolean;
}

export const WORLD_WAYPOINTS: readonly WaypointDef[] = [
  { id: 'wp_hub', name: 'Boomtown Plaza', biome: 'meadow', x: 0, z: 42, startDiscovered: true },
  { id: 'wp_castle', name: 'Castle Courtyard', biome: 'meadow', x: 0, z: -54 },
  { id: 'wp_sugar_arch', name: 'Candy Archway', biome: 'sugar', x: -128, z: 12 },
  { id: 'wp_sugar_peak', name: 'Wafer Citadel', biome: 'sugar', x: -206, z: -96 },
  { id: 'wp_lava_bridge', name: 'Ember Crossing', biome: 'lava', x: 128, z: -12 },
  { id: 'wp_lava_caldera', name: 'Magma Caldera', biome: 'lava', x: 206, z: -102 },
];

export type PoiKind = 'hub' | 'castle' | 'spire' | 'waypoint' | 'landmark';

export interface WorldLandmarkDef {
  id: string;
  name: string;
  kind: PoiKind;
  biome: ZoneId;
  x: number;
  z: number;
  color: string;
}

export const WORLD_LANDMARKS: readonly WorldLandmarkDef[] = [
  { id: 'lm_hub', name: 'Boomtown Hub', kind: 'hub', biome: 'meadow', x: 0, z: 42, color: '#FFD23F' },
  { id: 'lm_castle', name: 'Royal Castle Gate', kind: 'castle', biome: 'meadow', x: 0, z: -69, color: '#3FE6FF' },
  { id: 'lm_spire', name: 'Sky Spire Tower', kind: 'spire', biome: 'meadow', x: -14, z: 30, color: '#A855F7' },
  { id: 'lm_big_tree', name: 'Giant World Tree', kind: 'landmark', biome: 'meadow', x: -64, z: 18, color: '#3DDC5A' },
  { id: 'lm_windmill_n', name: 'Windmill Overlook', kind: 'landmark', biome: 'meadow', x: 58, z: 62, color: '#FFD23F' },
  { id: 'lm_candy_arch', name: 'Candy Cane Arch', kind: 'landmark', biome: 'sugar', x: -128, z: 12, color: '#FF4D8D' },
  { id: 'lm_wafer_fort', name: 'Wafer Fortress', kind: 'landmark', biome: 'sugar', x: -206, z: -96, color: '#F472B6' },
  { id: 'lm_ember_arch', name: 'Obsidian Spire', kind: 'landmark', biome: 'lava', x: 128, z: -12, color: '#FF9F1C' },
  { id: 'lm_volcano_peak', name: 'Volcano Forge', kind: 'landmark', biome: 'lava', x: 206, z: -102, color: '#EF4444' },
];

export function getBiomeAtWorldPos(x: number, z: number): BiomeDef {
  // Subtle organic curved border near +-96 so Sugar (West) and Lava (East) feel seamless
  const curve = Math.sin(z * 0.035) * 10;
  if (x < -96 + curve) return BIOME_DEFS.sugar;
  if (x > 96 + curve) return BIOME_DEFS.lava;
  return BIOME_DEFS.meadow;
}

export function getChunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.round(x / WORLD_STREAM_CONFIG.chunkSize),
    cz: Math.round(z / WORLD_STREAM_CONFIG.chunkSize),
  };
}
