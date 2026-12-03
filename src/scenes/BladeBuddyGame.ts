import * as THREE from 'three';
import {
  BLADE_WEAPONS,
  BOUNTY_DEFS,
  BountyDef,
  CHARACTERS,
  ENCHANT_DEFS,
  ENEMY_STATS,
  EnemyTypeId,
  FOODS,
  FoodTypeId,
  PERKS,
  PerkDef,
  SIDEKICKS,
  SIM_CONFIG,
  SPIRE_THEMES,
  WHEEL_SLICES,
  WheelSliceDef,
  ZONES,
  ZoneDef,
  ZoneId,
} from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import { DragonBossRig } from '../entities/DragonBoss';
import { GolemTitanRig } from '../entities/GolemTitan';
import { HeroRig } from '../entities/HeroRig';
import { crazyGames } from '../sdk/crazyGames';
import { audioSystem } from '../systems/audio';
import { inputManager } from '../systems/input';
import { qualityScaler } from '../systems/quality';
import { saveSystem } from '../systems/save';
import {
  createBlobShadowTexture,
  createGolemFaceTexture,
  createSlimeFaceTexture,
} from '../world/ProceduralTextures';
import { WorldArea, WorldBuilder } from '../world/WorldBuilder';
import { AtmosphereSystem, DayPeriod } from '../world/AtmosphereSystem';
import {
  DAY_NIGHT_CONFIG,
  getBiomeAtWorldPos,
  getChunkKey,
  WORLD_LANDMARKS,
  WORLD_STREAM_CONFIG,
  WORLD_WAYPOINTS,
  worldToChunk,
} from '../config/worldConfig';
import { WorldChunkManager } from '../world/WorldChunkManager';

export type RunState = 'playing' | 'levelup' | 'paused' | 'victory' | 'gameover' | 'spire_choice';
export type QuestStage = 'meadow_waves' | 'gatekeeper' | 'enter_castle' | 'dragon_boss';
export type StationId = 'none' | 'forge' | 'wardrobe' | 'bakery' | 'lucky';

export interface MinimapDot {
  x: number;
  z: number;
  color: string;
  size: number;
}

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
  area: WorldArea;
  spireFloor: number;
  bestSpireFloor: number;
  spireRemaining: number;
  outpostCapturePct: number;
  outpostName: string;
  minimapHalf: number;
  minimapHeroX: number;
  minimapHeroZ: number;
  minimapDots: MinimapDot[];
  questStage: QuestStage;
  objectiveText: string;
  compassLabel: string;
  compassAngleDeg: number;
  nearStation: StationId;
  bountyTitle: string;
  bountyProgress: number;
  bountyGoal: number;
  bountyRewardText: string;
  spinTickets: number;
  worldEventLabel: string;
  toastTitle: string;
  toastBody: string;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  coins: number;
  gems: number;
  foodBag: Record<FoodTypeId, number>;
  foodBuffRemaining: number;
  foodBuffName: string;
  comboCount: number;
  feverRemaining: number;
  shrineBuffLabel: string;
  shrineBuffRemaining: number;
  kills: number;
  waveNumber: number;
  wavesTotal: number;
  zone: ZoneDef;
  elapsedSec: number;
  dashCdRemaining: number;
  dashCdMax: number;
  superCdRemaining: number;
  superCdMax: number;
  cycloneCdRemaining: number;
  cycloneCdMax: number;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  perkChoices: PerkDef[];
  rerollsLeft: number;
  activePerks: Array<{ def: PerkDef; stacks: number }>;
  qualityTier: string;
  biomeId: ZoneId;
  biomeName: string;
  dayPeriod: DayPeriod;
  dayPhase: number;
  isNight: boolean;
  fastTravelCd: number;
  activeChunks: number;
  exploredChunks: string[];
  discoveredWaypoints: string[];
  customPin: { x: number; z: number } | null;
  compassPois: Array<{ name: string; distM: number; angleDeg: number; color: string }>;
  damageNumbers: FloatingDamageView[];
  enemyHpBars: EnemyHpBarView[];
}

interface EnemySlot {
  active: boolean;
  id: number;
  kind: EnemyTypeId;
  isNightmare: boolean;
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
  returning: boolean;
  scale: number;
  life: number;
  hitIds: Set<number>;
}

interface EnemyProjSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  life: number;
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

interface FoodDropSlot {
  active: boolean;
  kind: FoodTypeId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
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

interface ShockwaveSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  maxRadius: number;
  colorHex: number;
}

interface LightningSlot {
  active: boolean;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  life: number;
}

interface MeteorTargetSlot {
  active: boolean;
  x: number;
  z: number;
  timer: number;
  maxTimer: number;
  radius: number;
  damage: number;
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

function createFlyerGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.9);
  shape.lineTo(1.05, -0.25);
  shape.lineTo(0.32, -0.75);
  shape.lineTo(-0.32, -0.75);
  shape.lineTo(-1.05, -0.25);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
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
  private chunkManager = new WorldChunkManager();
  private atmosphere = new AtmosphereSystem();
  private hero: HeroRig;
  private heroAuraRing!: THREE.Mesh;
  private guideArrowMesh!: THREE.Mesh;
  private dragonRig = new DragonBossRig();
  private golemRigs = [new GolemTitanRig(1.2), new GolemTitanRig(1.0)];

  // Instanced pools: 3 distinct enemy visual silhouettes!
  private slimeMesh!: THREE.InstancedMesh;
  private slimeOutlineMesh!: THREE.InstancedMesh;
  private armorMesh!: THREE.InstancedMesh;
  private armorOutlineMesh!: THREE.InstancedMesh;
  private flyerMesh!: THREE.InstancedMesh;
  private flyerOutlineMesh!: THREE.InstancedMesh;
  private enemyShadowMesh!: THREE.InstancedMesh;

  private bladeMesh!: THREE.InstancedMesh;
  private bladeOutlineMesh!: THREE.InstancedMesh;
  private bladeTrailMesh!: THREE.InstancedMesh;
  private fireballMesh!: THREE.InstancedMesh;
  private coinMesh!: THREE.InstancedMesh;
  private coinOutlineMesh!: THREE.InstancedMesh;
  private coinRingMesh!: THREE.InstancedMesh;
  private foodMesh!: THREE.InstancedMesh;
  private particleMesh!: THREE.InstancedMesh;
  private shockwaveMesh!: THREE.InstancedMesh;
  private lightningMesh!: THREE.InstancedMesh;
  private meteorMesh!: THREE.InstancedMesh;

  private enemies: EnemySlot[] = [];
  private projectiles: BladeProjSlot[] = [];
  private enemyProjs: EnemyProjSlot[] = [];
  private coins: CoinSlot[] = [];
  private foodDrops: FoodDropSlot[] = [];
  private particles: ParticleSlot[] = [];
  private shockwaves: ShockwaveSlot[] = [];
  private lightningArcs: LightningSlot[] = [];
  private meteors: MeteorTargetSlot[] = [];
  private damagePops: DamagePopSlot[] = [];
  private damageViews: FloatingDamageView[] = [];
  private enemyHpViews: EnemyHpBarView[] = [];

  private nextEnemyId = 1;

  // Scratch math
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

  // State
  private runState: RunState = 'playing';
  private area: WorldArea = 'exterior';
  private spireFloor = 1;
  private spireKillsLeft = 0;
  private activeOutpostName = '';
  private activeOutpostPct = 0;
  private riverSplashTick = 0;
  private golemSlamTimer = 0;
  private questStage: QuestStage = 'meadow_waves';
  private currentZone: ZoneDef = ZONES[0]!;

  private heroX = 0;
  private heroY = 0;
  private heroVy = 0;
  private heroZ = 13;
  private prevHeroX = 0;
  private prevHeroZ = 13;
  private heroYaw = Math.PI;
  private heroMoveRatio = 0;
  private momentum = 0;
  private momentumGraceTimer = 0;

  private hp = 120;
  private maxHp = 120;
  private xp = 0;
  private xpToNext = 120;
  private level = 1;
  private kills = 0;
  private waveNumber = 1;
  private waveKills = 0;
  private waveGoal = 8;
  private elapsedSec = 0;

  // Combo + Fever + Shrines + Banquet
  private comboCount = 0;
  private comboTimer = 0;
  private feverTimer = 0;
  private shrineId: 'none' | 'fury' | 'magnet' | 'lightning' = 'none';
  private shrineTimer = 0;
  private shrineStormTick = 0;
  private fountainTick = 0;
  private banquetCooldown = 0;
  private pinataTimer = 18;
  private trapDamageCooldown = 0;
  private throwVolleyCount = 0;
  private worldEventTimer = 28;
  private goldShowerTimer = 0;
  private goldShowerTick = 0;
  private camDistance: number = SIM_CONFIG.camera.distance;
  private camHeight: number = SIM_CONFIG.camera.height;

  // Dragon Boss (3-phase!)
  private dragonActive = false;
  private dragonSlainThisRun = false;
  private dragonX = 0;
  private dragonZ = -13;
  private dragonHp = 1500;
  private dragonMaxHp = 1500;
  private dragonFlash = 0;
  private dragonAttackTimer = 1.6;
  private dragonMeteorTimer = 4.5;
  private dragonFlyAngle = 0;
  private dragonRoarTimer = 0;
  private dragonPhase = 1;

  // Food Buff
  private foodBuffTimer = 0;
  private foodBuffName = '';
  private foodBuffDmg = 0;
  private foodBuffSpd = 0;

  // Toast
  private toastTitle = '';
  private toastBody = '';
  private toastTimer = 0;

  // Abilities & Perks
  private throwCooldown = 0;
  private throwAnimTimer = 0;
  private dashCd = 0;
  private dashTimer = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private superCd = 0;
  private cycloneCd = 0;
  private cycloneSpinTimer = 0;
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

  private fastTravelCd = 0;
  private hazardCooldown = 0;
  private spawnTimer = 0.5;
  private castleSpawnTimer = 2.0;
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
    const aspect = Math.max(0.3, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(SIM_CONFIG.camera.fov, aspect, 0.5, 520);
    this.updateResponsiveCamera(aspect);

    this.world.build(this.scene, this.currentZone);
    this.chunkManager.mount(this.scene, save.discoveredWaypoints);
    this.atmosphere.mount(this.scene);

    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
    this.hero = new HeroRig(charDef, skDef);
    this.scene.add(this.hero.root);

    this.heroAuraRing = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 1.75, 24),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    this.heroAuraRing.rotation.x = -Math.PI / 2;
    this.heroAuraRing.position.y = 0.08;
    this.heroAuraRing.visible = false;
    this.hero.root.add(this.heroAuraRing);

    const arrowGeo = new THREE.ConeGeometry(0.4, 0.88, 3);
    arrowGeo.rotateX(Math.PI / 2);
    this.guideArrowMesh = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan, transparent: true, opacity: 0.9 })
    );
    this.guideArrowMesh.scale.set(1, 0.28, 1);
    this.guideArrowMesh.position.set(0, 0.2, 0);
    this.scene.add(this.guideArrowMesh);

    this.dragonRig.root.visible = false;
    this.scene.add(this.dragonRig.root);
    for (const gr of this.golemRigs) {
      gr.root.visible = false;
      this.scene.add(gr.root);
    }

    this.initInstancedPools();
    this.initDataPools();
    this.resetRun();

    (window as unknown as Record<string, unknown>).__bbDebug = {
      getStats: () => ({
        area: this.area,
        x: Math.round(this.heroX * 10) / 10,
        z: Math.round(this.heroZ * 10) / 10,
        biome: getBiomeAtWorldPos(this.heroX, this.heroZ).id,
        activeChunks: this.chunkManager.getActiveChunkCount(),
        period: this.atmosphere.getPeriod(),
        isNight: this.atmosphere.isNight(),
        exploredCount: saveSystem.get().exploredChunks.length,
        waypoints: saveSystem.get().discoveredWaypoints.length,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        enemiesActive: this.enemies.filter((e) => e.active).length,
      }),
      setDayPhase: (p: number) => {
        this.atmosphere.setPhase(p);
        this.emitHud();
      },
      teleport: (x: number, z: number) => {
        this.area = 'exterior';
        this.world.setArea('exterior');
        this.chunkManager.setVisible(true);
        this.heroX = x;
        this.heroZ = z;
        this.prevHeroX = x;
        this.prevHeroZ = z;
        this.chunkManager.update(0, x, z);
        this.syncCameraImmediate();
        this.emitHud();
      },
    };

    window.addEventListener('resize', this.handleResize);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public start(): void {
    this.lastTimeMs = performance.now();
    this.loop(this.lastTimeMs);
  }

  private updateResponsiveCamera(aspect: number): void {
    // Widen vertical FOV & pull camera slightly back on portrait phones so players see wide!
    if (aspect < 1) {
      const stretch = Math.min(1.5, 1 / Math.max(0.55, aspect));
      this.camera.fov = Math.min(72, SIM_CONFIG.camera.fov * (0.95 + (stretch - 1) * 0.65));
      this.camDistance = SIM_CONFIG.camera.distance + (stretch - 1) * 2.4;
      this.camHeight = SIM_CONFIG.camera.height + (stretch - 1) * 1.4;
    } else {
      this.camera.fov = SIM_CONFIG.camera.fov;
      this.camDistance = SIM_CONFIG.camera.distance;
      this.camHeight = SIM_CONFIG.camera.height;
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, SIM_CONFIG.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.updateResponsiveCamera(w / h);
  };

  private initInstancedPools(): void {
    const outlineMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide });

    // 1A. Slimes / Pinata
    const slimeGeo = new THREE.SphereGeometry(0.95, 16, 12);
    slimeGeo.scale(1.0, 0.82, 1.0);
    this.slimeMesh = new THREE.InstancedMesh(slimeGeo, new THREE.MeshLambertMaterial({ map: createSlimeFaceTexture('#FFFFFF', true) }), SIM_CONFIG.maxEnemies);
    this.slimeOutlineMesh = new THREE.InstancedMesh(slimeGeo, outlineMat, SIM_CONFIG.maxEnemies);
    this.slimeMesh.frustumCulled = false;
    this.slimeOutlineMesh.frustumCulled = false;
    this.scene.add(this.slimeMesh, this.slimeOutlineMesh);

    // 1B. Armored Knights & Stone Boulders (with Poster Golem Purple Eyes!)
    const armorGeo = new THREE.BoxGeometry(1.55, 1.75, 1.35);
    this.armorMesh = new THREE.InstancedMesh(armorGeo, new THREE.MeshLambertMaterial({ map: createGolemFaceTexture() }), SIM_CONFIG.maxEnemies);
    this.armorOutlineMesh = new THREE.InstancedMesh(armorGeo, outlineMat, SIM_CONFIG.maxEnemies);
    this.armorMesh.frustumCulled = false;
    this.armorOutlineMesh.frustumCulled = false;
    this.scene.add(this.armorMesh, this.armorOutlineMesh);

    // 1C. Winged Drakes / Dasher Darts
    const flyerGeo = createFlyerGeometry();
    this.flyerMesh = new THREE.InstancedMesh(flyerGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), SIM_CONFIG.maxEnemies);
    this.flyerOutlineMesh = new THREE.InstancedMesh(flyerGeo, outlineMat, SIM_CONFIG.maxEnemies);
    this.flyerMesh.frustumCulled = false;
    this.flyerOutlineMesh.frustumCulled = false;
    this.scene.add(this.flyerMesh, this.flyerOutlineMesh);

    const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.enemyShadowMesh = new THREE.InstancedMesh(shadowGeo, new THREE.MeshBasicMaterial({ map: createBlobShadowTexture(), transparent: true, depthWrite: false }), SIM_CONFIG.maxEnemies);
    this.enemyShadowMesh.frustumCulled = false;
    this.scene.add(this.enemyShadowMesh);

    // 2. Player Blades
    const shurikenGeo = createShurikenGeometry();
    this.bladeMesh = new THREE.InstancedMesh(shurikenGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), SIM_CONFIG.maxProjectiles);
    this.bladeOutlineMesh = new THREE.InstancedMesh(shurikenGeo, outlineMat, SIM_CONFIG.maxProjectiles);
    this.bladeMesh.frustumCulled = false;
    this.bladeOutlineMesh.frustumCulled = false;

    const trailGeo = new THREE.PlaneGeometry(0.75, 1.9);
    trailGeo.rotateX(-Math.PI / 2);
    this.bladeTrailMesh = new THREE.InstancedMesh(trailGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan, transparent: true, opacity: 0.48, depthWrite: false }), SIM_CONFIG.maxProjectiles);
    this.bladeTrailMesh.frustumCulled = false;
    this.scene.add(this.bladeTrailMesh, this.bladeMesh, this.bladeOutlineMesh);

    // 3. Fireballs
    const fireGeo = new THREE.SphereGeometry(0.58, 10, 8);
    this.fireballMesh = new THREE.InstancedMesh(fireGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.primaryOrange }), SIM_CONFIG.maxEnemyProjectiles);
    this.fireballMesh.frustumCulled = false;
    this.scene.add(this.fireballMesh);

    // 4. Coins
    const coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.18, 14);
    coinGeo.rotateX(Math.PI / 2);
    this.coinMesh = new THREE.InstancedMesh(coinGeo, new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold }), SIM_CONFIG.maxCoins);
    this.coinOutlineMesh = new THREE.InstancedMesh(coinGeo, outlineMat, SIM_CONFIG.maxCoins);
    this.coinMesh.frustumCulled = false;
    this.coinOutlineMesh.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(0.48, 0.72, 16);
    ringGeo.rotateX(-Math.PI / 2);
    this.coinRingMesh = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold, transparent: true, opacity: 0.55, depthWrite: false }), SIM_CONFIG.maxCoins);
    this.coinRingMesh.frustumCulled = false;
    this.scene.add(this.coinRingMesh, this.coinMesh, this.coinOutlineMesh);

    // 5. Food Drops
    this.foodMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.55, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), 32);
    this.foodMesh.frustumCulled = false;
    this.scene.add(this.foodMesh);

    // 6. Particles
    this.particleMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), new THREE.MeshBasicMaterial({ color: 0xffffff }), SIM_CONFIG.maxParticles);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    // 7. Shockwave Rings
    const swGeo = new THREE.RingGeometry(0.75, 1.0, 24);
    swGeo.rotateX(-Math.PI / 2);
    this.shockwaveMesh = new THREE.InstancedMesh(swGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }), 24);
    this.shockwaveMesh.frustumCulled = false;
    this.scene.add(this.shockwaveMesh);

    // 8. Chain Lightning Arcs
    const zapGeo = new THREE.BoxGeometry(0.18, 0.18, 1.0);
    this.lightningMesh = new THREE.InstancedMesh(zapGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan }), 32);
    this.lightningMesh.frustumCulled = false;
    this.scene.add(this.lightningMesh);

    // 9. Meteor & Stomp Warning Circles
    const metGeo = new THREE.RingGeometry(0.25, 1.0, 22);
    metGeo.rotateX(-Math.PI / 2);
    this.meteorMesh = new THREE.InstancedMesh(metGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.dangerPink, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }), 16);
    this.meteorMesh.frustumCulled = false;
    this.scene.add(this.meteorMesh);

    this.slimeMesh.count = 0;
    this.slimeOutlineMesh.count = 0;
    this.armorMesh.count = 0;
    this.armorOutlineMesh.count = 0;
    this.flyerMesh.count = 0;
    this.flyerOutlineMesh.count = 0;
    this.enemyShadowMesh.count = 0;
    this.bladeMesh.count = 0;
    this.bladeOutlineMesh.count = 0;
    this.bladeTrailMesh.count = 0;
    this.fireballMesh.count = 0;
    this.coinMesh.count = 0;
    this.coinOutlineMesh.count = 0;
    this.coinRingMesh.count = 0;
    this.foodMesh.count = 0;
    this.particleMesh.count = 0;
    this.shockwaveMesh.count = 0;
    this.lightningMesh.count = 0;
    this.meteorMesh.count = 0;
  }

  private initDataPools(): void {
    for (let i = 0; i < SIM_CONFIG.maxEnemies; i++) {
      this.enemies.push({
        active: false, id: 0, kind: 'gloop', isNightmare: false, x: 0, z: 0, prevX: 0, prevZ: 0, hp: 0, maxHp: 1,
        speed: 3, radius: 0.9, damage: 10, facingYaw: 0, wobblePhase: i * 0.65,
        flashTimer: 0, squashTimer: 0, contactCooldown: 0, chillTimer: 0, dashTimer: 2, dashDirX: 0, dashDirZ: 0, dashingLeft: 0,
      });
      this.enemyHpViews.push({ active: false, screenX: 0, screenY: 0, pct: 1, isBoss: false });
    }
    for (let i = 0; i < SIM_CONFIG.maxProjectiles; i++) {
      this.projectiles.push({
        active: false, x: 0, y: 1.15, z: 0, prevX: 0, prevZ: 0, vx: 0, vz: 0, spin: 0,
        damage: 20, isCrit: false, pierceLeft: 0, bouncesLeft: 0, returning: false, scale: 1, life: 0, hitIds: new Set<number>(),
      });
    }
    for (let i = 0; i < SIM_CONFIG.maxEnemyProjectiles; i++) {
      this.enemyProjs.push({ active: false, x: 0, y: 1.4, z: 0, vx: 0, vz: 0, damage: 14, life: 0 });
    }
    for (let i = 0; i < SIM_CONFIG.maxCoins; i++) {
      this.coins.push({ active: false, x: 0, y: 0.5, z: 0, prevX: 0, prevZ: 0, vx: 0, vy: 0, vz: 0, value: 10, magnetized: false, spin: 0, life: 0 });
    }
    for (let i = 0; i < 32; i++) {
      this.foodDrops.push({ active: false, kind: 'apple', x: 0, y: 0.6, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, life: 0 });
    }
    for (let i = 0; i < SIM_CONFIG.maxParticles; i++) {
      this.particles.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4, scale: 1, colorHex: TOKENS.hex.rewardGold });
    }
    for (let i = 0; i < 24; i++) {
      this.shockwaves.push({ active: false, x: 0, y: 0.12, z: 0, life: 0, maxLife: 0.4, maxRadius: 4, colorHex: 0xffffff });
    }
    for (let i = 0; i < 32; i++) {
      this.lightningArcs.push({ active: false, x1: 0, z1: 0, x2: 0, z2: 0, life: 0 });
    }
    for (let i = 0; i < 16; i++) {
      this.meteors.push({ active: false, x: 0, z: 0, timer: 0, maxTimer: 1.1, radius: 2.5, damage: 18 });
    }
    for (let i = 0; i < SIM_CONFIG.maxDamageNumbers; i++) {
      this.damagePops.push({ active: false, x: 0, y: 0, z: 0, text: '', isCrit: false, life: 0, maxLife: 0.6 });
      this.damageViews.push({ active: false, screenX: 0, screenY: 0, text: '', isCrit: false, alpha: 0, scale: 1 });
    }
  }

  public showToast(title: string, body: string): void {
    this.toastTitle = title;
    this.toastBody = body;
    this.toastTimer = 1.9;
  }

  public eatBestFood(): boolean {
    const save = saveSystem.get();
    const order: FoodTypeId[] = ['pie', 'drumstick', 'apple'];
    for (const id of order) {
      if ((save.foodBag[id] ?? 0) > 0) {
        save.foodBag[id] -= 1;
        this.applyFoodEffect(id);
        saveSystem.saveNow();
        this.emitHud();
        return true;
      }
    }
    return false;
  }

  public buyAndStoreFood(id: FoodTypeId): boolean {
    const save = saveSystem.get();
    const def = FOODS[id];
    if (save.coins < def.costCoins) return false;
    save.coins -= def.costCoins;
    save.foodBag[id] = (save.foodBag[id] ?? 0) + 1;
    audioSystem.playCoinDing();
    saveSystem.saveNow();
    return true;
  }

  public spinLuckyWheel(useCoins: boolean): WheelSliceDef | null {
    const save = saveSystem.get();
    if (useCoins) {
      if (save.coins < 120) return null;
      save.coins -= 120;
    } else {
      if (save.spinTickets <= 0) return null;
      save.spinTickets -= 1;
    }
    const idx = Math.floor(Math.random() * WHEEL_SLICES.length);
    const slice = WHEEL_SLICES[idx]!;
    if (slice.id === 'coins_big') save.coins += 500;
    else if (slice.id === 'coins_mid') save.coins += 220;
    else if (slice.id === 'gems_jackpot') save.gems += 12;
    else if (slice.id === 'ticket_food') save.foodBag.pie = (save.foodBag.pie ?? 0) + 2;
    else if (slice.id === 'level_up') this.grantXp(this.xpToNext);
    else if (slice.id === 'fury_rush') this.feverTimer = 15;
    audioSystem.playFever();
    saveSystem.saveNow();
    this.emitHud();
    return slice;
  }

  public ascendHero(): boolean {
    const save = saveSystem.get();
    if (save.dragonsSlain < 1 && this.level < 8) return false;
    save.ascendCount += 1;
    save.gems += 10;
    audioSystem.playFever();
    saveSystem.saveNow();
    this.resetRun();
    this.showToast(`ASCENSION ${save.ascendCount}!`, '+50% Permanent Damage & Coin Multiplier!');
    return true;
  }

  private progressBounty(kind: BountyDef['kind'], amount: number): void {
    const save = saveSystem.get();
    const cur = BOUNTY_DEFS[save.bountyIndex % BOUNTY_DEFS.length]!;
    if (cur.kind !== kind) return;
    if (kind === 'combo') {
      save.bountyProgress = Math.max(save.bountyProgress, amount);
    } else {
      save.bountyProgress += amount;
    }
    if (save.bountyProgress >= cur.goal) {
      save.coins += cur.rewardCoins;
      save.gems += cur.rewardGems;
      save.spinTickets += 1;
      save.bountiesCompleted += 1;
      save.bountyIndex = (save.bountyIndex + 1) % BOUNTY_DEFS.length;
      save.bountyProgress = 0;
      audioSystem.playLevelUp();
      this.spawnPopParticles(this.heroX, 1.5, this.heroZ, TOKENS.hex.rewardGold, 22);
      this.showToast('BOUNTY COMPLETE!', `+${cur.rewardCoins} Coins, +${cur.rewardGems} Gems & +1 Spin Ticket!`);
      saveSystem.saveNow();
    } else {
      saveSystem.markDirty();
    }
  }

  private applyFoodEffect(id: FoodTypeId): void {
    const def = FOODS[id];
    this.hp = Math.min(this.maxHp, this.hp + def.healHp);
    this.happyTimer = 1.0;
    audioSystem.playEatFood();
    this.spawnDamagePop(this.heroX, 2.8, this.heroZ, `+${def.healHp} HP!`, true);
    this.spawnPopParticles(this.heroX, 1.4, this.heroZ, def.colorHex, 14);
    if (def.buffDurationSec > 0) {
      this.foodBuffTimer = def.buffDurationSec;
      this.foodBuffName = def.name;
      this.foodBuffDmg = def.buffDamageBonus;
      this.foodBuffSpd = def.buffSpeedBonus;
      this.showToast(`YUM! ${def.name}`, `+${def.healHp} HP & +${Math.round(def.buffDamageBonus * 100)}% Power!`);
    }
  }

  public applyEquippedLook(): void {
    const save = saveSystem.get();
    const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
    const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
    const wep = BLADE_WEAPONS.find((w) => w.id === save.selectedWeapon) ?? BLADE_WEAPONS[0]!;
    const ench = ENCHANT_DEFS.find((en) => en.id === save.selectedEnchant);
    this.hero.applyCharacter(charDef);
    this.hero.applySidekick(skDef);
    this.hero.applyWeaponColor(ench && ench.id !== 'none' ? ench.colorHex : wep.colorHex);
    this.refreshDerivedStats();
  }

  public switchZone(zoneId: ZoneId): void {
    const z = ZONES.find((item) => item.id === zoneId);
    if (!z) return;
    saveSystem.get().selectedZone = zoneId;
    saveSystem.saveNow();
    this.currentZone = z;
    this.world.applyZoneTheme(z);
    if (zoneId === 'sugar') {
      this.fastTravelToWaypoint('wp_sugar_arch', true);
    } else if (zoneId === 'lava') {
      this.fastTravelToWaypoint('wp_lava_bridge', true);
    } else {
      this.resetRun();
    }
  }

  public fastTravelToWaypoint(wpId: string, bypassCooldown = false): boolean {
    const wp = WORLD_WAYPOINTS.find((w) => w.id === wpId);
    if (!wp) return false;
    const save = saveSystem.get();
    if (!wp.startDiscovered && !save.discoveredWaypoints.includes(wp.id) && !bypassCooldown) {
      return false;
    }
    if (!bypassCooldown && this.fastTravelCd > 0) return false;

    this.area = 'exterior';
    this.world.setArea('exterior');
    this.chunkManager.setVisible(true);
    this.chunkManager.setVisible(true);
    this.dragonRig.root.visible = false;
    this.dragonActive = false;
    for (const gr of this.golemRigs) gr.root.visible = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const m of this.meteors) m.active = false;

    this.heroX = wp.x;
    this.heroY = 0;
    this.heroVy = 0;
    this.heroZ = wp.z;
    this.prevHeroX = wp.x;
    this.prevHeroZ = wp.z;
    this.chunkManager.update(0, wp.x, wp.z);
    this.chunkManager.markWaypointDiscovered(wp.id);
    saveSystem.discoverWaypoint(wp.id);
    if (!bypassCooldown) {
      this.fastTravelCd = WORLD_STREAM_CONFIG.fastTravelCooldownSec;
    }
    audioSystem.playPortalWhoosh();
    this.showToast(`FAST TRAVELED`, wp.name);
    this.syncCameraImmediate();
    this.emitHud();
    return true;
  }

  public setCustomPin(pin: { x: number; z: number } | null): void {
    saveSystem.setCustomPin(pin);
    this.emitHud();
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
    this.area = 'exterior';
    this.questStage = 'meadow_waves';
    this.world.setArea('exterior');
    this.chunkManager.setVisible(true);
    this.world.setGateOpen(true);
    this.world.resetProps();

    this.heroX = 0;
    this.heroY = 0;
    this.heroVy = 0;
    this.heroZ = 42;
    this.prevHeroX = 0;
    this.prevHeroZ = 42;
    this.heroYaw = Math.PI;
    this.camYaw = 0;
    this.heroMoveRatio = 0;
    this.momentum = 0;
    this.momentumGraceTimer = 0;
    this.spireFloor = 1;
    this.spireKillsLeft = 0;
    this.activeOutpostName = '';
    this.activeOutpostPct = 0;
    this.golemSlamTimer = 0;

    this.perkStacks.clear();
    this.perkChoices = [];
    this.rerollsLeft = 2;
    this.syncOrbitGuardMeshes();

    this.maxHp = SIM_CONFIG.hero.baseMaxHp;
    this.refreshDerivedStats();
    this.hp = this.maxHp;

    this.xp = 0;
    this.level = 1;
    this.xpToNext = 52;
    this.kills = 0;
    this.waveNumber = 1;
    this.waveKills = 0;
    this.waveGoal = 8;
    this.elapsedSec = 0;

    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverTimer = 0;
    this.shrineId = 'none';
    this.shrineTimer = 0;
    this.shrineStormTick = 0;
    this.fountainTick = 0;
    this.banquetCooldown = 0;
    this.pinataTimer = 16;
    this.trapDamageCooldown = 0;
    this.throwVolleyCount = 0;
    this.worldEventTimer = 26;
    this.goldShowerTimer = 0;
    this.goldShowerTick = 0;

    this.dragonActive = false;
    this.dragonSlainThisRun = false;
    this.dragonRig.root.visible = false;
    for (const gr of this.golemRigs) gr.root.visible = false;
    this.foodBuffTimer = 0;
    this.foodBuffDmg = 0;
    this.foodBuffSpd = 0;

    this.throwCooldown = 0.25;
    this.throwAnimTimer = 0;
    this.dashCd = 0;
    this.dashTimer = 0;
    this.superCd = 0;
    this.cycloneCd = 0;
    this.cycloneSpinTimer = 0;
    this.hurtFlashTimer = 0;
    this.happyTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.spawnTimer = 0.5;
    this.castleSpawnTimer = 2.0;

    for (const e of this.enemies) e.active = false;
    for (const p of this.projectiles) p.active = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const c of this.coins) c.active = false;
    for (const f of this.foodDrops) f.active = false;
    for (const pt of this.particles) pt.active = false;
    for (const sw of this.shockwaves) sw.active = false;
    for (const la of this.lightningArcs) la.active = false;
    for (const m of this.meteors) m.active = false;
    for (const dp of this.damagePops) dp.active = false;

    this.applyEquippedLook();

    // Welcoming first-5-second slimes right ahead on the Plaza North road!
    this.spawnEnemy('gloop', -3.2, 32);
    this.spawnEnemy('gloop', 3.2, 32);
    this.spawnEnemy('gloop', -1.8, 27);
    this.spawnEnemy('gloop', 1.8, 27);

    // Populate Big Open World: Highway, Crystal Woods, River Canyon & Wild Poster Golems!
    for (let i = 0; i < 8; i++) {
      this.spawnEnemy(i % 4 === 0 ? 'drake' : i % 3 === 0 ? 'knight' : 'gloop', (i - 3.5) * 6, 10 - (i % 3) * 10);
    }
    this.spawnEnemy('golem', -42, 4);
    this.spawnEnemy('golem', 44, -22);

    this.showToast('SLICE & ADVANCE!', 'Follow the Arrow • Defeat Slimes & Storm the Castle!');
    this.runState = 'playing';
    audioSystem.setFocusPaused(false);
    crazyGames.loadingStop();
    crazyGames.gameplayStart();
    this.syncCameraImmediate();
    this.emitHud();
  }

  public enterCastleInterior(): void {
    this.area = 'castle';
    this.questStage = 'dragon_boss';
    this.world.setArea('castle');
    this.chunkManager.setVisible(false);
    audioSystem.playPortalWhoosh();
    this.progressBounty('castle', 1);

    for (const e of this.enemies) e.active = false;
    for (const p of this.projectiles) p.active = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const c of this.coins) c.active = false;
    for (const m of this.meteors) m.active = false;

    this.heroX = 0;
    this.heroY = 0;
    this.heroVy = 0;
    this.heroZ = 16;
    this.prevHeroX = 0;
    this.prevHeroZ = 16;
    this.heroYaw = Math.PI;
    this.syncCameraImmediate();

    // Patrol Castle Knights inside the Hall!
    this.spawnEnemy('knight', -7, 4);
    this.spawnEnemy('knight', 7, 4);

    if (!this.dragonSlainThisRun) {
      const zScale = this.currentZone.id === 'lava' ? 1.8 : this.currentZone.id === 'sugar' ? 1.35 : 1.0;
      this.dragonActive = true;
      this.dragonX = 0;
      this.dragonZ = -14;
      this.dragonMaxHp = Math.round(1500 * zScale);
      this.dragonHp = this.dragonMaxHp;
      this.dragonFlash = 0;
      this.dragonAttackTimer = 1.8;
      this.dragonMeteorTimer = 4.2;
      this.dragonPhase = 1;
      this.dragonRoarTimer = 1.2;

      this.dragonRig.setColors(this.currentZone.dragonColor, this.currentZone.dragonBellyColor);
      this.dragonRig.root.position.set(this.dragonX, 0, this.dragonZ);
      this.dragonRig.root.visible = true;
      audioSystem.playBossRoar();
      this.showToast(this.currentZone.dragonName, 'Explore Left Banquet Wing, Right Vault & slay the Dragon!');
    } else {
      this.showToast('CASTLE HALL', 'Explore the Banquet Hall & Vault Chests!');
    }
    this.emitHud();
  }

  private exitCastleToMeadow(): void {
    this.area = 'exterior';
    this.world.setArea('exterior');
    this.chunkManager.setVisible(true);
    audioSystem.playPortalWhoosh();
    this.dragonRig.root.visible = false;
    this.dragonActive = false;
    for (const gr of this.golemRigs) gr.root.visible = false;
    for (const e of this.enemies) e.active = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const m of this.meteors) m.active = false;
    this.heroX = 0;
    this.heroZ = -60;
    this.prevHeroX = 0;
    this.prevHeroZ = -60;
    this.syncCameraImmediate();
    this.emitHud();
  }

  public enterSpireFloor(floor: number): void {
    this.area = 'spire';
    this.spireFloor = Math.max(1, floor);
    this.world.setArea('spire');
    this.chunkManager.setVisible(false);
    this.world.applySpireTheme(this.spireFloor);
    this.world.resetSpireProps();
    audioSystem.playPortalWhoosh();

    for (const e of this.enemies) e.active = false;
    for (const p of this.projectiles) p.active = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const c of this.coins) c.active = false;
    for (const m of this.meteors) m.active = false;
    for (const gr of this.golemRigs) gr.root.visible = false;
    this.dragonActive = false;
    this.dragonRig.root.visible = false;

    this.heroX = 0;
    this.heroY = 0;
    this.heroVy = 0;
    this.heroZ = 16;
    this.prevHeroX = 0;
    this.prevHeroZ = 16;
    this.heroYaw = Math.PI;
    this.syncCameraImmediate();

    const save = saveSystem.get();
    if (this.spireFloor > save.bestSpireFloor) {
      save.bestSpireFloor = this.spireFloor;
      saveSystem.saveNow();
    }

    const theme = SPIRE_THEMES[(this.spireFloor - 1) % SPIRE_THEMES.length]!;
    const count = Math.min(26, 7 + this.spireFloor * 2);
    const scale = 1 + (this.spireFloor - 1) * 0.22;
    this.spireKillsLeft = count;

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = 10 + (i % 3) * 5;
      const kind = this.pickWaveEnemyType();
      this.spawnEnemy(kind, Math.cos(a) * dist, -6 + Math.sin(a) * dist, scale);
    }

    // Every 2nd floor spawns a Golem Titan or Sky Dragon Boss!
    if (this.spireFloor % 2 === 0 || this.spireFloor >= 3) {
      if (theme.bossKind === 'dragon') {
        this.dragonActive = true;
        this.dragonX = 0;
        this.dragonZ = -14;
        this.dragonMaxHp = Math.round(1200 * scale);
        this.dragonHp = this.dragonMaxHp;
        this.dragonFlash = 0;
        this.dragonAttackTimer = 1.6;
        this.dragonMeteorTimer = 3.8;
        this.dragonPhase = 1;
        this.dragonRoarTimer = 1.0;
        this.dragonRig.setColors(0x8b5cf6, 0xffd23f);
        this.dragonRig.root.position.set(this.dragonX, 0, this.dragonZ);
        this.dragonRig.root.visible = true;
        audioSystem.playBossRoar();
      } else {
        this.spireKillsLeft += 1;
        this.spawnEnemy('golem', 0, -14, scale);
        audioSystem.playBossRoar();
      }
    }

    this.runState = 'playing';
    crazyGames.gameplayStart();
    this.showToast(`SKY SPIRE FLOOR ${this.spireFloor}`, `${theme.name} • Clear floor to Climb Higher!`);
    this.emitHud();
  }

  public climbNextSpireFloor(): void {
    this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.35));
    this.enterSpireFloor(this.spireFloor + 1);
  }

  public cashOutSpire(): void {
    const save = saveSystem.get();
    const bonusCoins = this.spireFloor * 140;
    const bonusGems = this.spireFloor * 4;
    save.coins += bonusCoins;
    save.gems += bonusGems;
    save.spinTickets += 1;
    if (this.spireFloor > save.bestSpireFloor) save.bestSpireFloor = this.spireFloor;
    saveSystem.saveNow();

    this.area = 'exterior';
    this.world.setArea('exterior');
    this.chunkManager.setVisible(true);
    this.dragonRig.root.visible = false;
    this.dragonActive = false;
    for (const gr of this.golemRigs) gr.root.visible = false;
    for (const e of this.enemies) e.active = false;
    for (const ep of this.enemyProjs) ep.active = false;
    for (const m of this.meteors) m.active = false;

    this.heroX = 0;
    this.heroZ = 34;
    this.prevHeroX = 0;
    this.prevHeroZ = 34;
    this.runState = 'playing';
    crazyGames.gameplayStart();
    crazyGames.happytime();
    audioSystem.playFever();
    this.syncCameraImmediate();
    this.showToast(`CASHED OUT FLOOR ${this.spireFloor}!`, `+${bonusCoins} Coins, +${bonusGems} Gems & +1 Spin Ticket!`);
    this.emitHud();
  }

  public togglePause(force?: boolean): void {
    if (
      this.runState === 'gameover' ||
      this.runState === 'victory' ||
      this.runState === 'levelup' ||
      this.runState === 'spire_choice'
    ) {
      return;
    }
    const nextPause = force !== undefined ? force : this.runState === 'playing';
    if (nextPause && this.runState === 'playing') {
      this.runState = 'paused';
      audioSystem.setFocusPaused(true);
      crazyGames.gameplayStop();
      this.emitHud();
    } else if (!nextPause && this.runState === 'paused') {
      this.runState = 'playing';
      audioSystem.setFocusPaused(false);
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
      this.hp = Math.min(this.maxHp, this.hp + 40);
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
    const eligible = PERKS.filter((p) => (this.perkStacks.get(p.id) ?? 0) < p.maxStacks);
    const pool = [...eligible];
    const picked: PerkDef[] = [];
    while (picked.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]!);
    }
    this.perkChoices = picked;
  }

  private syncOrbitGuardMeshes(): void {
    for (const m of this.orbitMeshes) this.scene.remove(m);
    this.orbitMeshes = [];
    const count = this.perkStacks.get('orbit_blade') ?? 0;
    if (count <= 0) return;
    const geo = createShurikenGeometry();
    const mat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.cyan });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(0.95);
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
    const cdSpeed = (skDef.id === 'frost_owl' ? 1.2 : 1.0) * (this.feverTimer > 0 ? 1.25 : 1.0);

    if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.shrineTimer > 0) {
      this.shrineTimer = Math.max(0, this.shrineTimer - dt);
      if (this.shrineTimer === 0) this.shrineId = 'none';
    }
    if (this.foodBuffTimer > 0) {
      this.foodBuffTimer = Math.max(0, this.foodBuffTimer - dt);
      if (this.foodBuffTimer === 0) {
        this.foodBuffDmg = 0;
        this.foodBuffSpd = 0;
      }
    }
    if (this.trapDamageCooldown > 0) this.trapDamageCooldown = Math.max(0, this.trapDamageCooldown - dt);
    if (this.banquetCooldown > 0) this.banquetCooldown = Math.max(0, this.banquetCooldown - dt);
    if (this.throwAnimTimer > 0) this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
    if (this.happyTimer > 0) this.happyTimer = Math.max(0, this.happyTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.fastTravelCd > 0) this.fastTravelCd = Math.max(0, this.fastTravelCd - dt);
    if (this.hazardCooldown > 0) this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt * cdSpeed);
    if (this.superCd > 0) this.superCd = Math.max(0, this.superCd - dt * cdSpeed);
    if (this.cycloneCd > 0) this.cycloneCd = Math.max(0, this.cycloneCd - dt * cdSpeed);
    if (this.cycloneSpinTimer > 0) this.cycloneSpinTimer = Math.max(0, this.cycloneSpinTimer - dt);

    const move = inputManager.sample();
    this.camYaw += move.orbitYawDelta;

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

    // Active Skill 1: [SPACE] Blade Dash (slices monsters & triggers TNT!)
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
      this.spawnPopParticles(this.heroX, 0.9, this.heroZ, TOKENS.hex.cyan, 12);
    }

    // Active Skill 2: [E] Super Nova (10 giant piercing blades + Shockwave!)
    if (move.superPressed && this.superCd <= 0) {
      this.superCd = SIM_CONFIG.hero.superCooldown;
      this.throwAnimTimer = 0.25;
      audioSystem.playSuper();
      const fanCount = 10;
      const dmg = this.computeBladeDamage(charDef, skDef, wep) * 1.5;
      for (let i = 0; i < fanCount; i++) {
        const a = this.heroYaw + (i / fanCount) * Math.PI * 2;
        this.spawnBlade(
          this.heroX,
          this.heroZ,
          Math.sin(a) * (SIM_CONFIG.hero.bladeSpeed * 1.18),
          Math.cos(a) * (SIM_CONFIG.hero.bladeSpeed * 1.18),
          dmg,
          true,
          2,
          0,
          1.38
        );
      }
      this.spawnShockwave(this.heroX, this.heroZ, 5.5, TOKENS.hex.cyan);
      this.triggerCameraPunch(0.12, 0.16);
    }

    // Active Skill 3: [Q] Blade Cyclone Spin (AoE slash + clears fireballs!)
    if (move.cyclonePressed && this.cycloneCd <= 0) {
      this.cycloneCd = SIM_CONFIG.hero.cycloneCooldown;
      this.cycloneSpinTimer = 0.55;
      audioSystem.playCyclone();
      const dmg = this.computeBladeDamage(charDef, skDef, wep) * 2.1;
      const radius = 5.2;
      this.spawnShockwave(this.heroX, this.heroZ, radius, TOKENS.hex.rewardGold);
      this.spawnPopParticles(this.heroX, 1.0, this.heroZ, TOKENS.hex.rewardGold, 16);

      // Vaporize incoming dragon fireballs!
      for (const ep of this.enemyProjs) {
        if (!ep.active) continue;
        if (Math.hypot(ep.x - this.heroX, ep.z - this.heroZ) <= radius) {
          ep.active = false;
          this.spawnPopParticles(ep.x, 1.2, ep.z, TOKENS.hex.cyan, 6);
        }
      }
      for (const e of this.enemies) {
        if (!e.active) continue;
        const dx = e.x - this.heroX;
        const dz = e.z - this.heroZ;
        if (dx * dx + dz * dz <= radius * radius) {
          this.hitEnemy(e, dmg, true, dx, dz);
        }
      }
      if ((this.area === 'castle' || this.area === 'spire') && this.dragonActive && Math.hypot(this.dragonX - this.heroX, this.dragonZ - this.heroZ) <= radius + 2.5) {
        this.damageDragon(dmg, true);
      }
      for (const prop of this.world.props) {
        if (!prop.active || prop.area !== this.area) continue;
        if (Math.hypot(prop.x - this.heroX, prop.z - this.heroZ) <= radius) {
          this.damageProp(prop, dmg);
        }
      }
      this.triggerCameraPunch(0.14, 0.2);
    }

    this.prevHeroX = this.heroX;
    this.prevHeroZ = this.heroZ;

    // Vertical Hero Jump Physics (from Boost Pads!)
    if (this.heroY > 0 || this.heroVy !== 0) {
      this.heroVy -= 28 * dt;
      this.heroY += this.heroVy * dt;
      if (this.heroY <= 0) {
        this.heroY = 0;
        this.heroVy = 0;
        this.spawnShockwave(this.heroX, this.heroZ, 3.6, TOKENS.hex.actionGreen);
      }
    }

    const forgeSpeed = (save.forgeLevels['speed'] ?? 0) * 0.06;
    const swiftPerk = (this.perkStacks.get('swift_step') ?? 0) * 0.18;
    const pupSpeed = skDef.id === 'pup_bot' ? 0.12 : 0;
    const feverSpd = this.feverTimer > 0 ? 0.35 : 0;
    const furySpd = this.shrineId === 'fury' ? 0.25 : 0;
    const totalSpeed =
      SIM_CONFIG.hero.baseSpeed *
      (1 + forgeSpeed + swiftPerk + charDef.speedBonus + pupSpeed + this.foodBuffSpd + feverSpd + furySpd + this.momentum * 0.15);

    // River wading splash on East side (unless crossing on wooden bridges or leaping!)
    const inRiver =
      this.area === 'exterior' &&
      this.heroY < 0.25 &&
      Math.abs(this.heroX - 28) < 3.6 &&
      Math.abs(this.heroZ - 8) > 2.8 &&
      Math.abs(this.heroZ + 24) > 2.8;
    const riverMult = inRiver && this.dashTimer <= 0 ? 0.62 : 1.0;
    if (inRiver) {
      this.riverSplashTick -= dt;
      if (this.riverSplashTick <= 0) {
        this.riverSplashTick = 0.22;
        this.spawnPopParticles(this.heroX, 0.3, this.heroZ, TOKENS.hex.cyan, 4);
      }
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const dSpd = totalSpeed * SIM_CONFIG.hero.dashSpeedMult;
      this.heroX += this.dashDirX * dSpd * dt;
      this.heroZ += this.dashDirZ * dSpd * dt;
      this.heroYaw = Math.atan2(this.dashDirX, this.dashDirZ);
      this.heroMoveRatio = 1;
      this.momentum = 1;
      this.momentumGraceTimer = SIM_CONFIG.hero.momentumFadeSec;

      for (const e of this.enemies) {
        if (!e.active || e.contactCooldown > 0) continue;
        if (Math.hypot(e.x - this.heroX, e.z - this.heroZ) < e.radius + 1.25) {
          e.contactCooldown = 0.35;
          this.hitEnemy(e, this.computeBladeDamage(charDef, skDef, wep) * 1.1, false, this.dashDirX, this.dashDirZ);
        }
      }
      for (const prop of this.world.props) {
        if (!prop.active || prop.area !== this.area) continue;
        if (Math.hypot(prop.x - this.heroX, prop.z - this.heroZ) < 2.2) {
          this.damageProp(prop, 50);
        }
      }
    } else if (Math.hypot(moveX, moveZ) > 0.02) {
      const cos = Math.cos(this.camYaw);
      const sin = Math.sin(this.camYaw);
      const wx = move.pointerSteerActive ? moveX : moveX * cos + moveZ * sin;
      const wz = move.pointerSteerActive ? moveZ : -moveX * sin + moveZ * cos;

      this.heroX += wx * totalSpeed * riverMult * dt;
      this.heroZ += wz * totalSpeed * riverMult * dt;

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

    // Clamp Massive Seamless Open World Bounds & Stream Chunks + Portals
    if (this.area === 'exterior') {
      const bound = WORLD_STREAM_CONFIG.worldHalfExtent;
      this.heroX = Math.max(-bound, Math.min(bound, this.heroX));
      this.heroZ = Math.max(-bound, Math.min(bound, this.heroZ));

      const chunkRes = this.chunkManager.update(dt, this.heroX, this.heroZ);
      const curChunk = worldToChunk(this.heroX, this.heroZ);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const rx = curChunk.cx + dx;
          const rz = curChunk.cz + dz;
          if (
            rx >= WORLD_STREAM_CONFIG.minChunkCoord &&
            rx <= WORLD_STREAM_CONFIG.maxChunkCoord &&
            rz >= WORLD_STREAM_CONFIG.minChunkCoord &&
            rz <= WORLD_STREAM_CONFIG.maxChunkCoord
          ) {
            saveSystem.revealChunk(getChunkKey(rx, rz));
          }
        }
      }
      if (chunkRes.newlyDiscovered) {
        const wp = chunkRes.newlyDiscovered;
        if (saveSystem.discoverWaypoint(wp.id)) {
          save.coins += 80;
          save.gems += 2;
          audioSystem.playPortalWhoosh();
          this.spawnPopParticles(this.heroX, 1.4, this.heroZ, TOKENS.hex.cyan, 20);
          this.showToast('WAYPOINT UNLOCKED!', `${wp.name} (+80 Coins & +2 Gems)`);
        }
      }

      const hazard = this.chunkManager.sampleHazardAt(this.heroX, this.heroZ);
      if (hazard === 'lava_pool' && this.hazardCooldown <= 0 && this.dashTimer <= 0) {
        this.hazardCooldown = 0.9;
        this.hp = Math.max(1, this.hp - 8);
        this.hurtFlashTimer = 0.14;
        this.spawnDamagePop(this.heroX, 2.5, this.heroZ, 'LAVA -8', false);
        this.spawnPopParticles(this.heroX, 0.7, this.heroZ, TOKENS.hex.primaryOrange, 10);
      } else if (hazard === 'frosting_boost') {
        this.heroX += moveX * 3.4 * dt;
        this.heroZ += moveZ * 3.4 * dt;
      }

      if (this.heroZ <= -67.2 && this.heroZ >= -75 && Math.abs(this.heroX) < 5.0) {
        this.enterCastleInterior();
        return;
      }
      if (Math.hypot(this.heroX + 14, this.heroZ - 30) < 2.5) {
        this.enterSpireFloor(1);
        return;
      }
    } else if (this.area === 'castle') {
      this.heroX = Math.max(-30, Math.min(30, this.heroX));
      this.heroZ = Math.max(-25, Math.min(24, this.heroZ));
      if (this.heroZ >= 20.2 && Math.abs(this.heroX) < 3.4) {
        this.exitCastleToMeadow();
        return;
      }
      if (Math.hypot(this.heroX - 16, this.heroZ + 22) < 2.6) {
        this.enterSpireFloor(1);
        return;
      }
    } else {
      this.heroX = Math.max(-24, Math.min(24, this.heroX));
      this.heroZ = Math.max(-24, Math.min(24, this.heroZ));
      if (this.heroZ >= 20.2 && Math.abs(this.heroX) < 3.4) {
        this.cashOutSpire();
        return;
      }
    }

    // Check Interactive World Pads (Boost Pads, Healing Fountains, Shrines, Outposts, Floor Traps)
    this.updateWorldInteractions(dt, charDef, skDef, wep);

    // Orbiting Guard Blades
    if (this.orbitMeshes.length > 0) {
      this.orbitPhase += dt * 4.5;
      const guardDmg = this.computeBladeDamage(charDef, skDef, wep) * 0.95;
      for (let i = 0; i < this.orbitMeshes.length; i++) {
        const mesh = this.orbitMeshes[i]!;
        const a = this.orbitPhase + (i / this.orbitMeshes.length) * Math.PI * 2;
        const ox = this.heroX + Math.cos(a) * 2.6;
        const oz = this.heroZ + Math.sin(a) * 2.6;
        mesh.position.set(ox, 1.05 + this.heroY, oz);
        mesh.rotation.y += dt * 12;

        for (const e of this.enemies) {
          if (!e.active || e.contactCooldown > 0) continue;
          const dx = e.x - ox;
          const dz = e.z - oz;
          const r = e.radius + 0.75;
          if (dx * dx + dz * dz <= r * r) {
            e.contactCooldown = 0.28;
            this.hitEnemy(e, guardDmg, false, dx, dz);
          }
        }
      }
    }

    // Auto-throw blades (disabled only on Boomtown Safe Plaza Gold Circle)
    const inSafePlaza = this.area === 'exterior' && Math.hypot(this.heroX, this.heroZ - 42) < 8.4;
    const fireForge = (save.forgeLevels['fireRate'] ?? 0) * 0.1;
    const quickPerk = (this.perkStacks.get('quick_hands') ?? 0) * 0.22;
    const feverFire = this.feverTimer > 0 ? 0.45 : 0;
    const furyFire = this.shrineId === 'fury' ? 0.35 : 0;
    const fireRateMult = (1 + fireForge + quickPerk + feverFire + furyFire) * wep.fireRateMult;
    const throwRange = SIM_CONFIG.hero.throwRange * (1 + charDef.rangeBonus + this.momentum * 0.2);

    this.throwCooldown -= dt * fireRateMult;
    if (!inSafePlaza && this.throwCooldown <= 0) {
      const target = this.findBestTarget(throwRange);
      if (target) {
        this.throwCooldown = SIM_CONFIG.hero.throwCooldown;
        this.throwAnimTimer = 0.16;

        const dx = target.x - this.heroX;
        const dz = target.z - this.heroZ;
        const baseAngle = Math.atan2(dx, dz);
        if (this.heroMoveRatio < 0.05) this.heroYaw = baseAngle;

        const count = 1 + (this.perkStacks.get('twin_blades') ?? 0);
        const pierce = this.perkStacks.get('piercing') ?? 0;
        const bounce = this.perkStacks.get('ricochet') ?? 0;
        const bigMult = (1 + (this.perkStacks.get('big_blades') ?? 0) * 0.3) * (this.feverTimer > 0 ? 1.2 : 1.0);

        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.18;
          const a = baseAngle + offset;
          const critChance = SIM_CONFIG.hero.critChance + charDef.critBonus + (this.feverTimer > 0 ? 0.15 : 0);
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
        this.throwVolleyCount += 1;
        if (save.selectedEnchant === 'tesla' && this.throwVolleyCount % 3 === 0) {
          const near = this.findBestTarget(throwRange);
          if (near) {
            const targetEnemy = this.enemies.find((en) => en.active && en.x === near.x && en.z === near.z);
            if (targetEnemy) {
              this.triggerChainLightning(targetEnemy, this.computeBladeDamage(charDef, skDef, wep) * 0.7, 3);
            }
          }
        }
      } else {
        this.throwCooldown = 0.08;
      }
    }

    // World Surprise Events (Gold Meteor Shower & Crowned Elite Ambush!)
    this.worldEventTimer -= dt;
    if (this.worldEventTimer <= 0) {
      this.worldEventTimer = 34;
      if (Math.random() < 0.55) {
        this.goldShowerTimer = 8.5;
        this.goldShowerTick = 0.2;
        audioSystem.playFever();
        this.showToast('GOLD METEOR SHOWER!', 'Catch falling Coins raining around you!');
      } else {
        this.spawnEnemy('pinata', this.heroX + (Math.random() - 0.5) * 14, Math.max(-20, this.heroZ - 8));
        audioSystem.playBossRoar();
        this.showToast('ROYAL LOOT PINATA!', 'Smash it for Gems & Royal Pie!');
      }
    }
    if (this.goldShowerTimer > 0) {
      this.goldShowerTimer = Math.max(0, this.goldShowerTimer - dt);
      this.goldShowerTick -= dt;
      if (this.goldShowerTick <= 0) {
        this.goldShowerTick = 0.55;
        const a = Math.random() * Math.PI * 2;
        const dist = 2 + Math.random() * 5.5;
        this.spawnCoinBurst(this.heroX + Math.cos(a) * dist, this.heroZ + Math.sin(a) * dist, 28, 2);
      }
    }

    // Spawning in Open World (Meadow, Sugar Canyon, Lava Lagoon) & Castle
    if (this.area === 'exterior') {
      if (this.questStage === 'meadow_waves' || Math.abs(this.heroX) > 96 || Math.abs(this.heroZ) > 84) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = Math.max(0.45, 1.05 - this.waveNumber * 0.12);
          let activeEnemies = 0;
          for (const e of this.enemies) if (e.active) activeEnemies++;
          if (activeEnemies < 24) {
            this.spawnEnemy(this.pickWaveEnemyType());
          }
        }
      }
      this.pinataTimer -= dt;
      if (this.pinataTimer <= 0) {
        this.pinataTimer = 24;
        const maxE = WORLD_STREAM_CONFIG.worldHalfExtent - 16;
        this.spawnEnemy(
          'pinata',
          Math.max(-maxE, Math.min(maxE, this.heroX + (Math.random() - 0.5) * 18)),
          Math.max(-maxE, Math.min(maxE, this.heroZ - 8))
        );
        this.showToast('LOOT PINATA!', 'Chase down the Golden Pinata for Gems & Pie!');
      }
    } else if (this.area === 'castle') {
      if (this.dragonActive) {
        this.updateDragonBoss(dt);
      } else {
        this.castleSpawnTimer -= dt;
        if (this.castleSpawnTimer <= 0) {
          this.castleSpawnTimer = 3.2;
          let count = 0;
          for (const e of this.enemies) if (e.active) count++;
          if (count < 6) {
            this.spawnEnemy(Math.random() < 0.5 ? 'knight' : 'drake', (Math.random() - 0.5) * 18, -14);
          }
        }
      }
    } else if (this.area === 'spire') {
      if (this.dragonActive) {
        this.updateDragonBoss(dt);
      }
    }

    // Update Articulated 3D Golem Titan Slam Attacks!
    this.golemSlamTimer = Math.max(0, this.golemSlamTimer - dt);
    for (const e of this.enemies) {
      if (!e.active || e.kind !== 'golem') continue;
      e.dashTimer -= dt;
      if (e.dashTimer <= 0 && Math.hypot(e.x - this.heroX, e.z - this.heroZ) < 6.8) {
        e.dashTimer = 3.6;
        this.golemSlamTimer = 0.45;
        audioSystem.playExplosion();
        this.spawnShockwave(e.x, e.z, 5.2, 0xd946ef);
        this.triggerCameraPunch(0.14, 0.22);
        if (this.dashTimer <= 0 && this.heroY < 0.8) {
          this.damageHero(22);
        }
      }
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

      if ((this.area === 'castle' || this.area === 'spire') && this.dragonActive) {
        const ddx = this.dragonX - p.x;
        const ddz = this.dragonZ - p.z;
        if (ddx * ddx + ddz * ddz <= 3.3 * 3.3 && !p.hitIds.has(-999)) {
          p.hitIds.add(-999);
          this.damageDragon(p.damage, p.isCrit);
          if (p.pierceLeft > 0) p.pierceLeft -= 1;
          else {
            p.active = false;
            continue;
          }
        }
      }

      let hitProp = false;
      for (const prop of this.world.props) {
        if (!prop.active || prop.area !== this.area) continue;
        if (Math.hypot(prop.x - p.x, prop.z - p.z) < 1.45) {
          this.damageProp(prop, p.damage);
          p.active = false;
          hitProp = true;
          break;
        }
      }
      if (hitProp) continue;

      for (const e of this.enemies) {
        if (!e.active || p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const hitR = e.radius + 0.72 * p.scale;
        if (dx * dx + dz * dz <= hitR * hitR) {
          p.hitIds.add(e.id);
          this.hitEnemy(e, p.damage, p.isCrit, p.vx, p.vz);
          if ((this.perkStacks.get('frost_edge') ?? 0) > 0) e.chillTimer = 2.2;

          // Chain Lightning Perk!
          const zapStacks = this.perkStacks.get('chain_zap') ?? 0;
          if (zapStacks > 0) {
            this.triggerChainLightning(e, p.damage * (0.4 + zapStacks * 0.15), zapStacks + 1);
          }

          // Inferno Edge Enchant AoE Burn!
          if (save.selectedEnchant === 'inferno') {
            this.spawnPopParticles(e.x, 1.0, e.z, TOKENS.hex.primaryOrange, 7);
            for (const other of this.enemies) {
              if (!other.active || other.id === e.id) continue;
              if (Math.hypot(other.x - e.x, other.z - e.z) <= 2.6) {
                other.hp -= p.damage * 0.28;
                other.flashTimer = 0.08;
              }
            }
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
          if (p.pierceLeft > 0) p.pierceLeft -= 1;
          else {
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
      e.wobblePhase += dt * (e.kind === 'sprout' || e.kind === 'drake' || e.kind === 'pinata' ? 10 : 7.5);
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.squashTimer > 0) e.squashTimer = Math.max(0, e.squashTimer - dt);
      if (e.contactCooldown > 0) e.contactCooldown = Math.max(0, e.contactCooldown - dt);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);

      const dx = this.heroX - e.x;
      const dz = this.heroZ - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const chillMult = e.chillTimer > 0 ? 0.6 : 1.0;

      if (e.kind === 'pinata') {
        // Playful dodging Loot Pinata drops coins!
        e.dashTimer -= dt;
        if (e.dashTimer <= 0) {
          e.dashTimer = 1.4;
          const escapeA = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 1.4;
          e.dashDirX = Math.sin(escapeA);
          e.dashDirZ = Math.cos(escapeA);
          this.spawnCoinBurst(e.x, e.z, 12, 1);
        }
        e.x = Math.max(-22, Math.min(22, e.x + e.dashDirX * e.speed * dt));
        e.z = Math.max(-24, Math.min(2, e.z + e.dashDirZ * e.speed * dt));
        e.facingYaw = Math.atan2(e.dashDirX, e.dashDirZ);
      } else if (e.kind === 'zippy') {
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

      if (e.kind !== 'pinata' && dist < e.radius + 0.72 && e.contactCooldown <= 0 && this.dashTimer <= 0 && this.heroY < 0.8) {
        e.contactCooldown = 0.7;
        this.damageHero(e.damage);
      }

      if (this.area === 'exterior') {
        const pdx = e.x;
        const pdz = e.z - 42;
        const pDist = Math.hypot(pdx, pdz) || 1;
        if (pDist < 8.8) {
          e.x = (pdx / pDist) * 8.8;
          e.z = 42 + (pdz / pDist) * 8.8;
        }
      }
    }

    // Update Dragon Fireballs
    for (const ep of this.enemyProjs) {
      if (!ep.active) continue;
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.z += ep.vz * dt;
      if (ep.life <= 0) {
        ep.active = false;
        continue;
      }
      if (this.dashTimer <= 0 && this.heroY < 0.8 && Math.hypot(ep.x - this.heroX, ep.z - this.heroZ) < 1.15) {
        ep.active = false;
        this.damageHero(ep.damage);
        this.spawnPopParticles(this.heroX, 1.2, this.heroZ, TOKENS.hex.primaryOrange, 10);
      }
    }

    // Update Meteor Warning Strikes (Phase 2/3 Dragon!)
    for (const met of this.meteors) {
      if (!met.active) continue;
      met.timer -= dt;
      if (met.timer <= 0) {
        met.active = false;
        audioSystem.playExplosion();
        this.spawnShockwave(met.x, met.z, met.radius, TOKENS.hex.primaryOrange);
        this.spawnPopParticles(met.x, 1.2, met.z, TOKENS.hex.primaryOrange, 18);
        if (this.dashTimer <= 0 && this.heroY < 0.8 && Math.hypot(this.heroX - met.x, this.heroZ - met.z) <= met.radius) {
          this.damageHero(met.damage);
        }
      }
    }

    // Update Coins
    const magPerk = 1 + (this.perkStacks.get('magnet') ?? 0) * 0.55;
    const pupMag = skDef.id === 'pup_bot' ? 1.3 : 1.0;
    const shrineMag = this.shrineId === 'magnet' ? 5.0 : 1.0;
    const pickupRadius = SIM_CONFIG.hero.pickupRadius * magPerk * pupMag * shrineMag;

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
        c.x += (dx / dist) * 23 * dt;
        c.z += (dz / dist) * 23 * dt;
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
      if (dist < 1.15) {
        c.active = false;
        audioSystem.playCoinDing();
        save.coins += c.value;
        saveSystem.markDirty();
      }
    }

    // Update Food Drops
    for (const f of this.foodDrops) {
      if (!f.active) continue;
      f.life -= dt;
      f.spin += dt * 3;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.vy -= 16 * dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      f.y += f.vy * dt;
      if (f.y < 0.6) {
        f.y = 0.6;
        f.vy = 0;
        f.vx *= 0.7;
        f.vz *= 0.7;
      }
      if (Math.hypot(this.heroX - f.x, this.heroZ - f.z) < 1.9) {
        f.active = false;
        if (this.hp < this.maxHp * 0.92) {
          this.applyFoodEffect(f.kind);
        } else {
          save.foodBag[f.kind] = (save.foodBag[f.kind] ?? 0) + 1;
          audioSystem.playCoinDing();
          this.spawnDamagePop(this.heroX, 2.5, this.heroZ, `+1 ${FOODS[f.kind].name}!`, false);
          saveSystem.markDirty();
        }
      }
    }

    // Particles, Shockwaves, Lightning Arcs, Damage Pops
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

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) sw.active = false;
    }

    for (const la of this.lightningArcs) {
      if (!la.active) continue;
      la.life -= dt;
      if (la.life <= 0) la.active = false;
    }

    for (const dp of this.damagePops) {
      if (!dp.active) continue;
      dp.life -= dt;
      dp.y += dt * 2.0;
      if (dp.life <= 0) dp.active = false;
    }
  }

  private updateWorldInteractions(
    dt: number,
    charDef: (typeof CHARACTERS)[number],
    skDef: (typeof SIDEKICKS)[number],
    wep: (typeof BLADE_WEAPONS)[number]
  ): void {
    // 1. Boost Launch Pads!
    if (this.heroY <= 0.05) {
      for (const bp of this.world.boostPads) {
        if (bp.area !== this.area) continue;
        if (Math.hypot(this.heroX - bp.x, this.heroZ - bp.z) < 1.55) {
          this.heroVy = 11.8;
          this.heroY = 0.2;
          this.dashDirX = bp.dirX;
          this.dashDirZ = bp.dirZ;
          this.dashTimer = 0.36;
          audioSystem.playSpring();
          this.spawnShockwave(bp.x, bp.z, 3.2, TOKENS.hex.cyan);
          this.spawnPopParticles(bp.x, 0.8, bp.z, TOKENS.hex.actionGreen, 12);
          break;
        }
      }
    }

    // 2. Healing Fountains!
    for (const f of this.world.fountains) {
      if (f.area !== this.area) continue;
      if (Math.hypot(this.heroX - f.x, this.heroZ - f.z) < 2.6 && this.hp < this.maxHp) {
        this.fountainTick -= dt;
        if (this.fountainTick <= 0) {
          this.fountainTick = 0.6;
          this.hp = Math.min(this.maxHp, this.hp + 12);
          this.happyTimer = 0.8;
          this.spawnDamagePop(this.heroX, 2.5, this.heroZ, '+12 HP', false);
          this.spawnPopParticles(this.heroX, 1.3, this.heroZ, TOKENS.hex.actionGreen, 8);
        }
      }
    }

    // 3. Power Shrines!
    for (const s of this.world.shrines) {
      if (s.area !== this.area || s.cooldown > 0) continue;
      if (Math.hypot(this.heroX - s.x, this.heroZ - s.z) < 2.2) {
        s.cooldown = 22;
        this.shrineId = s.id;
        this.shrineTimer = 12;
        audioSystem.playFever();
        this.spawnShockwave(s.x, s.z, 5.2, s.colorHex);
        this.spawnCoinBurst(s.x, s.z, 60, 4);
        this.showToast(`${s.label}!`, '12 seconds of Shrine Power unleashed!');
      }
    }

    // Storm Shrine lightning aura!
    if (this.shrineId === 'lightning') {
      this.shrineStormTick -= dt;
      if (this.shrineStormTick <= 0) {
        this.shrineStormTick = 0.45;
        const dmg = this.computeBladeDamage(charDef, skDef, wep) * 0.9;
        const near = this.findNearestEnemyFrom(this.heroX, this.heroZ, 12, new Set<number>());
        if (near) {
          this.spawnLightningArc(this.heroX, this.heroZ, near.x, near.z);
          this.hitEnemy(near, dmg, false, near.x - this.heroX, near.z - this.heroZ);
          audioSystem.playLightning();
        }
      }
    }

    // 4. Open World Capturable Outposts!
    this.activeOutpostName = '';
    this.activeOutpostPct = 0;
    if (this.area === 'exterior') {
      const save = saveSystem.get();
      for (const op of this.world.outposts) {
        if (op.captured) continue;
        if (Math.hypot(this.heroX - op.x, this.heroZ - op.z) < 5.0) {
          op.progress = Math.min(1, op.progress + dt / 3.0);
          op.flagMesh.position.y = 1.6 + op.progress * 3.8;
          this.activeOutpostName = op.name;
          this.activeOutpostPct = op.progress;
          if (op.progress >= 1) {
            op.captured = true;
            op.ringMat.color.setHex(TOKENS.hex.rewardGold);
            op.beamMesh.visible = true;
            save.coins += op.rewardCoins;
            save.gems += op.rewardGems;
            save.spinTickets += 1;
            save.capturedOutpostsLifetime += 1;
            saveSystem.saveNow();
            audioSystem.playFever();
            this.spawnShockwave(op.x, op.z, 7.5, TOKENS.hex.rewardGold);
            this.spawnCoinBurst(op.x, op.z, 120, 6);
            this.showToast(`${op.name.toUpperCase()} LIBERATED!`, `+${op.rewardCoins} Coins, +${op.rewardGems} Gems & +1 Spin Ticket!`);
          }
          break;
        }
      }
    }

    // 5. Castle Banquet Table Auto-Feast!
    if (this.area === 'castle' && this.banquetCooldown <= 0) {
      if (Math.abs(this.heroX + 23) < 3.8 && Math.abs(this.heroZ) < 7.5) {
        this.banquetCooldown = 11;
        this.applyFoodEffect('drumstick');
        this.showToast('BANQUET FEAST!', 'Grabbed a hot Roast off the King’s Table!');
      }
    }

    // 5. Castle Floor Spike Traps!
    if (this.area === 'castle' && this.heroY < 0.8 && this.dashTimer <= 0) {
      for (const trap of this.world.floorTraps) {
        if (trap.state === 'active') {
          if (Math.abs(this.heroX - trap.x) < 1.45 && Math.abs(this.heroZ - trap.z) < 1.45 && this.trapDamageCooldown <= 0) {
            this.trapDamageCooldown = 0.7;
            this.damageHero(14);
          }
          for (const e of this.enemies) {
            if (!e.active || e.contactCooldown > 0) continue;
            if (Math.abs(e.x - trap.x) < 1.55 && Math.abs(e.z - trap.z) < 1.55) {
              e.contactCooldown = 0.6;
              this.hitEnemy(e, 26, false, 0, 1);
            }
          }
        }
      }
    }
  }

  private updateDragonBoss(dt: number): void {
    if (this.dragonFlash > 0) this.dragonFlash = Math.max(0, this.dragonFlash - dt);
    if (this.dragonRoarTimer > 0) this.dragonRoarTimer = Math.max(0, this.dragonRoarTimer - dt);

    const hpRatio = this.dragonHp / Math.max(1, this.dragonMaxHp);
    const prevPhase = this.dragonPhase;
    this.dragonPhase = hpRatio < 0.3 ? 3 : hpRatio < 0.65 ? 2 : 1;
    if (this.dragonPhase > prevPhase) {
      audioSystem.playBossRoar();
      this.dragonRoarTimer = 1.0;
      this.showToast(
        this.dragonPhase === 2 ? 'DRAGON ENRAGED! (METEORS)' : 'FINAL DRAGON FURY!',
        this.dragonPhase === 2 ? 'Watch for red target circles!' : 'Dodge the Inferno Spiral!'
      );
    }

    const flySpeed = this.dragonPhase === 3 ? 1.25 : 0.9;
    this.dragonFlyAngle += dt * flySpeed;
    this.dragonX = Math.sin(this.dragonFlyAngle) * 11.5;
    this.dragonZ = -10 + Math.cos(this.dragonFlyAngle * 1.4) * 5.5;
    this.dragonRig.root.position.set(this.dragonX, 0, this.dragonZ);

    const dx = this.heroX - this.dragonX;
    const dz = this.heroZ - this.dragonZ;
    this.dragonRig.root.rotation.y = Math.atan2(dx, dz);
    this.dragonRig.update(dt, this.dragonFlash, this.dragonRoarTimer > 0);

    // Attack 1: Fireball Fan / Phase 3 Radial Spiral
    this.dragonAttackTimer -= dt;
    if (this.dragonAttackTimer <= 0) {
      this.dragonAttackTimer = this.dragonPhase === 3 ? 1.5 : 2.0;
      this.dragonRoarTimer = 0.45;
      const baseA = Math.atan2(dx, dz);
      const count = this.dragonPhase === 3 ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const a = this.dragonPhase === 3 ? baseA + (i / count) * Math.PI * 2 : baseA + (i - 2) * 0.22;
        const slot = this.enemyProjs.find((ep) => !ep.active);
        if (!slot) break;
        slot.active = true;
        slot.x = this.dragonX;
        slot.y = 2.2;
        slot.z = this.dragonZ;
        slot.vx = Math.sin(a) * 11.5;
        slot.vz = Math.cos(a) * 11.5;
        slot.damage = 16;
        slot.life = 4.0;
      }
      let activeCount = 0;
      for (const e of this.enemies) if (e.active) activeCount++;
      if (activeCount < 5) {
        this.spawnEnemy(Math.random() < 0.4 ? 'knight' : 'drake', this.dragonX + (Math.random() - 0.5) * 6, this.dragonZ + 4);
      }
    }

    // Attack 2 (Phase 2 & 3): Meteor Rain Warning Circles!
    if (this.dragonPhase >= 2) {
      this.dragonMeteorTimer -= dt;
      if (this.dragonMeteorTimer <= 0) {
        this.dragonMeteorTimer = this.dragonPhase === 3 ? 3.2 : 4.4;
        for (let i = 0; i < 4; i++) {
          const slot = this.meteors.find((m) => !m.active);
          if (!slot) break;
          slot.active = true;
          slot.x = i === 0 ? this.heroX : this.heroX + (Math.random() - 0.5) * 12;
          slot.z = i === 0 ? this.heroZ : this.heroZ + (Math.random() - 0.5) * 12;
          slot.maxTimer = 1.15;
          slot.timer = slot.maxTimer;
          slot.radius = 2.6;
          slot.damage = 18;
        }
      }
    }
  }

  private damageDragon(amount: number, isCrit: boolean): void {
    if (!this.dragonActive) return;
    this.dragonHp -= amount;
    this.dragonFlash = 0.1;
    this.registerComboHit();
    audioSystem.playHitPop(isCrit);
    this.spawnDamagePop(this.dragonX, 5.2, this.dragonZ, `${Math.round(amount)}${isCrit ? '!' : ''}`, isCrit);
    this.spawnPopParticles(this.dragonX, 2.8, this.dragonZ, TOKENS.hex.primaryOrange, 8);
    if (isCrit) {
      this.hitstopTimer = 0.04;
      this.triggerCameraPunch(0.1, 0.16);
    }

    if (this.dragonHp <= 0) {
      this.dragonActive = false;
      this.dragonRig.root.visible = false;
      for (const m of this.meteors) m.active = false;
      audioSystem.playBossRoar();
      this.spawnShockwave(this.dragonX, this.dragonZ, 9.0, TOKENS.hex.rewardGold);
      this.spawnPopParticles(this.dragonX, 3.0, this.dragonZ, TOKENS.hex.rewardGold, 40);
      this.spawnCoinBurst(this.dragonX, this.dragonZ, 420, 14);
      this.spawnFoodDrop(this.dragonX, this.dragonZ, 'pie');

      const save = saveSystem.get();
      save.gems += 15;
      save.dragonsSlain += 1;
      save.coins += 350;
      save.spinTickets += 1;
      this.progressBounty('dragon', 1);

      if (this.area === 'spire') {
        saveSystem.saveNow();
        this.checkSpireFloorClear();
        return;
      }

      this.dragonSlainThisRun = true;
      if (this.currentZone.id === 'meadow' && !save.unlockedZones.includes('sugar')) {
        save.unlockedZones.push('sugar');
      } else if (this.currentZone.id === 'sugar' && !save.unlockedZones.includes('lava')) {
        save.unlockedZones.push('lava');
      }
      if (this.elapsedSec < save.bestTimeSec || save.bestTimeSec === 0) {
        save.bestTimeSec = Math.round(this.elapsedSec);
      }
      saveSystem.recordLeaderboard(save.coins + this.kills * 20);
      crazyGames.happytime();

      this.runState = 'victory';
      crazyGames.gameplayStop();
      this.emitHud();
    }
  }

  private checkSpireFloorClear(): void {
    if (this.area !== 'spire' || this.dragonActive) return;
    let remaining = 0;
    for (const e of this.enemies) if (e.active) remaining++;
    this.spireKillsLeft = remaining;
    if (remaining <= 0 && this.runState === 'playing') {
      audioSystem.playLevelUp();
      crazyGames.happytime();
      this.runState = 'spire_choice';
      crazyGames.gameplayStop();
      this.emitHud();
    }
  }

  private damageProp(
    prop: { active: boolean; isChest: boolean; isTnt: boolean; isCrystal: boolean; x: number; z: number; hp: number; mesh: THREE.Group },
    dmg: number
  ): void {
    prop.hp -= dmg;
    audioSystem.playCrateSmash();
    this.spawnPopParticles(prop.x, 1.0, prop.z, prop.isTnt ? TOKENS.hex.bannerRed : prop.isCrystal ? TOKENS.hex.cyan : prop.isChest ? TOKENS.hex.rewardGold : TOKENS.hex.wood, 8);
    if (prop.hp <= 0) {
      prop.active = false;
      prop.mesh.visible = false;

      if (prop.isTnt) {
        // KABOOM!! Chain Explosion!
        this.progressBounty('tnt', 1);
        audioSystem.playExplosion();
        this.spawnShockwave(prop.x, prop.z, 6.8, TOKENS.hex.primaryOrange);
        this.spawnPopParticles(prop.x, 1.2, prop.z, TOKENS.hex.primaryOrange, 26);
        this.spawnDamagePop(prop.x, 2.8, prop.z, 'KABOOM!', true);
        this.triggerCameraPunch(0.2, 0.28);

        for (const e of this.enemies) {
          if (!e.active) continue;
          const dx = e.x - prop.x;
          const dz = e.z - prop.z;
          if (dx * dx + dz * dz <= 6.8 * 6.8) {
            this.hitEnemy(e, 140, true, dx, dz);
          }
        }
        if ((this.area === 'castle' || this.area === 'spire') && this.dragonActive && Math.hypot(this.dragonX - prop.x, this.dragonZ - prop.z) <= 7.5) {
          this.damageDragon(180, true);
        }
        for (const other of this.world.props) {
          if (!other.active || other.area !== this.area || other === prop) continue;
          if (Math.hypot(other.x - prop.x, other.z - prop.z) <= 6.2) {
            this.damageProp(other, 60);
          }
        }
        return;
      }

      this.spawnCoinBurst(prop.x, prop.z, prop.isChest ? 105 : prop.isCrystal ? 65 : 40, prop.isChest ? 5 : 3);
      if (prop.isChest || prop.isCrystal) {
        const gems = prop.isChest ? 3 : 2;
        saveSystem.get().gems += gems;
        if (prop.isChest) this.progressBounty('chest', 1);
        this.spawnFoodDrop(prop.x, prop.z, Math.random() < 0.5 ? 'pie' : 'drumstick');
        this.spawnDamagePop(prop.x, 2.2, prop.z, `+${gems} GEMS!`, true);
      } else {
        this.spawnFoodDrop(prop.x, prop.z, Math.random() < 0.35 ? 'drumstick' : 'apple');
      }
      saveSystem.markDirty();
    }
  }

  private triggerChainLightning(source: EnemySlot, dmg: number, jumps: number): void {
    const visited = new Set<number>([source.id]);
    let curX = source.x;
    let curZ = source.z;
    for (let j = 0; j < jumps; j++) {
      const next = this.findNearestEnemyFrom(curX, curZ, 8.5, visited);
      if (!next) break;
      visited.add(next.id);
      this.spawnLightningArc(curX, curZ, next.x, next.z);
      this.hitEnemy(next, dmg, false, next.x - curX, next.z - curZ);
      curX = next.x;
      curZ = next.z;
      if (j === 0) audioSystem.playLightning();
    }
  }

  private registerComboHit(): void {
    this.comboCount += 1;
    this.comboTimer = 3.2;
    this.progressBounty('combo', this.comboCount);
    if (this.comboCount > 0 && this.comboCount % 15 === 0) {
      this.feverTimer = 9.0;
      audioSystem.playFever();
      this.spawnShockwave(this.heroX, this.heroZ, 4.8, TOKENS.hex.rewardGold);
      this.showToast(`COMBO x${this.comboCount} FEVER!`, 'BLAZING SPEED & POWER FOR 9s!');
    }
  }

  private spawnFoodDrop(x: number, z: number, kind: FoodTypeId): void {
    const slot = this.foodDrops.find((f) => !f.active);
    if (!slot) return;
    const a = Math.random() * Math.PI * 2;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = 1.0;
    slot.z = z;
    slot.vx = Math.cos(a) * 2.8;
    slot.vy = 5.0;
    slot.vz = Math.sin(a) * 2.8;
    slot.spin = 0;
    slot.life = 28;
  }

  private spawnShockwave(x: number, z: number, maxRadius: number, colorHex: number): void {
    const slot = this.shockwaves.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = 0.14;
    slot.z = z;
    slot.maxLife = 0.36;
    slot.life = slot.maxLife;
    slot.maxRadius = maxRadius;
    slot.colorHex = colorHex;
  }

  private spawnLightningArc(x1: number, z1: number, x2: number, z2: number): void {
    const slot = this.lightningArcs.find((l) => !l.active);
    if (!slot) return;
    slot.active = true;
    slot.x1 = x1;
    slot.z1 = z1;
    slot.x2 = x2;
    slot.z2 = z2;
    slot.life = 0.14;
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
    const feverBonus = this.feverTimer > 0 ? 0.35 : 0;
    const furyBonus = this.shrineId === 'fury' ? 0.45 : 0;
    const ascendMult = 1 + save.ascendCount * 0.5;
    return (
      SIM_CONFIG.hero.baseDamage *
      (1 + dmgForge + bigPerk + skBonus + momBonus + this.foodBuffDmg + feverBonus + furyBonus) *
      wep.damageMult *
      ascendMult
    );
  }

  private pickWaveEnemyType(): EnemyTypeId {
    const r = Math.random();
    if (this.waveNumber === 1) {
      if (r < 0.42) return 'gloop';
      if (r < 0.65) return 'sprout';
      if (r < 0.84) return 'drake';
      return 'knight';
    }
    if (r < 0.22) return 'gloop';
    if (r < 0.38) return 'sprout';
    if (r < 0.54) return 'splitty';
    if (r < 0.68) return 'boulder';
    if (r < 0.82) return 'knight';
    if (r < 0.92) return 'zippy';
    return 'drake';
  }

  private findBestTarget(maxRange: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bestDistSq = maxRange * maxRange;

    if ((this.area === 'castle' || this.area === 'spire') && this.dragonActive) {
      const dx = this.dragonX - this.heroX;
      const dz = this.dragonZ - this.heroZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = { x: this.dragonX, z: this.dragonZ };
      }
    }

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

  private findNearestEnemyFrom(x: number, z: number, maxRange: number, ignore: Set<number>): EnemySlot | null {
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

  private spawnEnemy(kind: EnemyTypeId, customX?: number, customZ?: number, extraScale = 1): void {
    const slot = this.enemies.find((e) => !e.active);
    if (!slot) return;
    const stats = ENEMY_STATS[kind];

    let x = customX;
    let z = customZ;
    if (x === undefined || z === undefined) {
      const a = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 10;
      const maxE = WORLD_STREAM_CONFIG.worldHalfExtent - 8;
      x = Math.max(-maxE, Math.min(maxE, this.heroX + Math.cos(a) * dist));
      z = Math.max(-maxE, Math.min(maxE, this.heroZ + Math.sin(a) * dist));
    }

    const posBiome = this.area === 'exterior' ? getBiomeAtWorldPos(x, z).id : this.currentZone.id;
    const isNight = this.area === 'exterior' && this.atmosphere.isNight() && kind !== 'pinata';
    const zoneScale =
      (posBiome === 'lava' ? 1.85 : posBiome === 'sugar' ? 1.4 : 1.0) *
      (isNight ? DAY_NIGHT_CONFIG.nightHpMultiplier : 1) *
      extraScale;

    slot.active = true;
    slot.id = this.nextEnemyId++;
    slot.kind = kind;
    slot.isNightmare = isNight;
    slot.x = x;
    slot.z = z;
    slot.prevX = x;
    slot.prevZ = z;
    slot.maxHp = Math.round(stats.hp * zoneScale);
    slot.hp = slot.maxHp;
    slot.speed = stats.speed;
    slot.radius = stats.radius;
    slot.damage = stats.damage;
    slot.facingYaw = Math.atan2(this.heroX - x, this.heroZ - z);
    slot.flashTimer = 0;
    slot.squashTimer = 0;
    slot.contactCooldown = 0.25;
    slot.chillTimer = 0;
    slot.dashTimer = 1.6;
    slot.dashDirX = 1;
    slot.dashDirZ = 0;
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
    slot.y = 1.15 + this.heroY;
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
    slot.returning = false;
    slot.scale = scale;
    slot.life = 0.95;
    slot.hitIds.clear();
  }

  private hitEnemy(e: EnemySlot, damage: number, isCrit: boolean, vx: number, vz: number): void {
    e.hp -= damage;
    e.flashTimer = 0.1;
    e.squashTimer = 0.18;
    this.registerComboHit();

    const len = Math.hypot(vx, vz) || 1;
    const kb = e.kind === 'golem' ? 0.25 : 0.65;
    e.x += (vx / len) * kb;
    e.z += (vz / len) * kb;

    audioSystem.playHitPop(isCrit);
    this.spawnDamagePop(e.x, e.kind === 'golem' ? 3.4 : 2.1, e.z, `${Math.round(damage)}${isCrit ? '!' : ''}`, isCrit);
    this.spawnPopParticles(e.x, 1.0, e.z, isCrit ? TOKENS.hex.rewardGold : TOKENS.hex.cyan, 6);

    if (isCrit) {
      this.hitstopTimer = 0.035;
      this.triggerCameraPunch(0.08, 0.12);
    }

    if (e.hp <= 0) {
      e.active = false;
      this.kills += 1;
      this.waveKills += 1;

      const save = saveSystem.get();
      save.totalKills += 1;
      this.progressBounty('kills', 1);
      if (save.selectedEnchant === 'vampire') {
        this.hp = Math.min(this.maxHp, this.hp + 4);
      }
      saveSystem.markDirty();

      const stats = ENEMY_STATS[e.kind];
      const charDef = CHARACTERS.find((c) => c.id === save.selectedCharacter) ?? CHARACTERS[0]!;
      const skDef = SIDEKICKS.find((s) => s.id === save.selectedSidekick) ?? SIDEKICKS[0]!;
      const coinForge = (save.forgeLevels['coinBonus'] ?? 0) * 0.15;
      const kingPerk = (this.perkStacks.get('kings_grace') ?? 0) * 0.45;
      const skCoin = skDef.id === 'gold_slime' ? 0.25 : 0;
      const nightMult = e.isNightmare ? DAY_NIGHT_CONFIG.nightLootMultiplier : 1;
      const coinMult = (1 + coinForge + kingPerk + charDef.coinBonus + skCoin) * nightMult;

      this.spawnPopParticles(e.x, 0.9, e.z, TOKENS.hex.rewardGold, e.kind === 'golem' || e.kind === 'pinata' ? 24 : 10);
      this.spawnPopParticles(e.x, 0.9, e.z, stats.colorHex, 6);
      this.spawnCoinBurst(e.x, e.z, Math.round(stats.coinValue * coinMult), e.kind === 'pinata' ? 10 : e.kind === 'golem' ? 6 : 2);
      if (e.kind === 'pinata') {
        save.gems += 5;
        this.spawnFoodDrop(e.x, e.z, 'pie');
        this.spawnDamagePop(e.x, 2.8, e.z, '+5 GEMS!', true);
      } else if (Math.random() < 0.22 || e.kind === 'golem' || e.kind === 'knight') {
        this.spawnFoodDrop(e.x, e.z, e.kind === 'golem' ? 'drumstick' : 'apple');
      }

      // Pop Rockets Perk explosion!
      const blastStacks = this.perkStacks.get('blast_pop') ?? 0;
      if (blastStacks > 0) {
        this.spawnShockwave(e.x, e.z, 3.8, TOKENS.hex.dangerPink);
        for (const other of this.enemies) {
          if (!other.active) continue;
          const odx = other.x - e.x;
          const odz = other.z - e.z;
          if (odx * odx + odz * odz <= 3.8 * 3.8) {
            other.hp -= 18 * blastStacks;
          }
        }
      }

      this.grantXp(stats.xpValue * nightMult);

      if (e.kind === 'splitty') {
        this.spawnEnemy('sprout', e.x - 1.0, e.z);
        this.spawnEnemy('sprout', e.x + 1.0, e.z);
      }

      if (this.area === 'spire') {
        this.checkSpireFloorClear();
      } else if (e.kind === 'golem') {
        this.questStage = 'enter_castle';
        audioSystem.playPortalWhoosh();
        this.showToast('STONE TITAN DEFEATED!', 'Storm into the Open Castle Gate or Sky Spire!');
      } else if (this.questStage === 'meadow_waves' && this.waveKills >= this.waveGoal) {
        if (this.waveNumber < this.currentZone.wavesBeforeCastle) {
          this.waveNumber += 1;
          this.waveKills = 0;
          this.waveGoal += 4;
          this.showToast(`WAVE ${this.waveNumber}!`, 'Knights & Monsters surge forward!');
        } else {
          this.questStage = 'gatekeeper';
          this.spawnEnemy('golem', 0, -56);
          audioSystem.playBossRoar();
          this.showToast(`${this.currentZone.golemName.toUpperCase()}!`, 'A towering Stone Golem guards the Castle Road!');
        }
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

  private spawnPopParticles(x: number, y: number, z: number, colorHex: number, count: number): void {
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
      this.xpToNext = 100 + (this.level - 1) * 85;
      this.hp = Math.min(this.maxHp, this.hp + 25);
      this.happyTimer = 1.0;
      audioSystem.playLevelUp();
      this.spawnShockwave(this.heroX, this.heroZ, 4.5, TOKENS.hex.rewardGold);
      this.spawnPopParticles(this.heroX, 1.5, this.heroZ, TOKENS.hex.rewardGold, 22);

      this.rollPerks();
      if (this.perkChoices.length > 0 && this.runState === 'playing') {
        this.runState = 'levelup';
        crazyGames.gameplayStop();
        this.emitHud();
      }
    }
    save.xp = this.xp;
    if (this.level > save.level) save.level = this.level;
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
    const d = this.camDistance;
    const h = this.camHeight;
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

    this.hero.root.position.set(ix, this.heroY, iz);
    if (this.cycloneSpinTimer > 0) {
      this.hero.bodyPivot.rotation.y += dt * 28;
    } else {
      this.hero.bodyPivot.rotation.y = this.heroYaw;
    }
    this.hero.updateAnimation(
      dt,
      this.heroMoveRatio,
      this.throwAnimTimer,
      this.hurtFlashTimer,
      this.happyTimer,
      this.dashTimer > 0
    );

    if (this.feverTimer > 0 || this.shrineTimer > 0) {
      this.heroAuraRing.visible = true;
      this.heroAuraRing.rotation.z += dt * 4;
      (this.heroAuraRing.material as THREE.MeshBasicMaterial).color.setHex(
        this.feverTimer > 0 ? TOKENS.hex.rewardGold : TOKENS.hex.cyan
      );
    } else {
      this.heroAuraRing.visible = false;
    }

    // Visual Ground Guide Arrow: points to Custom Map Pin first, else nearby enemy or Gate / Boss / Exit!
    const customPin = saveSystem.get().customPin;
    let guideX = 0;
    let guideZ = -69;
    let guideColor: number = TOKENS.hex.cyan;
    const findClosest = (maxDistSq: number): EnemySlot | null => {
      let best: EnemySlot | null = null;
      let bestSq = maxDistSq;
      for (const e of this.enemies) {
        if (!e.active) continue;
        const dSq = (e.x - this.heroX) ** 2 + (e.z - this.heroZ) ** 2;
        if (dSq < bestSq) {
          bestSq = dSq;
          best = e;
        }
      }
      return best;
    };
    if (this.area === 'exterior' && customPin) {
      guideX = customPin.x;
      guideZ = customPin.z;
      guideColor = TOKENS.hex.dangerPink;
    } else if (this.area === 'spire') {
      if (this.dragonActive) {
        guideX = this.dragonX;
        guideZ = this.dragonZ;
        guideColor = TOKENS.hex.dangerPink;
      } else {
        const nearest = findClosest(40 * 40);
        if (nearest) {
          guideX = nearest.x;
          guideZ = nearest.z;
          guideColor = TOKENS.hex.primaryOrange;
        } else {
          guideX = 0;
          guideZ = 22;
          guideColor = TOKENS.hex.actionGreen;
        }
      }
    } else if (this.area === 'castle') {
      if (this.dragonActive) {
        guideX = this.dragonX;
        guideZ = this.dragonZ;
        guideColor = TOKENS.hex.dangerPink;
      } else {
        guideX = 16;
        guideZ = -22;
        guideColor = TOKENS.hex.epicPurple;
      }
    } else if (this.questStage === 'meadow_waves' || this.questStage === 'gatekeeper') {
      const nearest = findClosest(26 * 26);
      if (nearest) {
        guideX = nearest.x;
        guideZ = nearest.z;
        guideColor = TOKENS.hex.rewardGold;
      }
    }
    const gdx = guideX - ix;
    const gdz = guideZ - iz;
    const gDist = Math.hypot(gdx, gdz);
    if (gDist > 2.2 && this.runState === 'playing') {
      const ang = Math.atan2(gdx, gdz);
      const r = 2.45 + Math.sin(this.elapsedSec * 5.2) * 0.14;
      this.guideArrowMesh.visible = true;
      this.guideArrowMesh.position.set(ix + Math.sin(ang) * r, 0.22, iz + Math.cos(ang) * r);
      this.guideArrowMesh.rotation.y = ang;
      (this.guideArrowMesh.material as THREE.MeshBasicMaterial).color.setHex(guideColor);
    } else {
      this.guideArrowMesh.visible = false;
    }

    const d = this.camDistance;
    const h = this.camHeight;
    this.camDesired.set(
      ix + Math.sin(this.camYaw) * d,
      h + this.heroY * 0.4,
      iz + Math.cos(this.camYaw) * d
    );
    this.camera.position.lerp(this.camDesired, Math.min(1, dt * SIM_CONFIG.camera.followSmooth));

    if (this.shakeTimer > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    this.camTarget.set(
      ix - Math.sin(this.camYaw) * 4.5,
      1.4 + this.heroY * 0.35,
      iz - Math.cos(this.camYaw) * 4.5
    );
    this.camera.lookAt(this.camTarget);
    this.world.syncSkyToCamera(this.camera.position.x, this.camera.position.z);
    const activeBiome = getBiomeAtWorldPos(this.heroX, this.heroZ);
    this.atmosphere.update(
      dt,
      activeBiome,
      this.area === 'exterior',
      this.heroX,
      this.heroZ,
      this.world.getAtmosphereRefs()
    );

    this.syncEnemyInstances(alpha, dt);
    this.syncBladeInstances(alpha);
    this.syncFireballInstances();
    this.syncCoinInstances(alpha);
    this.syncFoodInstances();
    this.syncParticleInstances();
    this.syncFxInstances();
    this.projectOverlays();

    this.renderer.render(this.scene, this.camera);
  }

  private syncEnemyInstances(alpha: number, dt: number): void {
    let slimeIdx = 0;
    let armorIdx = 0;
    let flyerIdx = 0;
    let shadowIdx = 0;
    let golemRigIdx = 0;

    for (const gr of this.golemRigs) gr.root.visible = false;

    for (const e of this.enemies) {
      if (!e.active) continue;
      const ex = e.prevX + (e.x - e.prevX) * alpha;
      const ez = e.prevZ + (e.z - e.prevZ) * alpha;

      // Render Iconic Poster 3D Articulated Stone Golems!
      if (e.kind === 'golem' && golemRigIdx < this.golemRigs.length) {
        const gr = this.golemRigs[golemRigIdx++]!;
        gr.root.visible = true;
        gr.root.position.set(ex, 0, ez);
        gr.root.rotation.y = e.facingYaw;
        gr.update(dt, e.flashTimer, this.golemSlamTimer);
        continue;
      }

      const isArmor = e.kind === 'boulder' || e.kind === 'knight' || e.kind === 'golem';
      const isFlyer = e.kind === 'drake' || e.kind === 'zippy';

      const baseScale =
        e.kind === 'golem' ? 1.75 : e.kind === 'boulder' ? 1.0 : e.kind === 'knight' ? 0.92 : e.kind === 'pinata' ? 1.25 : e.kind === 'sprout' ? 0.78 : 1.0;

      const hover = isFlyer ? 1.2 + Math.sin(e.wobblePhase) * 0.35 : 0;
      const hop = isFlyer ? 0 : Math.abs(Math.sin(e.wobblePhase)) * 0.25 * baseScale;
      const squash = e.squashTimer > 0 ? 0.22 : Math.sin(e.wobblePhase) * 0.08;
      const sx = baseScale * (1 + squash);
      const sy = baseScale * (1 - squash);
      const sz = baseScale * (1 + squash);

      const yPos = (isArmor ? 0.88 : 0.76) * sy + hop + hover;
      this.dummyPos.set(ex, yPos, ez);
      this.dummyEuler.set(0, e.facingYaw, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(sx, sy, sz);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);

      const colorHex =
        e.flashTimer > 0
          ? 0xffffff
          : e.chillTimer > 0
            ? TOKENS.hex.cyan
            : e.isNightmare
              ? (Math.floor(this.elapsedSec * 6) % 2 === 0 ? 0xa855f7 : 0xf43f5e)
              : e.kind === 'pinata'
                ? (Math.floor(this.elapsedSec * 8) % 2 === 0 ? TOKENS.hex.rewardGold : TOKENS.hex.dangerPink)
                : ENEMY_STATS[e.kind].colorHex;
      this.dummyColor.setHex(colorHex);

      if (isArmor) {
        this.armorMesh.setMatrixAt(armorIdx, this.dummyMat);
        this.armorMesh.setColorAt(armorIdx, this.dummyColor);
        this.dummyScale.set(sx * 1.08, sy * 1.08, sz * 1.08);
        this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.armorOutlineMesh.setMatrixAt(armorIdx, this.dummyMat);
        armorIdx++;
      } else if (isFlyer) {
        this.flyerMesh.setMatrixAt(flyerIdx, this.dummyMat);
        this.flyerMesh.setColorAt(flyerIdx, this.dummyColor);
        this.dummyScale.set(sx * 1.08, sy * 1.08, sz * 1.08);
        this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.flyerOutlineMesh.setMatrixAt(flyerIdx, this.dummyMat);
        flyerIdx++;
      } else {
        this.slimeMesh.setMatrixAt(slimeIdx, this.dummyMat);
        this.slimeMesh.setColorAt(slimeIdx, this.dummyColor);
        this.dummyScale.set(sx * 1.08, sy * 1.08, sz * 1.08);
        this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.slimeOutlineMesh.setMatrixAt(slimeIdx, this.dummyMat);
        slimeIdx++;
      }

      this.dummyPos.set(ex, 0.04, ez);
      this.dummyQuat.identity();
      const sh = baseScale * Math.max(0.65, 1 - hop * 0.4);
      this.dummyScale.set(sh, 1, sh);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.enemyShadowMesh.setMatrixAt(shadowIdx++, this.dummyMat);
    }

    this.slimeMesh.count = slimeIdx;
    this.slimeOutlineMesh.count = slimeIdx;
    this.armorMesh.count = armorIdx;
    this.armorOutlineMesh.count = armorIdx;
    this.flyerMesh.count = flyerIdx;
    this.flyerOutlineMesh.count = flyerIdx;
    this.enemyShadowMesh.count = shadowIdx;

    this.slimeMesh.instanceMatrix.needsUpdate = true;
    if (this.slimeMesh.instanceColor) this.slimeMesh.instanceColor.needsUpdate = true;
    this.slimeOutlineMesh.instanceMatrix.needsUpdate = true;
    this.armorMesh.instanceMatrix.needsUpdate = true;
    if (this.armorMesh.instanceColor) this.armorMesh.instanceColor.needsUpdate = true;
    this.armorOutlineMesh.instanceMatrix.needsUpdate = true;
    this.flyerMesh.instanceMatrix.needsUpdate = true;
    if (this.flyerMesh.instanceColor) this.flyerMesh.instanceColor.needsUpdate = true;
    this.flyerOutlineMesh.instanceMatrix.needsUpdate = true;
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
      this.dummyColor.setHex(p.isCrit || this.feverTimer > 0 ? TOKENS.hex.rewardGold : wep.colorHex);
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

  private syncFireballInstances(): void {
    let idx = 0;
    for (const ep of this.enemyProjs) {
      if (!ep.active) continue;
      this.dummyPos.set(ep.x, ep.y, ep.z);
      this.dummyQuat.identity();
      this.dummyScale.set(1, 1, 1);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.fireballMesh.setMatrixAt(idx++, this.dummyMat);
    }
    this.fireballMesh.count = idx;
    this.fireballMesh.instanceMatrix.needsUpdate = true;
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

  private syncFoodInstances(): void {
    let idx = 0;
    for (const f of this.foodDrops) {
      if (!f.active) continue;
      const bob = Math.sin(f.spin * 1.5) * 0.16;
      this.dummyPos.set(f.x, f.y + bob, f.z);
      this.dummyEuler.set(0, f.spin, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(1, 1, 1);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.foodMesh.setMatrixAt(idx, this.dummyMat);
      this.dummyColor.setHex(FOODS[f.kind].colorHex);
      this.foodMesh.setColorAt(idx, this.dummyColor);
      idx++;
    }
    this.foodMesh.count = idx;
    this.foodMesh.instanceMatrix.needsUpdate = true;
    if (this.foodMesh.instanceColor) this.foodMesh.instanceColor.needsUpdate = true;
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

  private syncFxInstances(): void {
    let swIdx = 0;
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      const prog = 1 - sw.life / sw.maxLife;
      const r = 0.4 + prog * sw.maxRadius;
      this.dummyPos.set(sw.x, sw.y, sw.z);
      this.dummyQuat.identity();
      this.dummyScale.set(r, 1, r);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.shockwaveMesh.setMatrixAt(swIdx, this.dummyMat);
      this.dummyColor.setHex(sw.colorHex);
      this.shockwaveMesh.setColorAt(swIdx, this.dummyColor);
      swIdx++;
    }
    this.shockwaveMesh.count = swIdx;
    this.shockwaveMesh.instanceMatrix.needsUpdate = true;
    if (this.shockwaveMesh.instanceColor) this.shockwaveMesh.instanceColor.needsUpdate = true;

    let zapIdx = 0;
    for (const la of this.lightningArcs) {
      if (!la.active) continue;
      const mx = (la.x1 + la.x2) * 0.5;
      const mz = (la.z1 + la.z2) * 0.5;
      const dist = Math.hypot(la.x2 - la.x1, la.z2 - la.z1) || 1;
      const yaw = Math.atan2(la.x2 - la.x1, la.z2 - la.z1);
      this.dummyPos.set(mx, 1.25, mz);
      this.dummyEuler.set(0, yaw, 0);
      this.dummyQuat.setFromEuler(this.dummyEuler);
      this.dummyScale.set(1, 1, dist);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.lightningMesh.setMatrixAt(zapIdx++, this.dummyMat);
    }
    this.lightningMesh.count = zapIdx;
    this.lightningMesh.instanceMatrix.needsUpdate = true;

    let metIdx = 0;
    for (const met of this.meteors) {
      if (!met.active) continue;
      const prog = 1 - met.timer / met.maxTimer;
      const s = met.radius * (0.35 + prog * 0.65);
      this.dummyPos.set(met.x, 0.12, met.z);
      this.dummyQuat.identity();
      this.dummyScale.set(s, 1, s);
      this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.meteorMesh.setMatrixAt(metIdx++, this.dummyMat);
    }
    this.meteorMesh.count = metIdx;
    this.meteorMesh.instanceMatrix.needsUpdate = true;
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
      const headY = e.kind === 'golem' ? 4.2 : 2.15;
      this.projVec.set(e.x, headY, e.z).project(this.camera);
      if (this.projVec.z > 1) {
        hpView.active = false;
        continue;
      }
      hpView.active = true;
      hpView.screenX = (this.projVec.x * 0.5 + 0.5) * w;
      hpView.screenY = (-this.projVec.y * 0.5 + 0.5) * h;
      hpView.pct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      hpView.isBoss = e.kind === 'golem';
    }
  }

  private getObjectiveText(): string {
    if (this.area === 'spire') {
      return `Sky Spire Floor ${this.spireFloor} • ${this.spireKillsLeft + (this.dragonActive ? 1 : 0)} Left`;
    }
    if (this.area === 'castle') {
      return this.dragonActive ? `Slay ${this.currentZone.dragonName}!` : 'Explore Vault & Sky Spire!';
    }
    if (this.questStage === 'meadow_waves') {
      return `Wave ${this.waveNumber}/${this.currentZone.wavesBeforeCastle} • Defeat ${this.waveKills}/${this.waveGoal}`;
    }
    if (this.questStage === 'gatekeeper') {
      return `Defeat ${this.currentZone.golemName}!`;
    }
    return 'Explore Outposts, Castle & Sky Spire!';
  }

  private getCompass(): { label: string; angleDeg: number } {
    let tx = 0;
    let tz = -69;
    let label = 'CASTLE GATE';
    if (this.area === 'spire') {
      if (this.dragonActive) {
        tx = this.dragonX;
        tz = this.dragonZ;
        label = 'SPIRE BOSS';
      } else {
        tx = 0;
        tz = 22;
        label = 'CASH OUT';
      }
    } else if (this.area === 'castle') {
      if (this.dragonActive) {
        tx = this.dragonX;
        tz = this.dragonZ;
        label = 'DRAGON';
      } else {
        tx = 16;
        tz = -22;
        label = 'SKY SPIRE';
      }
    } else {
      const golem = this.enemies.find((e) => e.active && e.kind === 'golem');
      if (golem && Math.hypot(golem.x - this.heroX, golem.z - this.heroZ) < 28) {
        tx = golem.x;
        tz = golem.z;
        label = 'STONE GOLEM';
      }
    }
    const dx = tx - this.heroX;
    const dz = tz - this.heroZ;
    const worldAngle = Math.atan2(dx, -dz);
    const screenAngleDeg = ((worldAngle - this.camYaw) * 180) / Math.PI;
    return { label, angleDeg: screenAngleDeg };
  }

  private emitHud(): void {
    const save = saveSystem.get();
    const activePerks = Array.from(this.perkStacks.entries())
      .map(([id, stacks]) => {
        const def = PERKS.find((p) => p.id === id);
        return def ? { def, stacks } : null;
      })
      .filter((x): x is { def: PerkDef; stacks: number } => Boolean(x));

    const golem = this.enemies.find(
      (e) =>
        e.active &&
        e.kind === 'golem' &&
        (this.questStage === 'gatekeeper' || Math.hypot(e.x - this.heroX, e.z - this.heroZ) < 30)
    );
    const bossActive = this.dragonActive || Boolean(golem);
    const compass = this.getCompass();
    const curBounty = BOUNTY_DEFS[save.bountyIndex % BOUNTY_DEFS.length]!;

    let nearStation: StationId = 'none';
    if (this.area === 'exterior') {
      if (Math.hypot(this.heroX + 10.2, this.heroZ - 40.5) < 3.6) nearStation = 'forge';
      else if (Math.hypot(this.heroX - 10.2, this.heroZ - 40.5) < 3.6) nearStation = 'wardrobe';
      else if (Math.hypot(this.heroX + 10.2, this.heroZ - 47.2) < 3.6) nearStation = 'bakery';
      else if (Math.hypot(this.heroX - 10.2, this.heroZ - 47.2) < 3.6) nearStation = 'lucky';
    }

    const minimapDots: MinimapDot[] = [];
    if (this.area === 'exterior') {
      minimapDots.push({ x: 0, z: -69, color: '#3FE6FF', size: 6 });
      minimapDots.push({ x: -14, z: 30, color: '#8B5CF6', size: 6 });
      for (const op of this.world.outposts) {
        minimapDots.push({ x: op.x, z: op.z, color: op.captured ? '#3DDC5A' : '#FFD23F', size: 5 });
      }
      for (const wp of WORLD_WAYPOINTS) {
        const disc = wp.startDiscovered || save.discoveredWaypoints.includes(wp.id);
        minimapDots.push({ x: wp.x, z: wp.z, color: disc ? '#3FE6FF' : '#94A3B8', size: 5 });
      }
      if (save.customPin) {
        minimapDots.push({ x: save.customPin.x, z: save.customPin.z, color: '#FF4D8D', size: 6 });
      }
      for (const e of this.enemies) {
        if (!e.active) continue;
        if (e.kind === 'golem' || e.kind === 'pinata') {
          minimapDots.push({ x: e.x, z: e.z, color: e.kind === 'golem' ? '#D946EF' : '#FFD23F', size: 5 });
        }
      }
    } else if (this.area === 'castle') {
      minimapDots.push({ x: 16, z: -22, color: '#8B5CF6', size: 6 });
      minimapDots.push({ x: 0, z: 22, color: '#3DDC5A', size: 5 });
      if (this.dragonActive) minimapDots.push({ x: this.dragonX, z: this.dragonZ, color: '#FF4D8D', size: 7 });
    } else {
      minimapDots.push({ x: 0, z: 22, color: '#3DDC5A', size: 5 });
      if (this.dragonActive) minimapDots.push({ x: this.dragonX, z: this.dragonZ, color: '#FF4D8D', size: 7 });
      if (golem) minimapDots.push({ x: golem.x, z: golem.z, color: '#D946EF', size: 6 });
    }

    const activeBiome = getBiomeAtWorldPos(this.heroX, this.heroZ);
    const compassPois = WORLD_LANDMARKS.map((lm) => {
      const dx = lm.x - this.heroX;
      const dz = lm.z - this.heroZ;
      const distM = Math.round(Math.hypot(dx, dz));
      const worldAngle = Math.atan2(dx, -dz);
      const angleDeg = ((worldAngle - this.camYaw) * 180) / Math.PI;
      return { name: lm.name, distM, angleDeg, color: lm.color };
    })
      .filter((p) => p.distM > 5)
      .sort((a, b) => a.distM - b.distM)
      .slice(0, 3);

    this.onHudUpdate({
      state: this.runState,
      area: this.area,
      spireFloor: this.spireFloor,
      bestSpireFloor: save.bestSpireFloor,
      spireRemaining: this.spireKillsLeft + (this.dragonActive ? 1 : 0),
      outpostCapturePct: this.activeOutpostPct,
      outpostName: this.activeOutpostName,
      minimapHalf: this.area === 'exterior' ? 96 : this.area === 'castle' ? 34 : 26,
      minimapHeroX: this.heroX,
      minimapHeroZ: this.heroZ,
      minimapDots,
      questStage: this.questStage,
      objectiveText: this.getObjectiveText(),
      compassLabel: compass.label,
      compassAngleDeg: compass.angleDeg,
      nearStation,
      bountyTitle: curBounty.title,
      bountyProgress: Math.min(curBounty.goal, save.bountyProgress),
      bountyGoal: curBounty.goal,
      bountyRewardText: `+${curBounty.rewardCoins} & ${curBounty.rewardGems}G`,
      spinTickets: save.spinTickets,
      worldEventLabel: this.goldShowerTimer > 0 ? `GOLD SHOWER 0:${String(Math.ceil(this.goldShowerTimer)).padStart(2, '0')}` : '',
      toastTitle: this.toastTimer > 0 ? this.toastTitle : '',
      toastBody: this.toastTimer > 0 ? this.toastBody : '',
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      coins: save.coins,
      gems: save.gems,
      foodBag: { ...save.foodBag },
      foodBuffRemaining: this.foodBuffTimer,
      foodBuffName: this.foodBuffName,
      comboCount: this.comboCount,
      feverRemaining: this.feverTimer,
      shrineBuffLabel: this.shrineId === 'fury' ? 'FURY SHRINE' : this.shrineId === 'magnet' ? 'MAGNET VORTEX' : this.shrineId === 'lightning' ? 'STORM SHRINE' : '',
      shrineBuffRemaining: this.shrineTimer,
      kills: this.kills,
      waveNumber: this.waveNumber,
      wavesTotal: this.currentZone.wavesBeforeCastle,
      zone: this.currentZone,
      elapsedSec: this.elapsedSec,
      dashCdRemaining: this.dashCd,
      dashCdMax: SIM_CONFIG.hero.dashCooldown,
      superCdRemaining: this.superCd,
      superCdMax: SIM_CONFIG.hero.superCooldown,
      cycloneCdRemaining: this.cycloneCd,
      cycloneCdMax: SIM_CONFIG.hero.cycloneCooldown,
      bossActive,
      bossName: this.dragonActive ? this.currentZone.dragonName : this.currentZone.golemName,
      bossHp: this.dragonActive ? Math.max(0, Math.ceil(this.dragonHp)) : golem ? Math.max(0, Math.ceil(golem.hp)) : 0,
      bossMaxHp: this.dragonActive ? this.dragonMaxHp : golem ? golem.maxHp : 1,
      perkChoices: this.perkChoices,
      rerollsLeft: this.rerollsLeft,
      activePerks,
      qualityTier: qualityScaler.getTier(),
      biomeId: activeBiome.id,
      biomeName: activeBiome.name,
      dayPeriod: this.atmosphere.getPeriod(),
      dayPhase: this.atmosphere.getPhase(),
      isNight: this.atmosphere.isNight(),
      fastTravelCd: this.fastTravelCd,
      activeChunks: this.chunkManager.getActiveChunkCount(),
      exploredChunks: save.exploredChunks,
      discoveredWaypoints: save.discoveredWaypoints,
      customPin: save.customPin,
      compassPois,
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
