import { EnchantId, FoodTypeId, QualityTier, ZoneId } from '../config/gameConfig';
import { crazyGames } from '../sdk/crazyGames';

const SAVE_KEY = 'blade_buddy_v3';

export interface BladeBuddySettings {
  muted: boolean;
  sfxVolume: number;
  musicVolume: number;
  cameraShake: boolean;
  lowQuality: boolean;
  qualityMode: 'auto' | QualityTier;
}

export interface BladeBuddySave {
  version: number;
  coins: number;
  gems: number;
  xp: number;
  level: number;
  totalKills: number;
  bestTimeSec: number;
  ascendCount: number;
  dragonsSlain: number;
  bestSpireFloor: number;
  capturedOutpostsLifetime: number;
  spinTickets: number;
  selectedEnchant: EnchantId;
  unlockedEnchants: EnchantId[];
  bountyIndex: number;
  bountyProgress: number;
  bountiesCompleted: number;
  unlockedZones: ZoneId[];
  selectedCharacter: string;
  unlockedCharacters: string[];
  selectedWeapon: string;
  unlockedWeapons: string[];
  selectedSidekick: string;
  unlockedSidekicks: string[];
  selectedZone: ZoneId;
  forgeLevels: Record<string, number>;
  foodBag: Record<FoodTypeId, number>;
  dailyStreak: {
    dayIndex: number;
    lastClaimDate: string;
  };
  leaderboard: Array<{ name: string; score: number }>;
  settings: BladeBuddySettings;
  exploredChunks: string[];
  discoveredWaypoints: string[];
  customPin: { x: number; z: number } | null;
}

const DEFAULT_SAVE: BladeBuddySave = {
  version: 4,
  coins: 150,
  gems: 10,
  xp: 0,
  level: 1,
  totalKills: 0,
  bestTimeSec: 0,
  ascendCount: 0,
  dragonsSlain: 0,
  bestSpireFloor: 0,
  capturedOutpostsLifetime: 0,
  spinTickets: 2,
  selectedEnchant: 'none',
  unlockedEnchants: ['none'],
  bountyIndex: 0,
  bountyProgress: 0,
  bountiesCompleted: 0,
  unlockedZones: ['meadow'],
  selectedCharacter: 'blade_kid',
  unlockedCharacters: ['blade_kid'],
  selectedWeapon: 'shuriken',
  unlockedWeapons: ['shuriken'],
  selectedSidekick: 'pup_bot',
  unlockedSidekicks: ['pup_bot'],
  selectedZone: 'meadow',
  forgeLevels: {
    damage: 0,
    fireRate: 0,
    maxHp: 0,
    coinBonus: 0,
    speed: 0,
  },
  foodBag: {
    apple: 2,
    drumstick: 1,
    pie: 0,
  },
  dailyStreak: {
    dayIndex: 0,
    lastClaimDate: '',
  },
  leaderboard: [
    { name: 'DragonSlayer', score: 2450 },
    { name: 'KnightLeo', score: 1840 },
    { name: 'GloopBuster', score: 920 },
  ],
  settings: {
    muted: false,
    sfxVolume: 0.75,
    musicVolume: 0.55,
    cameraShake: true,
    lowQuality: false,
    qualityMode: 'auto',
  },
  exploredChunks: ['0,0', '0,1', '-1,1', '1,1'],
  discoveredWaypoints: ['wp_hub'],
  customPin: null,
};

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function cloneDefault(): BladeBuddySave {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE)) as BladeBuddySave;
}

export class SaveSystem {
  private data: BladeBuddySave = cloneDefault();
  private dirty = false;
  private timer = 0;

  public load(): BladeBuddySave {
    const raw = crazyGames.getItem(SAVE_KEY);
    if (!raw) {
      this.data = cloneDefault();
      return this.data;
    }
    try {
      const p = JSON.parse(raw) as Partial<BladeBuddySave>;
      const base = cloneDefault();
      this.data = {
        ...base,
        ...p,
        forgeLevels: { ...base.forgeLevels, ...(p.forgeLevels ?? {}) },
        foodBag: { ...base.foodBag, ...(p.foodBag ?? {}) },
        dailyStreak: { ...base.dailyStreak, ...(p.dailyStreak ?? {}) },
        settings: { ...base.settings, ...(p.settings ?? {}) },
        unlockedZones: Array.isArray(p.unlockedZones)
          ? Array.from(new Set(['meadow', ...p.unlockedZones])) as ZoneId[]
          : base.unlockedZones,
        unlockedCharacters: Array.isArray(p.unlockedCharacters)
          ? Array.from(new Set(['blade_kid', ...p.unlockedCharacters]))
          : base.unlockedCharacters,
        unlockedWeapons: Array.isArray(p.unlockedWeapons)
          ? Array.from(new Set(['shuriken', ...p.unlockedWeapons]))
          : base.unlockedWeapons,
        unlockedSidekicks: Array.isArray(p.unlockedSidekicks)
          ? Array.from(new Set(['pup_bot', ...p.unlockedSidekicks]))
          : base.unlockedSidekicks,
        unlockedEnchants: Array.isArray(p.unlockedEnchants)
          ? Array.from(new Set(['none', ...p.unlockedEnchants])) as EnchantId[]
          : base.unlockedEnchants,
        exploredChunks: Array.isArray(p.exploredChunks)
          ? Array.from(new Set([...base.exploredChunks, ...p.exploredChunks]))
          : base.exploredChunks,
        discoveredWaypoints: Array.isArray(p.discoveredWaypoints)
          ? Array.from(new Set(['wp_hub', ...p.discoveredWaypoints]))
          : base.discoveredWaypoints,
        customPin:
          p.customPin && typeof p.customPin.x === 'number' && typeof p.customPin.z === 'number'
            ? { x: p.customPin.x, z: p.customPin.z }
            : null,
        version: 4,
      };
    } catch {
      this.data = cloneDefault();
    }
    return this.data;
  }

  public get(): BladeBuddySave {
    return this.data;
  }

  public markDirty(): void {
    this.dirty = true;
  }

  public tickAutoSave(dt: number): void {
    if (!this.dirty) return;
    this.timer += dt;
    if (this.timer >= 2.5) this.saveNow();
  }

  public saveNow(): void {
    this.dirty = false;
    this.timer = 0;
    try {
      crazyGames.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage edge cases
    }
  }

  public canClaimDaily(): boolean {
    return this.data.dailyStreak.lastClaimDate !== getTodayKey();
  }

  public claimDaily(): { claimed: boolean; coins: number; gems: number } {
    if (!this.canClaimDaily()) return { claimed: false, coins: 0, gems: 0 };
    const day = this.data.dailyStreak.dayIndex;
    let coins = 0;
    let gems = 0;
    if (day === 0) coins = 120;
    else if (day === 1) gems = 5;
    else if (day === 2) coins = 260;
    else if (day === 3) gems = 10;
    else if (day === 4) coins = 450;
    else if (day === 5) gems = 18;
    else {
      coins = 800;
      gems = 25;
    }

    this.data.coins += coins;
    this.data.gems += gems;
    this.data.dailyStreak.lastClaimDate = getTodayKey();
    this.data.dailyStreak.dayIndex = (day + 1) % 7;
    this.saveNow();
    return { claimed: true, coins, gems };
  }

  public recordLeaderboard(score: number): void {
    this.data.leaderboard.push({ name: 'You', score: Math.round(score) });
    this.data.leaderboard.sort((a, b) => b.score - a.score);
    this.data.leaderboard = this.data.leaderboard.slice(0, 6);
    this.saveNow();
  }

  public setSettings(partial: Partial<BladeBuddySettings>): void {
    this.data.settings = { ...this.data.settings, ...partial };
    this.saveNow();
  }

  public revealChunk(key: string): boolean {
    if (this.data.exploredChunks.includes(key)) return false;
    this.data.exploredChunks.push(key);
    this.markDirty();
    return true;
  }

  public discoverWaypoint(id: string): boolean {
    if (this.data.discoveredWaypoints.includes(id)) return false;
    this.data.discoveredWaypoints.push(id);
    this.saveNow();
    return true;
  }

  public setCustomPin(pin: { x: number; z: number } | null): void {
    this.data.customPin = pin;
    this.saveNow();
  }
}

export const saveSystem = new SaveSystem();
