import * as THREE from 'three';
import {
  BLADE_WEAPONS,
  CHARACTERS,
  ENEMY_STATS,
  EnemyTypeId,
  PERKS,
  PerkDef,
  SIDEKICKS,
  SIM_CONFIG,
  ZONES,
  ZoneDef,
  ZoneId,
} from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import { HeroRig } from '../entities/HeroRig';
import { crazyGames } from '../sdk/crazyGames';
import { audioSystem } from '../systems/audio';
import { inputManager } from '../systems/input';
import { qualityScaler } from '../systems/quality';
import { saveSystem } from '../systems/save';
import {
  createBlobShadowTexture,
  createSlimeFaceTexture,
} from '../world/ProceduralTextures';
import { WorldBuilder } from '../world/WorldBuilder';

export type RunState = 'playing' | 'levelup' | 'paused' | 'victory' | 'gameover';

export interface FloatingDamageView {
  active: boolean;
  screenX: number;
  screenY: number;
  text: string;
  isCrit: boolean;
  alpha: number;
  scale: number;
}

export interface EnemyHpBarView {
  active: boolean;
  screenX: number;
  screenY: number;
  pct: number;
  isBoss: boolean;
}

export interface HudSnapshot {
  state: RunState;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  coins: number;
  coinsPerSec: number;
  gems: number;
  speedStat: number;
  momentumRatio: number;
  kills: number;
  waveKills: number;
  waveGoal: number;
  waveNumber: number;
  wavesTotal: number;
  zone: ZoneDef;
  elapsedSec: number;
  dashCdRemaining: number;
  dashCdMax: number;
  superCdRemaining: number;
  superCdMax: number;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  perkChoices: PerkDef[];
  rerollsLeft: number;
  activePerks: Array<{ def: PerkDef; stacks: number }>;
  qualityTier: string;
  damageNumbers: FloatingDamageView[];
  enemyHpBars: EnemyHpBarView[];
}

interface EnemySlot {
  active: boolean;
  id: number;
  kind: EnemyTypeId;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  facingYaw: number;
  wobblePhase: number;
  flashTimer: number;
  squashTimer: number;
  contactCooldown: number;
  chillTimer: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  dashingLeft: number;
}

interface BladeProjSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vz: number;
  spin: number;
  damage: number;
  isCrit: boolean;
  pierceLeft: number;
  bouncesLeft: number;
  boomerangTimer: number;
  returning: boolean;
  scale: number;
  life: number;
  hitIds: Set<number>;
}

interface CoinSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  value: number;
  magnetized: boolean;
  spin: number;
  life: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  colorHex: number;
}

interface DamagePopSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  text: string;
  isCrit: boolean;
  life: number;
  maxLife: number;
}

function createShurikenGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const arms = 4;
  const outer = 0.82;
  const inner = 0.24;
  for (let i = 0; i < arms * 2; i++) {
    const a = (i * Math.PI) / arms;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

export class BladeBuddyGame {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world = new WorldBuilder();
  private hero: HeroRig;

  // Instanced pools
  private enemyMesh!: THREE.InstancedMesh;
  private enemyOutlineMesh!: THREE.InstancedMesh;
  private enemyShadowMesh!: THREE.InstancedMesh;
  private bladeMesh!: THREE.InstancedMesh;
  private bladeOutlineMesh!: THREE.InstancedMesh;
  private bladeTrailMesh!: THREE.InstancedMesh;
  private coinMesh!: THREE.InstancedMesh;
  private coinOutlineMesh!: THREE.InstancedMesh;
  private coinRingMesh!: THREE.InstancedMesh;
  private particleMesh!: THREE.InstancedMesh;

  private enemies: EnemySlot[] = [];
  private projectiles: BladeProjSlot[] = [];
  private coins: CoinSlot[] = [];
  private particles: ParticleSlot[] = [];
  private damagePops: DamagePopSlot[] = [];
  private damageViews: FloatingDamageView[] = [];
  private enemyHpViews: EnemyHpBarView[] = [];

  private nextEnemyId = 1;

  // Pre-allocated scratch objects
  private dummyMat = new THREE.Matrix4();
  private dummyPos = new THREE.Vector3();
  private dummyQuat = new THREE.Quaternion();
  private dummyScale = new THREE.Vector3();
  private dummyEuler = new THREE.Euler();
  private dummyColor = new THREE.Color();
  private projVec = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private camDesired = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private ndcVec = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private steerHit = new THREE.Vector3();

  // Simulation state
  private runState: RunState = 'playing';
  private currentZone: ZoneDef = ZONES[0]!;
  private heroX = 0;
  private heroZ = 12;
  private prevHeroX = 0;
  private prevHeroZ = 12;
  private heroYaw = Math.PI; // Facing north toward Castle & slimes!
  private heroMoveRatio = 0;
  private momentum = 0;
  private momentumGraceTimer = 0;

  private hp = 110;
  private maxHp = 110;
  private xp = 0;
  private xpToNext = 50;
  private level = 1;
  private coinsRecent = 0;
  private coinsPerSec = 0;
  private coinsRateTimer = 0;
  private kills = 0;
  private waveNumber = 1;
  private waveKills = 0;
  private waveGoal = 12;
  private bossSpawned = false;
  private elapsedSec = 0;

  // Abilities & Perks
  private throwCooldown = 0;
  private throwAnimTimer = 0;
  private dashCd = 0;
  private dashTimer = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private superCd = 0;
  private orbitPhase = 0;
  private orbitMeshes: THREE.Mesh[] = [];

  private perkStacks = new Map<string, number>();
  private perkChoices: PerkDef[] = [];
  private rerollsLeft = 2;

  private hurtFlashTimer = 0;
  private happyTimer = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private spawnTimer = 0.35;
  private camYaw = 0;
  private rafId = 0;
  private lastTimeMs = 0;
  private accumulator = 0;
  private hudAccum = 0;
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    const save = saveSystem.get();
    this.currentZone = ZONES.find((z) => z.id === save.selectedZone) ?? ZONES[0]!;

    const dpr = Math.min(window.devicePixelRatio || 1, SIM_CONFIG.maxDpr);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(SIM_CONFIG.camera.fov, aspect, 0.5, 190);

    this.world.build(this.scene, this.currentZone);

    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
    this.hero = new HeroRig(charDef, skDef);
    this.scene.add(this.hero.root);

    this.initInstancedPools();
    this.initDataPools();
    this.resetRun();

    window.addEventListener('resize', this.handleResize);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public start(): void {
    this.lastTimeMs = performance.now();
    this.loop(this.lastTimeMs);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, SIM_CONFIG.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private initInstancedPools(): void {
    // 1. Glossy rounded Slime/Monster dome InstancedMesh
    const slimeGeo = new THREE.SphereGeometry(0.95, 16, 12);
    slimeGeo.scale(1.0, 0.82, 1.0);
    const slimeMat = new THREE.MeshLambertMaterial({
      map: createSlimeFaceTexture('#FFFFFF', true),
    });
    this.enemyMesh = new THREE.InstancedMesh(slimeGeo, slimeMat, SIM_CONFIG.maxEnemies);
    this.enemyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyMesh.frustumCulled = false;

    this.enemyOutlineMesh = new THREE.InstancedMesh(
      slimeGeo,
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide }),
      SIM_CONFIG.maxEnemies
    );
    this.enemyOutlineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyOutlineMesh.frustumCulled = false;

    const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.enemyShadowMesh = new THREE.InstancedMesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: createBlobShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
      SIM_CONFIG.maxEnemies
    );
    this.enemyShadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyShadowMesh.frustumCulled = false;

    this.scene.add(this.enemyShadowMesh, this.enemyMesh, this.enemyOutlineMesh);

    // 2. Spinning 4-blade Shurikens + outline + cyan ribbon trail
    const shurikenGeo = createShurikenGeometry();
    this.bladeMesh = new THREE.InstancedMesh(
      shurikenGeo,
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
      SIM_CONFIG.maxProjectiles
    );
    this.bladeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bladeMesh.frustumCulled = false;

    this.bladeOutlineMesh = new THREE.InstancedMesh(
      shurikenGeo,
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide }),
      SIM_CONFIG.maxProjectiles
    );
    this.bladeOutlineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bladeOutlineMesh.frustumCulled = false;

    const trailGeo = new THREE.PlaneGeometry(0.75, 1.8);
    trailGeo.rotateX(-Math.PI / 2);
    this.bladeTrailMesh = new THREE.InstancedMesh(
      trailGeo,
      new THREE.MeshBasicMaterial({
        color: TOKENS.hex.cyan,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
      SIM_CONFIG.maxProjectiles
    );
    this.bladeTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bladeTrailMesh.frustumCulled = false;

    this.scene.add(this.bladeTrailMesh, this.bladeMesh, this.bladeOutlineMesh);

    // 3. Coins + outline + glow ring
    const coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.18, 14);
    coinGeo.rotateX(Math.PI / 2);
    this.coinMesh = new THREE.InstancedMesh(
      coinGeo,
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold }),
      SIM_CONFIG.maxCoins
    );
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;

    this.coinOutlineMesh = new THREE.InstancedMesh(
      coinGeo,
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide }),
      SIM_CONFIG.maxCoins
    );
    this.coinOutlineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinOutlineMesh.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(0.48, 0.72, 16);
    ringGeo.rotateX(-Math.PI / 2);
    this.coinRingMesh = new THREE.InstancedMesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: TOKENS.hex.rewardGold,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      SIM_CONFIG.maxCoins
    );
    this.coinRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinRingMesh.frustumCulled = false;

    this.scene.add(this.coinRingMesh, this.coinMesh, this.coinOutlineMesh);

    // 4. Particles
    const partGeo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    this.particleMesh = new THREE.InstancedMesh(
      partGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      SIM_CONFIG.maxParticles
    );
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
  }

  private initDataPools(): void {
    for (let i = 0; i < SIM_CONFIG.maxEnemies; i++) {
      this.enemies.push({
        active: false,
        id: 0,
        kind: 'gloop',
        x: 0,
        z: 0,
        prevX: 0,
        prevZ: 0,
        hp: 0,
        maxHp: 1,
        speed: 3,
        radius: 0.9,
        damage: 10,
        facingYaw: 0,
        wobblePhase: i * 0.65,
        flashTimer: 0,
        squashTimer: 0,
        contactCooldown: 0,
        chillTimer: 0,
        dashTimer: 2,
        dashDirX: 0,
        dashDirZ: 0,
        dashingLeft: 0,
      });
      this.enemyHpViews.push({
        active: false,
        screenX: 0,
        screenY: 0,
        pct: 1,
        isBoss: false,
      });
    }

    for (let i = 0; i < SIM_CONFIG.maxProjectiles; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 1.15,
        z: 0,
        prevX: 0,
        prevZ: 0,
        vx: 0,
        vz: 0,
        spin: 0,
        damage: 20,
        isCrit: false,
        pierceLeft: 0,
        bouncesLeft: 0,
        boomerangTimer: 0,
        returning: false,
        scale: 1,
        life: 0,
        hitIds: new Set<number>(),
      });
    }

    for (let i = 0; i < SIM_CONFIG.maxCoins; i++) {
      this.coins.push({
        active: false,
        x: 0,
        y: 0.5,
        z: 0,
        prevX: 0,
        prevZ: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        value: 10,
        magnetized: false,
        spin: 0,
        life: 0,
      });
    }

    for (let i = 0; i < SIM_CONFIG.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        scale: 1,
        colorHex: TOKENS.hex.rewardGold,
      });
    }

    for (let i = 0; i < SIM_CONFIG.maxDamageNumbers; i++) {
      this.damagePops.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        text: '',
        isCrit: false,
        life: 0,
        maxLife: 0.6,
      });
      this.damageViews.push({
        active: false,
        screenX: 0,
        screenY: 0,
        text: '',
        isCrit: false,
        alpha: 0,
        scale: 1,
      });
    }
  }

  public applyEquippedLook(): void {
    const save = saveSystem.get();
    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
    const wep = BLADE_WEAPONS.find((w) => w.id === save.selectedWeapon) ?? BLADE_WEAPONS[0]!;
    this.hero.applyCharacter(charDef);
    this.hero.applySidekick(skDef);
    this.hero.applyWeaponColor(wep.colorHex);
    this.refreshDerivedStats();
  }

  public switchZone(zoneId: ZoneId): void {
    const z = ZONES.find((item) => item.id === zoneId);
    if (!z) return;
    saveSystem.get().selectedZone = zoneId;
    saveSystem.saveNow();
    this.currentZone = z;
    this.world.applyZoneTheme(z);
    this.resetRun();
  }

  private refreshDerivedStats(): void {
    const save = saveSystem.get();
    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const hpLvl = save.forgeLevels['maxHp'] ?? 0;
    const thickStacks = this.perkStacks.get('thick_skin') ?? 0;
    const prevMax = this.maxHp;
    this.maxHp = SIM_CONFIG.hero.baseMaxHp + hpLvl * 20 + charDef.hpBonus + thickStacks * 30;
    if (this.maxHp > prevMax) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
    }
  }

  public resetRun(): void {
    this.heroX = 0;
    this.heroZ = 10;
    this.prevHeroX = 0;
    this.prevHeroZ = 10;
    this.heroYaw = Math.PI; // Facing north toward Castle
    this.camYaw = 0;
    this.heroMoveRatio = 0;
    this.momentum = 0;
    this.momentumGraceTimer = 0;

    this.perkStacks.clear();
    this.perkChoices = [];
    this.rerollsLeft = 2;
    this.syncOrbitGuardMeshes();

    this.maxHp = SIM_CONFIG.hero.baseMaxHp;
    this.refreshDerivedStats();
    this.hp = this.maxHp;

    this.xp = 0;
    this.level = 1;
    this.xpToNext = 120;
    this.coinsRecent = 0;
    this.coinsPerSec = 0;
    this.coinsRateTimer = 0;
    this.kills = 0;
    this.waveNumber = 1;
    this.waveKills = 0;
    this.waveGoal = 12;
    this.bossSpawned = false;
    this.elapsedSec = 0;

    this.throwCooldown = 0.25;
    this.throwAnimTimer = 0;
    this.dashCd = 0;
    this.dashTimer = 0;
    this.superCd = 0;
    this.hurtFlashTimer = 0;
    this.happyTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.spawnTimer = 0.55;

    for (const e of this.enemies) e.active = false;
    for (const p of this.projectiles) p.active = false;
    for (const c of this.coins) c.active = false;
    for (const pt of this.particles) pt.active = false;
    for (const dp of this.damagePops) dp.active = false;

    this.applyEquippedLook();

    // Populate meadow ahead of Safe Plaza (z = -6..-20) so player runs forward into combat!
    for (let i = 0; i < 8; i++) {
      this.spawnEnemy('gloop', (i - 3.5) * 4.2, -7 - (i % 3) * 4.2);
    }

    this.runState = 'playing';
    crazyGames.gameplayStart();
    this.syncCameraImmediate();
    this.emitHud();
  }

  public togglePause(force?: boolean): void {
    if (this.runState === 'gameover' || this.runState === 'victory' || this.runState === 'levelup') {
      return;
    }
    const nextPause = force !== undefined ? force : this.runState === 'playing';
    if (nextPause && this.runState === 'playing') {
      this.runState = 'paused';
      crazyGames.gameplayStop();
      this.emitHud();
    } else if (!nextPause && this.runState === 'paused') {
      this.runState = 'playing';
      crazyGames.gameplayStart();
      this.emitHud();
    }
  }

  public pickPerk(index: number): void {
    if (this.runState !== 'levelup') return;
    const chosen = this.perkChoices[index];
    if (!chosen) return;
    audioSystem.playUiClick();
    const cur = this.perkStacks.get(chosen.id) ?? 0;
    this.perkStacks.set(chosen.id, cur + 1);

    if (chosen.id === 'thick_skin') {
      this.refreshDerivedStats();
      this.hp = Math.min(this.maxHp, this.hp + 35);
    } else if (chosen.id === 'orbit_blade') {
      this.syncOrbitGuardMeshes();
    }

    this.perkChoices = [];
    this.runState = 'playing';
    crazyGames.gameplayStart();
    this.emitHud();
  }

  public rerollPerks(): void {
    if (this.runState !== 'levelup' || this.rerollsLeft <= 0) return;
    audioSystem.playUiClick();
    this.rerollsLeft -= 1;
    this.rollPerks();
    this.emitHud();
  }

  private rollPerks(): void {
    const eligible = PERKS.filter(
      (p) => (this.perkStacks.get(p.id) ?? 0) < p.maxStacks
    );
    const pool = [...eligible];
    const picked: PerkDef[] = [];
    while (picked.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]!);
    }
    this.perkChoices = picked;
  }

  private syncOrbitGuardMeshes(): void {
    for (const m of this.orbitMeshes) {
      this.scene.remove(m);
    }
    this.orbitMeshes = [];
    const count = this.perkStacks.get('orbit_blade') ?? 0;
    if (count <= 0) return;

    const geo = createShurikenGeometry();
    const mat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.cyan });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(0.9);
      this.scene.add(m);
      this.orbitMeshes.push(m);
    }
  }

  public getState(): RunState {
    return this.runState;
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const deltaMs = nowMs - this.lastTimeMs;
    this.lastTimeMs = nowMs;
    qualityScaler.recordFrame(deltaMs);

    const dt = Math.min(deltaMs / 1000, SIM_CONFIG.maxFrameDelta);
    this.world.update(dt);

    if (this.runState === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.accumulator += dt;
        while (this.accumulator >= SIM_CONFIG.fixedDt) {
          this.stepFixed(SIM_CONFIG.fixedDt);
          this.accumulator -= SIM_CONFIG.fixedDt;
          if (this.runState !== 'playing') {
            this.accumulator = 0;
            break;
          }
        }
      }
      saveSystem.tickAutoSave(dt);
    }

    const alpha = this.runState === 'playing' ? this.accumulator / SIM_CONFIG.fixedDt : 1;
    this.renderFrame(dt, alpha);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHud();
    }
  };

  private stepFixed(dt: number): void {
    this.elapsedSec += dt;
    const save = saveSystem.get();
    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
    const wep = BLADE_WEAPONS.find((w) => w.id === save.selectedWeapon) ?? BLADE_WEAPONS[0]!;

    const cdSpeed = skDef.id === 'frost_owl' ? 1.2 : 1.0;

    if (this.throwAnimTimer > 0) this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
    if (this.happyTimer > 0) this.happyTimer = Math.max(0, this.happyTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt * cdSpeed);
    if (this.superCd > 0) this.superCd = Math.max(0, this.superCd - dt * cdSpeed);

    this.coinsRateTimer += dt;
    if (this.coinsRateTimer >= 1.0) {
      this.coinsPerSec = Math.round(this.coinsRecent / this.coinsRateTimer);
      this.coinsRecent = 0;
      this.coinsRateTimer = 0;
    }

    const move = inputManager.sample();
    this.camYaw += move.orbitYawDelta;

    // Determine movement vector (WASD / Joystick / optional LMB ground steer)
    let moveX = move.x;
    let moveZ = move.z;
    if (move.pointerSteerActive) {
      this.ndcVec.set(move.pointerNdcX, move.pointerNdcY);
      this.raycaster.setFromCamera(this.ndcVec, this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.steerHit)) {
        const dx = this.steerHit.x - this.heroX;
        const dz = this.steerHit.z - this.heroZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.7) {
          moveX = dx / dist;
          moveZ = dz / dist;
        }
      }
    }

    // Trigger Dash (SPACE)
    if (move.dashPressed && this.dashCd <= 0 && this.dashTimer <= 0) {
      this.dashCd = SIM_CONFIG.hero.dashCooldown;
      this.dashTimer = SIM_CONFIG.hero.dashDuration;
      if (Math.hypot(moveX, moveZ) > 0.1) {
        const cos = Math.cos(this.camYaw);
        const sin = Math.sin(this.camYaw);
        const wx = move.pointerSteerActive ? moveX : moveX * cos + moveZ * sin;
        const wz = move.pointerSteerActive ? moveZ : -moveX * sin + moveZ * cos;
        const len = Math.hypot(wx, wz) || 1;
        this.dashDirX = wx / len;
        this.dashDirZ = wz / len;
      } else {
        this.dashDirX = Math.sin(this.heroYaw);
        this.dashDirZ = Math.cos(this.heroYaw);
      }
      audioSystem.playDash();
      this.spawnPopParticles(this.heroX, 0.9, this.heroZ, TOKENS.hex.cyan, 10);
    }

    // Trigger Super Throw (E)
    if (move.superPressed && this.superCd <= 0) {
      this.superCd = SIM_CONFIG.hero.superCooldown;
      this.throwAnimTimer = 0.24;
      audioSystem.playSuper();
      const fanCount = 8;
      const dmg = this.computeBladeDamage(charDef, skDef, wep) * 1.45;
      for (let i = 0; i < fanCount; i++) {
        const a = this.heroYaw + (i / fanCount) * Math.PI * 2;
        this.spawnBlade(
          this.heroX,
          this.heroZ,
          Math.sin(a) * (SIM_CONFIG.hero.bladeSpeed * 1.15),
          Math.cos(a) * (SIM_CONFIG.hero.bladeSpeed * 1.15),
          dmg,
          true,
          2,
          0,
          1.35
        );
      }
      this.triggerCameraPunch(0.12, 0.16);
    }

    // Hero movement
    this.prevHeroX = this.heroX;
    this.prevHeroZ = this.heroZ;

    const forgeSpeed = (save.forgeLevels['speed'] ?? 0) * 0.06;
    const swiftPerk = (this.perkStacks.get('swift_step') ?? 0) * 0.18;
    const pupSpeed = skDef.id === 'pup_bot' ? 0.12 : 0;
    const totalSpeed =
      SIM_CONFIG.hero.baseSpeed *
      (1 + forgeSpeed + swiftPerk + charDef.speedBonus + pupSpeed + this.momentum * 0.15);

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const dSpd = totalSpeed * SIM_CONFIG.hero.dashSpeedMult;
      this.heroX += this.dashDirX * dSpd * dt;
      this.heroZ += this.dashDirZ * dSpd * dt;
      this.heroYaw = Math.atan2(this.dashDirX, this.dashDirZ);
      this.heroMoveRatio = 1;
      this.momentum = 1;
      this.momentumGraceTimer = SIM_CONFIG.hero.momentumFadeSec;
    } else if (Math.hypot(moveX, moveZ) > 0.02) {
      const cos = Math.cos(this.camYaw);
      const sin = Math.sin(this.camYaw);
      const wx = move.pointerSteerActive ? moveX : moveX * cos + moveZ * sin;
      const wz = move.pointerSteerActive ? moveZ : -moveX * sin + moveZ * cos;

      this.heroX += wx * totalSpeed * dt;
      this.heroZ += wz * totalSpeed * dt;

      const targetYaw = Math.atan2(wx, wz);
      let diff = targetYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * Math.min(1, dt * 14);

      this.heroMoveRatio = 1;
      this.momentum = Math.min(1, this.momentum + dt * 1.4);
      this.momentumGraceTimer = SIM_CONFIG.hero.momentumFadeSec;
    } else {
      this.heroMoveRatio = 0;
      if (this.momentumGraceTimer > 0) {
        this.momentumGraceTimer -= dt;
      } else {
        this.momentum = Math.max(0, this.momentum - dt * 1.1);
      }
    }

    // Clamp to adventure meadow bounds
    this.heroX = Math.max(-25, Math.min(25, this.heroX));
    this.heroZ = Math.max(-28, Math.min(24, this.heroZ));

    // Orbiting Guard Blades perk
    if (this.orbitMeshes.length > 0) {
      this.orbitPhase += dt * 4.2;
      const guardDmg = this.computeBladeDamage(charDef, skDef, wep) * 0.9;
      for (let i = 0; i < this.orbitMeshes.length; i++) {
        const mesh = this.orbitMeshes[i]!;
        const a = this.orbitPhase + (i / this.orbitMeshes.length) * Math.PI * 2;
        const ox = this.heroX + Math.cos(a) * 2.5;
        const oz = this.heroZ + Math.sin(a) * 2.5;
        mesh.position.set(ox, 1.05, oz);
        mesh.rotation.y += dt * 12;

        for (const e of this.enemies) {
          if (!e.active || e.contactCooldown > 0) continue;
          const dx = e.x - ox;
          const dz = e.z - oz;
          const r = e.radius + 0.7;
          if (dx * dx + dz * dz <= r * r) {
            e.contactCooldown = 0.3;
            this.hitEnemy(e, guardDmg, false, dx, dz);
          }
        }
      }
    }

    // Auto-throw spinning blades when outside Safe Plaza (z < 6.4 or |x| > 6)
    const inSafePlaza = Math.hypot(this.heroX, this.heroZ - 12) < 5.6;
    const fireForge = (save.forgeLevels['fireRate'] ?? 0) * 0.1;
    const quickPerk = (this.perkStacks.get('quick_hands') ?? 0) * 0.22;
    const fireRateMult = (1 + fireForge + quickPerk) * wep.fireRateMult;
    const throwRange = SIM_CONFIG.hero.throwRange * (1 + charDef.rangeBonus + this.momentum * 0.2);

    this.throwCooldown -= dt * fireRateMult;
    if (!inSafePlaza && this.throwCooldown <= 0) {
      const target = this.findNearestEnemy(throwRange);
      if (target) {
        this.throwCooldown = SIM_CONFIG.hero.throwCooldown;
        this.throwAnimTimer = 0.16;

        const dx = target.x - this.heroX;
        const dz = target.z - this.heroZ;
        const baseAngle = Math.atan2(dx, dz);
        if (this.heroMoveRatio < 0.05) {
          this.heroYaw = baseAngle;
        }

        const count = 1 + (this.perkStacks.get('twin_blades') ?? 0);
        const pierce = this.perkStacks.get('piercing') ?? 0;
        const bounce = this.perkStacks.get('ricochet') ?? 0;
        const bigMult = 1 + (this.perkStacks.get('big_blades') ?? 0) * 0.3;

        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.18;
          const a = baseAngle + offset;
          const critChance = SIM_CONFIG.hero.critChance + charDef.critBonus;
          const isCrit = Math.random() < critChance;
          const baseDmg = this.computeBladeDamage(charDef, skDef, wep);
          const dmg = isCrit ? baseDmg * SIM_CONFIG.hero.critMult : baseDmg;
          this.spawnBlade(
            this.heroX,
            this.heroZ,
            Math.sin(a) * SIM_CONFIG.hero.bladeSpeed,
            Math.cos(a) * SIM_CONFIG.hero.bladeSpeed,
            dmg,
            isCrit,
            pierce,
            bounce,
            bigMult
          );
        }
        audioSystem.playThrow();
      } else {
        this.throwCooldown = 0.08;
      }
    }

    // Wave & Enemy Spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(0.4, 1.05 - this.waveNumber * 0.12);
      let activeEnemies = 0;
      for (const e of this.enemies) if (e.active) activeEnemies++;
      if (activeEnemies < 28) {
        this.spawnEnemy(this.pickWaveEnemyType());
      }
    }

    if (this.waveNumber >= this.currentZone.wavesToBoss && !this.bossSpawned) {
      this.bossSpawned = true;
      this.spawnEnemy('boss', 0, -24);
      audioSystem.playBossRoar();
    }

    // Update Projectiles
    const hasBoomerang = (this.perkStacks.get('boomerang') ?? 0) > 0;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.prevX = p.x;
      p.prevZ = p.z;
      p.life -= dt;
      p.spin += dt * 24;

      if (hasBoomerang && !p.returning && p.life < 0.55) {
        p.returning = true;
        p.hitIds.clear();
      }
      if (p.returning) {
        const dx = this.heroX - p.x;
        const dz = this.heroZ - p.z;
        const dist = Math.hypot(dx, dz) || 1;
        p.vx = (dx / dist) * SIM_CONFIG.hero.bladeSpeed * 1.1;
        p.vz = (dz / dist) * SIM_CONFIG.hero.bladeSpeed * 1.1;
        if (dist < 1.2) {
          p.active = false;
          continue;
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      for (const e of this.enemies) {
        if (!e.active || p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const hitR = e.radius + 0.72 * p.scale;
        if (dx * dx + dz * dz <= hitR * hitR) {
          p.hitIds.add(e.id);
          this.hitEnemy(e, p.damage, p.isCrit, p.vx, p.vz);

          if ((this.perkStacks.get('frost_edge') ?? 0) > 0) {
            e.chillTimer = 2.2;
          }

          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            const next = this.findNearestEnemyFrom(p.x, p.z, 10, p.hitIds);
            if (next) {
              const ndx = next.x - p.x;
              const ndz = next.z - p.z;
              const nd = Math.hypot(ndx, ndz) || 1;
              p.vx = (ndx / nd) * SIM_CONFIG.hero.bladeSpeed;
              p.vz = (ndz / nd) * SIM_CONFIG.hero.bladeSpeed;
              continue;
            }
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            p.active = false;
            break;
          }
        }
      }
    }

    // Update Enemies
    for (const e of this.enemies) {
      if (!e.active) continue;
      e.prevX = e.x;
      e.prevZ = e.z;
      e.wobblePhase += dt * (e.kind === 'sprout' ? 10 : 7.5);
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.squashTimer > 0) e.squashTimer = Math.max(0, e.squashTimer - dt);
      if (e.contactCooldown > 0) e.contactCooldown = Math.max(0, e.contactCooldown - dt);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);

      const dx = this.heroX - e.x;
      const dz = this.heroZ - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const chillMult = e.chillTimer > 0 ? 0.6 : 1.0;

      if (e.kind === 'zippy') {
        if (e.dashingLeft > 0) {
          e.dashingLeft -= dt;
          e.x += e.dashDirX * 13 * chillMult * dt;
          e.z += e.dashDirZ * 13 * chillMult * dt;
        } else {
          e.facingYaw = Math.atan2(dx, dz);
          e.x += (dx / dist) * e.speed * chillMult * dt;
          e.z += (dz / dist) * e.speed * chillMult * dt;
          e.dashTimer -= dt;
          if (e.dashTimer <= 0 && dist < 11) {
            e.dashTimer = 2.6;
            e.dashingLeft = 0.35;
            e.dashDirX = dx / dist;
            e.dashDirZ = dz / dist;
          }
        }
      } else {
        e.facingYaw = Math.atan2(dx, dz);
        e.x += (dx / dist) * e.speed * chillMult * dt;
        e.z += (dz / dist) * e.speed * chillMult * dt;
      }

      if (dist < e.radius + 0.72 && e.contactCooldown <= 0 && this.dashTimer <= 0) {
        e.contactCooldown = 0.7;
        this.damageHero(e.damage);
      }

      // Keep monsters outside the Safe Plaza (0, 12, radius 6.2)
      const pdx = e.x;
      const pdz = e.z - 12;
      const pDist = Math.hypot(pdx, pdz) || 1;
      if (pDist < 6.4) {
        e.x = (pdx / pDist) * 6.4;
        e.z = 12 + (pdz / pDist) * 6.4;
      }
    }

    // Update Coins
    const magPerk = 1 + (this.perkStacks.get('magnet') ?? 0) * 0.55;
    const pupMag = skDef.id === 'pup_bot' ? 1.3 : 1.0;
    const pickupRadius = SIM_CONFIG.hero.pickupRadius * magPerk * pupMag;

    for (const c of this.coins) {
      if (!c.active) continue;
      c.prevX = c.x;
      c.prevZ = c.z;
      c.life -= dt;
      c.spin += dt * 4.5;
      if (c.life <= 0) {
        c.active = false;
        continue;
      }

      const dx = this.heroX - c.x;
      const dz = this.heroZ - c.z;
      const dist = Math.hypot(dx, dz) || 1;
      if (dist < pickupRadius && c.y <= 0.85) c.magnetized = true;

      if (c.magnetized) {
        c.x += (dx / dist) * 21 * dt;
        c.z += (dz / dist) * 21 * dt;
        c.y += (1.1 - c.y) * Math.min(1, dt * 10);
      } else {
        c.vy -= 18 * dt;
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        c.y += c.vy * dt;
        if (c.y < 0.5) {
          c.y = 0.5;
          c.vy = Math.abs(c.vy) > 1.8 ? Math.abs(c.vy) * 0.42 : 0;
          c.vx *= 0.72;
          c.vz *= 0.72;
        }
      }

      if (dist < 1.1) {
        c.active = false;
        audioSystem.playCoinDing();
        save.coins += c.value;
        this.coinsRecent += c.value;
        saveSystem.markDirty();
      }
    }

    // Update Particles & Damage Pops
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy -= 16 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.y < 0.15) {
        pt.y = 0.15;
        pt.vy *= -0.35;
      }
    }

    for (const dp of this.damagePops) {
      if (!dp.active) continue;
      dp.life -= dt;
      dp.y += dt * 2.0;
      if (dp.life <= 0) dp.active = false;
    }
  }

  private computeBladeDamage(
    charDef: (typeof CHARACTERS)[number],
    skDef: (typeof SIDEKICKS)[number],
    wep: (typeof BLADE_WEAPONS)[number]
  ): number {
    const save = saveSystem.get();
    const dmgForge = (save.forgeLevels['damage'] ?? 0) * 0.15;
    const bigPerk = (this.perkStacks.get('big_blades') ?? 0) * 0.2;
    const skBonus = skDef.id === 'ember_sprite' ? 0.2 : 0;
    const momBonus = this.momentum * (charDef.id === 'blade_kid' ? 0.45 : 0.35);
    const ascendMult = 1 + save.ascendCount * 0.5;
    return (
      SIM_CONFIG.hero.baseDamage *
      (1 + dmgForge + bigPerk + skBonus + momBonus) *
      wep.damageMult *
      ascendMult
    );
  }

  private pickWaveEnemyType(): EnemyTypeId {
    const r = Math.random();
    if (this.waveNumber === 1) return r < 0.7 ? 'gloop' : 'sprout';
    if (this.waveNumber === 2) {
      if (r < 0.45) return 'gloop';
      if (r < 0.75) return 'sprout';
      return 'splitty';
    }
    if (r < 0.3) return 'gloop';
    if (r < 0.5) return 'sprout';
    if (r < 0.7) return 'splitty';
    if (r < 0.85) return 'boulder';
    return 'zippy';
  }

  private findNearestEnemy(maxRange: number): EnemySlot | null {
    let best: EnemySlot | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const dx = e.x - this.heroX;
      const dz = e.z - this.heroZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private findNearestEnemyFrom(
    x: number,
    z: number,
    maxRange: number,
    ignore: Set<number>
  ): EnemySlot | null {
    let best: EnemySlot | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const e of this.enemies) {
      if (!e.active || ignore.has(e.id)) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private spawnEnemy(kind: EnemyTypeId, customX?: number, customZ?: number): void {
    const slot = this.enemies.find((e) => !e.active);
    if (!slot) return;
    const stats = ENEMY_STATS[kind];
    const zoneScale = this.currentZone.id === 'lava' ? 2.1 : this.currentZone.id === 'sugar' ? 1.45 : 1.0;
    const waveScale = 1 + (this.waveNumber - 1) * 0.22;

    let x = customX;
    let z = customZ;
    if (x === undefined || z === undefined) {
      const a = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 8;
      x = Math.max(-23, Math.min(23, this.heroX + Math.cos(a) * dist));
      z = Math.max(-26, Math.min(6, this.heroZ + Math.sin(a) * dist));
    }

    slot.active = true;
    slot.id = this.nextEnemyId++;
    slot.kind = kind;
    slot.x = x;
    slot.z = z;
    slot.prevX = x;
    slot.prevZ = z;
    slot.maxHp = Math.round(stats.hp * zoneScale * waveScale);
    slot.hp = slot.maxHp;
    slot.speed = stats.speed;
    slot.radius = stats.radius;
    slot.damage = stats.damage;
    slot.facingYaw = Math.atan2(this.heroX - x, this.heroZ - z);
    slot.flashTimer = 0;
    slot.squashTimer = 0;
    slot.contactCooldown = 0.25;
    slot.chillTimer = 0;
    slot.dashTimer = 2.0;
    slot.dashingLeft = 0;
  }

  private spawnBlade(
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    isCrit: boolean,
    pierceLeft: number,
    bouncesLeft: number,
    scale: number
  ): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = 1.15;
    slot.z = z;
    slot.prevX = x;
    slot.prevZ = z;
    slot.vx = vx;
    slot.vz = vz;
    slot.spin = 0;
    slot.damage = damage;
    slot.isCrit = isCrit;
    slot.pierceLeft = pierceLeft;
    slot.bouncesLeft = bouncesLeft;
    slot.boomerangTimer = 0;
    slot.returning = false;
    slot.scale = scale;
    slot.life = 0.95;
    slot.hitIds.clear();
  }

  private hitEnemy(
    e: EnemySlot,
    damage: number,
    isCrit: boolean,
    vx: number,
    vz: number
  ): void {
    e.hp -= damage;
    e.flashTimer = 0.1;
    e.squashTimer = 0.18;

    const len = Math.hypot(vx, vz) || 1;
    const kb = e.kind === 'boss' ? 0.15 : 0.65;
    e.x += (vx / len) * kb;
    e.z += (vz / len) * kb;

    audioSystem.playHitPop(isCrit);
    this.spawnDamagePop(e.x, e.kind === 'boss' ? 3.5 : 2.0, e.z, `${Math.round(damage)}${isCrit ? '!' : ''}`, isCrit);
    this.spawnPopParticles(e.x, 1.0, e.z, isCrit ? TOKENS.hex.rewardGold : TOKENS.hex.cyan, 6);

    if (isCrit) {
      this.hitstopTimer = 0.04;
      this.triggerCameraPunch(0.09, 0.12);
    }

    if (e.hp <= 0) {
      e.active = false;
      this.kills += 1;
      this.waveKills += 1;

      const save = saveSystem.get();
      save.totalKills += 1;
      saveSystem.markDirty();

      const stats = ENEMY_STATS[e.kind];
      const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
      const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
      const coinForge = (save.forgeLevels['coinBonus'] ?? 0) * 0.15;
      const kingPerk = (this.perkStacks.get('kings_grace') ?? 0) * 0.45;
      const skCoin = skDef.id === 'gold_slime' ? 0.25 : 0;
      const coinMult = 1 + coinForge + kingPerk + charDef.coinBonus + skCoin;

      this.spawnPopParticles(e.x, 0.9, e.z, TOKENS.hex.rewardGold, e.kind === 'boss' ? 26 : 10);
      this.spawnPopParticles(e.x, 0.9, e.z, stats.colorHex, 6);
      this.spawnCoinBurst(e.x, e.z, Math.round(stats.coinValue * coinMult), e.kind === 'boss' ? 8 : 2);
      this.grantXp(stats.xpValue);

      if (e.kind === 'splitty') {
        this.spawnEnemy('sprout', e.x - 1.0, e.z);
        this.spawnEnemy('sprout', e.x + 1.0, e.z);
      }

      if (e.kind === 'boss') {
        save.gems += 5;
        if (this.elapsedSec < save.bestTimeSec || save.bestTimeSec === 0) {
          save.bestTimeSec = Math.round(this.elapsedSec);
        }
        saveSystem.recordLeaderboard(save.coins + this.kills * 15);
        crazyGames.happytime();
        this.runState = 'victory';
        crazyGames.gameplayStop();
        this.emitHud();
        return;
      }

      if (this.waveKills >= this.waveGoal && this.waveNumber < this.currentZone.wavesToBoss) {
        this.waveNumber += 1;
        this.waveKills = 0;
        this.waveGoal += 4;
      }
    }
  }

  private spawnCoinBurst(x: number, z: number, totalValue: number, count: number): void {
    const each = Math.max(1, Math.round(totalValue / count));
    for (let i = 0; i < count; i++) {
      const slot = this.coins.find((c) => !c.active);
      if (!slot) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 2.5;
      slot.active = true;
      slot.x = x;
      slot.y = 0.85;
      slot.z = z;
      slot.prevX = x;
      slot.prevZ = z;
      slot.vx = Math.cos(a) * spd;
      slot.vy = 5.4 + Math.random() * 2.2;
      slot.vz = Math.sin(a) * spd;
      slot.value = each;
      slot.magnetized = false;
      slot.spin = Math.random() * Math.PI;
      slot.life = 18;
    }
  }

  private spawnPopParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number
  ): void {
    const scaled = Math.max(2, Math.round(count * qualityScaler.getParticleMultiplier()));
    let spawned = 0;
    for (const pt of this.particles) {
      if (pt.active) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 4.8;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.z = z;
      pt.vx = Math.cos(a) * spd;
      pt.vy = 3.8 + Math.random() * 4.5;
      pt.vz = Math.sin(a) * spd;
      pt.maxLife = 0.35 + Math.random() * 0.25;
      pt.life = pt.maxLife;
      pt.scale = 0.65 + Math.random() * 0.7;
      pt.colorHex = colorHex;
      spawned++;
      if (spawned >= scaled) break;
    }
  }

  private spawnDamagePop(x: number, y: number, z: number, text: string, isCrit: boolean): void {
    const slot = this.damagePops.find((d) => !d.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.5;
    slot.y = y;
    slot.z = z;
    slot.text = text;
    slot.isCrit = isCrit;
    slot.maxLife = isCrit ? 0.72 : 0.55;
    slot.life = slot.maxLife;
  }

  private grantXp(amount: number): void {
    this.xp += amount;
    const save = saveSystem.get();
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = 120 + (this.level - 1) * 95;
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.happyTimer = 1.0;
      audioSystem.playLevelUp();
      this.spawnPopParticles(this.heroX, 1.5, this.heroZ, TOKENS.hex.rewardGold, 22);

      this.rollPerks();
      if (this.perkChoices.length > 0 && this.runState === 'playing') {
        this.runState = 'levelup';
        crazyGames.gameplayStop();
        this.emitHud();
      }
    }
    save.xp = this.xp;
    if (this.level > save.level) {
      save.level = this.level;
    }
  }

  private damageHero(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
    this.hurtFlashTimer = 0.25;
    audioSystem.playHurt();
    this.triggerCameraPunch(0.14, 0.2);
    if (this.hp <= 0) {
      this.runState = 'gameover';
      crazyGames.gameplayStop();
      saveSystem.recordLeaderboard(saveSystem.get().coins + this.kills * 15);
      saveSystem.saveNow();
      this.emitHud();
    }
  }

  private triggerCameraPunch(duration: number, intensity: number): void {
    if (!saveSystem.get().settings.cameraShake) return;
    this.shakeTimer = duration;
    this.shakeIntensity = intensity;
  }

  private syncCameraImmediate(): void {
    const d = SIM_CONFIG.camera.distance;
    const h = SIM_CONFIG.camera.height;
    this.camera.position.set(
      this.heroX + Math.sin(this.camYaw) * d,
      h,
      this.heroZ + Math.cos(this.camYaw) * d
    );
    this.camera.lookAt(this.heroX, 1.4, this.heroZ + SIM_CONFIG.camera.lookAheadZ);
  }

  private renderFrame(dt: number, alpha: number): void {
    const ix = this.prevHeroX + (this.heroX - this.prevHeroX) * alpha;
    const iz = this.prevHeroZ + (this.heroZ - this.prevHeroZ) * alpha;

    this.hero.root.position.set(ix, 0, iz);
    this.hero.bodyPivot.rotation.y = this.heroYaw;
    this.hero.updateAnimation(
      dt,
      this.heroMoveRatio,
      this.throwAnimTimer,
      this.hurtFlashTimer,
      this.happyTimer,
      this.dashTimer > 0
    );

    const d = SIM_CONFIG.camera.distance;
    const h = SIM_CONFIG.camera.height;
    this.camDesired.set(
      ix + Math.sin(this.camYaw) * d,
      h,
      iz + Math.cos(this.camYaw) * d
    );
    this.camera.position.lerp(this.camDesired, Math.min(1, dt * SIM_CONFIG.camera.followSmooth));

    if (this.shakeTimer > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    this.camTarget.set(
      ix - Math.sin(this.camYaw) * 4.2,
      1.3,
      iz - Math.cos(this.camYaw) * 4.2
    );
    this.camera.lookAt(this.camTarget);

    this.syncEnemyInstances(alpha);
    this.syncBladeInstances(alpha);
    this.syncCoinInstances(alpha);
    this.syncParticleInstances();
    this.projectOverlays();

    this.renderer.render(this.scene, this.camera);
  }

  private syncEnemyInstances(alpha: number): void {
    let idx = 0;
    for (const e of this.enemies) {
      if (!e.active) continue;
      const ex = e.prevX + (e.x - e.prevX) * alpha;
      const ez = e.prevZ + (e.z - e.prevZ) * alpha;
      const baseScale = e.kind === 'boss' ? 2.5 : e.kind === 'boulder' ? 1.35 : e.kind === 'sprout' ? 0.78 : 1.0;

      const hop = Math.abs(Math.sin(e.wobblePhase)) * 0.25 * baseScale;
      const squash = e.squashTimer > 0 ? 0.22 : Math.sin(e.wobblePhase) * 0.08;
      const sx = baseScale * (1 + squash);
      const sy = baseScale * (1 - squash);
      const sz = baseScale * (1 + squash);

      this.dummyPos.set(ex, 0.76 * sy + hop, ez);
      this.dummyEuler.set(0, e.facingYaw, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(sx, sy, sz);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.enemyMesh.setMatrixAt(idx, this.dummyMat);

      const colorHex =
        e.flashTimer > 0
          ? 0xffffff
          : e.chillTimer > 0
            ? TOKENS.hex.cyan
            : e.kind === 'boss'
              ? this.currentZone.bossColor
              : ENEMY_STATS[e.kind].colorHex;
      this.dummyColor.setHex(colorHex);
      this.enemyMesh.setColorAt(idx, this.dummyColor);

      this.dummyScale.set(sx * 1.08, sy * 1.08, sz * 1.08);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.enemyOutlineMesh.setMatrixAt(idx, this.dummyMat);

      this.dummyPos.set(ex, 0.04, ez);
      this.dummyQuat.identity();
      const sh = baseScale * Math.max(0.65, 1 - hop * 0.4);
      this.dummyScale.set(sh, 1, sh);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.enemyShadowMesh.setMatrixAt(idx, this.dummyMat);

      idx++;
    }
    this.enemyMesh.count = idx;
    this.enemyOutlineMesh.count = idx;
    this.enemyShadowMesh.count = idx;
    this.enemyMesh.instanceMatrix.needsUpdate = true;
    if (this.enemyMesh.instanceColor) this.enemyMesh.instanceColor.needsUpdate = true;
    this.enemyOutlineMesh.instanceMatrix.needsUpdate = true;
    this.enemyShadowMesh.instanceMatrix.needsUpdate = true;
  }

  private syncBladeInstances(alpha: number): void {
    const save = saveSystem.get();
    const wep = BLADE_WEAPONS.find((w) => w.id === save.selectedWeapon) ?? BLADE_WEAPONS[0]!;
    let idx = 0;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      const px = p.prevX + (p.x - p.prevX) * alpha;
      const pz = p.prevZ + (p.z - p.prevZ) * alpha;
      const s = (p.isCrit ? 1.25 : 1.0) * p.scale;

      this.dummyPos.set(px, p.y, pz);
      this.dummyEuler.set(0, p.spin, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(s, s, s);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.bladeMesh.setMatrixAt(idx, this.dummyMat);
      this.dummyColor.setHex(p.isCrit ? TOKENS.hex.rewardGold : wep.colorHex);
      this.bladeMesh.setColorAt(idx, this.dummyColor);

      this.dummyScale.set(s * 1.15, s * 1.25, s * 1.15);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.bladeOutlineMesh.setMatrixAt(idx, this.dummyMat);

      const yaw = Math.atan2(p.vx, p.vz);
      this.dummyPos.set(px - p.vx * 0.038, p.y - 0.05, pz - p.vz * 0.038);
      this.dummyEuler.set(0, yaw, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(s, 1, 1.3);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.bladeTrailMesh.setMatrixAt(idx, this.dummyMat);

      idx++;
    }
    this.bladeMesh.count = idx;
    this.bladeOutlineMesh.count = idx;
    this.bladeTrailMesh.count = idx;
    this.bladeMesh.instanceMatrix.needsUpdate = true;
    if (this.bladeMesh.instanceColor) this.bladeMesh.instanceColor.needsUpdate = true;
    this.bladeOutlineMesh.instanceMatrix.needsUpdate = true;
    this.bladeTrailMesh.instanceMatrix.needsUpdate = true;
  }

  private syncCoinInstances(alpha: number): void {
    let idx = 0;
    for (const c of this.coins) {
      if (!c.active) continue;
      const cx = c.prevX + (c.x - c.prevX) * alpha;
      const cz = c.prevZ + (c.z - c.prevZ) * alpha;
      const bob = Math.sin(c.spin * 1.4) * 0.14;

      this.dummyPos.set(cx, c.y + bob, cz);
      this.dummyEuler.set(0, c.spin, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(1, 1, 1);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.coinMesh.setMatrixAt(idx, this.dummyMat);

      this.dummyScale.set(1.18, 1.18, 1.28);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.coinOutlineMesh.setMatrixAt(idx, this.dummyMat);

      this.dummyPos.set(cx, 0.04, cz);
      this.dummyQuat.identity();
      const ringPulse = 1 + Math.sin(c.spin * 2) * 0.12;
      this.dummyScale.set(ringPulse, 1, ringPulse);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.coinRingMesh.setMatrixAt(idx, this.dummyMat);

      idx++;
    }
    this.coinMesh.count = idx;
    this.coinOutlineMesh.count = idx;
    this.coinRingMesh.count = idx;
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.coinOutlineMesh.instanceMatrix.needsUpdate = true;
    this.coinRingMesh.instanceMatrix.needsUpdate = true;
  }

  private syncParticleInstances(): void {
    let idx = 0;
    for (const pt of this.particles) {
      if (!pt.active) continue;
      const ratio = pt.life / pt.maxLife;
      const s = pt.scale * ratio;
      this.dummyPos.set(pt.x, pt.y, pt.z);
      this.dummyEuler.set(ratio * 4, ratio * 5, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(s, s, s);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.particleMesh.setMatrixAt(idx, this.dummyMat);
      this.dummyColor.setHex(pt.colorHex);
      this.particleMesh.setColorAt(idx, this.dummyColor);
      idx++;
    }
    this.particleMesh.count = idx;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private projectOverlays(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    for (let i = 0; i < this.damagePops.length; i++) {
      const dp = this.damagePops[i]!;
      const view = this.damageViews[i]!;
      if (!dp.active) {
        view.active = false;
        continue;
      }
      this.projVec.set(dp.x, dp.y, dp.z).project(this.camera);
      if (this.projVec.z > 1) {
        view.active = false;
        continue;
      }
      const progress = 1 - dp.life / dp.maxLife;
      const pop = progress < 0.2 ? 1.45 - progress * 2.2 : 1.0;
      view.active = true;
      view.screenX = (this.projVec.x * 0.5 + 0.5) * w;
      view.screenY = (-this.projVec.y * 0.5 + 0.5) * h;
      view.text = dp.text;
      view.isCrit = dp.isCrit;
      view.alpha = Math.min(1, (dp.life / dp.maxLife) * 1.5);
      view.scale = (dp.isCrit ? 1.28 : 1.0) * pop;
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]!;
      const hpView = this.enemyHpViews[i]!;
      if (!e.active || e.hp >= e.maxHp) {
        hpView.active = false;
        continue;
      }
      const headY = e.kind === 'boss' ? 4.4 : 2.1;
      this.projVec.set(e.x, headY, e.z).project(this.camera);
      if (this.projVec.z > 1) {
        hpView.active = false;
        continue;
      }
      hpView.active = true;
      hpView.screenX = (this.projVec.x * 0.5 + 0.5) * w;
      hpView.screenY = (-this.projVec.y * 0.5 + 0.5) * h;
      hpView.pct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      hpView.isBoss = e.kind === 'boss';
    }
  }

  private emitHud(): void {
    const save = saveSystem.get();
    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const boss = this.enemies.find((e) => e.active && e.kind === 'boss');

    const activePerks = Array.from(this.perkStacks.entries())
      .map(([id, stacks]) => {
        const def = PERKS.find((p) => p.id === id);
        return def ? { def, stacks } : null;
      })
      .filter((x): x is { def: PerkDef; stacks: number } => Boolean(x));

    this.onHudUpdate({
      state: this.runState,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      coins: save.coins,
      coinsPerSec: this.coinsPerSec,
      gems: save.gems,
      speedStat: Math.round(SIM_CONFIG.hero.baseSpeed * (1 + charDef.speedBonus + this.momentum * 0.15) * 10),
      momentumRatio: this.momentum,
      kills: this.kills,
      waveKills: this.waveKills,
      waveGoal: this.waveGoal,
      waveNumber: this.waveNumber,
      wavesTotal: this.currentZone.wavesToBoss,
      zone: this.currentZone,
      elapsedSec: this.elapsedSec,
      dashCdRemaining: this.dashCd,
      dashCdMax: SIM_CONFIG.hero.dashCooldown,
      superCdRemaining: this.superCd,
      superCdMax: SIM_CONFIG.hero.superCooldown,
      bossActive: Boolean(boss),
      bossName: this.currentZone.bossName,
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      perkChoices: this.perkChoices,
      rerollsLeft: this.rerollsLeft,
      activePerks,
      qualityTier: qualityScaler.getTier(),
      damageNumbers: this.damageViews,
      enemyHpBars: this.enemyHpViews,
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
