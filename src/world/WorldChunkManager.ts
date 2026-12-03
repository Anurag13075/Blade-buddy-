import * as THREE from 'three';
import {
  BIOME_DEFS,
  getBiomeAtWorldPos,
  getChunkKey,
  WaypointDef,
  WORLD_STREAM_CONFIG,
  WORLD_WAYPOINTS,
  worldToChunk,
} from '../config/worldConfig';
import { ZoneId } from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import { createSignTexture, createStudTexture } from './ProceduralTextures';

export interface BiomeHazardSpot {
  x: number;
  z: number;
  radius: number;
  kind: 'lava_pool' | 'frosting_boost';
}

export interface ChunkRecord {
  key: string;
  cx: number;
  cz: number;
  biome: ZoneId;
  group: THREE.Group;
  hazards: BiomeHazardSpot[];
}

export interface WaypointActor {
  def: WaypointDef;
  group: THREE.Group;
  crystal: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  discovered: boolean;
}

/**
 * Deterministic 64x64-unit Chunk Streamer (load radius 3, unload beyond 5).
 * Streams seamless Meadow Mayhem (center), Sugar Canyon (west), and Lava Lagoon (east) chunks,
 * reusing shared geometries/materials so draw calls stay low and frame-time stays flat.
 */
export class WorldChunkManager {
  private container = new THREE.Group();
  private activeChunks = new Map<string, ChunkRecord>();
  private chunkPool: ChunkRecord[] = [];
  private waypointActors: WaypointActor[] = [];

  private groundMaterials!: Record<ZoneId, THREE.MeshLambertMaterial>;
  private treeTopMaterials!: Record<ZoneId, THREE.MeshLambertMaterial>;
  private treeTrunkMaterials!: Record<ZoneId, THREE.MeshLambertMaterial>;
  private rockMaterials!: Record<ZoneId, THREE.MeshLambertMaterial>;
  private lavaPoolMat!: THREE.MeshBasicMaterial;
  private frostingPadMat!: THREE.MeshBasicMaterial;
  private sugarStripeMat!: THREE.MeshBasicMaterial;

  private tileGeo!: THREE.PlaneGeometry;
  private treeTrunkGeo!: THREE.BoxGeometry;
  private treeCrownGeo!: THREE.BoxGeometry;
  private rockGeo!: THREE.DodecahedronGeometry;
  private spireGeo!: THREE.ConeGeometry;
  private canePillarGeo!: THREE.CylinderGeometry;
  private hazardGeo!: THREE.CircleGeometry;

  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;
  private elapsed = 0;

  public mount(scene: THREE.Scene, discoveredWaypoints: readonly string[]): void {
    this.initSharedAssets();
    this.buildFixedLandmarks();
    this.buildWaypoints(discoveredWaypoints);
    scene.add(this.container);
    this.updateStreaming(0, 42, true);
  }

  public setVisible(visible: boolean): void {
    this.container.visible = visible;
  }

  private initSharedAssets(): void {
    this.tileGeo = new THREE.PlaneGeometry(WORLD_STREAM_CONFIG.chunkSize, WORLD_STREAM_CONFIG.chunkSize);
    this.tileGeo.rotateX(-Math.PI / 2);

    this.treeTrunkGeo = new THREE.BoxGeometry(0.95, 2.4, 0.95);
    this.treeCrownGeo = new THREE.BoxGeometry(2.8, 2.2, 2.8);
    this.rockGeo = new THREE.DodecahedronGeometry(1.35, 0);
    this.spireGeo = new THREE.ConeGeometry(1.4, 5.4, 6);
    this.canePillarGeo = new THREE.CylinderGeometry(0.45, 0.45, 4.4, 10);
    this.hazardGeo = new THREE.CircleGeometry(3.2, 16);
    this.hazardGeo.rotateX(-Math.PI / 2);

    this.lavaPoolMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
    this.frostingPadMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
    this.sugarStripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const makeGroundMat = (id: ZoneId) => {
      const b = BIOME_DEFS[id];
      return new THREE.MeshLambertMaterial({
        map: createStudTexture(b.groundColor, b.groundShade, b.groundHighlight, 16),
      });
    };

    this.groundMaterials = {
      meadow: makeGroundMat('meadow'),
      sugar: makeGroundMat('sugar'),
      lava: makeGroundMat('lava'),
    };
    this.treeTopMaterials = {
      meadow: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.meadow.treeTopHex }),
      sugar: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.sugar.treeTopHex }),
      lava: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.lava.treeTopHex }),
    };
    this.treeTrunkMaterials = {
      meadow: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.meadow.treeTrunkHex }),
      sugar: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.sugar.treeTrunkHex }),
      lava: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.lava.treeTrunkHex }),
    };
    this.rockMaterials = {
      meadow: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.meadow.rockHex }),
      sugar: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.sugar.rockHex }),
      lava: new THREE.MeshLambertMaterial({ color: BIOME_DEFS.lava.rockHex }),
    };
  }

  private buildFixedLandmarks(): void {
    // 1) Meadow Ancient Big Tree (-64, 18)
    const bigTree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 9.5, 3.4), this.treeTrunkMaterials.meadow);
    trunk.position.y = 4.75;
    const canopy1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.2, 11.5), this.treeTopMaterials.meadow);
    canopy1.position.y = 10.2;
    const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.0, 7.2), new THREE.MeshLambertMaterial({ color: 0x8be863 }));
    canopy2.position.y = 14.0;
    bigTree.add(trunk, canopy1, canopy2);
    bigTree.position.set(-64, 0, 18);
    this.container.add(bigTree);

    // 2) Sugar Canyon Candy Cane Arch (-128, 12) & Wafer Fortress (-206, -96)
    const arch = new THREE.Group();
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 8.2, 12), this.sugarStripeMat);
    pL.position.set(-4.2, 4.1, 0);
    const pR = pL.clone();
    pR.position.x = 4.2;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.5, 1.8), this.treeTopMaterials.sugar);
    topBar.position.set(0, 8.4, 0);
    const signCandy = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.7, 0.16),
      new THREE.MeshBasicMaterial({ map: createSignTexture('SUGAR CANYON', '#141B3A', '#F472B6') })
    );
    signCandy.position.set(0, 9.8, 0);
    arch.add(pL, pR, topBar, signCandy);
    arch.position.set(-128, 0, 12);
    this.container.add(arch);

    const wafer = new THREE.Group();
    const wBase = new THREE.Mesh(new THREE.BoxGeometry(11, 6, 9), new THREE.MeshLambertMaterial({ color: 0xfde68a }));
    wBase.position.y = 3;
    const wRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.4, 10.2), this.frostingPadMat);
    wRoof.position.y = 6.5;
    wafer.add(wBase, wRoof);
    wafer.position.set(-206, 0, -96);
    this.container.add(wafer);

    // 3) Lava Lagoon Obsidian Spire (128, -12) & Volcano Forge (206, -102)
    const obsSpire = new THREE.Group();
    const obCol = new THREE.Mesh(new THREE.ConeGeometry(3.2, 12, 6), this.rockMaterials.lava);
    obCol.position.y = 6;
    const obGlow = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), this.lavaPoolMat);
    obGlow.position.y = 12.8;
    const signLava = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.7, 0.16),
      new THREE.MeshBasicMaterial({ map: createSignTexture('LAVA LAGOON', '#141B3A', '#FF9F1C') })
    );
    signLava.position.set(0, 14.8, 0);
    obsSpire.add(obCol, obGlow, signLava);
    obsSpire.position.set(128, 0, -12);
    this.container.add(obsSpire);

    const volcano = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 9.5, 11, 8), this.rockMaterials.lava);
    cone.position.y = 5.5;
    const crater = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.5, 12), this.lavaPoolMat);
    crater.position.y = 11.05;
    volcano.add(cone, crater);
    volcano.position.set(206, 0, -102);
    this.container.add(volcano);
  }

  private buildWaypoints(discoveredIds: readonly string[]): void {
    const discoveredSet = new Set(discoveredIds);
    for (const wp of WORLD_WAYPOINTS) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 0.45, 12), this.rockMaterials.meadow);
      base.position.y = 0.22;
      const isDisc = Boolean(wp.startDiscovered || discoveredSet.has(wp.id));
      const ringMat = new THREE.MeshBasicMaterial({
        color: isDisc ? TOKENS.hex.cyan : 0x64748b,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.35, 20), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.7, 0),
        new THREE.MeshBasicMaterial({ color: isDisc ? TOKENS.hex.cyan : TOKENS.hex.rewardGold })
      );
      crystal.position.y = 1.9;
      g.add(base, ring, crystal);
      // Place hub waypoint slightly offset next to spawn plaza so it never crowds center tile
      const wx = wp.id === 'wp_hub' ? 7.5 : wp.x;
      const wz = wp.id === 'wp_hub' ? 46.5 : wp.z;
      g.position.set(wx, 0, wz);
      this.container.add(g);
      this.waypointActors.push({ def: wp, group: g, crystal, ringMat, discovered: isDisc });
    }
  }

  public markWaypointDiscovered(id: string): void {
    const actor = this.waypointActors.find((w) => w.def.id === id);
    if (!actor || actor.discovered) return;
    actor.discovered = true;
    actor.ringMat.color.setHex(TOKENS.hex.cyan);
    (actor.crystal.material as THREE.MeshBasicMaterial).color.setHex(TOKENS.hex.cyan);
  }

  public update(dt: number, heroX: number, heroZ: number): { newlyDiscovered: WaypointDef | null } {
    this.elapsed += dt;
    this.updateStreaming(heroX, heroZ, false);

    let newlyDiscovered: WaypointDef | null = null;
    for (const wp of this.waypointActors) {
      wp.crystal.rotation.y += dt * 2.2;
      wp.crystal.position.y = 1.85 + Math.sin(this.elapsed * 3.0) * 0.22;
      const wx = wp.group.position.x;
      const wz = wp.group.position.z;
      if (!wp.discovered && Math.hypot(heroX - wx, heroZ - wz) < 5.5) {
        this.markWaypointDiscovered(wp.def.id);
        newlyDiscovered = wp.def;
      }
    }
    return { newlyDiscovered };
  }

  private updateStreaming(heroX: number, heroZ: number, force: boolean): void {
    const { cx, cz } = worldToChunk(heroX, heroZ);
    if (!force && cx === this.lastCenterCx && cz === this.lastCenterCz) return;
    this.lastCenterCx = cx;
    this.lastCenterCz = cz;

    // 1) Unload chunks beyond unloadRadius
    for (const [key, rec] of this.activeChunks) {
      if (
        Math.abs(rec.cx - cx) > WORLD_STREAM_CONFIG.unloadRadius ||
        Math.abs(rec.cz - cz) > WORLD_STREAM_CONFIG.unloadRadius
      ) {
        rec.group.visible = false;
        this.container.remove(rec.group);
        this.activeChunks.delete(key);
        this.chunkPool.push(rec);
      }
    }

    // 2) Load chunks inside loadRadius
    for (let dz = -WORLD_STREAM_CONFIG.loadRadius; dz <= WORLD_STREAM_CONFIG.loadRadius; dz++) {
      for (let dx = -WORLD_STREAM_CONFIG.loadRadius; dx <= WORLD_STREAM_CONFIG.loadRadius; dx++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        if (
          ncx < WORLD_STREAM_CONFIG.minChunkCoord ||
          ncx > WORLD_STREAM_CONFIG.maxChunkCoord ||
          ncz < WORLD_STREAM_CONFIG.minChunkCoord ||
          ncz > WORLD_STREAM_CONFIG.maxChunkCoord
        ) {
          continue;
        }
        const key = getChunkKey(ncx, ncz);
        if (this.activeChunks.has(key)) continue;
        const rec = this.createOrPopulateChunk(ncx, ncz, key);
        this.activeChunks.set(key, rec);
        this.container.add(rec.group);
      }
    }
  }

  private createOrPopulateChunk(cx: number, cz: number, key: string): ChunkRecord {
    const rec = this.chunkPool.pop() ?? {
      key,
      cx,
      cz,
      biome: 'meadow' as ZoneId,
      group: new THREE.Group(),
      hazards: [],
    };
    while (rec.group.children.length > 0) {
      rec.group.remove(rec.group.children[0]!);
    }
    rec.hazards.length = 0;
    rec.key = key;
    rec.cx = cx;
    rec.cz = cz;
    rec.group.visible = true;

    const worldX = cx * WORLD_STREAM_CONFIG.chunkSize;
    const worldZ = cz * WORLD_STREAM_CONFIG.chunkSize;
    rec.group.position.set(worldX, 0, worldZ);

    const biomeDef = getBiomeAtWorldPos(worldX, worldZ);
    rec.biome = biomeDef.id;

    // Unified y=0 ground tile; Boomtown roads/river/plaza sit at y=0.04..0.1 above it
    const isCoreHubTile = Math.abs(cx) <= 1 && Math.abs(cz) <= 1;
    const ground = new THREE.Mesh(this.tileGeo, this.groundMaterials[biomeDef.id]);
    ground.position.y = 0;
    rec.group.add(ground);

    // Core hand-crafted Boomtown & Castle chunks (-1..1, -1..1) keep their curated props from WorldBuilder
    if (isCoreHubTile) {
      return rec;
    }

    // Deterministic seeded procedural props for streaming outer chunks
    let seed = ((cx * 73856093) ^ (cz * 19349663) ^ 0x9e3779b9) >>> 0;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const propCount = 6;
    for (let i = 0; i < propCount; i++) {
      const lx = (rand() - 0.5) * (WORLD_STREAM_CONFIG.chunkSize - 10);
      const lz = (rand() - 0.5) * (WORLD_STREAM_CONFIG.chunkSize - 10);

      // Keep landmark clearings clean
      if (Math.hypot(worldX + lx - (-128), worldZ + lz - 12) < 12) continue;
      if (Math.hypot(worldX + lx - 128, worldZ + lz - (-12)) < 12) continue;
      if (Math.hypot(worldX + lx - (-206), worldZ + lz - (-96)) < 14) continue;
      if (Math.hypot(worldX + lx - 206, worldZ + lz - (-102)) < 14) continue;

      if (biomeDef.id === 'sugar') {
        if (i % 3 === 0) {
          const cane = new THREE.Mesh(this.canePillarGeo, this.sugarStripeMat);
          cane.position.set(lx, 2.2, lz);
          const cap = new THREE.Mesh(this.treeCrownGeo, this.treeTopMaterials.sugar);
          cap.scale.set(0.75, 0.55, 0.75);
          cap.position.set(lx, 4.6, lz);
          rec.group.add(cane, cap);
        } else if (i % 3 === 1) {
          const rock = new THREE.Mesh(this.rockGeo, this.rockMaterials.sugar);
          rock.position.set(lx, 0.85, lz);
          rec.group.add(rock);
        } else {
          const pad = new THREE.Mesh(this.hazardGeo, this.frostingPadMat);
          pad.position.set(lx, 0.06, lz);
          rec.group.add(pad);
          rec.hazards.push({ x: worldX + lx, z: worldZ + lz, radius: 3.1, kind: 'frosting_boost' });
        }
      } else if (biomeDef.id === 'lava') {
        if (i % 3 === 0) {
          const spire = new THREE.Mesh(this.spireGeo, this.rockMaterials.lava);
          spire.position.set(lx, 2.7, lz);
          rec.group.add(spire);
        } else if (i % 3 === 1) {
          const pool = new THREE.Mesh(this.hazardGeo, this.lavaPoolMat);
          pool.position.set(lx, 0.06, lz);
          rec.group.add(pool);
          rec.hazards.push({ x: worldX + lx, z: worldZ + lz, radius: 3.0, kind: 'lava_pool' });
        } else {
          const rock = new THREE.Mesh(this.rockGeo, this.rockMaterials.lava);
          rock.position.set(lx, 0.9, lz);
          rec.group.add(rock);
        }
      } else {
        if (i % 2 === 0) {
          const tTrunk = new THREE.Mesh(this.treeTrunkGeo, this.treeTrunkMaterials.meadow);
          tTrunk.position.set(lx, 1.2, lz);
          const tTop = new THREE.Mesh(this.treeCrownGeo, this.treeTopMaterials.meadow);
          tTop.position.set(lx, 3.3, lz);
          rec.group.add(tTrunk, tTop);
        } else {
          const rock = new THREE.Mesh(this.rockGeo, this.rockMaterials.meadow);
          rock.position.set(lx, 0.8, lz);
          rec.group.add(rock);
        }
      }
    }

    return rec;
  }

  public sampleHazardAt(x: number, z: number): BiomeHazardSpot['kind'] | 'none' {
    const { cx, cz } = worldToChunk(x, z);
    const rec = this.activeChunks.get(getChunkKey(cx, cz));
    if (!rec) return 'none';
    for (const h of rec.hazards) {
      const dx = x - h.x;
      const dz = z - h.z;
      if (dx * dx + dz * dz <= h.radius * h.radius) {
        return h.kind;
      }
    }
    return 'none';
  }

  public getActiveChunkCount(): number {
    return this.activeChunks.size;
  }
}
