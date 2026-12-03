import * as THREE from 'three';
import { OUTPOST_DEFS, SPIRE_THEMES, ZoneDef } from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import {
  createCastleBrickTexture,
  createSignTexture,
  createStudTexture,
  createWaterTexture,
} from './ProceduralTextures';

export type WorldArea = 'exterior' | 'castle' | 'spire';

export interface CloudActor {
  group: THREE.Group;
  speed: number;
}

export interface DestructibleProp {
  active: boolean;
  isChest: boolean;
  isTnt: boolean;
  isCrystal: boolean;
  area: WorldArea;
  x: number;
  z: number;
  hp: number;
  mesh: THREE.Group;
}

export interface ShrineNode {
  id: 'fury' | 'magnet' | 'lightning';
  area: WorldArea;
  x: number;
  z: number;
  cooldown: number;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  colorHex: number;
  label: string;
}

export interface BoostPadNode {
  area: WorldArea;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  mesh: THREE.Mesh;
}

export interface FountainNode {
  area: WorldArea;
  x: number;
  z: number;
  orb: THREE.Mesh;
}

export interface OutpostNode {
  id: string;
  name: string;
  x: number;
  z: number;
  colorHex: number;
  rewardCoins: number;
  rewardGems: number;
  progress: number;
  captured: boolean;
  ringMat: THREE.MeshBasicMaterial;
  flagMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
}

export interface FloorTrapNode {
  area: 'castle';
  x: number;
  z: number;
  cycleOffset: number;
  state: 'idle' | 'warn' | 'active';
  padMat: THREE.MeshBasicMaterial;
  spikes: THREE.Group;
}

/**
 * Massive Multi-Biome 3D Adventure World:
 * 1) EXTERIOR (170x170): Boomtown Plaza + Sky Spire Portal, West Crystal Woods & Ancient Ruins,
 *    East Sparkling River + Bridges + Gold Canyon Mine, North Windmill Highway, 4 Capturable
 *    Outposts, 6 Shrines, Fountains, Crystals, Ore Veins, TNT Barrels & Open Castle Gate!
 * 2) CASTLE INTERIOR: Royal Banquet Hall, Treasury Vault (6 Gold Chests), Spike Traps,
 *    Dragon Throne & Stairwell Portal into the Endless Sky Spire!
 * 3) SKY SPIRE ARENA: Floating High-Altitude Arena that transforms every floor!
 */
export class WorldBuilder {
  private scene!: THREE.Scene;
  private exteriorGroup = new THREE.Group();
  private castleGroup = new THREE.Group();
  private spireGroup = new THREE.Group();

  private clouds: CloudActor[] = [];
  private flags: THREE.Mesh[] = [];
  private windmillRotors: THREE.Group[] = [];
  private torchFlames: THREE.Mesh[] = [];
  private npcHeads: THREE.Group[] = [];
  private gateDoors: THREE.Group[] = [];
  private gatePortal!: THREE.Group;
  private plazaSpirePortal!: THREE.Group;
  private castleSpirePortal!: THREE.Group;
  private exitPortal!: THREE.Group;

  private spireFloorMat!: THREE.MeshLambertMaterial;
  private waterTex!: THREE.CanvasTexture;
  private skyMat!: THREE.ShaderMaterial;
  private skyMesh!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private currentZone!: ZoneDef;
  private currentArea: WorldArea = 'exterior';
  private elapsed = 0;

  public props: DestructibleProp[] = [];
  public shrines: ShrineNode[] = [];
  public boostPads: BoostPadNode[] = [];
  public fountains: FountainNode[] = [];
  public outposts: OutpostNode[] = [];
  public floorTraps: FloorTrapNode[] = [];

  public build(scene: THREE.Scene, initialZone: ZoneDef): void {
    this.scene = scene;
    this.currentZone = initialZone;
    scene.fog = new THREE.Fog(initialZone.skyBottom, 78, 225);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, TOKENS.hex.grassDark, 1.32);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbe8, 1.45);
    this.sunLight.position.set(32, 54, 30);
    scene.add(this.sunLight);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(initialZone.skyTop) },
        bottomColor: { value: new THREE.Color(initialZone.skyBottom) },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vLocalPos;
        void main() {
          float h = normalize(vLocalPos).y;
          float t = smoothstep(-0.08, 0.48, h);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(260, 28, 18), this.skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    this.buildExterior(initialZone);
    this.buildCastleInterior();
    this.buildSpireArena();

    scene.add(this.exteriorGroup, this.castleGroup, this.spireGroup);
    this.setGateOpen(true);
    this.setArea('exterior');
  }

  public syncSkyToCamera(camX: number, camZ: number): void {
    if (this.skyMesh) {
      this.skyMesh.position.set(camX, 0, camZ);
    }
  }

  public getAtmosphereRefs(): {
    skyMat: THREE.ShaderMaterial;
    hemi: THREE.HemisphereLight;
    sun: THREE.DirectionalLight;
    fog: THREE.Fog | null;
  } {
    return {
      skyMat: this.skyMat,
      hemi: this.hemiLight,
      sun: this.sunLight,
      fog: this.scene.fog instanceof THREE.Fog ? this.scene.fog : null,
    };
  }

  public setArea(area: WorldArea): void {
    this.currentArea = area;
    this.exteriorGroup.visible = area === 'exterior';
    this.castleGroup.visible = area === 'castle';
    this.spireGroup.visible = area === 'spire';

    if (area === 'castle') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set('#190E36');
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set('#341E66');
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set('#26164D');
      }
    } else if (area === 'exterior') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(this.currentZone.skyTop);
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(this.currentZone.skyBottom);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set(this.currentZone.skyBottom);
      }
    }
  }

  public applySpireTheme(floorNumber: number): void {
    const theme = SPIRE_THEMES[(floorNumber - 1) % SPIRE_THEMES.length]!;
    const tex = createStudTexture(theme.floorHex, theme.shadeHex, '#FFFFFF', 18);
    this.spireFloorMat.map?.dispose();
    this.spireFloorMat.map = tex;
    this.spireFloorMat.needsUpdate = true;

    (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(theme.skyTop);
    (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(theme.skyBottom);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(theme.skyBottom);
    }
  }

  public setGateOpen(open: boolean): void {
    this.gatePortal.visible = true;
    const angle = open ? 1.42 : 1.05;
    if (this.gateDoors[0]) this.gateDoors[0].rotation.y = -angle;
    if (this.gateDoors[1]) this.gateDoors[1].rotation.y = angle;
  }

  public resetProps(): void {
    for (const p of this.props) {
      p.active = true;
      p.hp = p.isChest ? 35 : p.isCrystal ? 32 : p.isTnt ? 12 : 22;
      p.mesh.visible = true;
    }
    for (const s of this.shrines) {
      s.cooldown = 0;
      s.crystal.visible = true;
    }
    for (const op of this.outposts) {
      op.progress = 0;
      op.captured = false;
      op.ringMat.color.setHex(op.colorHex);
      op.flagMesh.position.y = 1.6;
      op.beamMesh.visible = false;
    }
  }

  public resetSpireProps(): void {
    for (const p of this.props) {
      if (p.area !== 'spire') continue;
      p.active = true;
      p.hp = p.isChest ? 45 : p.isCrystal ? 30 : 12;
      p.mesh.visible = true;
    }
    for (const s of this.shrines) {
      if (s.area !== 'spire') continue;
      s.cooldown = 0;
      s.crystal.visible = true;
    }
  }

  public applyZoneTheme(zone: ZoneDef): void {
    this.currentZone = zone;
    if (this.currentArea === 'exterior') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(zone.skyTop);
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(zone.skyBottom);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set(zone.skyBottom);
      }
    }
  }

  private buildExterior(_zone: ZoneDef): void {
    // Exterior ground tiles are streamed dynamically by WorldChunkManager (64x64 chunks).
    // Boomtown Safe Plaza at South-Center (0, +42)
    const plazaTex = createStudTexture(TOKENS.plazaGold, TOKENS.plazaRim, '#FFF099', 5);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(8.2, 8.6, 0.24, 28),
      new THREE.MeshLambertMaterial({ map: plazaTex })
    );
    plaza.position.set(0, 0.1, 42);
    this.exteriorGroup.add(plaza);

    this.addFountain(this.exteriorGroup, 'exterior', 0, 50.5);

    // 4 Town Stalls with NPC Shopkeepers!
    this.buildStallWithNpc(-10.2, 40.5, TOKENS.hex.primaryOrange, 'FORGE', '#FFD23F', 0xff9f1c);
    this.buildStallWithNpc(10.2, 40.5, TOKENS.hex.blue, 'WARDROBE', '#3FE6FF', 0x3fe6ff);
    this.buildStallWithNpc(-10.2, 47.2, TOKENS.hex.dangerPink, 'BAKERY', '#FFFFFF', 0xffffff);
    this.buildStallWithNpc(10.2, 47.2, TOKENS.hex.epicPurple, 'WHEEL', '#FFD23F', 0xffd23f);

    // Endless SKY SPIRE PORTAL off to the Plaza West side (-14, +30) so North road stays wide open!
    this.plazaSpirePortal = this.createSpirePortalMesh('SKY SPIRE');
    this.plazaSpirePortal.position.set(-14, 0.1, 30);
    this.exteriorGroup.add(this.plazaSpirePortal);

    // Main North-South Cobblestone Highway (z = +24 to -68) + East/West Cross Roads!
    const stoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    for (let z = 34; z >= -68; z -= 2.5) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.1, 1.8),
        Math.abs(Math.round(z)) % 2 === 0 ? stoneMat : stoneDarkMat
      );
      stone.position.set(Math.sin(z * 0.08) * 0.8, 0.05, z);
      this.exteriorGroup.add(stone);
    }
    for (let x = -54; x <= 54; x += 2.6) {
      if (Math.abs(x) < 4) continue;
      for (const rz of [8, -24]) {
        const road = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 0.09, 4.4),
          Math.abs(Math.round(x)) % 2 === 0 ? stoneMat : stoneDarkMat
        );
        road.position.set(x, 0.04, rz);
        this.exteriorGroup.add(road);
      }
    }

    // EAST BIOME: Animated Sparkling Blue River + 2 Wooden Bridges + Gold Mine Canyon!
    this.waterTex = createWaterTexture();
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 148),
      new THREE.MeshBasicMaterial({ map: this.waterTex })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(28, 0.07, -4);
    this.exteriorGroup.add(river);

    const bridgeWood = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const bridgePost = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    for (const bz of [8, -24]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.45, 5.4), bridgeWood);
      deck.position.set(28, 0.28, bz);
      this.exteriorGroup.add(deck);
      for (const px of [23, 28, 33]) {
        for (const pz of [-2.4, 2.4]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.45), bridgePost);
          post.position.set(px, 0.9, bz + pz);
          this.exteriorGroup.add(post);
        }
      }
    }

    // Gold Mine Camp & Canyon Boulders (East side x = +38..+66)
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    for (let i = 0; i < 6; i++) {
      const mx = 44 + (i % 2) * 16;
      const mz = 22 - Math.floor(i / 2) * 24;
      const cart = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 1.8), bridgePost);
      cart.position.set(mx, 0.65, mz);
      const pile = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, 1.4), goldMat);
      pile.position.set(mx, 1.4, mz);
      this.exteriorGroup.add(cart, pile);
    }

    // WEST BIOME: Ancient Stone Ruins & Whispering Crystal Woods (x = -68..-26)
    const ruinStoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    const ruinSpots: Array<[number, number]> = [[-46, 14], [-34, -14], [-54, -22], [-44, -48]];
    for (const [rx, rz] of ruinSpots) {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.2, 1.8), ruinStoneMat);
      p1.position.set(rx - 2.4, 3.1, rz);
      const p2 = p1.clone();
      p2.position.x = rx + 2.4;
      const top = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.3, 2.0), ruinStoneMat);
      top.position.set(rx, 6.4, rz);
      this.exteriorGroup.add(p1, p2, top);
    }

    // Spinning 3D Toy-Brick Windmills in Central Valley!
    this.buildWindmill(-16, -6);
    this.buildWindmill(16, -28);

    // 4 Capturable Open-World Outposts!
    for (const def of OUTPOST_DEFS) {
      this.addOutpost(def);
    }

    // 6 Power Shrines + Forest Fountain + Boost Launch Highways
    this.addShrine(this.exteriorGroup, 'exterior', -16, 16, 'fury', TOKENS.hex.primaryOrange, 'FURY SHRINE');
    this.addShrine(this.exteriorGroup, 'exterior', 16, 16, 'magnet', TOKENS.hex.rewardGold, 'MAGNET SHRINE');
    this.addShrine(this.exteriorGroup, 'exterior', -52, 2, 'lightning', TOKENS.hex.cyan, 'STORM SHRINE');
    this.addShrine(this.exteriorGroup, 'exterior', 52, 4, 'fury', TOKENS.hex.primaryOrange, 'MINE FURY');
    this.addShrine(this.exteriorGroup, 'exterior', -22, -46, 'lightning', TOKENS.hex.cyan, 'CASTLE STORM');
    this.addFountain(this.exteriorGroup, 'exterior', -48, -14);
    this.addFountain(this.exteriorGroup, 'exterior', 48, -42);

    this.addBoostPad(this.exteriorGroup, 'exterior', 0, 18, 0, -1);
    this.addBoostPad(this.exteriorGroup, 'exterior', 0, -14, 0, -1);
    this.addBoostPad(this.exteriorGroup, 'exterior', -20, 8, -1, 0);
    this.addBoostPad(this.exteriorGroup, 'exterior', 22, 8, 1, 0);
    this.addBoostPad(this.exteriorGroup, 'exterior', 34, -24, -1, 0);

    this.buildGrandCastle();
    this.buildExteriorProps();
  }

  private buildWindmill(x: number, z: number): void {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 2.8, 8.5, 8),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    body.position.y = 4.25;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 2.6, 8),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed })
    );
    roof.position.y = 9.7;

    const rotor = new THREE.Group();
    rotor.position.set(0, 7.2, 2.3);
    const bladeMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.2), bladeMat);
      b.position.set(Math.sin((i * Math.PI) / 2) * 2.5, Math.cos((i * Math.PI) / 2) * 2.5, 0);
      b.rotation.z = -(i * Math.PI) / 2;
      rotor.add(b);
    }
    this.windmillRotors.push(rotor);
    g.add(body, roof, rotor);
    g.position.set(x, 0, z);
    this.exteriorGroup.add(g);
  }

  private addOutpost(def: (typeof OUTPOST_DEFS)[number]): void {
    const g = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: def.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.9, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 6.2, 8),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark })
    );
    pole.position.y = 3.1;

    const flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.2, 0.16),
      new THREE.MeshBasicMaterial({ color: def.colorHex })
    );
    flagMesh.position.set(1.1, 1.6, 0);

    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 28, 12),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold, transparent: true, opacity: 0.26 })
    );
    beamMesh.position.y = 14;
    beamMesh.visible = false;

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.52, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture(def.name.toUpperCase(), '#141B3A', '#FFD23F') })
    );
    sign.position.set(0, 6.5, 0);

    g.add(ring, pole, flagMesh, beamMesh, sign);
    g.position.set(def.x, 0, def.z);
    this.exteriorGroup.add(g);

    this.outposts.push({
      id: def.id,
      name: def.name,
      x: def.x,
      z: def.z,
      colorHex: def.colorHex,
      rewardCoins: def.rewardCoins,
      rewardGems: def.rewardGems,
      progress: 0,
      captured: false,
      ringMat,
      flagMesh,
      beamMesh,
    });
  }

  private buildStallWithNpc(
    x: number,
    z: number,
    roofColor: number,
    title: string,
    accent: string,
    hatColor: number
  ): void {
    const g = new THREE.Group();
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.25, 1.7),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood })
    );
    counter.position.y = 0.62;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.9, 0.28), new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark }));
    p1.position.set(-1.35, 1.45, -0.65);
    const p2 = p1.clone();
    p2.position.x = 1.35;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.7, 0.45, 2.2),
      new THREE.MeshLambertMaterial({ color: roofColor })
    );
    roof.position.y = 3.0;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.46, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture(title, '#141B3A', accent) })
    );
    sign.position.set(0, 3.5, 0.2);

    const npc = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 0.6), new THREE.MeshLambertMaterial({ color: roofColor }));
    body.position.y = 1.3;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.9), new THREE.MeshLambertMaterial({ color: 0xffcfa4 }));
    head.position.y = 2.05;
    const hat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 1.0), new THREE.MeshLambertMaterial({ color: hatColor }));
    hat.position.y = 2.6;
    npc.add(body, head, hat);
    npc.position.set(0, 0, -0.25);
    this.npcHeads.push(npc);

    g.add(counter, p1, p2, roof, sign, npc);
    g.position.set(x, 0, z);
    this.exteriorGroup.add(g);
  }

  private buildGrandCastle(): void {
    const brickTex = createCastleBrickTexture();
    const stoneMat = new THREE.MeshLambertMaterial({ map: brickTex });
    const darkStoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const redMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed });
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });

    const castle = new THREE.Group();
    castle.position.set(0, 0, -72);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(28, 7.2, 3.0), stoneMat);
      wall.position.set(side * 20, 3.6, 0);
      castle.add(wall);

      for (let x = 8; x <= 33; x += 2.8) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 3.2), darkStoneMat);
        merlon.position.set(side * x, 7.8, 0);
        castle.add(merlon);
      }

      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.8, 13.0, 5.8), stoneMat);
      tower.position.set(side * 9.0, 6.5, 1.4);
      castle.add(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 4.0, 4), redMat);
      roof.position.set(side * 9.0, 14.9, 1.4);
      roof.rotation.y = Math.PI / 4;
      castle.add(roof);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 0.2), redMat);
      banner.position.set(side * 9.0, 7.6, 4.4);
      const star = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.25), goldMat);
      star.position.set(side * 9.0, 7.8, 4.45);
      star.rotation.z = Math.PI / 4;
      castle.add(banner, star);
    }

    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 11.2, 4.8), stoneMat);
    leftPillar.position.set(-4.8, 5.6, 0.5);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 4.8;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.4, 4.6, 4.8), stoneMat);
    lintel.position.set(0, 9.2, 0.5);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.8, 5.0), darkStoneMat);
    turret.position.set(0, 13.4, 0.5);
    castle.add(leftPillar, rightPillar, lintel, turret);

    const doorGeo = new THREE.BoxGeometry(2.7, 6.0, 0.5);
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-3.0, 3.0, 2.6);
    const ldMesh = new THREE.Mesh(doorGeo, woodMat);
    ldMesh.position.x = 1.35;
    leftDoorPivot.add(ldMesh);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(3.0, 3.0, 2.6);
    const rdMesh = new THREE.Mesh(doorGeo, woodMat);
    rdMesh.position.x = -1.35;
    rightDoorPivot.add(rdMesh);
    castle.add(leftDoorPivot, rightDoorPivot);
    this.gateDoors = [leftDoorPivot, rightDoorPivot];

    this.gatePortal = new THREE.Group();
    const portalDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 6.4),
      new THREE.MeshBasicMaterial({
        color: TOKENS.hex.cyan,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      })
    );
    const portalSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.64, 0.16),
      new THREE.MeshBasicMaterial({ map: createSignTexture('CASTLE', '#141B3A', '#3FE6FF') })
    );
    portalSign.position.set(0, 4.1, 0.5);
    this.gatePortal.add(portalDisc, portalSign);
    this.gatePortal.position.set(0, 3.2, 2.0);
    castle.add(this.gatePortal);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4.6, 8), goldMat);
    pole.position.set(0, 17.8, 0.5);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.4, 0.12), redMat);
    flag.position.set(1.25, 19.3, 0.5);
    castle.add(pole, flag);
    this.flags.push(flag);

    this.exteriorGroup.add(castle);
  }

  private buildExteriorProps(): void {
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const woodDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const outlineMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide });

    // Wooden Crates across Highway & Biomes
    const crateGeo = new THREE.BoxGeometry(1.8, 1.7, 1.8);
    const crateSpots: Array<[number, number]> = [
      [-12, 14], [12, 12], [-14, -18], [14, -16], [-32, 16], [-56, -8], [44, 18], [52, -16], [-18, -54], [20, -52],
    ];
    for (const [cx, cz] of crateSpots) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(crateGeo, woodMat);
      box.position.y = 0.85;
      const out = new THREE.Mesh(crateGeo, outlineMat);
      out.scale.setScalar(1.07);
      box.add(out);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.25, 1.88), woodDarkMat);
      band.position.y = 0.85;
      g.add(box, band);
      g.position.set(cx, 0, cz);
      this.exteriorGroup.add(g);
      this.props.push({ active: true, isChest: false, isTnt: false, isCrystal: false, area: 'exterior', x: cx, z: cz, hp: 22, mesh: g });
    }

    // Glowing Smashable Crystal Clusters (West Woods) & Gold Ore Veins (East Canyon)!
    const crystalSpots: Array<[number, number, number]> = [
      [-38, 22, TOKENS.hex.cyan], [-56, 12, 0xd946ef], [-62, -28, TOKENS.hex.cyan], [-36, -56, 0xd946ef],
      [42, 26, TOKENS.hex.rewardGold], [60, 10, TOKENS.hex.rewardGold], [58, -14, TOKENS.hex.rewardGold], [46, -52, TOKENS.hex.rewardGold],
    ];
    const crystalGeo = new THREE.OctahedronGeometry(1.3, 0);
    for (const [x, z, col] of crystalSpots) {
      const g = new THREE.Group();
      const main = new THREE.Mesh(crystalGeo, new THREE.MeshLambertMaterial({ color: col }));
      main.position.y = 1.2;
      main.scale.set(0.95, 1.45, 0.95);
      const out = new THREE.Mesh(crystalGeo, outlineMat);
      out.scale.setScalar(1.1);
      main.add(out);
      const side = new THREE.Mesh(crystalGeo, new THREE.MeshLambertMaterial({ color: col }));
      side.position.set(0.85, 0.7, 0.4);
      side.scale.set(0.55, 0.9, 0.55);
      side.rotation.z = -0.4;
      g.add(main, side);
      g.position.set(x, 0, z);
      this.exteriorGroup.add(g);
      this.props.push({ active: true, isChest: false, isTnt: false, isCrystal: true, area: 'exterior', x, z, hp: 32, mesh: g });
    }

    // TNT Barrels scattered in fun ambush spots
    const tntSpots: Array<[number, number]> = [
      [-6, 8], [7, 2], [-8, -18], [9, -34], [-40, 2], [44, -8], [-44, -34], [0, -50],
    ];
    for (const [tx, tz] of tntSpots) {
      this.addTntBarrel(this.exteriorGroup, 'exterior', tx, tz);
    }

    // Lush Toy-Brick Trees framing West Woods & Outer Perimeter
    const trunkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const leafColors = [0x3ddc5a, 0x56d96a, 0x2ec4b6];
    for (let i = 0; i < 48; i++) {
      const tx = i < 24 ? -30 - (i % 6) * 7.2 : (i % 2 === 0 ? -74 : 74);
      const tz = i < 24 ? -56 + Math.floor(i / 6) * 26 + ((i * 7) % 11) : -66 + (i - 24) * 5.8;
      if (Math.hypot(tx + 42, tz - 6) < 7 || Math.hypot(tx + 42, tz + 38) < 7) continue;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.0, 1.3), trunkMat);
      trunk.position.y = 1.5;
      const leafMat = new THREE.MeshLambertMaterial({ color: leafColors[i % leafColors.length]! });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 3.8), leafMat);
      c1.position.y = 3.8;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2.6), leafMat);
      c2.position.y = 5.5;
      tree.add(trunk, c1, c2);
      tree.position.set(tx, 0, tz);
      this.exteriorGroup.add(tree);
    }

    // Flowers & Drifting Clouds
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const yellowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const petalGeo = new THREE.BoxGeometry(0.45, 0.14, 0.45);
    for (let i = 0; i < 80; i++) {
      const fx = Math.sin(i * 23.7) * 68;
      const fz = Math.cos(i * 17.3) * 64;
      if (Math.abs(fx - 28) < 6 || Math.abs(fx) < 4) continue;
      const flower = new THREE.Mesh(petalGeo, i % 2 === 0 ? whiteMat : yellowMat);
      flower.position.set(fx, 0.16, fz);
      flower.rotation.y = i * 0.8;
      this.exteriorGroup.add(flower);
    }

    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const puffGeo = new THREE.BoxGeometry(4.2, 1.8, 3.0);
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.position.set(2.4, -0.2, 0.3);
      p2.scale.set(0.85, 0.8, 0.85);
      g.add(p1, p2);
      g.position.set(-80 + i * 11, 24 + (i % 3) * 4, -70 + ((i * 19) % 130));
      this.exteriorGroup.add(g);
      this.clouds.push({ group: g, speed: 0.9 + (i % 4) * 0.3 });
    }
  }

  private buildCastleInterior(): void {
    const brickTex = createCastleBrickTexture();
    const wallMat = new THREE.MeshLambertMaterial({ map: brickTex, color: 0x64748b });
    const floorTex = createStudTexture('#334155', '#1E293B', '#475569', 22);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(72, 72), new THREE.MeshLambertMaterial({ map: floorTex }));
    floor.rotation.x = -Math.PI / 2;
    this.castleGroup.add(floor);

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 54), new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed }));
    carpet.position.set(0, 0.04, -2);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.05, 54.4), new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold }));
    trim.position.set(0, 0.02, -2);
    this.castleGroup.add(trim, carpet);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(72, 15, 2.8), wallMat);
    backWall.position.set(0, 7.5, -33);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 15, 72), wallMat);
    leftWall.position.set(-34, 7.5, 0);
    const rightWall = leftWall.clone();
    rightWall.position.x = 34;
    this.castleGroup.add(backWall, leftWall, rightWall);

    const pillarGeo = new THREE.BoxGeometry(2.8, 13, 2.8);
    const flameMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.primaryOrange });
    const torchWoodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    for (const side of [-1, 1]) {
      for (let z = -22; z <= 18; z += 10) {
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(side * 12.5, 6.5, z);
        this.castleGroup.add(pillar);

        const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), torchWoodMat);
        sconce.position.set(side * 11.0, 4.4, z);
        const flame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 0.7), flameMat);
        flame.position.set(side * 11.0, 5.4, z);
        this.castleGroup.add(sconce, flame);
        this.torchFlames.push(flame);
      }
    }

    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const dais = new THREE.Mesh(new THREE.BoxGeometry(12, 0.7, 7), wallMat);
    dais.position.set(0, 0.35, -27);
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.9), goldMat);
    throneBack.position.set(0, 3.2, -29);
    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 2.6), goldMat);
    throneSeat.position.set(0, 1.3, -28);
    this.castleGroup.add(dais, throneBack, throneSeat);

    // Portal into Endless Sky Spire on North-Right Dais (14, -22)
    this.castleSpirePortal = this.createSpirePortalMesh('CLIMB SKY SPIRE');
    this.castleSpirePortal.position.set(16, 0.1, -22);
    this.castleGroup.add(this.castleSpirePortal);

    // Banquet Hall (Left Wing)
    const banquetSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.56, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture('BANQUET', '#141B3A', '#FF9F1C') })
    );
    banquetSign.position.set(-23, 4.8, 12);
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 14), woodMat);
    table.position.set(-23, 0.55, 0);
    this.castleGroup.add(banquetSign, table);
    for (let fz = -4.5; fz <= 4.5; fz += 3) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.14, 12), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      plate.position.set(-23, 1.16, fz);
      const roast = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshLambertMaterial({ color: fz % 2 === 0 ? 0xff9f1c : 0x8b5cf6 }));
      roast.position.set(-23, 1.5, fz);
      this.castleGroup.add(plate, roast);
    }
    this.addFountain(this.castleGroup, 'castle', -23, 14);
    this.addBoostPad(this.castleGroup, 'castle', -17, 15, 0.75, -0.65);

    // Treasure Vault (Right Wing)
    const vaultSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.56, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture('VAULT', '#141B3A', '#FFD23F') })
    );
    vaultSign.position.set(23, 4.8, 12);
    this.castleGroup.add(vaultSign);
    for (let i = 0; i < 4; i++) {
      const goldPile = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2 + (i % 2) * 0.7, 1.8), goldMat);
      goldPile.position.set(27.5, 0.7, -8 + i * 5.2);
      this.castleGroup.add(goldPile);
    }
    this.addShrine(this.castleGroup, 'castle', 23, 2, 'fury', TOKENS.hex.primaryOrange, 'DRAGON SLAYER SHRINE');
    this.addBoostPad(this.castleGroup, 'castle', 17, 15, -0.75, -0.65);

    const chestSpots: Array<[number, number]> = [
      [-9, -14], [9, -14], [-22, -10], [22, -10], [21, 8], [25, 13],
    ];
    for (const [cx, cz] of chestSpots) {
      this.addChestProp(this.castleGroup, 'castle', cx, cz);
    }

    for (const [tx, tz] of [[-7, 4], [7, 4], [-7, -6], [7, -6], [0, -14]] as Array<[number, number]>) {
      this.addTntBarrel(this.castleGroup, 'castle', tx, tz);
    }

    const spikeMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
    const spikeGeo = new THREE.ConeGeometry(0.32, 1.4, 4);
    for (const [hx, hz, offset] of [[-3.5, 3, 0], [3.5, 3, 2.2], [-3.5, -7, 1.1], [3.5, -7, 3.3]] as Array<[number, number, number]>) {
      const padMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 2.8), padMat);
      pad.position.set(hx, 0.08, hz);
      const spikes = new THREE.Group();
      for (const sx of [-0.75, 0.75]) {
        for (const sz of [-0.75, 0.75]) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(sx, 0.7, sz);
          spikes.add(sp);
        }
      }
      spikes.position.set(hx, -1.2, hz);
      this.castleGroup.add(pad, spikes);
      this.floorTraps.push({ area: 'castle', x: hx, z: hz, cycleOffset: offset, state: 'idle', padMat, spikes });
    }

    this.exitPortal = new THREE.Group();
    const exitDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 0.18, 18),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen, transparent: true, opacity: 0.85 })
    );
    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.54, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture('EXIT', '#141B3A', '#3DDC5A') })
    );
    exitSign.position.set(0, 2.3, 0);
    this.exitPortal.add(exitDisc, exitSign);
    this.exitPortal.position.set(0, 0.1, 22);
    this.castleGroup.add(this.exitPortal);
  }

  private buildSpireArena(): void {
    const tex = createStudTexture('#60A5FA', '#3B82F6', '#FFFFFF', 18);
    this.spireFloorMat = new THREE.MeshLambertMaterial({ map: tex });
    const platform = new THREE.Mesh(new THREE.BoxGeometry(54, 4, 54), this.spireFloorMat);
    platform.position.y = -2;
    this.spireGroup.add(platform);

    const rimMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    for (const side of [-27, 27]) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(56, 0.9, 1.2), rimMat);
      b1.position.set(0, 0.45, side);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 56), rimMat);
      b2.position.set(side, 0.45, 0);
      this.spireGroup.add(b1, b2);
    }

    // Floating corner Pillars & Shrines inside Sky Spire
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
    for (const px of [-22, 22]) {
      for (const pz of [-22, 22]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(2.8, 10, 2.8), pillarMat);
        pil.position.set(px, 5, pz);
        this.spireGroup.add(pil);
      }
    }

    this.addShrine(this.spireGroup, 'spire', -15, 0, 'fury', TOKENS.hex.primaryOrange, 'SPIRE FURY');
    this.addShrine(this.spireGroup, 'spire', 15, 0, 'lightning', TOKENS.hex.cyan, 'SPIRE STORM');
    this.addBoostPad(this.spireGroup, 'spire', 0, 14, 0, -1);

    for (const [tx, tz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]] as Array<[number, number]>) {
      this.addTntBarrel(this.spireGroup, 'spire', tx, tz);
    }
    this.addChestProp(this.spireGroup, 'spire', -18, -16);
    this.addChestProp(this.spireGroup, 'spire', 18, -16);

    // Return to Plaza Exit at South edge of Spire
    const spireExit = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 0.18, 18),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen, transparent: true, opacity: 0.85 })
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.54, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture('CASH OUT', '#141B3A', '#3DDC5A') })
    );
    sign.position.set(0, 2.3, 0);
    spireExit.add(disc, sign);
    spireExit.position.set(0, 0.1, 22);
    this.spireGroup.add(spireExit);
  }

  private createSpirePortalMesh(label: string): THREE.Group {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    const runeMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.epicPurple });

    // Grounded stepped plinth so the portal reads as a solid stone monument (never a floating blob)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.42, 2.0), stoneMat);
    plinth.position.y = 0.21;

    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.1, 0.9), stoneMat);
    leftPillar.position.set(-2.0, 2.25, 0);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 2.0;

    const leftRune = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.96), runeMat);
    leftRune.position.set(-2.0, 2.2, 0);
    const rightRune = leftRune.clone();
    rightRune.position.x = 2.0;

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.72, 1.05), stoneMat);
    lintel.position.set(0, 4.45, 0);

    const doorway = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.8),
      new THREE.MeshBasicMaterial({
        color: TOKENS.hex.cyan,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    doorway.position.set(0, 2.3, 0);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.56, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture(label, '#141B3A', '#FFD23F') })
    );
    sign.position.set(0, 5.15, 0);
    g.add(plinth, leftPillar, rightPillar, leftRune, rightRune, lintel, doorway, sign);
    return g;
  }

  private addChestProp(parent: THREE.Group, area: WorldArea, x: number, z: number): void {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.4, 1.6), new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood }));
    base.position.y = 0.7;
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.32, 1.68), new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold }));
    band.position.y = 1.1;
    g.add(base, band);
    g.position.set(x, 0, z);
    parent.add(g);
    this.props.push({ active: true, isChest: true, isTnt: false, isCrystal: false, area, x, z, hp: 35, mesh: g });
  }

  private addTntBarrel(parent: THREE.Group, area: WorldArea, x: number, z: number): void {
    const g = new THREE.Group();
    const bodyGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.75, 10);
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed }));
    body.position.y = 0.88;
    const out = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide }));
    out.scale.setScalar(1.09);
    body.add(out);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.42, 10), new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold }));
    stripe.position.y = 0.88;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.48, 0.15),
      new THREE.MeshBasicMaterial({ map: createSignTexture('TNT!', '#0B0F26', '#FFD23F') })
    );
    sign.position.set(0, 2.05, 0);
    g.add(body, stripe, sign);
    g.position.set(x, 0, z);
    parent.add(g);
    this.props.push({ active: true, isChest: false, isTnt: true, isCrystal: false, area, x, z, hp: 12, mesh: g });
  }

  private addShrine(
    parent: THREE.Group,
    area: WorldArea,
    x: number,
    z: number,
    id: 'fury' | 'magnet' | 'lightning',
    colorHex: number,
    label: string
  ): void {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.6, 8), new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark }));
    base.position.y = 0.3;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), new THREE.MeshBasicMaterial({ color: colorHex }));
    crystal.position.y = 2.0;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.85, 20),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.44, 0.12),
      new THREE.MeshBasicMaterial({ map: createSignTexture(label, '#141B3A', '#FFFFFF') })
    );
    sign.position.set(0, 3.2, 0);
    g.add(base, crystal, ring, sign);
    g.position.set(x, 0, z);
    parent.add(g);
    this.shrines.push({ id, area, x, z, cooldown: 0, crystal, ring, colorHex, label });
  }

  private addBoostPad(parent: THREE.Group, area: WorldArea, x: number, z: number, dirX: number, dirZ: number): void {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.16, 16), new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan }));
    pad.position.set(x, 0.08, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.12, 6, 18), new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.16, z);
    parent.add(pad, rim);
    this.boostPads.push({ area, x, z, dirX, dirZ, mesh: rim });
  }

  private addFountain(parent: THREE.Group, area: WorldArea, x: number, z: number): void {
    const g = new THREE.Group();
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.55, 16), new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone }));
    basin.position.y = 0.27;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.45, 16), new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan }));
    water.position.y = 0.36;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    orb.position.y = 1.65;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.4, 0.12),
      new THREE.MeshBasicMaterial({ map: createSignTexture('HEAL', '#141B3A', '#3DDC5A') })
    );
    sign.position.set(0, 2.4, 0);
    g.add(basin, water, orb, sign);
    g.position.set(x, 0, z);
    parent.add(g);
    this.fountains.push({ area, x, z, orb });
  }

  public update(dt: number): void {
    this.elapsed += dt;

    for (const npc of this.npcHeads) {
      npc.position.y = Math.abs(Math.sin(this.elapsed * 3.8)) * 0.16;
    }
    for (const f of this.fountains) {
      if (f.area === this.currentArea) f.orb.position.y = 1.65 + Math.sin(this.elapsed * 4.2) * 0.28;
    }
    for (const s of this.shrines) {
      if (s.area !== this.currentArea) continue;
      if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
      s.crystal.visible = s.cooldown <= 0;
      s.crystal.rotation.y += dt * 2.4;
      s.crystal.position.y = 2.0 + Math.sin(this.elapsed * 3.2) * 0.25;
      s.ring.rotation.z += dt * 1.4;
    }
    for (const bp of this.boostPads) {
      if (bp.area === this.currentArea) {
        const s = 1 + Math.sin(this.elapsed * 6) * 0.08;
        bp.mesh.scale.set(s, s, 1);
      }
    }

    if (this.currentArea === 'exterior') {
      this.waterTex.offset.y -= dt * 0.6;
      for (const r of this.windmillRotors) r.rotation.z += dt * 1.4;
      for (const c of this.clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 84) c.group.position.x = -84;
      }
      for (const f of this.flags) f.rotation.y = Math.sin(this.elapsed * 4.5) * 0.24;
      if (this.gatePortal.visible) this.gatePortal.children[0]!.rotation.z += dt * 3;
      this.plazaSpirePortal.children[1]!.rotation.z += dt * 3.5;
      for (const op of this.outposts) {
        if (op.captured) op.flagMesh.rotation.y = Math.sin(this.elapsed * 5) * 0.25;
      }
    } else if (this.currentArea === 'castle') {
      this.castleSpirePortal.children[1]!.rotation.z += dt * 3.5;
      for (let i = 0; i < this.torchFlames.length; i++) {
        const f = this.torchFlames[i]!;
        const s = 0.9 + Math.sin(this.elapsed * 12 + i) * 0.22;
        f.scale.set(s, s * 1.25, s);
      }
      for (const trap of this.floorTraps) {
        const phase = (this.elapsed + trap.cycleOffset) % 4.5;
        if (phase < 2.2) {
          trap.state = 'idle';
          trap.padMat.color.setHex(0x334155);
          trap.spikes.position.y = -1.2;
        } else if (phase < 3.6) {
          trap.state = 'warn';
          trap.padMat.color.setHex(Math.floor(this.elapsed * 10) % 2 === 0 ? 0xff9f1c : 0x7c2d12);
          trap.spikes.position.y = -0.95;
        } else {
          trap.state = 'active';
          trap.padMat.color.setHex(0xff4d4d);
          trap.spikes.position.y = 0.05;
        }
      }
    }
  }
}
