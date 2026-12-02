import * as THREE from 'three';
import { ZoneDef } from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import {
  createCastleBrickTexture,
  createSignTexture,
  createStudTexture,
} from './ProceduralTextures';

export interface CloudActor {
  group: THREE.Group;
  speed: number;
}

export interface DestructibleProp {
  active: boolean;
  isChest: boolean;
  isTnt: boolean;
  area: 'exterior' | 'castle';
  x: number;
  z: number;
  hp: number;
  mesh: THREE.Group;
}

export interface ShrineNode {
  id: 'fury' | 'magnet' | 'lightning';
  area: 'exterior' | 'castle';
  x: number;
  z: number;
  cooldown: number;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  colorHex: number;
  label: string;
}

export interface BoostPadNode {
  area: 'exterior' | 'castle';
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  mesh: THREE.Mesh;
}

export interface FountainNode {
  area: 'exterior' | 'castle';
  x: number;
  z: number;
  orb: THREE.Mesh;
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
 * Rich Dual-Area 3D Adventure World:
 * 1) EXTERIOR: Sunlit studded kingdom meadow, Safe Plaza with animated NPC Shopkeepers
 *    (Forge, Wardrobe, Bakery), Healing Fountain, Power Shrines, Boost Pads, TNT Barrels,
 *    Crates, and an ALWAYS-OPEN Grand Castle Gate!
 * 2) CASTLE INTERIOR: Multi-wing Royal Citadel with Checkered Throne Hall, Left Banquet
 *    Wing (Feast Table + Healing Basin), Right Treasury Vault (6 Gold Chests + Fury Shrine),
 *    Center Lava-Spike Floor Traps, TNT Barrels, and the Dragon Boss Sanctum!
 */
export class WorldBuilder {
  private scene!: THREE.Scene;
  private exteriorGroup = new THREE.Group();
  private castleGroup = new THREE.Group();

  private clouds: CloudActor[] = [];
  private flags: THREE.Mesh[] = [];
  private torchFlames: THREE.Mesh[] = [];
  private npcHeads: THREE.Group[] = [];
  private gateDoors: THREE.Group[] = [];
  private gatePortal!: THREE.Group;
  private exitPortal!: THREE.Group;

  private groundMat!: THREE.MeshLambertMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private currentZone!: ZoneDef;
  private currentArea: 'exterior' | 'castle' = 'exterior';
  private elapsed = 0;

  public props: DestructibleProp[] = [];
  public shrines: ShrineNode[] = [];
  public boostPads: BoostPadNode[] = [];
  public fountains: FountainNode[] = [];
  public floorTraps: FloorTrapNode[] = [];

  public build(scene: THREE.Scene, initialZone: ZoneDef): void {
    this.scene = scene;
    this.currentZone = initialZone;
    scene.fog = new THREE.Fog(initialZone.skyBottom, 48, 128);

    const hemi = new THREE.HemisphereLight(0xffffff, TOKENS.hex.grassDark, 1.3);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbe8, 1.45);
    sun.position.set(24, 44, 24);
    scene.add(sun);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(initialZone.skyTop) },
        bottomColor: { value: new THREE.Color(initialZone.skyBottom) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = clamp(h * 1.4, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(132, 24, 16), this.skyMat));

    this.buildExterior(initialZone);
    this.buildCastleInterior();

    scene.add(this.exteriorGroup);
    scene.add(this.castleGroup);
    this.setGateOpen(true);
    this.setArea('exterior');
  }

  public setArea(area: 'exterior' | 'castle'): void {
    this.currentArea = area;
    this.exteriorGroup.visible = area === 'exterior';
    this.castleGroup.visible = area === 'castle';

    if (area === 'castle') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set('#190E36');
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set('#341E66');
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set('#26164D');
      }
    } else {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(this.currentZone.skyTop);
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(this.currentZone.skyBottom);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set(this.currentZone.skyBottom);
      }
    }
  }

  public setGateOpen(open: boolean): void {
    this.gatePortal.visible = true;
    const angle = open ? 1.38 : 1.05;
    if (this.gateDoors[0]) {
      this.gateDoors[0].rotation.y = -angle;
    }
    if (this.gateDoors[1]) {
      this.gateDoors[1].rotation.y = angle;
    }
  }

  public resetProps(): void {
    for (const p of this.props) {
      p.active = true;
      p.hp = p.isChest ? 35 : p.isTnt ? 12 : 22;
      p.mesh.visible = true;
    }
    for (const s of this.shrines) {
      s.cooldown = 0;
      s.crystal.visible = true;
    }
  }

  public applyZoneTheme(zone: ZoneDef): void {
    this.currentZone = zone;
    const tex = createStudTexture(
      zone.groundColor,
      zone.groundShade,
      zone.groundHighlight,
      36
    );
    this.groundMat.map?.dispose();
    this.groundMat.map = tex;
    this.groundMat.needsUpdate = true;

    if (this.currentArea === 'exterior') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(zone.skyTop);
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(zone.skyBottom);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set(zone.skyBottom);
      }
    }
  }

  private buildExterior(zone: ZoneDef): void {
    const grassTex = createStudTexture(
      zone.groundColor,
      zone.groundShade,
      zone.groundHighlight,
      36
    );
    this.groundMat = new THREE.MeshLambertMaterial({ map: grassTex });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.exteriorGroup.add(ground);

    // Safe Plaza Gold Courtyard
    const plazaTex = createStudTexture(TOKENS.plazaGold, TOKENS.plazaRim, '#FFF099', 4);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 6.8, 0.22, 24),
      new THREE.MeshLambertMaterial({ map: plazaTex })
    );
    plaza.position.set(0, 0.09, 13);
    this.exteriorGroup.add(plaza);

    // Healing Fountain at South Edge of Safe Plaza
    this.addFountain(this.exteriorGroup, 'exterior', 0, 20.2);

    // Cobblestone road straight into the Open Castle Archway
    const stoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    for (let z = 6; z >= -31; z -= 2.3) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.1, 1.7),
        Math.abs(Math.round(z)) % 2 === 0 ? stoneMat : stoneDarkMat
      );
      stone.position.set(Math.sin(z * 0.1) * 0.6, 0.05, z);
      this.exteriorGroup.add(stone);
    }

    // Stalls + NPC Shopkeepers!
    this.buildStallWithNpc(-8.0, 12.2, TOKENS.hex.primaryOrange, 'FORGE [F]', '#FFD23F', 0xff9f1c);
    this.buildStallWithNpc(8.0, 12.2, TOKENS.hex.blue, 'WARDROBE [B]', '#3FE6FF', 0x3fe6ff);
    this.buildStallWithNpc(-8.0, 18.4, TOKENS.hex.dangerPink, 'BAKERY [H]', '#FFFFFF', 0xffffff);
    this.buildStallWithNpc(8.0, 18.4, TOKENS.hex.epicPurple, 'LUCKY WHEEL [L]', '#FFD23F', 0xffd23f);

    // Yellow ground chevrons pointing north into the Castle
    const arrowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const wingGeo = new THREE.BoxGeometry(1.1, 0.12, 0.34);
    for (let i = 0; i < 4; i++) {
      const z = 5.0 - i * 3.0;
      const l = new THREE.Mesh(wingGeo, arrowMat);
      l.position.set(-0.35, 0.1, z);
      l.rotation.y = -Math.PI / 4;
      const r = new THREE.Mesh(wingGeo, arrowMat);
      r.position.set(0.35, 0.1, z);
      r.rotation.y = Math.PI / 4;
      this.exteriorGroup.add(l, r);
    }

    // Bouncy Launch Pads (Exterior)
    this.addBoostPad(this.exteriorGroup, 'exterior', 0, 5.2, 0, -1);
    this.addBoostPad(this.exteriorGroup, 'exterior', -14, -12, 0.5, -0.85);
    this.addBoostPad(this.exteriorGroup, 'exterior', 14, -12, -0.5, -0.85);

    // 3 Glowing Power Shrines in Exterior Meadow
    this.addShrine(this.exteriorGroup, 'exterior', -14.5, -2.5, 'fury', TOKENS.hex.primaryOrange, 'FURY SHRINE');
    this.addShrine(this.exteriorGroup, 'exterior', 14.5, -2.5, 'magnet', TOKENS.hex.rewardGold, 'MAGNET SHRINE');
    this.addShrine(this.exteriorGroup, 'exterior', -15.5, -19.5, 'lightning', TOKENS.hex.cyan, 'STORM SHRINE');

    this.buildGrandCastle();
    this.buildExteriorProps();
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
      new THREE.BoxGeometry(3.0, 1.25, 1.7),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood })
    );
    counter.position.y = 0.62;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.9, 0.28), new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark }));
    p1.position.set(-1.3, 1.45, -0.65);
    const p2 = p1.clone();
    p2.position.x = 1.3;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.45, 2.2),
      new THREE.MeshLambertMaterial({ color: roofColor })
    );
    roof.position.y = 3.0;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.78, 0.16),
      new THREE.MeshBasicMaterial({ map: createSignTexture(title, '#141B3A', accent) })
    );
    sign.position.set(0, 3.65, 0.2);

    // Cute 3D Shopkeeper NPC behind counter
    const npc = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.9, 0.6),
      new THREE.MeshLambertMaterial({ color: roofColor })
    );
    body.position.y = 1.3;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.85, 0.9),
      new THREE.MeshLambertMaterial({ color: 0xffcfa4 })
    );
    head.position.y = 2.05;
    const hat = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.42, 1.0),
      new THREE.MeshLambertMaterial({ color: hatColor })
    );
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
    castle.position.set(0, 0, -35);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(17, 6.8, 2.8), stoneMat);
      wall.position.set(side * 14.5, 3.4, 0);
      castle.add(wall);

      for (let x = 7; x <= 22; x += 2.6) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 3.0), darkStoneMat);
        merlon.position.set(side * x, 7.4, 0);
        castle.add(merlon);
      }

      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.4, 12.0, 5.4), stoneMat);
      tower.position.set(side * 8.4, 6.0, 1.2);
      castle.add(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 3.8, 4), redMat);
      roof.position.set(side * 8.4, 13.8, 1.2);
      roof.rotation.y = Math.PI / 4;
      castle.add(roof);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 0.2), redMat);
      banner.position.set(side * 8.4, 7.0, 4.0);
      const star = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.25), goldMat);
      star.position.set(side * 8.4, 7.2, 4.05);
      star.rotation.z = Math.PI / 4;
      castle.add(banner, star);
    }

    // Wide Open Gatehouse Archway
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 10.6, 4.6), stoneMat);
    leftPillar.position.set(-4.6, 5.3, 0.5);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 4.6;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.8, 4.4, 4.6), stoneMat);
    lintel.position.set(0, 8.6, 0.5);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(6.0, 4.6, 4.8), darkStoneMat);
    turret.position.set(0, 12.6, 0.5);
    castle.add(leftPillar, rightPillar, lintel, turret);

    // Wide Open Wooden Gate Doors
    const doorGeo = new THREE.BoxGeometry(2.6, 5.8, 0.5);
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-2.9, 2.9, 2.5);
    const ldMesh = new THREE.Mesh(doorGeo, woodMat);
    ldMesh.position.x = 1.3;
    leftDoorPivot.add(ldMesh);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(2.9, 2.9, 2.5);
    const rdMesh = new THREE.Mesh(doorGeo, woodMat);
    rdMesh.position.x = -1.3;
    rightDoorPivot.add(rdMesh);
    castle.add(leftDoorPivot, rightDoorPivot);
    this.gateDoors = [leftDoorPivot, rightDoorPivot];

    // Always-Visible Glowing Castle Entrance Portal!
    this.gatePortal = new THREE.Group();
    const portalDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 2.8, 0.25, 22),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan, transparent: true, opacity: 0.88 })
    );
    portalDisc.rotation.x = Math.PI / 2;
    const portalRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.85, 0.22, 8, 28),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold })
    );
    const portalSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.05, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('ENTER CASTLE', '#141B3A', '#3FE6FF') })
    );
    portalSign.position.set(0, 4.0, 0.5);
    this.gatePortal.add(portalDisc, portalRing, portalSign);
    this.gatePortal.position.set(0, 2.8, 1.8);
    castle.add(this.gatePortal);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.5, 8), goldMat);
    pole.position.set(0, 17.0, 0.5);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 0.12), redMat);
    flag.position.set(1.2, 18.5, 0.5);
    castle.add(pole, flag);
    this.flags.push(flag);

    this.exteriorGroup.add(castle);
  }

  private buildExteriorProps(): void {
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const woodDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const outlineMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide });

    for (const side of [-1, 1]) {
      for (let z = -22; z <= 22; z += 4.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 0.55), woodDarkMat);
        post.position.set(side * 27, 0.8, z);
        this.exteriorGroup.add(post);
        if (z < 20) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 4.2), woodMat);
          rail.position.set(side * 27, 1.15, z + 2.1);
          this.exteriorGroup.add(rail);
        }
      }
    }

    // Wooden Crates + TNT Explosive Barrels
    const crateGeo = new THREE.BoxGeometry(1.8, 1.7, 1.8);
    const crateSpots: Array<[number, number]> = [
      [-10.5, 4], [11.5, 2], [-13.5, -9], [14.5, -10], [-8.5, -19], [9.5, -21],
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
      this.props.push({ active: true, isChest: false, isTnt: false, area: 'exterior', x: cx, z: cz, hp: 22, mesh: g });
    }

    const tntSpots: Array<[number, number]> = [
      [-5.5, -4], [6.0, -7], [-7.0, -14], [7.5, -16], [0, -22],
    ];
    for (const [tx, tz] of tntSpots) {
      this.addTntBarrel(this.exteriorGroup, 'exterior', tx, tz);
    }

    // Trees, Flowers, Clouds
    const trunkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const leafColors = [0x3ddc5a, 0x56d96a, 0x2ec4b6];
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (22 + (i % 4) * 5.2);
      const tz = -26 + Math.floor(i / 2) * 4.6;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.8, 1.2), trunkMat);
      trunk.position.y = 1.4;
      const leafMat = new THREE.MeshLambertMaterial({ color: leafColors[i % leafColors.length]! });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, 3.6), leafMat);
      c1.position.y = 3.6;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), leafMat);
      c2.position.y = 5.2;
      tree.add(trunk, c1, c2);
      tree.position.set(tx, 0, tz);
      this.exteriorGroup.add(tree);
    }

    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const yellowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const petalGeo = new THREE.BoxGeometry(0.42, 0.14, 0.42);
    for (let i = 0; i < 42; i++) {
      const fx = Math.sin(i * 19.3) * 24;
      const fz = Math.cos(i * 11.7) * 24;
      if (Math.abs(fx) < 3.5) continue;
      const flower = new THREE.Mesh(petalGeo, i % 2 === 0 ? whiteMat : yellowMat);
      flower.position.set(fx, 0.16, fz);
      flower.rotation.y = i * 0.8;
      this.exteriorGroup.add(flower);
    }

    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const puffGeo = new THREE.BoxGeometry(3.4, 1.6, 2.6);
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.position.set(2.0, -0.2, 0.3);
      p2.scale.set(0.85, 0.8, 0.85);
      g.add(p1, p2);
      g.position.set(-55 + i * 11, 19 + (i % 3) * 3, -38 + ((i * 13) % 45));
      this.exteriorGroup.add(g);
      this.clouds.push({ group: g, speed: 0.75 + (i % 4) * 0.25 });
    }
  }

  private buildCastleInterior(): void {
    const brickTex = createCastleBrickTexture();
    const wallMat = new THREE.MeshLambertMaterial({ map: brickTex, color: 0x64748b });
    const floorTex = createStudTexture('#334155', '#1E293B', '#475569', 22);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(72, 72),
      new THREE.MeshLambertMaterial({ map: floorTex })
    );
    floor.rotation.x = -Math.PI / 2;
    this.castleGroup.add(floor);

    // Royal Red Carpet & Gold Trim down the Grand Hall
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.08, 54),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed })
    );
    carpet.position.set(0, 0.04, -2);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.05, 54.4),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold })
    );
    trim.position.set(0, 0.02, -2);
    this.castleGroup.add(trim, carpet);

    // Citadel Perimeter Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(72, 15, 2.8), wallMat);
    backWall.position.set(0, 7.5, -33);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 15, 72), wallMat);
    leftWall.position.set(-34, 7.5, 0);
    const rightWall = leftWall.clone();
    rightWall.position.x = 34;
    this.castleGroup.add(backWall, leftWall, rightWall);

    // Stone Pillars & Flickering Wall Torches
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

    // Golden Dragon Throne at the north dais
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const dais = new THREE.Mesh(new THREE.BoxGeometry(12, 0.7, 7), wallMat);
    dais.position.set(0, 0.35, -27);
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.9), goldMat);
    throneBack.position.set(0, 3.2, -29);
    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 2.6), goldMat);
    throneSeat.position.set(0, 1.3, -28);
    this.castleGroup.add(dais, throneBack, throneSeat);

    // LEFT WING (x = -23): ROYAL BANQUET HALL (Feast Table + Healing Fountain + Food Crates)
    const banquetSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.0, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('BANQUET WING', '#141B3A', '#FF9F1C') })
    );
    banquetSign.position.set(-23, 5.2, 12);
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

    // RIGHT WING (x = +23): ROYAL TREASURY VAULT (Gold Stacks + Vault Shrine + 6 Chests!)
    const vaultSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.0, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('TREASURE VAULT', '#141B3A', '#FFD23F') })
    );
    vaultSign.position.set(23, 5.2, 12);
    this.castleGroup.add(vaultSign);
    for (let i = 0; i < 4; i++) {
      const goldPile = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2 + (i % 2) * 0.7, 1.8), goldMat);
      goldPile.position.set(27.5, 0.7, -8 + i * 5.2);
      this.castleGroup.add(goldPile);
    }
    this.addShrine(this.castleGroup, 'castle', 23, 2, 'fury', TOKENS.hex.primaryOrange, 'DRAGON SLAYER SHRINE');
    this.addBoostPad(this.castleGroup, 'castle', 17, 15, -0.75, -0.65);

    // 6 Golden Treasure Chests inside Castle
    const chestSpots: Array<[number, number]> = [
      [-9, -14], [9, -14], [-22, -10], [22, -10], [21, 8], [25, 13],
    ];
    for (const [cx, cz] of chestSpots) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.4, 1.6), woodMat);
      base.position.y = 0.7;
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.32, 1.68), goldMat);
      band.position.y = 1.1;
      g.add(base, band);
      g.position.set(cx, 0, cz);
      this.castleGroup.add(g);
      this.props.push({ active: true, isChest: true, isTnt: false, area: 'castle', x: cx, z: cz, hp: 35, mesh: g });
    }

    // Castle TNT Explosive Barrels
    const castleTnts: Array<[number, number]> = [
      [-7, 4], [7, 4], [-7, -6], [7, -6], [0, -14],
    ];
    for (const [tx, tz] of castleTnts) {
      this.addTntBarrel(this.castleGroup, 'castle', tx, tz);
    }

    // Center Carpet Lava/Spike Floor Traps
    const trapSpots: Array<[number, number, number]> = [
      [-3.5, 3, 0],
      [3.5, 3, 2.2],
      [-3.5, -7, 1.1],
      [3.5, -7, 3.3],
    ];
    const spikeMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
    const spikeGeo = new THREE.ConeGeometry(0.32, 1.4, 4);
    for (const [hx, hz, offset] of trapSpots) {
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

    // South Exit Portal to walk outside anytime
    this.exitPortal = new THREE.Group();
    const exitDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 0.18, 18),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen, transparent: true, opacity: 0.85 })
    );
    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.95, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('EXIT TO MEADOW', '#141B3A', '#3DDC5A') })
    );
    exitSign.position.set(0, 2.5, 0);
    this.exitPortal.add(exitDisc, exitSign);
    this.exitPortal.position.set(0, 0.1, 22);
    this.castleGroup.add(this.exitPortal);
  }

  private addTntBarrel(parent: THREE.Group, area: 'exterior' | 'castle', x: number, z: number): void {
    const g = new THREE.Group();
    const bodyGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.75, 10);
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed }));
    body.position.y = 0.88;
    const out = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide }));
    out.scale.setScalar(1.09);
    body.add(out);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.79, 0.79, 0.42, 10),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.rewardGold })
    );
    stripe.position.y = 0.88;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.48, 0.15),
      new THREE.MeshBasicMaterial({ map: createSignTexture('TNT!', '#0B0F26', '#FFD23F') })
    );
    sign.position.set(0, 2.05, 0);
    g.add(body, stripe, sign);
    g.position.set(x, 0, z);
    parent.add(g);
    this.props.push({ active: true, isChest: false, isTnt: true, area, x, z, hp: 12, mesh: g });
  }

  private addShrine(
    parent: THREE.Group,
    area: 'exterior' | 'castle',
    x: number,
    z: number,
    id: 'fury' | 'magnet' | 'lightning',
    colorHex: number,
    label: string
  ): void {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 0.6, 8),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark })
    );
    base.position.y = 0.3;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    crystal.position.y = 2.0;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.85, 20),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.72, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture(label, '#141B3A', '#FFFFFF') })
    );
    sign.position.set(0, 3.4, 0);
    g.add(base, crystal, ring, sign);
    g.position.set(x, 0, z);
    parent.add(g);
    this.shrines.push({ id, area, x, z, cooldown: 0, crystal, ring, colorHex, label });
  }

  private addBoostPad(
    parent: THREE.Group,
    area: 'exterior' | 'castle',
    x: number,
    z: number,
    dirX: number,
    dirZ: number
  ): void {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.45, 0.16, 16),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan })
    );
    pad.position.set(x, 0.08, z);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.12, 6, 18),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.16, z);
    parent.add(pad, rim);
    this.boostPads.push({ area, x, z, dirX, dirZ, mesh: rim });
  }

  private addFountain(parent: THREE.Group, area: 'exterior' | 'castle', x: number, z: number): void {
    const g = new THREE.Group();
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 0.55, 16),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone })
    );
    basin.position.y = 0.27;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 0.45, 16),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan })
    );
    water.position.y = 0.36;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    orb.position.y = 1.65;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.7, 0.14),
      new THREE.MeshBasicMaterial({ map: createSignTexture('HEAL FOUNTAIN', '#141B3A', '#3DDC5A') })
    );
    sign.position.set(0, 2.8, 0);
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
      if (f.area === this.currentArea) {
        f.orb.position.y = 1.65 + Math.sin(this.elapsed * 4.2) * 0.28;
      }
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
      for (const c of this.clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 64) c.group.position.x = -64;
      }
      for (const f of this.flags) {
        f.rotation.y = Math.sin(this.elapsed * 4.5) * 0.24;
      }
      if (this.gatePortal.visible) {
        this.gatePortal.children[0]!.rotation.z += dt * 3;
      }
    } else {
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
