import * as THREE from 'three';
import { CharacterDef, SidekickDef } from '../config/gameConfig';
import { TOKENS } from '../config/tokens';
import {
  createBlobShadowTexture,
  createHeroFaceTexture,
  HeroMouthState,
} from '../world/ProceduralTextures';

function addOutline(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  scale = 1.09
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide })
  );
  mesh.scale.setScalar(scale);
  parent.add(mesh);
  return mesh;
}

/**
 * Stylized cartoon 3D Hero with spiky hair, flowing red cape, 1.4x oversized head,
 * 6 swappable character styles, hand shuriken/blade, and orbiting Sidekick companion!
 */
export class HeroRig {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly headGroup = new THREE.Group();
  public readonly hairGroup = new THREE.Group();
  public readonly crownGroup = new THREE.Group();
  public readonly frogHoodGroup = new THREE.Group();
  public readonly capePivot = new THREE.Group();
  public readonly leftArm = new THREE.Group();
  public readonly rightArm = new THREE.Group();
  public readonly leftLeg = new THREE.Group();
  public readonly rightLeg = new THREE.Group();
  public readonly handBlade = new THREE.Group();
  public readonly sidekickGroup = new THREE.Group();

  private faceMat!: THREE.MeshBasicMaterial;
  private faceTextures!: Record<HeroMouthState, THREE.CanvasTexture>;
  private currentMouth: HeroMouthState = 'neutral';

  private torsoMat = new THREE.MeshLambertMaterial({ color: 0x263259 });
  private pantsMat = new THREE.MeshLambertMaterial({ color: 0x1b2442 });
  private capeMat = new THREE.MeshLambertMaterial({ color: 0xe63946, side: THREE.DoubleSide });
  private hairMat = new THREE.MeshLambertMaterial({ color: 0x7a3e1d });
  private skinMat = new THREE.MeshLambertMaterial({ color: 0xffcfa4 });
  private bladeMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.cyan });
  private sidekickMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.cyan });

  private runPhase = 0;
  private sidekickPhase = 0;

  constructor(initialChar: CharacterDef, initialSidekick: SidekickDef) {
    this.buildCharacterMesh();
    this.applyCharacter(initialChar);
    this.applySidekick(initialSidekick);
  }

  private buildCharacterMesh(): void {
    // Ground blob shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({
        map: createBlobShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.root.add(shadow);
    this.root.add(this.bodyPivot);

    // Boots & Legs
    const legGeo = new THREE.BoxGeometry(0.36, 0.56, 0.38);
    const shoeGeo = new THREE.BoxGeometry(0.42, 0.24, 0.56);
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x4b2b18 });

    const lLeg = new THREE.Mesh(legGeo, this.pantsMat);
    lLeg.position.y = -0.28;
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.52, 0.08);
    addOutline(lLeg, legGeo, 1.14);
    addOutline(lShoe, shoeGeo, 1.14);
    this.leftLeg.add(lLeg, lShoe);
    this.leftLeg.position.set(-0.24, 0.62, 0);

    const rLeg = new THREE.Mesh(legGeo, this.pantsMat);
    rLeg.position.y = -0.28;
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.52, 0.08);
    addOutline(rLeg, legGeo, 1.14);
    addOutline(rShoe, shoeGeo, 1.14);
    this.rightLeg.add(rLeg, rShoe);
    this.rightLeg.position.set(0.24, 0.62, 0);
    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Torso & Gold-Buckle Belt
    const torsoGeo = new THREE.BoxGeometry(0.96, 0.88, 0.62);
    const torsoMesh = new THREE.Mesh(torsoGeo, this.torsoMat);
    torsoMesh.position.y = 1.06;
    addOutline(torsoMesh, torsoGeo, 1.1);
    this.bodyPivot.add(torsoMesh);

    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.16, 0.66),
      new THREE.MeshLambertMaterial({ color: 0x5a3216 })
    );
    belt.position.y = 0.72;
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.2, 0.7),
      new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold })
    );
    buckle.position.y = 0.72;
    this.bodyPivot.add(belt, buckle);

    // Flowing Cape hinged behind shoulders
    const capeGeo = new THREE.BoxGeometry(1.05, 1.15, 0.08);
    const capeMesh = new THREE.Mesh(capeGeo, this.capeMat);
    capeMesh.position.set(0, -0.56, -0.06);
    addOutline(capeMesh, capeGeo, 1.07);
    this.capePivot.add(capeMesh);
    this.capePivot.position.set(0, 1.46, -0.34);
    this.capePivot.rotation.x = 0.35;
    this.bodyPivot.add(this.capePivot);

    // Arms & Hand Blade (4-point spinning shuriken)
    const armGeo = new THREE.BoxGeometry(0.32, 0.6, 0.32);
    const handGeo = new THREE.BoxGeometry(0.3, 0.24, 0.3);

    const lArm = new THREE.Mesh(armGeo, this.torsoMat);
    lArm.position.y = -0.25;
    addOutline(lArm, armGeo, 1.14);
    const lHand = new THREE.Mesh(handGeo, this.skinMat);
    lHand.position.y = -0.55;
    this.leftArm.add(lArm, lHand);
    this.leftArm.position.set(-0.68, 1.38, 0);

    const rArm = new THREE.Mesh(armGeo, this.torsoMat);
    rArm.position.y = -0.25;
    addOutline(rArm, armGeo, 1.14);
    const rHand = new THREE.Mesh(handGeo, this.skinMat);
    rHand.position.y = -0.55;
    this.rightArm.add(rArm, rHand);
    this.rightArm.position.set(0.68, 1.38, 0);

    // Spinning 4-blade shuriken in right hand
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.22), this.bladeMat);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.82), this.bladeMat);
    this.handBlade.add(bar1, bar2);
    this.handBlade.position.set(0, -0.58, 0.44);
    this.rightArm.add(this.handBlade);

    this.bodyPivot.add(this.leftArm, this.rightArm);

    // Oversized Expressive Head
    this.faceTextures = {
      neutral: createHeroFaceTexture('neutral'),
      determined: createHeroFaceTexture('determined'),
      hurt: createHeroFaceTexture('hurt'),
      happy: createHeroFaceTexture('happy'),
    };
    this.faceMat = new THREE.MeshBasicMaterial({ map: this.faceTextures.neutral });

    const headGeo = new THREE.BoxGeometry(1.38, 1.24, 1.26);
    const headMesh = new THREE.Mesh(headGeo, [
      this.skinMat,
      this.skinMat,
      this.skinMat,
      this.skinMat,
      this.faceMat,
      this.skinMat,
    ]);
    addOutline(headMesh, headGeo, 1.07);
    this.headGroup.add(headMesh);

    // Spiky Anime/Cartoon Hair Tufts
    const spikeGeo = new THREE.ConeGeometry(0.32, 0.7, 5);
    const spikeCoords: Array<[number, number, number, number, number]> = [
      [0, 0.84, 0.1, 0.2, 0],
      [-0.45, 0.78, 0.05, 0.2, 0.45],
      [0.45, 0.78, 0.05, 0.2, -0.45],
      [-0.3, 0.74, -0.35, -0.45, 0.3],
      [0.3, 0.74, -0.35, -0.45, -0.3],
      [0, 0.78, -0.45, -0.65, 0],
      [-0.65, 0.45, -0.1, 0, 0.9],
      [0.65, 0.45, -0.1, 0, -0.9],
    ];
    for (const [x, y, z, rx, rz] of spikeCoords) {
      const tuft = new THREE.Mesh(spikeGeo, this.hairMat);
      tuft.position.set(x, y, z);
      tuft.rotation.set(rx, 0, rz);
      addOutline(tuft, spikeGeo, 1.1);
      this.hairGroup.add(tuft);
    }
    const hairCap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.36, 1.3), this.hairMat);
    hairCap.position.set(0, 0.56, -0.04);
    this.hairGroup.add(hairCap);
    this.headGroup.add(this.hairGroup);

    // Royal Crown accessory (King Buddy)
    const goldMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.rewardGold });
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.58, 0.34, 8), goldMat);
    crownBase.position.y = 0.92;
    this.crownGroup.add(crownBase);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 4), goldMat);
      tip.position.set(Math.cos(a) * 0.46, 1.2, Math.sin(a) * 0.46);
      this.crownGroup.add(tip);
    }
    this.crownGroup.visible = false;
    this.headGroup.add(this.crownGroup);

    // Cute Frog Hoodie accessory (Frog Buddy)
    const frogMat = new THREE.MeshLambertMaterial({ color: TOKENS.hex.actionGreen });
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.38), frogMat);
    hood.position.set(0, 0.58, -0.02);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eyeL.position.set(-0.46, 0.9, 0.35);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.46;
    const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0x0b0f26 }));
    pupilL.position.set(-0.46, 0.92, 0.54);
    const pupilR = pupilL.clone();
    pupilR.position.x = 0.46;
    this.frogHoodGroup.add(hood, eyeL, eyeR, pupilL, pupilR);
    this.frogHoodGroup.visible = false;
    this.headGroup.add(this.frogHoodGroup);

    this.headGroup.position.set(0, 2.15, 0);
    this.bodyPivot.add(this.headGroup);

    // Orbiting Floating Sidekick Pet!
    const petBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), this.sidekickMat);
    addOutline(petBody, new THREE.BoxGeometry(0.65, 0.55, 0.65), 1.12);
    const petEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    petEyeL.position.set(-0.16, 0.08, 0.33);
    const petEyeR = petEyeL.clone();
    petEyeR.position.x = 0.16;
    this.sidekickGroup.add(petBody, petEyeL, petEyeR);
    this.root.add(this.sidekickGroup);
  }

  public applyCharacter(char: CharacterDef): void {
    this.torsoMat.color.setHex(char.shirtColor);
    this.pantsMat.color.setHex(char.pantsColor);
    this.capeMat.color.setHex(char.capeColor);
    this.hairMat.color.setHex(char.hairColor);
    this.skinMat.color.setHex(char.skinColor);

    this.crownGroup.visible = Boolean(char.hasCrown);
    this.frogHoodGroup.visible = Boolean(char.isFrog);
    this.hairGroup.visible = !char.isFrog;

    const skinHex = '#' + char.skinColor.toString(16).padStart(6, '0');
    const browHex = '#' + char.hairColor.toString(16).padStart(6, '0');
    this.faceTextures = {
      neutral: createHeroFaceTexture('neutral', skinHex, browHex),
      determined: createHeroFaceTexture('determined', skinHex, browHex),
      hurt: createHeroFaceTexture('hurt', skinHex, browHex),
      happy: createHeroFaceTexture('happy', skinHex, browHex),
    };
    this.faceMat.map = this.faceTextures[this.currentMouth];
    this.faceMat.needsUpdate = true;
  }

  public applyWeaponColor(colorHex: number): void {
    this.bladeMat.color.setHex(colorHex);
  }

  public applySidekick(sk: SidekickDef): void {
    this.sidekickMat.color.setHex(sk.colorHex);
  }

  public setMouth(state: HeroMouthState): void {
    if (this.currentMouth === state) return;
    this.currentMouth = state;
    this.faceMat.map = this.faceTextures[state];
    this.faceMat.needsUpdate = true;
  }

  public updateAnimation(
    dt: number,
    moveRatio: number,
    throwTimer: number,
    hurtFlash: number,
    happyTimer: number,
    dashing: boolean
  ): void {
    if (hurtFlash > 0) {
      this.setMouth('hurt');
      this.torsoMat.emissive.setHex(0xffffff);
      this.torsoMat.emissiveIntensity = 0.75;
    } else if (happyTimer > 0) {
      this.setMouth('happy');
      this.torsoMat.emissive.setHex(0x000000);
      this.torsoMat.emissiveIntensity = 0;
    } else if (throwTimer > 0 || dashing) {
      this.setMouth('determined');
      this.torsoMat.emissive.setHex(0x000000);
      this.torsoMat.emissiveIntensity = 0;
    } else {
      this.setMouth('neutral');
      this.torsoMat.emissive.setHex(0x000000);
      this.torsoMat.emissiveIntensity = 0;
    }

    if (moveRatio > 0.05 || dashing) {
      const spd = dashing ? 1.8 : 1.0;
      this.runPhase += dt * 13 * Math.max(0.5, moveRatio) * spd;
      const swing = Math.sin(this.runPhase) * 0.8;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.85;
      this.rightArm.rotation.x = swing * 0.85;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.runPhase)) * 0.2;
      this.bodyPivot.rotation.x = dashing ? 0.34 : 0.16 * moveRatio;
      // Billowing cape while running/dashing!
      this.capePivot.rotation.x = 0.68 + Math.sin(this.runPhase * 1.4) * 0.2 + (dashing ? 0.4 : 0);
    } else {
      this.runPhase += dt * 2.8;
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.leftArm.rotation.x *= 0.82;
      this.rightArm.rotation.x *= 0.82;
      this.bodyPivot.position.y = Math.sin(this.runPhase) * 0.06;
      this.bodyPivot.rotation.x *= 0.85;
      this.capePivot.rotation.x = 0.28 + Math.sin(this.runPhase) * 0.07;
    }

    if (throwTimer > 0) {
      const p = Math.min(1, throwTimer / 0.16);
      this.rightArm.rotation.x = -1.45 * p;
      this.bodyPivot.scale.set(1 + p * 0.09, 1 - p * 0.09, 1 + p * 0.09);
    } else {
      this.bodyPivot.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 14));
    }

    if (happyTimer > 0) {
      this.bodyPivot.position.y += Math.abs(Math.sin(happyTimer * 12)) * 0.42;
    }

    this.handBlade.rotation.y += dt * 14;

    // Orbiting sidekick companion
    this.sidekickPhase += dt * 2.5;
    this.sidekickGroup.position.set(
      -1.45 + Math.cos(this.sidekickPhase) * 0.25,
      1.95 + Math.sin(this.sidekickPhase * 2) * 0.22,
      -0.6 + Math.sin(this.sidekickPhase) * 0.25
    );
    this.sidekickGroup.rotation.y = this.bodyPivot.rotation.y;
  }
}
