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
  area: 'exterior' | 'castle';
  x: number;
  z: number;
  hp: number;
  mesh: THREE.Group;
}

/**
 * Dual-Area 3D World:
 * 1) EXTERIOR: Sunlit studded adventure meadow, Safe Plaza stalls (Forge, Wardrobe, Bakery),
 *    destructible crates, cobblestone road, and Grand Castle with opening Gate Portal!
 * 2) CASTLE INTERIOR: Royal Throne Hall with checkered stone tiles, red carpet,
 *    glowing wall torches, golden throne, treasure chests, and the Dragon Boss arena!
 */
export class WorldBuilder {
  private scene!: THREE.Scene;
  private exteriorGroup = new THREE.Group();
  private castleGroup = new THREE.Group();

  private clouds: CloudActor[] = [];
  private flags: THREE.Mesh[] = [];
  private torchFlames: THREE.Mesh[] = [];
  private gateDoors: THREE.Group[] = [];
  private gatePortal!: THREE.Group;
  private exitPortal!: THREE.Group;

  private groundMat!: THREE.MeshLambertMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private currentZone!: ZoneDef;
  private currentArea: 'exterior' | 'castle' = 'exterior';
  private elapsed = 0;

  public props: DestructibleProp[] = [];

  public build(scene: THREE.Scene, initialZone: ZoneDef): void {
    this.scene = scene;
    this.currentZone = initialZone;
    scene.fog = new THREE.Fog(initialZone.skyBottom, 46, 118);

    const hemi = new THREE.HemisphereLight(0xffffff, TOKENS.hex.grassDark, 1.28);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbe8, 1.45);
    sun.position.set(22, 42, 24);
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
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(125, 24, 16), this.skyMat));

    this.buildExterior(initialZone);
    this.buildCastleInterior();

    scene.add(this.exteriorGroup);
    scene.add(this.castleGroup);
    this.setArea('exterior');
  }

  public setArea(area: 'exterior' | 'castle'): void {
    this.currentArea = area;
    this.exteriorGroup.visible = area === 'exterior';
    this.castleGroup.visible = area === 'castle';

    if (area === 'castle') {
      (this.skyMat.uniforms['topColor']!.value as THREE.Color).set('#1A1038');
      (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set('#2D1B54');
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.set('#231542');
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
    this.gatePortal.visible = open;
    if (this.gateDoors[0]) {
      this.gateDoors[0].rotation.y = open ? -1.25 : 0;
    }
    if (this.gateDoors[1]) {
      this.gateDoors[1].rotation.y = open ? 1.25 : 0;
    }
  }

  public resetProps(): void {
    for (const p of this.props) {
      p.active = true;
      p.hp = p.isChest ? 40 : 25;
      p.mesh.visible = true;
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
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.exteriorGroup.add(ground);

    // Safe Plaza & Stalls (Forge, Wardrobe, Food Bakery)
    const plazaTex = createStudTexture(TOKENS.plazaGold, TOKENS.plazaRim, '#FFF099', 4);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.1, 0.22, 24),
      new THREE.MeshLambertMaterial({ map: plazaTex })
    );
    plaza.position.set(0, 0.09, 12);
    this.exteriorGroup.add(plaza);

    // Cobblestone road north to Castle Gate
    const stoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    for (let z = 6; z >= -30; z -= 2.4) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.1, 1.7),
        Math.abs(Math.round(z)) % 2 === 0 ? stoneMat : stoneDarkMat
      );
      stone.position.set(Math.sin(z * 0.12) * 0.9, 0.05, z);
      this.exteriorGroup.add(stone);
    }

    const buildStall = (x: number, z: number, roofColor: number, title: string, accent: string) => {
      const g = new THREE.Group();
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 1.2, 1.6),
        new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood })
      );
      counter.position.y = 0.6;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.8, 0.28), new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark }));
      p1.position.set(-1.2, 1.4, -0.6);
      const p2 = p1.clone();
      p2.position.x = 1.2;
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(3.3, 0.45, 2.1),
        new THREE.MeshLambertMaterial({ color: roofColor })
      );
      roof.position.y = 2.9;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.74, 0.16),
        new THREE.MeshBasicMaterial({ map: createSignTexture(title, '#141B3A', accent) })
      );
      sign.position.set(0, 3.55, 0.2);
      g.add(counter, p1, p2, roof, sign);
      g.position.set(x, 0, z);
      this.exteriorGroup.add(g);
    };

    buildStall(-7.6, 12.2, TOKENS.hex.primaryOrange, 'FORGE [F]', '#FFD23F');
    buildStall(7.6, 12.2, TOKENS.hex.blue, 'WARDROBE [B]', '#3FE6FF');
    buildStall(-7.6, 18.2, TOKENS.hex.dangerPink, 'BAKERY [H]', '#FFFFFF');

    // Yellow ground chevrons pointing north
    const arrowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const wingGeo = new THREE.BoxGeometry(1.1, 0.12, 0.34);
    for (let i = 0; i < 3; i++) {
      const z = 5.0 - i * 2.2;
      const l = new THREE.Mesh(wingGeo, arrowMat);
      l.position.set(-0.35, 0.1, z);
      l.rotation.y = -Math.PI / 4;
      const r = new THREE.Mesh(wingGeo, arrowMat);
      r.position.set(0.35, 0.1, z);
      r.rotation.y = Math.PI / 4;
      this.exteriorGroup.add(l, r);
    }

    this.buildGrandCastle();
    this.buildExteriorProps();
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
      const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 2.8), stoneMat);
      wall.position.set(side * 14, 3.25, 0);
      castle.add(wall);

      for (let x = 7; x <= 21; x += 2.6) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 3.0), darkStoneMat);
        merlon.position.set(side * x, 7.1, 0);
        castle.add(merlon);
      }

      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.5, 5.2), stoneMat);
      tower.position.set(side * 8.2, 5.75, 1.2);
      castle.add(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.6, 4), redMat);
      roof.position.set(side * 8.2, 13.3, 1.2);
      roof.rotation.y = Math.PI / 4;
      castle.add(roof);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 0.2), redMat);
      banner.position.set(side * 8.2, 6.8, 3.9);
      const star = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.25), goldMat);
      star.position.set(side * 8.2, 7.0, 3.95);
      star.rotation.z = Math.PI / 4;
      castle.add(banner, star);
    }

    // Gatehouse Archway
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 10.2, 4.4), stoneMat);
    leftPillar.position.set(-4.2, 5.1, 0.5);
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 4.2;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.8, 4.4, 4.4), stoneMat);
    lintel.position.set(0, 8.2, 0.5);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.5, 4.8), darkStoneMat);
    turret.position.set(0, 12.2, 0.5);
    castle.add(leftPillar, rightPillar, lintel, turret);

    // Hinged Wooden Gate Doors (open when Dragon quest unlocks!)
    const doorGeo = new THREE.BoxGeometry(2.4, 5.6, 0.5);
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-2.4, 2.8, 2.5);
    const ldMesh = new THREE.Mesh(doorGeo, woodMat);
    ldMesh.position.x = 1.2;
    leftDoorPivot.add(ldMesh);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(2.4, 2.8, 2.5);
    const rdMesh = new THREE.Mesh(doorGeo, woodMat);
    rdMesh.position.x = -1.2;
    rightDoorPivot.add(rdMesh);
    castle.add(leftDoorPivot, rightDoorPivot);
    this.gateDoors = [leftDoorPivot, rightDoorPivot];

    // Swirling Cyan/Gold Portal inside the opened Castle Archway!
    this.gatePortal = new THREE.Group();
    const portalDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 0.2, 20),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.cyan, transparent: true, opacity: 0.85 })
    );
    portalDisc.rotation.x = Math.PI / 2;
    const portalSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.0, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('ENTER CASTLE!', '#141B3A', '#3FE6FF') })
    );
    portalSign.position.set(0, 3.8, 0.5);
    this.gatePortal.add(portalDisc, portalSign);
    this.gatePortal.position.set(0, 2.6, 1.5);
    this.gatePortal.visible = false;
    castle.add(this.gatePortal);

    // Flagpole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.5, 8), goldMat);
    pole.position.set(0, 16.5, 0.5);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 0.12), redMat);
    flag.position.set(1.2, 18.0, 0.5);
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

    // Destructible Wooden Crates (drop Coins & Food when smashed!)
    const crateGeo = new THREE.BoxGeometry(1.8, 1.7, 1.8);
    const crateSpots: Array<[number, number]> = [
      [-11, 4],
      [12, 2],
      [-14, -8],
      [15, -10],
      [-9, -18],
      [10, -20],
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
      this.props.push({ active: true, isChest: false, area: 'exterior', x: cx, z: cz, hp: 25, mesh: g });
    }

    // Trees, Flowers, Hills, Clouds
    const trunkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const leafColors = [0x3ddc5a, 0x56d96a, 0x2ec4b6];
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (22 + (i % 4) * 5.2);
      const tz = -26 + Math.floor(i / 2) * 4.8;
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
    const floorTex = createStudTexture('#334155', '#1E293B', '#475569', 16);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 58),
      new THREE.MeshLambertMaterial({ map: floorTex })
    );
    floor.rotation.x = -Math.PI / 2;
    this.castleGroup.add(floor);

    // Royal Red Carpet & Gold Trim down the Throne Hall
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.08, 44),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed })
    );
    carpet.position.set(0, 0.04, -2);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(7.4, 0.05, 44.4),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold })
    );
    trim.position.set(0, 0.02, -2);
    this.castleGroup.add(trim, carpet);

    // Castle Hall Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(52, 14, 2.5), wallMat);
    backWall.position.set(0, 7, -27);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 14, 58), wallMat);
    leftWall.position.set(-25, 7, 0);
    const rightWall = leftWall.clone();
    rightWall.position.x = 25;
    this.castleGroup.add(backWall, leftWall, rightWall);

    // Glowing Stone Pillars & Flickering Wall Torches
    const pillarGeo = new THREE.BoxGeometry(2.6, 12, 2.6);
    const flameMat = new THREE.MeshBasicMaterial({ color: TOKENS.hex.primaryOrange });
    const torchWoodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    for (const side of [-1, 1]) {
      for (let z = -18; z <= 14; z += 8) {
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(side * 16, 6, z);
        this.castleGroup.add(pillar);

        const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), torchWoodMat);
        sconce.position.set(side * 14.5, 4.2, z);
        const flame = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.65), flameMat);
        flame.position.set(side * 14.5, 5.1, z);
        this.castleGroup.add(sconce, flame);
        this.torchFlames.push(flame);
      }
    }

    // Golden Dragon Throne at the north end
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const dais = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 6), wallMat);
    dais.position.set(0, 0.3, -22);
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, 0.8), goldMat);
    throneBack.position.set(0, 2.9, -23.5);
    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 2.4), goldMat);
    throneSeat.position.set(0, 1.2, -22.6);
    this.castleGroup.add(dais, throneBack, throneSeat);

    // 4 Golden Treasure Chests inside the Castle Hall
    const chestSpots: Array<[number, number]> = [
      [-11, -12],
      [11, -12],
      [-11, 6],
      [11, 6],
    ];
    const chestBodyMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    for (const [cx, cz] of chestSpots) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 1.5), chestBodyMat);
      base.position.y = 0.65;
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.3, 1.58), goldMat);
      band.position.y = 1.05;
      g.add(base, band);
      g.position.set(cx, 0, cz);
      this.castleGroup.add(g);
      this.props.push({ active: true, isChest: true, area: 'castle', x: cx, z: cz, hp: 40, mesh: g });
    }

    // South Exit Portal to step back outside anytime
    this.exitPortal = new THREE.Group();
    const exitDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 2.0, 0.16, 18),
      new THREE.MeshBasicMaterial({ color: TOKENS.hex.actionGreen, transparent: true, opacity: 0.8 })
    );
    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.9, 0.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('EXIT TO MEADOW', '#141B3A', '#3DDC5A') })
    );
    exitSign.position.set(0, 2.4, 0);
    this.exitPortal.add(exitDisc, exitSign);
    this.exitPortal.position.set(0, 0.1, 20);
    this.castleGroup.add(this.exitPortal);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.currentArea === 'exterior') {
      for (const c of this.clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 60) c.group.position.x = -60;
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
    }
  }
}
