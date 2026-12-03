import * as THREE from 'three';
import { BiomeDef, DAY_NIGHT_CONFIG, WeatherKind } from '../config/worldConfig';

export type DayPeriod = 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';

interface WeatherParticle {
  ox: number;
  oy: number;
  oz: number;
  speed: number;
  phase: number;
}

const WEATHER_COUNT = 110;

/**
 * Manages the 12-minute Day/Night cycle, player Lantern glow at night,
 * and zero-allocation pooled InstancedMesh weather particles per biome.
 */
export class AtmosphereSystem {
  private dayPhase: number = DAY_NIGHT_CONFIG.initialPhase;
  private lanternLight!: THREE.PointLight;
  private weatherMesh!: THREE.InstancedMesh;
  private weatherDrops: WeatherParticle[] = [];
  private activeWeather: WeatherKind = 'rain';

  private topColorScratch = new THREE.Color();
  private bottomColorScratch = new THREE.Color();
  private nightTopColor = new THREE.Color('#090D24');
  private nightBottomColor = new THREE.Color('#1D1746');
  private duskTopColor = new THREE.Color('#4C1D95');
  private duskBottomColor = new THREE.Color('#FB923C');
  private dawnTopColor = new THREE.Color('#38BDF8');
  private dawnBottomColor = new THREE.Color('#FDE68A');

  private dummyObj = new THREE.Object3D();
  private weatherColorScratch = new THREE.Color();

  public mount(scene: THREE.Scene): void {
    this.lanternLight = new THREE.PointLight(0xffcf56, 0, 22, 1.5);
    this.lanternLight.position.set(0, 3.2, 0);
    scene.add(this.lanternLight);

    const dropGeo = new THREE.BoxGeometry(0.11, 0.42, 0.11);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
    });
    this.weatherMesh = new THREE.InstancedMesh(dropGeo, dropMat, WEATHER_COUNT);
    this.weatherMesh.frustumCulled = false;
    this.weatherMesh.count = WEATHER_COUNT;
    scene.add(this.weatherMesh);

    for (let i = 0; i < WEATHER_COUNT; i++) {
      this.weatherDrops.push({
        ox: (Math.random() - 0.5) * 44,
        oy: Math.random() * 18,
        oz: (Math.random() - 0.5) * 44,
        speed: 0.75 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public setPhase(phase: number): void {
    this.dayPhase = ((phase % 1) + 1) % 1;
  }

  public getPhase(): number {
    return this.dayPhase;
  }

  public getPeriod(): DayPeriod {
    const p = this.dayPhase;
    if (p < 0.16) return 'DAWN';
    if (p < 0.56) return 'DAY';
    if (p < DAY_NIGHT_CONFIG.nightStartPhase) return 'DUSK';
    if (p < DAY_NIGHT_CONFIG.nightEndPhase) return 'NIGHT';
    return 'DAWN';
  }

  public isNight(): boolean {
    return (
      this.dayPhase >= DAY_NIGHT_CONFIG.nightStartPhase &&
      this.dayPhase <= DAY_NIGHT_CONFIG.nightEndPhase
    );
  }

  public update(
    dt: number,
    biome: BiomeDef,
    isExterior: boolean,
    heroX: number,
    heroZ: number,
    refs: {
      skyMat: THREE.ShaderMaterial;
      hemi: THREE.HemisphereLight;
      sun: THREE.DirectionalLight;
      fog: THREE.Fog | null;
    }
  ): void {
    this.dayPhase = (this.dayPhase + dt / DAY_NIGHT_CONFIG.cycleDurationSec) % 1;

    if (!isExterior) {
      this.lanternLight.intensity = 0;
      this.weatherMesh.visible = false;
      return;
    }

    // Compute smooth daylight weight (1 = full noon, 0 = midnight)
    const p = this.dayPhase;
    let daylight = 1;
    let duskBlend = 0;
    let dawnBlend = 0;
    if (p < 0.16) {
      dawnBlend = 1 - p / 0.16;
      daylight = 0.4 + 0.6 * (p / 0.16);
    } else if (p < 0.56) {
      daylight = 1;
    } else if (p < DAY_NIGHT_CONFIG.nightStartPhase) {
      const t = (p - 0.56) / (DAY_NIGHT_CONFIG.nightStartPhase - 0.56);
      duskBlend = Math.sin(t * Math.PI);
      daylight = 1 - t * 0.85;
    } else if (p < DAY_NIGHT_CONFIG.nightEndPhase) {
      daylight = 0.15;
    } else {
      const t = (p - DAY_NIGHT_CONFIG.nightEndPhase) / (1 - DAY_NIGHT_CONFIG.nightEndPhase);
      dawnBlend = t * 0.8;
      daylight = 0.15 + t * 0.25;
    }

    this.topColorScratch.set(biome.skyTop);
    this.bottomColorScratch.set(biome.skyBottom);

    this.topColorScratch.lerp(this.nightTopColor, 1 - daylight);
    this.bottomColorScratch.lerp(this.nightBottomColor, 1 - daylight);

    if (duskBlend > 0.01) {
      this.topColorScratch.lerp(this.duskTopColor, duskBlend * 0.55);
      this.bottomColorScratch.lerp(this.duskBottomColor, duskBlend * 0.65);
    }
    if (dawnBlend > 0.01) {
      this.topColorScratch.lerp(this.dawnTopColor, dawnBlend * 0.35);
      this.bottomColorScratch.lerp(this.dawnBottomColor, dawnBlend * 0.5);
    }

    (refs.skyMat.uniforms['topColor']!.value as THREE.Color).copy(this.topColorScratch);
    (refs.skyMat.uniforms['bottomColor']!.value as THREE.Color).copy(this.bottomColorScratch);
    if (refs.fog) {
      refs.fog.color.copy(this.bottomColorScratch);
    }

    refs.hemi.intensity = 0.68 + daylight * 0.68;
    refs.sun.intensity = 0.35 + daylight * 1.15;
    const sunAngle = p * Math.PI * 2;
    refs.sun.position.set(Math.cos(sunAngle) * 44, 18 + Math.max(-6, Math.sin(sunAngle) * 46), 28);

    // Player Lantern lights up cleanly during Dusk & Night
    const nightGlow = Math.max(0, 1 - daylight * 1.5);
    this.lanternLight.position.set(heroX, 3.0, heroZ);
    this.lanternLight.intensity = nightGlow > 0.05 ? 1.8 * nightGlow : 0;

    // Soft biome weather particles around the hero (single InstancedMesh draw call)
    this.activeWeather = biome.weather;
    this.weatherMesh.visible = true;
    const isAsh = this.activeWeather === 'ash';
    const isSugar = this.activeWeather === 'sugar';
    this.weatherColorScratch.setHex(isAsh ? 0xff7b29 : isSugar ? 0xf9a8d4 : 0xbae6fd);
    (this.weatherMesh.material as THREE.MeshBasicMaterial).color.copy(this.weatherColorScratch);

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const d = this.weatherDrops[i]!;
      if (isAsh) {
        d.oy += dt * 3.4 * d.speed;
        d.ox += Math.sin(d.phase + d.oy * 0.4) * dt * 1.6;
        if (d.oy > 16) d.oy = 0.2;
      } else if (isSugar) {
        d.oy -= dt * 2.8 * d.speed;
        d.ox += Math.cos(d.phase + d.oy * 0.35) * dt * 1.4;
        if (d.oy < 0.2) d.oy = 16;
      } else {
        d.oy -= dt * 14.5 * d.speed;
        if (d.oy < 0.2) d.oy = 16;
      }
      if (d.ox > 22) d.ox = -22;
      if (d.ox < -22) d.ox = 22;

      this.dummyObj.position.set(heroX + d.ox, d.oy, heroZ + d.oz);
      this.dummyObj.rotation.set(0, d.phase, isAsh || isSugar ? d.oy * 0.3 : 0.14);
      if (isAsh) {
        this.dummyObj.scale.set(1.25, 0.32, 1.25);
      } else if (isSugar) {
        this.dummyObj.scale.set(1.35, 0.35, 1.35);
      } else {
        this.dummyObj.scale.set(0.55, 1.45, 0.55);
      }
      this.dummyObj.updateMatrix();
      this.weatherMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.weatherMesh.instanceMatrix.needsUpdate = true;
  }
}
