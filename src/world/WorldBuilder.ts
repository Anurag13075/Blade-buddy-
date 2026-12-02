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

/**
 * Full 3D Toy-Brick Adventure World:
 * - Sunlit studded grass/candy/lava terrain
 * - Grand Stone Castle at the north horizon with towers, red banners & gate
 * - Cobblestone road, Safe Plaza pad, wooden fences, stacked crates, wildflowers
 * - Layered toy-brick trees, distant rolling hills, and drifting clouds
 */
export class WorldBuilder {
  private scene!: THREE.Scene;
  private clouds: CloudActor[] = [];
  private flags: THREE.Mesh[] = [];
  private groundMat!: THREE.MeshLambertMaterial;
  private skyMat!: THREE.ShaderMaterial;
  private elapsed = 0;

  public build(scene: THREE.Scene, initialZone: ZoneDef): void {
    this.scene = scene;
    scene.fog = new THREE.Fog(initialZone.skyBottom, 46, 115);

    const hemi = new THREE.HemisphereLight(0xffffff, TOKENS.hex.grassDark, 1.28);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbe8, 1.45);
    sun.position.set(22, 42, 24);
    scene.add(sun);

    // Gradient sky dome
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
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), this.skyMat));

    // Studded ground baseplate
    const grassTex = createStudTexture(
      initialZone.groundColor,
      initialZone.groundShade,
      initialZone.groundHighlight,
      36
    );
    this.groundMat = new THREE.MeshLambertMaterial({ map: grassTex });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Golden Safe Spawn Plaza at south-center (z = 12) + Cobblestone Road to Castle
    this.buildPlazaAndRoad(scene);
    this.buildGrandCastle(scene);
    this.buildFencesCratesAndFlowers(scene);
    this.buildTreesAndHills(scene);
    this.buildClouds(scene);
  }

  public applyZoneTheme(zone: ZoneDef): void {
    const tex = createStudTexture(
      zone.groundColor,
      zone.groundShade,
      zone.groundHighlight,
      36
    );
    this.groundMat.map?.dispose();
    this.groundMat.map = tex;
    this.groundMat.needsUpdate = true;

    (this.skyMat.uniforms['topColor']!.value as THREE.Color).set(zone.skyTop);
    (this.skyMat.uniforms['bottomColor']!.value as THREE.Color).set(zone.skyBottom);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(zone.skyBottom);
    }
  }

  private buildPlazaAndRoad(scene: THREE.Scene): void {
    const plazaTex = createStudTexture(TOKENS.plazaGold, TOKENS.plazaRim, '#FFF099', 4);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.9, 0.22, 24),
      new THREE.MeshLambertMaterial({ map: plazaTex })
    );
    plaza.position.set(0, 0.09, 12);
    scene.add(plaza);

    // Cobblestone path leading north toward the Grand Castle gate
    const stoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stone });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    for (let z = 6; z >= -26; z -= 2.4) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(4.2 + ((z * 3) % 2) * 0.4, 0.1, 1.7),
        Math.abs(Math.round(z)) % 2 === 0 ? stoneMat : stoneDarkMat
      );
      stone.position.set(Math.sin(z * 0.12) * 1.1, 0.05, z);
      scene.add(stone);
    }

    // 3D "SAFE ZONE", "FORGE", and "WARDROBE" plaza stalls + chevron arrows
    const safeSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.0, 0.24),
      new THREE.MeshBasicMaterial({ map: createSignTexture('SAFE PLAZA', '#141B3A', '#3DDC5A') })
    );
    safeSign.position.set(0, 2.2, 16.5);
    scene.add(safeSign);

    const buildStall = (x: number, z: number, roofColor: number, title: string) => {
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
        new THREE.BoxGeometry(2.6, 0.72, 0.16),
        new THREE.MeshBasicMaterial({ map: createSignTexture(title, '#141B3A', '#FFD23F') })
      );
      sign.position.set(0, 3.55, 0.2);
      g.add(counter, p1, p2, roof, sign);
      g.position.set(x, 0, z);
      scene.add(g);
    };

    buildStall(-7.2, 12.2, TOKENS.hex.primaryOrange, 'FORGE [F]');
    buildStall(7.2, 12.2, TOKENS.hex.blue, 'WARDROBE [B]');

    // Yellow ground chevron arrows pointing north into adventure
    const arrowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const wingGeo = new THREE.BoxGeometry(1.1, 0.12, 0.34);
    for (let i = 0; i < 3; i++) {
      const z = 5.2 - i * 2.1;
      const l = new THREE.Mesh(wingGeo, arrowMat);
      l.position.set(-0.35, 0.1, z);
      l.rotation.y = -Math.PI / 4;
      const r = new THREE.Mesh(wingGeo, arrowMat);
      r.position.set(0.35, 0.1, z);
      r.rotation.y = Math.PI / 4;
      scene.add(l, r);
    }
  }

  private buildGrandCastle(scene: THREE.Scene): void {
    const brickTex = createCastleBrickTexture();
    const stoneMat = new THREE.MeshLambertMaterial({ map: brickTex });
    const darkStoneMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.stoneDark });
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const redMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.bannerRed });
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });

    const castle = new THREE.Group();
    castle.position.set(0, 0, -35);

    // Left & Right Flanking Curtain Walls
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 2.8), stoneMat);
      wall.position.set(side * 14, 3.25, 0);
      castle.add(wall);

      // Battlements (crenellations)
      for (let x = 7; x <= 21; x += 2.6) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 3.0), darkStoneMat);
        merlon.position.set(side * x, 7.1, 0);
        castle.add(merlon);
      }

      // Twin Watchtowers
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.5, 5.2), stoneMat);
      tower.position.set(side * 8.2, 5.75, 1.2);
      castle.add(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.6, 4), redMat);
      roof.position.set(side * 8.2, 13.3, 1.2);
      roof.rotation.y = Math.PI / 4;
      castle.add(roof);

      // Hanging Red & Gold Star Banners
      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 0.2), redMat);
      banner.position.set(side * 8.2, 6.8, 3.9);
      const star = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.25), goldMat);
      star.position.set(side * 8.2, 7.0, 3.95);
      star.rotation.z = Math.PI / 4;
      castle.add(banner, star);
    }

    // Central Grand Gatehouse Keep
    const keep = new THREE.Mesh(new THREE.BoxGeometry(11.5, 10.2, 4.4), stoneMat);
    keep.position.set(0, 5.1, 0.5);
    castle.add(keep);

    const centralTurret = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.5, 4.8), darkStoneMat);
    centralTurret.position.set(0, 12.2, 0.5);
    castle.add(centralTurret);

    // Main Arched Gate Door
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 6.2, 0.8), darkStoneMat);
    gateFrame.position.set(0, 3.1, 2.7);
    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.4, 0.9), woodMat);
    gateDoor.position.set(0, 2.7, 2.75);
    castle.add(gateFrame, gateDoor);

    // Waving Castle Flagpole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.5, 8), goldMat);
    pole.position.set(0, 16.5, 0.5);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 0.12), redMat);
    flag.position.set(1.2, 18.0, 0.5);
    castle.add(pole, flag);
    this.flags.push(flag);

    scene.add(castle);
  }

  private buildFencesCratesAndFlowers(scene: THREE.Scene): void {
    const woodMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.wood });
    const woodDarkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: TOKENS.hex.outline,
      side: THREE.BackSide,
    });

    // Side wooden fences framing the meadow
    for (const side of [-1, 1]) {
      for (let z = -22; z <= 22; z += 4.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 0.55), woodDarkMat);
        post.position.set(side * 27, 0.8, z);
        scene.add(post);

        if (z < 20) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 4.2), woodMat);
          rail.position.set(side * 27, 1.15, z + 2.1);
          scene.add(rail);
        }
      }
    }

    // Toy-brick wooden crates & stone block clusters inside & around meadow
    const crateGeo = new THREE.BoxGeometry(1.7, 1.6, 1.7);
    const crateSpots = [
      [-12, 8],
      [-13.8, 8.2],
      [-12.8, 6.4],
      [14, -4],
      [15.8, -3.5],
      [-16, -12],
      [11, 13],
    ];
    for (const [cx, cz] of crateSpots) {
      const c = new THREE.Mesh(crateGeo, woodMat);
      c.position.set(cx!, 0.8, cz!);
      c.rotation.y = (cx! * 0.3) % 1;
      const out = new THREE.Mesh(crateGeo, outlineMat);
      out.scale.setScalar(1.07);
      c.add(out);
      scene.add(c);
    }

    // Cute wildflowers scattered on the grass
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const yellowMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const stemMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
    const petalGeo = new THREE.BoxGeometry(0.42, 0.14, 0.42);
    for (let i = 0; i < 48; i++) {
      const fx = Math.sin(i * 19.3) * 24;
      const fz = Math.cos(i * 11.7) * 26;
      if (Math.abs(fx) < 3.5 && fz > -25 && fz < 15) continue; // Keep road clear
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.1), stemMat);
      stem.position.set(fx, 0.12, fz);
      const flower = new THREE.Mesh(petalGeo, i % 2 === 0 ? whiteMat : yellowMat);
      flower.position.set(fx, 0.26, fz);
      flower.rotation.y = i * 0.8;
      scene.add(stem, flower);
    }
  }

  private buildTreesAndHills(scene: THREE.Scene): void {
    const trunkMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.woodDark });
    const leafColors = [0x3ddc5a, 0x56d96a, 0x2ec4b6];

    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (22 + (i % 4) * 5.2);
      const tz = -26 + Math.floor(i / 2) * 4.8;

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.8, 1.2), trunkMat);
      trunk.position.y = 1.4;
      const leafMat = new THREE.MeshLambertMaterial({
        color: leafColors[i % leafColors.length]!,
      });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, 3.6), leafMat);
      c1.position.y = 3.6;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), leafMat);
      c2.position.y = 5.2;
      tree.add(trunk, c1, c2);
      tree.position.set(tx, 0, tz);
      scene.add(tree);
    }

    // Distant rolling hills for lush horizon depth
    const hillMat = new THREE.MeshLambertMaterial({ color: 0x5eb83b });
    for (let i = 0; i < 8; i++) {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(14 + (i % 3) * 4, 12, 8),
        hillMat
      );
      hill.scale.set(1.6, 0.45, 1.0);
      hill.position.set(-48 + i * 14, -1.5, -48 - (i % 2) * 8);
      scene.add(hill);
    }
  }

  private buildClouds(scene: THREE.Scene): void {
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const puffGeo = new THREE.BoxGeometry(3.4, 1.6, 2.6);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.position.set(2.0, -0.2, 0.3);
      p2.scale.set(0.85, 0.8, 0.85);
      const p3 = new THREE.Mesh(puffGeo, cloudMat);
      p3.position.set(-1.9, -0.25, -0.2);
      p3.scale.set(0.8, 0.75, 0.85);
      g.add(p1, p2, p3);
      g.position.set(-55 + i * 10, 18 + (i % 3) * 3, -38 + ((i * 13) % 45));
      scene.add(g);
      this.clouds.push({ group: g, speed: 0.75 + (i % 4) * 0.25 });
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 60) c.group.position.x = -60;
    }
    for (const f of this.flags) {
      f.rotation.y = Math.sin(this.elapsed * 4.5) * 0.24;
    }
  }
}
