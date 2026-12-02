/**
 * Thin adapter around the CrazyGames HTML5 SDK v3.
 * Matches https://docs.crazygames.com/sdk/intro/ exact method signatures.
 * Safely degrades to localStorage + standalone behavior when SDK is unavailable or 'disabled'.
 */

export type SdkEnvironment = 'local' | 'crazygames' | 'disabled';
export type DeviceType = 'desktop' | 'tablet' | 'mobile';
export type AdType = 'midgame' | 'rewarded';

export interface CrazyGamesSettings {
  disableChat: boolean;
  muteAudio: boolean;
}

export interface CrazyGamesSystemInfo {
  countryCode?: string;
  locale?: string;
  device: {
    type: DeviceType;
  };
}

export interface AdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: { code: string; message: string }) => void;
}

interface RawCrazyGamesSDK {
  environment: SdkEnvironment;
  init: () => Promise<void>;
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    settings: CrazyGamesSettings;
    addSettingsChangeListener: (cb: (settings: CrazyGamesSettings) => void) => void;
    removeSettingsChangeListener: (cb: (settings: CrazyGamesSettings) => void) => void;
  };
  data: {
    clear: () => void;
    getItem: (key: string) => string | null;
    removeItem: (key: string) => void;
    setItem: (key: string, value: string) => void;
  };
  user: {
    systemInfo?: CrazyGamesSystemInfo;
    isUserAccountAvailable?: boolean;
  };
  ad: {
    requestAd: (type: AdType, callbacks: AdCallbacks) => void;
    hasAdblock: () => Promise<boolean>;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: RawCrazyGamesSDK;
    };
  }
}

const LOCAL_STORAGE_PREFIX = 'blade_buddy_';

class CrazyGamesAdapter {
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private gameplayActive = false;
  private loadingStarted = false;
  private loadingStopped = false;
  private muteListeners = new Set<(muted: boolean) => void>();

  public async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const sdk = this.getUsableSdk();
      if (!sdk) {
        this.initialized = true;
        return;
      }

      try {
        await sdk.init();
        sdk.game.addSettingsChangeListener((settings) => {
          for (const listener of this.muteListeners) {
            listener(Boolean(settings.muteAudio));
          }
        });
      } catch (err) {
        // Standalone fallback if blocked or offline
        console.warn('[CrazyGamesAdapter] init fallback:', err);
      } finally {
        this.initialized = true;
      }
    })();

    return this.initPromise;
  }

  public getEnvironment(): SdkEnvironment {
    return window.CrazyGames?.SDK?.environment ?? 'disabled';
  }

  private getUsableSdk(): RawCrazyGamesSDK | null {
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return null;
    if (sdk.environment === 'disabled') return null;
    return sdk;
  }

  public loadingStart(): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.loadingStart();
    } catch {
      // Ignore in standalone
    }
  }

  public loadingStop(): void {
    if (this.loadingStopped) return;
    this.loadingStopped = true;
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.loadingStop();
    } catch {
      // Ignore in standalone
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.gameplayStart();
    } catch {
      // Ignore
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.gameplayStop();
    } catch {
      // Ignore
    }
  }

  public happytime(): void {
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return;
    try {
      sdk.game.happytime();
    } catch {
      // Ignore
    }
  }

  public isAudioMutedByPlatform(): boolean {
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) return false;
    try {
      return Boolean(sdk.game.settings?.muteAudio);
    } catch {
      return false;
    }
  }

  public onPlatformMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  /**
   * Device detection strictly via CrazyGames SDK systemInfo (never ontouchstart/maxTouchPoints).
   * Falls back to 'desktop' when standalone.
   */
  public getDeviceType(): DeviceType {
    const sdk = this.getUsableSdk();
    const type = sdk?.user?.systemInfo?.device?.type;
    if (type === 'mobile' || type === 'tablet' || type === 'desktop') {
      return type;
    }
    return 'desktop';
  }

  public getItem(key: string): string | null {
    const sdk = this.getUsableSdk();
    if (sdk && this.initialized) {
      try {
        return sdk.data.getItem(key);
      } catch {
        // Fallback to localStorage if dataModuleDisabled
      }
    }
    try {
      return window.localStorage.getItem(LOCAL_STORAGE_PREFIX + key);
    } catch {
      return null;
    }
  }

  public setItem(key: string, value: string): void {
    const sdk = this.getUsableSdk();
    if (sdk && this.initialized) {
      try {
        sdk.data.setItem(key, value);
        return;
      } catch {
        // Fallback to localStorage if dataModuleDisabled or quota issue
      }
    }
    try {
      window.localStorage.setItem(LOCAL_STORAGE_PREFIX + key, value);
    } catch {
      // Ignore storage quota restrictions
    }
  }

  public removeItem(key: string): void {
    const sdk = this.getUsableSdk();
    if (sdk && this.initialized) {
      try {
        sdk.data.removeItem(key);
        return;
      } catch {
        // Fallback
      }
    }
    try {
      window.localStorage.removeItem(LOCAL_STORAGE_PREFIX + key);
    } catch {
      // Ignore
    }
  }

  /**
   * Ad hook prepared for Full Launch.
   * Per Basic Launch rules, ads are NOT triggered during Basic Launch submission;
   * callers should only invoke this once Full Launch ad integration is enabled.
   */
  public requestAdHook(type: AdType, callbacks: AdCallbacks): void {
    const sdk = this.getUsableSdk();
    if (!sdk || !this.initialized) {
      callbacks.adError?.({ code: 'adsDisabled', message: 'Ads disabled in current mode' });
      return;
    }
    try {
      sdk.ad.requestAd(type, callbacks);
    } catch (err) {
      callbacks.adError?.({
        code: 'other',
        message: err instanceof Error ? err.message : 'Ad request failed',
      });
    }
  }
}

export const crazyGames = new CrazyGamesAdapter();
