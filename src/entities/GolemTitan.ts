import * as THREE from 'three';
import { TOKENS } from '../config/tokens';
import {
  createBlobShadowTexture,
  createGolemFaceTexture,
} from '../world/ProceduralTextures';

function addOutline(parent: THREE.Object3D, geo: THREE.BufferGeometry, scale = 1.07): void {
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide })
  );
  m.scale.setScalar(scale);
  parent.add(m);
}

/**
 * Towering Articulated 3D Mossy Stone Golem matching the poster keyart:
 * Chiseled grey stone chest & blocky shoulders, green moss patches, heavy fists,
 * glowing purple eyes, swinging arms & legs, hit-flash, and heavy ground-slam punch!
 */
export class GolemTitanRig {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private headGroup = new THREE.Group();

  private stoneMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  private darkStoneMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  private mossMat = new THREE.MeshLambertMaterial({ color: 0x65a30d });
  private eyeMat = new THREE.MeshBasicMaterial({ color: 0xd946ef });

  private walkPhase = 0;

  constructor(scale = 1.0) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 4.8),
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

    // Blocky Legs
    const legGeo = new THREE.BoxGeometry(0.95, 1.35, 1.0);
    const lLegMesh = new THREE.Mesh(legGeo, this.darkStoneMat);
    lLegMesh.position.y = -0.68;
    addOutline(lLegMesh, legGeo, 1.09);
    this.leftLeg.add(lLegMesh);
    this.leftLeg.position.set(-0.78, 1.38, 0);

    const rLegMesh = new THREE.Mesh(legGeo, this.darkStoneMat);
    rLegMesh.position.y = -0.68;
    addOutline(rLegMesh, legGeo, 1.09);
    this.rightLeg.add(rLegMesh);
    this.rightLeg.position.set(0.78, 1.38, 0);
    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Chiseled Torso + Core + Moss Patches
    const torsoGeo = new THREE.BoxGeometry(2.65, 2.15, 1.6);
    const torso = new THREE.Mesh(torsoGeo, this.stoneMat);
    torso.position.y = 2.45;
    addOutline(torso, torsoGeo, 1.07);
    this.bodyPivot.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.1, 1.72), this.darkStoneMat);
    chestPlate.position.set(0, 2.75, 0.06);
    const mossChest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 1.76), this.mossMat);
    mossChest.position.set(-0.55, 3.3, 0.05);
    this.bodyPivot.add(chestPlate, mossChest);

    // Stone Head with Glowing Purple Eyes!
    const headGeo = new THREE.BoxGeometry(1.45, 1.3, 1.3);
    const faceTex = createGolemFaceTexture();
    const headMats = [
      this.stoneMat,
      this.stoneMat,
      this.mossMat,
      this.darkStoneMat,
      new THREE.MeshBasicMaterial({ map: faceTex }),
      this.stoneMat,
    ];
    const headMesh = new THREE.Mesh(headGeo, headMats);
    addOutline(headMesh, headGeo, 1.08);
    const eyeGlowL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.14), this.eyeMat);
    eyeGlowL.position.set(-0.32, 0.14, 0.64);
    const eyeGlowR = eyeGlowL.clone();
    eyeGlowR.position.x = 0.32;
    this.headGroup.add(headMesh, eyeGlowL, eyeGlowR);
    this.headGroup.position.set(0, 3.85, 0.15);
    this.bodyPivot.add(this.headGroup);

    // Massive Shoulder Boulders & Heavy Swinging Fists
    const shoulderGeo = new THREE.BoxGeometry(1.15, 1.0, 1.15);
    const armGeo = new THREE.BoxGeometry(1.05, 1.85, 1.05);

    const buildArm = (pivot: THREE.Group, side: number) => {
      const sh = new THREE.Mesh(shoulderGeo, this.stoneMat);
      sh.position.set(0, 0, 0);
      addOutline(sh, shoulderGeo, 1.08);
      const mossCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), this.mossMat);
      mossCap.position.set(0, 0.45, 0);
      const fist = new THREE.Mesh(armGeo, this.darkStoneMat);
      fist.position.set(side * 0.05, -1.25, 0.15);
      addOutline(fist, armGeo, 1.08);
      pivot.add(sh, mossCap, fist);
      pivot.position.set(side * 1.92, 3.1, 0);
    };

    buildArm(this.leftArm, -1);
    buildArm(this.rightArm, 1);
    this.bodyPivot.add(this.leftArm, this.rightArm);

    this.root.scale.setScalar(scale);
  }

  public setTheme(stoneHex: number, mossHex: number, eyeHex: number): void {
    this.stoneMat.color.setHex(stoneHex);
    this.mossMat.color.setHex(mossHex);
    this.eyeMat.color.setHex(eyeHex);
  }

  public update(dt: number, flashTimer: number, slamAnimTimer: number): void {
    this.walkPhase += dt * 6.5;
    const swing = Math.sin(this.walkPhase);

    this.leftLeg.rotation.x = swing * 0.45;
    this.rightLeg.rotation.x = -swing * 0.45;

    if (slamAnimTimer > 0) {
      this.leftArm.rotation.x = -1.6;
      this.rightArm.rotation.x = -1.6;
      this.bodyPivot.position.y = 0.45;
    } else {
      this.leftArm.rotation.x = -swing * 0.42;
      this.rightArm.rotation.x = swing * 0.42;
      this.bodyPivot.position.y = Math.abs(swing) * 0.16;
    }

    if (flashTimer > 0) {
      this.stoneMat.emissive.setHex(0xffffff);
      this.stoneMat.emissiveIntensity = 0.85;
    } else {
      this.stoneMat.emissive.setHex(0x000000);
      this.stoneMat.emissiveIntensity = 0;
    }
  }
}
