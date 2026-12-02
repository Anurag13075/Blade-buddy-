import * as THREE from 'three';
import { TOKENS } from '../config/tokens';
import { createBlobShadowTexture } from '../world/ProceduralTextures';

function addOutline(parent: THREE.Object3D, geo: THREE.BufferGeometry, scale = 1.08): void {
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: TOKENS.hex.outline, side: THREE.BackSide })
  );
  m.scale.setScalar(scale);
  parent.add(m);
}

/**
 * Articulated 3D Dragon Boss with flapping wings, horned snout, glowing eyes,
 * spiked tail, hit-flash, and blob shadow.
 */
export class DragonBossRig {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  private leftWing = new THREE.Group();
  private rightWing = new THREE.Group();
  private tailGroup = new THREE.Group();
  private headGroup = new THREE.Group();

  private primaryMat = new THREE.MeshLambertMaterial({ color: 0xe63946 });
  private bellyMat = new THREE.MeshLambertMaterial({ color: 0xffd23f });
  private wingMat = new THREE.MeshLambertMaterial({ color: 0xff9f1c, side: THREE.DoubleSide });
  private hornMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  private phase = 0;

  constructor() {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 6.2),
      new THREE.MeshBasicMaterial({
        map: createBlobShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    this.root.add(shadow);
    this.root.add(this.bodyPivot);

    // Armored Torso & Belly
    const bodyGeo = new THREE.BoxGeometry(2.6, 2.2, 3.8);
    const body = new THREE.Mesh(bodyGeo, this.primaryMat);
    body.position.y = 2.6;
    addOutline(body, bodyGeo, 1.07);
    this.bodyPivot.add(body);

    const bellyGeo = new THREE.BoxGeometry(2.1, 1.3, 3.4);
    const belly = new THREE.Mesh(bellyGeo, this.bellyMat);
    belly.position.set(0, 2.1, 0.25);
    this.bodyPivot.add(belly);

    // Neck & Horned Dragon Head
    const neckGeo = new THREE.BoxGeometry(1.5, 1.6, 1.5);
    const neck = new THREE.Mesh(neckGeo, this.primaryMat);
    neck.position.set(0, 3.8, 1.7);
    neck.rotation.x = 0.35;
    addOutline(neck, neckGeo, 1.08);
    this.bodyPivot.add(neck);

    const snoutGeo = new THREE.BoxGeometry(1.9, 1.35, 2.3);
    const snout = new THREE.Mesh(snoutGeo, this.primaryMat);
    addOutline(snout, snoutGeo, 1.07);
    this.headGroup.add(snout);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 2.0), this.bellyMat);
    jaw.position.set(0, -0.65, 0.1);
    this.headGroup.add(jaw);

    // Glowing Golden Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.2), eyeMat);
    eyeL.position.set(-0.72, 0.25, 1.12);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.72;
    this.headGroup.add(eyeL, eyeR);

    // Curved Horns
    const hornGeo = new THREE.ConeGeometry(0.28, 1.4, 5);
    const hL = new THREE.Mesh(hornGeo, this.hornMat);
    hL.position.set(-0.62, 1.05, -0.5);
    hL.rotation.set(-0.5, 0, 0.3);
    const hR = hL.clone();
    hR.position.x = 0.62;
    hR.rotation.z = -0.3;
    this.headGroup.add(hL, hR);

    this.headGroup.position.set(0, 4.7, 2.55);
    this.bodyPivot.add(this.headGroup);

    // Articulated Flapping Wings
    const wingFrameGeo = new THREE.BoxGeometry(4.4, 0.2, 2.6);
    const wingTipGeo = new THREE.BoxGeometry(2.6, 0.16, 1.8);

    const lwMain = new THREE.Mesh(wingFrameGeo, this.wingMat);
    lwMain.position.set(-2.3, 0, -0.2);
    addOutline(lwMain, wingFrameGeo, 1.06);
    const lwTip = new THREE.Mesh(wingTipGeo, this.primaryMat);
    lwTip.position.set(-5.0, -0.2, -0.4);
    lwTip.rotation.z = 0.25;
    this.leftWing.add(lwMain, lwTip);
    this.leftWing.position.set(-1.1, 3.4, 0.2);

    const rwMain = new THREE.Mesh(wingFrameGeo, this.wingMat);
    rwMain.position.set(2.3, 0, -0.2);
    addOutline(rwMain, wingFrameGeo, 1.06);
    const rwTip = new THREE.Mesh(wingTipGeo, this.primaryMat);
    rwTip.position.set(5.0, -0.2, -0.4);
    rwTip.rotation.z = -0.25;
    this.rightWing.add(rwMain, rwTip);
    this.rightWing.position.set(1.1, 3.4, 0.2);

    this.bodyPivot.add(this.leftWing, this.rightWing);

    // Spiked Tail
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 2.2), this.primaryMat);
    t1.position.set(0, 0, -1.2);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 2.0), this.primaryMat);
    t2.position.set(0, 0.15, -3.0);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), this.hornMat);
    spike.position.set(0, 0.65, -3.8);
    spike.rotation.x = -0.6;
    this.tailGroup.add(t1, t2, spike);
    this.tailGroup.position.set(0, 2.1, -1.8);
    this.bodyPivot.add(this.tailGroup);
  }

  public setColors(primaryHex: number, bellyHex: number): void {
    this.primaryMat.color.setHex(primaryHex);
    this.bellyMat.color.setHex(bellyHex);
  }

  public update(dt: number, flashTimer: number, roaring: boolean): void {
    this.phase += dt * (roaring ? 9.5 : 5.5);
    const flap = Math.sin(this.phase) * 0.48;
    this.leftWing.rotation.z = flap + 0.15;
    this.rightWing.rotation.z = -flap - 0.15;
    this.bodyPivot.position.y = Math.sin(this.phase) * 0.45 + 0.55;
    this.tailGroup.rotation.y = Math.sin(this.phase * 0.8) * 0.35;
    this.headGroup.rotation.x = roaring ? -0.35 : Math.sin(this.phase * 0.6) * 0.1;

    if (flashTimer > 0) {
      this.primaryMat.emissive.setHex(0xffffff);
      this.primaryMat.emissiveIntensity = 0.85;
    } else {
      this.primaryMat.emissive.setHex(0x000000);
      this.primaryMat.emissiveIntensity = 0;
    }
  }
}
