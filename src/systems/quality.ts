import { QualityTier } from '../config/gameConfig';

export class QualityScaler {
  private mode: 'auto' | QualityTier = 'auto';
  private activeTier: QualityTier = 'high';
  private avgFrameMs = 16.6;
  private cooldown = 0;

  public setMode(mode: 'auto' | QualityTier): void {
    this.mode = mode;
    if (mode !== 'auto') this.activeTier = mode;
  }

  public getTier(): QualityTier {
    return this.activeTier;
  }

  public recordFrame(deltaMs: number): void {
    if (this.mode !== 'auto') {
      this.activeTier = this.mode;
      return;
    }

    const clamped = Math.min(deltaMs, 60);
    this.avgFrameMs = this.avgFrameMs * 0.94 + clamped * 0.06;

    if (this.cooldown > 0) {
      this.cooldown -= clamped / 1000;
      return;
    }

    if (this.avgFrameMs > 24 && this.activeTier === 'high') {
      this.activeTier = 'balanced';
      this.cooldown = 4;
    } else if (this.avgFrameMs > 28 && this.activeTier === 'balanced') {
      this.activeTier = 'low';
      this.cooldown = 6;
    } else if (this.avgFrameMs < 17.4 && this.activeTier === 'low') {
      this.activeTier = 'balanced';
      this.cooldown = 6;
    } else if (this.avgFrameMs < 16.8 && this.activeTier === 'balanced') {
      this.activeTier = 'high';
      this.cooldown = 6;
    }
  }

  public getParticleMultiplier(): number {
    if (this.activeTier === 'low') return 0.4;
    if (this.activeTier === 'balanced') return 0.7;
    return 1.0;
  }
}

export const qualityScaler = new QualityScaler();
