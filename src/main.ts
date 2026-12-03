import { BladeBuddyGame } from './scenes/BladeBuddyGame';
import { crazyGames } from './sdk/crazyGames';
import { audioSystem } from './systems/audio';
import { inputManager } from './systems/input';
import { qualityScaler } from './systems/quality';
import { saveSystem } from './systems/save';
import { HudOverlay } from './ui/HudOverlay';
import './ui/hud.css';

function setBootProgress(pct: number, text: string): void {
  const fill = document.getElementById('boot-bar-fill');
  const status = document.getElementById('boot-status');
  const pctEl = document.getElementById('boot-pct');
  if (fill) fill.style.width = `${pct}%`;
  if (status) status.textContent = text;
  if (pctEl) pctEl.textContent = `${pct}%`;
}

async function bootstrap(): Promise<void> {
  const root = document.getElementById('game-root');
  if (!root) return;

  setBootProgress(45, 'LOADING THE WORLD...');
  await crazyGames.init();
  crazyGames.loadingStart();

  setBootProgress(75, 'LOADING THE WORLD...');
  const save = saveSystem.load();
  qualityScaler.setMode(save.settings.qualityMode);
  audioSystem.initFromSettings(
    save.settings.muted,
    save.settings.sfxVolume,
    save.settings.musicVolume,
    crazyGames.isAudioMutedByPlatform()
  );

  let hud: HudOverlay | null = null;
  let game: BladeBuddyGame;
  try {
    game = new BladeBuddyGame(root, (snap) => {
      hud?.update(snap);
    });
  } catch (err) {
    console.error('[BLADE BUDDY] WebGL init failed:', err);
    crazyGames.loadingStop();
    const loader = document.getElementById('boot-loader');
    if (loader) loader.remove();
    const fallback = document.createElement('div');
    fallback.style.cssText =
      'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#141B3A;color:#fff;padding:24px;text-align:center;font-family:sans-serif;';
    fallback.innerHTML =
      '<h2 style="color:#FFD23F;">WebGL Graphics Required</h2><p>Please enable hardware acceleration in your browser or reload the page to play BLADE BUDDY.</p>';
    root.appendChild(fallback);
    return;
  }

  crazyGames.onPlatformMuteChange((muted) => {
    audioSystem.setPlatformMuted(muted);
    hud?.refreshMuteIcon();
  });

  hud = new HudOverlay(root, {
    onPauseToggle: () => game.togglePause(),
    onRestart: () => game.resetRun(),
    onMuteToggle: () => {
      const next = !saveSystem.get().settings.muted;
      audioSystem.setUserMuted(next);
      saveSystem.setSettings({ muted: next });
      hud?.refreshMuteIcon();
    },
    onPickPerk: (idx) => game.pickPerk(idx),
    onRerollPerk: () => game.rerollPerks(),
    onDashClick: () => inputManager.queueDash(),
    onSuperClick: () => inputManager.queueSuper(),
    onCycloneClick: () => inputManager.queueCyclone(),
    onEatFood: () => game.eatBestFood(),
    onBuyFood: (id) => game.buyAndStoreFood(id),
    onSpinWheel: (useCoins) => game.spinLuckyWheel(useCoins),
    onAscendHero: () => game.ascendHero(),
    onSpireClimb: () => game.climbNextSpireFloor(),
    onSpireCashOut: () => game.cashOutSpire(),
    onSpireEnter: () => game.enterSpireFloor(1),
    onAppearanceChanged: () => game.applyEquippedLook(),
    onZoneSwitch: (zoneId) => game.switchZone(zoneId),
    onFastTravel: (wpId) => game.fastTravelToWaypoint(wpId),
    onSetPin: (pin) => game.setCustomPin(pin),
  });

  inputManager.attach(game.getCanvas(), {
    onPauseToggle: () => game.togglePause(),
    onMuteToggle: () => {
      const next = !saveSystem.get().settings.muted;
      audioSystem.setUserMuted(next);
      saveSystem.setSettings({ muted: next });
      hud?.refreshMuteIcon();
    },
    onOpenPerks: () => hud?.openModal('perks'),
    onOpenWardrobe: () => hud?.openModal('wardrobe'),
    onOpenForge: () => hud?.openModal('forge'),
    onOpenLucky: () => hud?.openModal('lucky'),
    onOpenMap: () => hud?.toggleMapModal(),
    onEatFood: () => game.eatBestFood(),
    onPickPerk: (idx) => game.pickPerk(idx),
    onRerollPerk: () => game.rerollPerks(),
    onAutoBlurPause: () => {
      if (game.getState() === 'playing') {
        game.togglePause(true);
      }
    },
    onUserGesture: () => {
      audioSystem.unlock();
    },
  });

  setBootProgress(100, 'READY!');
  game.start();

  const loader = document.getElementById('boot-loader');
  if (loader) {
    window.setTimeout(() => {
      loader.classList.add('hidden');
      window.setTimeout(() => loader.remove(), 300);
    }, 350);
  }
  crazyGames.loadingStop();
}

void bootstrap();
