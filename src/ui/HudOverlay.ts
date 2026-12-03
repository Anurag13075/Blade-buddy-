import {
  BLADE_WEAPONS,
  CHARACTERS,
  DAILY_REWARD_DAYS,
  ENCHANT_DEFS,
  FOODS,
  FoodTypeId,
  FORGE_UPGRADES,
  getForgeCost,
  PerkDef,
  QualityTier,
  SIDEKICKS,
  SIM_CONFIG,
  WHEEL_SLICES,
  WheelSliceDef,
  ZONES,
  ZoneId,
} from '../config/gameConfig';
import { HudSnapshot, StationId } from '../scenes/BladeBuddyGame';
import { audioSystem } from '../systems/audio';
import { inputManager } from '../systems/input';
import { qualityScaler } from '../systems/quality';
import { saveSystem } from '../systems/save';
import { ICONS } from './icons';
import { MapFilter, renderWorldMapModalContent } from './WorldMapModal';

export interface HudActions {
  onPauseToggle: () => void;
  onRestart: () => void;
  onMuteToggle: () => void;
  onPickPerk: (index: number) => void;
  onRerollPerk: () => void;
  onDashClick: () => void;
  onSuperClick: () => void;
  onCycloneClick: () => void;
  onEatFood: () => void;
  onBuyFood: (id: FoodTypeId) => boolean;
  onSpinWheel: (useCoins: boolean) => WheelSliceDef | null;
  onAscendHero: () => boolean;
  onSpireClimb: () => void;
  onSpireCashOut: () => void;
  onSpireEnter: () => void;
  onAppearanceChanged: () => void;
  onZoneSwitch: (zoneId: ZoneId) => void;
  onFastTravel: (wpId: string) => boolean;
  onSetPin: (pin: { x: number; z: number } | null) => void;
}

type ActiveModal = 'none' | 'wardrobe' | 'forge' | 'daily' | 'perks' | 'zones' | 'bakery' | 'lucky' | 'settings' | 'map';

export class HudOverlay {
  private root: HTMLElement;
  private actions: HudActions;

  private worldOverlayEl!: HTMLDivElement;
  private screenFxEl!: HTMLDivElement;
  private dmgEls: HTMLDivElement[] = [];
  private hpBarEls: HTMLDivElement[] = [];
  private hpFillEls: HTMLDivElement[] = [];

  private overlayEl!: HTMLDivElement;
  private modalEl!: HTMLDivElement;

  private coinsNumEl!: HTMLSpanElement;
  private gemsNumEl!: HTMLSpanElement;
  private lvLabelEl!: HTMLSpanElement;
  private xpFillEl!: HTMLDivElement;
  private xpNumEl!: HTMLSpanElement;
  private objTextEl!: HTMLSpanElement;
  private bountyTextEl!: HTMLSpanElement;
  private buffPillEl!: HTMLDivElement;
  private buffTextEl!: HTMLSpanElement;
  private comboPillEl!: HTMLDivElement;
  private comboTextEl!: HTMLSpanElement;
  private shrinePillEl!: HTMLDivElement;
  private shrineTextEl!: HTMLSpanElement;
  private dailyDotEl!: HTMLSpanElement;
  private luckyDotEl!: HTMLSpanElement;
  private interactBtnEl!: HTMLButtonElement;
  private interactLabelEl!: HTMLSpanElement;

  private toastEl!: HTMLDivElement;
  private toastTitleEl!: HTMLDivElement;
  private toastBodyEl!: HTMLDivElement;

  private bossWrapEl!: HTMLDivElement;
  private bossNameEl!: HTMLSpanElement;
  private bossFillEl!: HTMLDivElement;
  private bossNumEl!: HTMLSpanElement;

  private zoneLabelEl!: HTMLSpanElement;
  private dayBadgeEl!: HTMLSpanElement;
  private compassBarEl!: HTMLDivElement;
  private compassArrowEl!: HTMLSpanElement;
  private compassLabelEl!: HTMLSpanElement;
  private minimapEl!: HTMLDivElement;
  private outpostWrapEl!: HTMLDivElement;
  private outpostNameEl!: HTMLSpanElement;
  private outpostFillEl!: HTMLDivElement;
  private hpFillEl!: HTMLDivElement;
  private hpNumEl!: HTMLSpanElement;
  private foodCountEl!: HTMLSpanElement;

  private cycloneBtnEl!: HTMLButtonElement;
  private cycloneSweepEl!: HTMLDivElement;
  private cycloneTimerEl!: HTMLSpanElement;
  private superBtnEl!: HTMLButtonElement;
  private superSweepEl!: HTMLDivElement;
  private superTimerEl!: HTMLSpanElement;
  private dashBtnEl!: HTMLButtonElement;
  private dashSweepEl!: HTMLDivElement;
  private dashTimerEl!: HTMLSpanElement;

  private activeModal: ActiveModal = 'none';
  private mapFilter: MapFilter = 'all';
  private wardrobeTab: 'characters' | 'sidekicks' = 'characters';
  private forgeTab: 'weapons' | 'upgrades' | 'enchants' = 'weapons';
  private rewardsTab: 'zones' | 'leaderboard' = 'zones';
  private wheelAngle = 0;
  private wheelSpinning = false;
  private wheelLastPrize = '';
  private nearStationNow: StationId = 'none';
  private lastSnap: HudSnapshot | null = null;
  private lastRunState = '';

  constructor(container: HTMLElement, actions: HudActions) {
    this.root = container;
    this.actions = actions;
    this.buildDom();
  }

  private buildDom(): void {
    this.worldOverlayEl = document.createElement('div');
    this.worldOverlayEl.className = 'bb-world-overlay';

    for (let i = 0; i < SIM_CONFIG.maxEnemies; i++) {
      const bar = document.createElement('div');
      bar.className = 'bb-enemy-hp bb-hidden';
      const fill = document.createElement('div');
      fill.className = 'bb-enemy-hp-fill';
      bar.appendChild(fill);
      this.worldOverlayEl.appendChild(bar);
      this.hpBarEls.push(bar);
      this.hpFillEls.push(fill);
    }

    for (let i = 0; i < SIM_CONFIG.maxDamageNumbers; i++) {
      const el = document.createElement('div');
      el.className = 'bb-dmg-pop bb-hidden';
      this.worldOverlayEl.appendChild(el);
      this.dmgEls.push(el);
    }

    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'bb-overlay';

    this.overlayEl.innerHTML = `
      <!-- Top-Left: Coins, Gems, Level XP, Objective, Food Buff -->
      <div class="bb-top-left bb-interactive">
        <div class="bb-currency-row">
          <div class="bb-pill bb-currency-pill">
            ${ICONS.coin}
            <span class="bb-big-num" data-el="coins-num">0</span>
            <button type="button" class="bb-plus-btn" data-open="forge" title="Open Forge">+</button>
          </div>
          <div class="bb-pill bb-currency-pill">
            ${ICONS.gem}
            <span class="bb-big-num" data-el="gems-num">0</span>
            <button type="button" class="bb-plus-btn" data-open="wardrobe" title="Open Wardrobe">+</button>
          </div>
        </div>

        <div class="bb-pill bb-lv-pill">
          <span class="bb-title-font" style="font-size:15px;" data-el="lv-label">Lv. 1</span>
          <div class="bb-bar-row">
            <div class="bb-bar-track"><div class="bb-bar-fill bb-fill-gold" data-el="xp-fill" style="width:0%"></div></div>
            <span class="bb-bar-num" data-el="xp-num">0 / 120</span>
          </div>
        </div>

        <button type="button" class="bb-pill bb-obj-pill" data-open="zones" style="color:#fff;">
          <span class="bb-obj-badge">!</span>
          <div class="bb-obj-copy">
            <span class="bb-obj-main" data-el="obj-text">Wave 1/2 • 0/8</span>
            <span class="bb-bounty-line" data-el="bounty-text">Defeat 12 Monsters 0/12</span>
          </div>
        </button>

        <div class="bb-status-chips">
          <div class="bb-pill bb-buff-pill bb-hidden" data-el="buff-pill">
            ${ICONS.hourglass}
            <span class="bb-title-font" style="color:#FFD23F;" data-el="buff-text">0:10 FEAST</span>
          </div>
          <div class="bb-pill bb-combo-pill bb-hidden" data-el="combo-pill">
            ${ICONS.flame}
            <span data-el="combo-text">x1</span>
          </div>
          <div class="bb-pill bb-shrine-pill bb-hidden" data-el="shrine-pill">
            ${ICONS.bolt}
            <span data-el="shrine-text">FURY 0:12</span>
          </div>
        </div>
      </div>

      <!-- Top-Center: REWARDS / DAILY, Toast Banner & Boss HP -->
      <div class="bb-top-center bb-interactive">
        <div class="bb-pill bb-top-nav-pill">
          <button type="button" class="bb-nav-btn" data-open="zones">
            ${ICONS.gift}
            <span>REWARDS</span>
          </button>
          <div class="bb-nav-divider"></div>
          <button type="button" class="bb-nav-btn" data-open="daily">
            ${ICONS.calendar}
            <span>DAILY</span>
            <span class="bb-notif-dot bb-hidden" data-el="daily-dot"></span>
          </button>
          <div class="bb-nav-divider"></div>
          <button type="button" class="bb-nav-btn" data-open="lucky">
            ${ICONS.wheel}
            <span>SPIN</span>
            <span class="bb-notif-dot bb-hidden" data-el="lucky-dot"></span>
          </button>
          <div class="bb-nav-divider"></div>
          <button type="button" class="bb-nav-btn" data-open="map" title="World Map [M]">
            ${ICONS.map}
            <span>MAP</span>
          </button>
        </div>

        <div class="bb-pill bb-compass-bar" data-el="compass-bar"></div>

        <div class="bb-pill bb-toast bb-hidden" data-el="toast">
          <div class="bb-title-font" style="font-size:18px;color:#3FE6FF;" data-el="toast-title">CASTLE UNLOCKED!</div>
          <div style="font-size:14px;color:#FFFFFF;" data-el="toast-body">Enter the gate!</div>
        </div>

        <div class="bb-pill bb-outpost-pill bb-hidden" data-el="outpost-wrap">
          <span class="bb-title-font" style="color:#FFD23F;font-size:14px;" data-el="outpost-name">CAPTURING OUTPOST...</span>
          <div class="bb-bar-track"><div class="bb-bar-fill bb-fill-gold" data-el="outpost-fill" style="width:0%"></div></div>
        </div>

        <div class="bb-pill bb-boss-pill bb-hidden" data-el="boss-wrap">
          <div class="bb-bar-row">
            <span class="bb-title-font" style="color:#FFD23F;" data-el="boss-name">IGNIS THE SKY DRAGON</span>
            <div class="bb-bar-track"><div class="bb-bar-fill bb-fill-red" data-el="boss-fill"></div></div>
            <span class="bb-bar-num" data-el="boss-num">1350</span>
          </div>
        </div>
      </div>

      <!-- Top-Right: Zone, Day/Night, Map, Pause, Settings, Compass & Live Minimap -->
      <div class="bb-top-right bb-interactive">
        <div class="bb-top-right-row">
          <button type="button" class="bb-pill bb-zone-btn" data-open="zones">
            ${ICONS.pin}
            <span data-el="zone-label">Meadow</span>
            <span class="bb-day-tag" data-el="day-badge">DAY</span>
          </button>
          <button type="button" class="bb-sq-btn" data-open="map" title="World Map (M)">${ICONS.map}</button>
          <button type="button" class="bb-sq-btn" data-el="pause-btn" title="Pause">${ICONS.pause}</button>
          <button type="button" class="bb-sq-btn" data-open="settings" title="Settings">${ICONS.cog}</button>
        </div>
        <div class="bb-top-right-sub">
          <div class="bb-pill bb-compass-pill">
            <span class="bb-compass-arrow" data-el="compass-arrow">${ICONS.compass}</span>
            <span data-el="compass-label">CASTLE</span>
          </div>
          <button type="button" class="bb-minimap" data-el="minimap" data-open="map" title="Open World Map (M)"></button>
        </div>
      </div>

      <!-- Right Column: Perks [P], Wardrobe [B], Forge [F], Bakery -->
      <div class="bb-right-dock bb-interactive">
        <button type="button" class="bb-dock-btn" data-open="perks">
          <span class="bb-key-badge">P</span>
          ${ICONS.hat}
          <span>Perks</span>
        </button>
        <button type="button" class="bb-dock-btn" data-open="wardrobe">
          <span class="bb-key-badge">B</span>
          ${ICONS.shirt}
          <span>Wardrobe</span>
        </button>
        <button type="button" class="bb-dock-btn" data-open="forge">
          <span class="bb-key-badge">F</span>
          ${ICONS.anvil}
          <span>Forge</span>
        </button>
        <button type="button" class="bb-dock-btn" data-open="bakery">
          <span class="bb-key-badge">H</span>
          ${ICONS.apple}
          <span>Bakery</span>
        </button>
      </div>

      <!-- Bottom-Left: Portrait + HP Pill + Quick-Eat Food Pill -->
      <div class="bb-bottom-left bb-interactive">
        <button type="button" class="bb-pill bb-pet-badge" data-open="wardrobe" title="Change Hero & Sidekick">
          ${ICONS.pet}
        </button>
        <div class="bb-pill bb-hp-pill">
          ${ICONS.heart}
          <div class="bb-bar-track"><div class="bb-bar-fill bb-fill-pink" data-el="hp-fill" style="width:100%"></div></div>
          <span class="bb-bar-num" data-el="hp-num">120 / 120</span>
        </div>
        <button type="button" class="bb-pill bb-food-btn" data-el="eat-btn" title="Eat Food [H] for HP & Buff">
          ${ICONS.apple}
          <span data-el="food-count">3</span>
          <span style="font-size:13px;color:#FFD23F;">[H]</span>
        </button>
      </div>

      <!-- Bottom-Center: Interactive Station CTA + Controls Hint Pill -->
      <div class="bb-bottom-center">
        <button type="button" class="bb-interact-btn bb-hidden" data-el="interact-btn">
          ${ICONS.star}
          <span data-el="interact-label">OPEN FORGE</span>
        </button>
        <div class="bb-pill" data-el="hint-pill" style="padding:5px 12px;font-size:12px;color:#FFD23F;">
          ${inputManager.isMobileLayout() ? 'Drag Left • Tap Skills Right' : 'WASD Move • SPACE Dash • Q Spin • E Super • H Eat Food'}
        </div>
      </div>

      <!-- Bottom-Right: Cyclone [Q], Super [E] & Dash [SPACE] -->
      <div class="bb-bottom-right bb-interactive">
        <button type="button" class="bb-ability-circle cyclone ready" data-el="cyclone-btn" title="Blade Cyclone Spin (Q)">
          <div class="bb-cd-sweep" data-el="cyclone-sweep"></div>
          <div class="bb-ability-icon">${ICONS.cyclone}</div>
          <span class="bb-ability-timer" data-el="cyclone-timer">${inputManager.isMobileLayout() ? '' : 'Q'}</span>
        </button>
        <button type="button" class="bb-ability-circle super ready" data-el="super-btn" title="Super Throw (E)">
          <div class="bb-cd-sweep" data-el="super-sweep"></div>
          <div class="bb-ability-icon">${ICONS.shuriken}</div>
          <span class="bb-ability-timer" data-el="super-timer">${inputManager.isMobileLayout() ? '' : 'E'}</span>
        </button>
        <button type="button" class="bb-ability-circle ready" data-el="dash-btn" title="Dash (Space)">
          <div class="bb-cd-sweep" data-el="dash-sweep"></div>
          <div class="bb-ability-icon">${ICONS.dash}</div>
          <span class="bb-ability-timer" data-el="dash-timer">${inputManager.isMobileLayout() ? '' : 'SPACE'}</span>
        </button>
      </div>
    `;

    this.screenFxEl = document.createElement('div');
    this.screenFxEl.className = 'bb-screen-fx';

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'bb-modal-backdrop bb-hidden';

    this.root.appendChild(this.worldOverlayEl);
    this.root.appendChild(this.screenFxEl);
    this.root.appendChild(this.overlayEl);
    this.root.appendChild(this.modalEl);

    if (inputManager.isMobileLayout()) {
      this.buildMobileJoystick();
    }

    const q = <T extends HTMLElement>(s: string): T =>
      this.overlayEl.querySelector(`[data-el="${s}"]`) as T;

    this.coinsNumEl = q('coins-num');
    this.gemsNumEl = q('gems-num');
    this.lvLabelEl = q('lv-label');
    this.xpFillEl = q('xp-fill');
    this.xpNumEl = q('xp-num');
    this.objTextEl = q('obj-text');
    this.bountyTextEl = q('bounty-text');
    this.buffPillEl = q('buff-pill');
    this.buffTextEl = q('buff-text');
    this.comboPillEl = q('combo-pill');
    this.comboTextEl = q('combo-text');
    this.shrinePillEl = q('shrine-pill');
    this.shrineTextEl = q('shrine-text');
    this.dailyDotEl = q('daily-dot');
    this.luckyDotEl = q('lucky-dot');
    this.interactBtnEl = q('interact-btn');
    this.interactLabelEl = q('interact-label');

    this.toastEl = q('toast');
    this.toastTitleEl = q('toast-title');
    this.toastBodyEl = q('toast-body');

    this.bossWrapEl = q('boss-wrap');
    this.bossNameEl = q('boss-name');
    this.bossFillEl = q('boss-fill');
    this.bossNumEl = q('boss-num');
    this.zoneLabelEl = q('zone-label');
    this.dayBadgeEl = q('day-badge');
    this.compassBarEl = q('compass-bar');
    this.compassArrowEl = q('compass-arrow');
    this.compassLabelEl = q('compass-label');
    this.minimapEl = q('minimap');
    this.outpostWrapEl = q('outpost-wrap');
    this.outpostNameEl = q('outpost-name');
    this.outpostFillEl = q('outpost-fill');
    this.hpFillEl = q('hp-fill');
    this.hpNumEl = q('hp-num');
    this.foodCountEl = q('food-count');

    this.cycloneBtnEl = q('cyclone-btn');
    this.cycloneSweepEl = q('cyclone-sweep');
    this.cycloneTimerEl = q('cyclone-timer');
    this.superBtnEl = q('super-btn');
    this.superSweepEl = q('super-sweep');
    this.superTimerEl = q('super-timer');
    this.dashBtnEl = q('dash-btn');
    this.dashSweepEl = q('dash-sweep');
    this.dashTimerEl = q('dash-timer');

    const hintPill = q<HTMLDivElement>('hint-pill');
    window.setTimeout(() => hintPill.classList.add('bb-hidden'), inputManager.isMobileLayout() ? 2600 : 5000);

    this.overlayEl.querySelectorAll<HTMLElement>('[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioSystem.unlock();
        audioSystem.playUiClick();
        this.openModal(btn.dataset.open as ActiveModal);
      });
    });

    q<HTMLButtonElement>('eat-btn').addEventListener('click', () => {
      audioSystem.unlock();
      this.actions.onEatFood();
    });

    q<HTMLButtonElement>('pause-btn').addEventListener('click', () => {
      audioSystem.unlock();
      audioSystem.playUiClick();
      this.actions.onPauseToggle();
    });

    this.interactBtnEl.addEventListener('click', () => {
      audioSystem.unlock();
      audioSystem.playUiClick();
      if (this.nearStationNow !== 'none') {
        this.openModal(this.nearStationNow);
      }
    });

    this.cycloneBtnEl.addEventListener('click', () => {
      audioSystem.unlock();
      this.actions.onCycloneClick();
    });

    this.superBtnEl.addEventListener('click', () => {
      audioSystem.unlock();
      this.actions.onSuperClick();
    });

    this.dashBtnEl.addEventListener('click', () => {
      audioSystem.unlock();
      this.actions.onDashClick();
    });
  }

  public openModal(modal: ActiveModal): void {
    if (this.lastSnap?.state === 'levelup') return;
    this.activeModal = modal;
    if (modal !== 'none' && this.lastSnap?.state === 'playing') {
      this.actions.onPauseToggle();
    }
    this.renderModal();
  }

  public toggleMapModal(): void {
    if (this.activeModal === 'map') {
      this.closeModal();
    } else {
      this.openModal('map');
    }
  }

  public closeModal(): void {
    this.activeModal = 'none';
    if (this.lastSnap?.state === 'paused') {
      this.actions.onPauseToggle();
    } else {
      this.renderModal();
    }
  }

  private buildMobileJoystick(): void {
    const base = document.createElement('div');
    base.className = 'bb-joystick';
    const knob = document.createElement('div');
    knob.className = 'bb-joystick-knob';
    base.appendChild(knob);
    this.root.appendChild(base);

    let activeId: number | null = null;
    const maxR = 36;
    const updateStick = (cx: number, cy: number) => {
      const rect = base.getBoundingClientRect();
      const bx = rect.left + rect.width * 0.5;
      const by = rect.top + rect.height * 0.5;
      let dx = cx - bx;
      let dy = cy - by;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      inputManager.setJoystick(dx / maxR, dy / maxR);
    };

    base.addEventListener('pointerdown', (e) => {
      audioSystem.unlock();
      this.overlayEl.querySelector('[data-el="hint-pill"]')?.classList.add('bb-hidden');
      activeId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', (e) => {
      if (activeId === e.pointerId) updateStick(e.clientX, e.clientY);
    });
    const reset = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      inputManager.setJoystick(0, 0);
    };
    base.addEventListener('pointerup', reset);
    base.addEventListener('pointercancel', reset);
  }

  public update(snap: HudSnapshot): void {
    this.lastSnap = snap;

    this.coinsNumEl.textContent = snap.coins.toLocaleString();
    this.gemsNumEl.textContent = snap.gems.toLocaleString();
    this.lvLabelEl.textContent = `Lv. ${snap.level}`;
    const xpPct = Math.min(100, (snap.xp / Math.max(1, snap.xpToNext)) * 100);
    this.xpFillEl.style.width = `${xpPct.toFixed(1)}%`;
    this.xpNumEl.textContent = `${Math.floor(snap.xp)} / ${snap.xpToNext}`;

    const isNarrow = window.innerWidth <= 640;
    this.objTextEl.textContent = isNarrow
      ? snap.objectiveText.replace('Wave ', 'W').replace(' • Defeat ', ' • ').replace('Defeat ', '')
      : snap.objectiveText;
    this.bountyTextEl.textContent = `${snap.bountyTitle} (${snap.bountyProgress}/${snap.bountyGoal}) • ${snap.bountyRewardText}`;
    this.dailyDotEl.classList.toggle('bb-hidden', !saveSystem.canClaimDaily());
    this.luckyDotEl.classList.toggle('bb-hidden', snap.spinTickets <= 0);
    this.nearStationNow = snap.nearStation;
    if (snap.nearStation !== 'none' && snap.state === 'playing') {
      const names: Record<Exclude<StationId, 'none'>, string> = {
        forge: isNarrow ? 'FORGE' : 'OPEN FORGE',
        wardrobe: isNarrow ? 'WARDROBE' : 'OPEN WARDROBE',
        bakery: isNarrow ? 'BAKERY' : 'OPEN BAKERY',
        lucky: isNarrow ? 'WHEEL' : 'SPIN LUCKY WHEEL!',
      };
      this.interactBtnEl.classList.remove('bb-hidden');
      this.interactLabelEl.textContent = names[snap.nearStation];
    } else {
      this.interactBtnEl.classList.add('bb-hidden');
    }

    this.screenFxEl.classList.toggle('low-hp', snap.hp > 0 && snap.hp / Math.max(1, snap.maxHp) < 0.32);
    this.screenFxEl.classList.toggle('fever', snap.feverRemaining > 0);
    this.zoneLabelEl.textContent =
      snap.area === 'spire'
        ? `Spire F${snap.spireFloor}`
        : snap.area === 'castle'
        ? 'Castle'
        : isNarrow
        ? snap.biomeName.split(' ')[0]!
        : snap.biomeName;
    this.dayBadgeEl.textContent = snap.dayPeriod;
    this.dayBadgeEl.classList.toggle('night', snap.isNight);

    if (snap.area === 'exterior' && snap.compassPois.length > 0 && !isNarrow) {
      this.compassBarEl.classList.remove('bb-hidden');
      this.compassBarEl.innerHTML = snap.compassPois
        .map(
          (p) => `
          <span class="bb-compass-poi">
            <span class="bb-compass-poi-dot" style="background:${p.color};"></span>
            <span>${p.name}</span>
            <span class="bb-compass-poi-dist">${p.distM}m</span>
          </span>`
        )
        .join('<span class="bb-compass-sep">•</span>');
    } else {
      this.compassBarEl.classList.add('bb-hidden');
    }

    this.compassArrowEl.style.transform = `rotate(${snap.compassAngleDeg.toFixed(1)}deg)`;
    this.compassLabelEl.textContent = snap.compassLabel;

    if (snap.outpostCapturePct > 0) {
      this.outpostWrapEl.classList.remove('bb-hidden');
      this.outpostNameEl.textContent = `CAPTURING: ${snap.outpostName.toUpperCase()} (${Math.round(snap.outpostCapturePct * 100)}%)`;
      this.outpostFillEl.style.width = `${(snap.outpostCapturePct * 100).toFixed(1)}%`;
    } else {
      this.outpostWrapEl.classList.add('bb-hidden');
    }

    // Update Hero-Centered Radar Minimap with Range Rings
    const isExt = snap.area === 'exterior';
    const refX = isExt ? snap.minimapHeroX : 0;
    const refZ = isExt ? snap.minimapHeroZ : 0;
    const toPctX = (wx: number) => Math.max(6, Math.min(94, 50 + ((wx - refX) / snap.minimapHalf) * 46));
    const toPctZ = (wz: number) => Math.max(6, Math.min(94, 50 + ((wz - refZ) / snap.minimapHalf) * 46));
    const ringsHtml = '<div class="bb-minimap-ring ring-inner"></div><div class="bb-minimap-ring ring-outer"></div>';
    const riverLeft = toPctX(28);
    const riverHtml =
      isExt && riverLeft > 8 && riverLeft < 92
        ? `<div class="bb-minimap-river" style="left:${riverLeft.toFixed(1)}%;"></div>`
        : '';
    const dotsHtml = snap.minimapDots
      .filter((d) => {
        if (!isExt) return true;
        return Math.abs(d.x - refX) <= snap.minimapHalf && Math.abs(d.z - refZ) <= snap.minimapHalf;
      })
      .map(
        (d) =>
          `<div class="bb-minimap-dot" style="left:${toPctX(d.x).toFixed(1)}%;top:${toPctZ(d.z).toFixed(1)}%;width:${d.size}px;height:${d.size}px;background:${d.color};"></div>`
      )
      .join('');
    const heroHtml = `<div class="bb-minimap-player" style="left:${toPctX(snap.minimapHeroX).toFixed(1)}%;top:${toPctZ(snap.minimapHeroZ).toFixed(1)}%;"></div>`;
    this.minimapEl.innerHTML = `${ringsHtml}${riverHtml}${dotsHtml}${heroHtml}`;

    if (snap.comboCount >= 2 || snap.feverRemaining > 0) {
      this.comboPillEl.classList.remove('bb-hidden');
      this.comboPillEl.classList.toggle('fever', snap.feverRemaining > 0);
      this.comboTextEl.textContent =
        snap.feverRemaining > 0
          ? `FEVER! 0:${String(Math.ceil(snap.feverRemaining)).padStart(2, '0')} (x${snap.comboCount})`
          : `COMBO x${snap.comboCount}`;
    } else {
      this.comboPillEl.classList.add('bb-hidden');
    }

    if (snap.shrineBuffRemaining > 0) {
      this.shrinePillEl.classList.remove('bb-hidden');
      this.shrineTextEl.textContent = `${snap.shrineBuffLabel} 0:${String(Math.ceil(snap.shrineBuffRemaining)).padStart(2, '0')}`;
    } else if (snap.worldEventLabel) {
      this.shrinePillEl.classList.remove('bb-hidden');
      this.shrineTextEl.textContent = snap.worldEventLabel;
    } else {
      this.shrinePillEl.classList.add('bb-hidden');
    }

    if (snap.foodBuffRemaining > 0) {
      this.buffPillEl.classList.remove('bb-hidden');
      const sec = Math.ceil(snap.foodBuffRemaining);
      this.buffTextEl.textContent = `0:${String(sec).padStart(2, '0')} ${snap.foodBuffName.toUpperCase()}`;
    } else {
      this.buffPillEl.classList.add('bb-hidden');
    }

    if (snap.toastTitle) {
      this.toastEl.classList.remove('bb-hidden');
      this.toastTitleEl.textContent = snap.toastTitle;
      this.toastBodyEl.textContent = snap.toastBody;
    } else {
      this.toastEl.classList.add('bb-hidden');
    }

    if (snap.bossActive) {
      this.bossWrapEl.classList.remove('bb-hidden');
      this.bossNameEl.textContent = snap.bossName.toUpperCase();
      this.bossFillEl.style.width = `${((snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100).toFixed(1)}%`;
      this.bossNumEl.textContent = `${snap.bossHp}`;
    } else {
      this.bossWrapEl.classList.add('bb-hidden');
    }

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    this.hpFillEl.style.width = `${hpPct.toFixed(1)}%`;
    this.hpNumEl.textContent = `${snap.hp} / ${snap.maxHp}`;

    const totalFood = (snap.foodBag.apple ?? 0) + (snap.foodBag.drumstick ?? 0) + (snap.foodBag.pie ?? 0);
    this.foodCountEl.textContent = `${totalFood}`;

    this.updateAbilityCircle(this.cycloneBtnEl, this.cycloneSweepEl, this.cycloneTimerEl, snap.cycloneCdRemaining, snap.cycloneCdMax, 'Q');
    this.updateAbilityCircle(this.superBtnEl, this.superSweepEl, this.superTimerEl, snap.superCdRemaining, snap.superCdMax, 'E');
    this.updateAbilityCircle(this.dashBtnEl, this.dashSweepEl, this.dashTimerEl, snap.dashCdRemaining, snap.dashCdMax, 'SPACE');

    for (let i = 0; i < snap.enemyHpBars.length; i++) {
      const v = snap.enemyHpBars[i]!;
      const el = this.hpBarEls[i]!;
      if (!v.active) {
        if (!el.classList.contains('bb-hidden')) el.classList.add('bb-hidden');
        continue;
      }
      el.classList.remove('bb-hidden');
      el.classList.toggle('boss', v.isBoss);
      el.style.transform = `translate3d(${v.screenX.toFixed(1)}px, ${v.screenY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      this.hpFillEls[i]!.style.width = `${(v.pct * 100).toFixed(1)}%`;
    }

    for (let i = 0; i < snap.damageNumbers.length; i++) {
      const v = snap.damageNumbers[i]!;
      const el = this.dmgEls[i]!;
      if (!v.active) {
        if (!el.classList.contains('bb-hidden')) el.classList.add('bb-hidden');
        continue;
      }
      el.classList.remove('bb-hidden');
      el.classList.toggle('crit', v.isCrit);
      el.textContent = v.text;
      el.style.opacity = `${v.alpha.toFixed(2)}`;
      el.style.transform = `translate3d(${v.screenX.toFixed(1)}px, ${v.screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${v.scale.toFixed(2)})`;
    }

    if (snap.state !== this.lastRunState) {
      this.lastRunState = snap.state;
      if (snap.state === 'playing') {
        this.activeModal = 'none';
      } else if (snap.state === 'paused' && this.activeModal === 'none') {
        this.activeModal = 'settings';
      }
      this.renderModal();
    }
  }

  private updateAbilityCircle(
    btn: HTMLButtonElement,
    sweep: HTMLDivElement,
    label: HTMLSpanElement,
    rem: number,
    max: number,
    hotkey: string
  ): void {
    if (rem <= 0.05) {
      btn.classList.add('ready');
      sweep.style.background = 'none';
      label.textContent = inputManager.isMobileLayout() ? '' : hotkey;
    } else {
      btn.classList.remove('ready');
      const deg = Math.round((rem / Math.max(0.1, max)) * 360);
      sweep.style.background = `conic-gradient(rgba(11, 15, 38, 0.78) ${deg}deg, transparent ${deg}deg)`;
      label.textContent = `${rem.toFixed(1)}s`;
    }
  }

  public refreshMuteIcon(): void {
    if (this.activeModal === 'settings') this.renderModal();
  }

  private getPerkIcon(icon: PerkDef['icon']): string {
    switch (icon) {
      case 'boot': return ICONS.boot;
      case 'crown': return ICONS.crown;
      case 'flame': return ICONS.flame;
      case 'frost': return ICONS.frost;
      case 'magnet': return ICONS.magnet;
      case 'heart': return ICONS.heart;
      case 'bolt': return ICONS.bolt;
      case 'shield': return ICONS.shield;
      default: return ICONS.shuriken;
    }
  }

  private renderModal(): void {
    const snap = this.lastSnap;
    if (!snap) return;

    if (snap.state === 'levelup') {
      this.renderLevelUpModal(snap);
      return;
    }
    if (snap.state === 'spire_choice') {
      this.renderSpireChoiceModal(snap);
      return;
    }
    if (snap.state === 'victory' || snap.state === 'gameover') {
      this.renderRunEndModal(snap);
      return;
    }

    if (this.activeModal === 'none') {
      this.modalEl.classList.add('bb-hidden');
      this.modalEl.innerHTML = '';
      return;
    }

    this.modalEl.classList.remove('bb-hidden');

    if (this.activeModal === 'wardrobe') this.renderWardrobeModal();
    else if (this.activeModal === 'forge') this.renderForgeModal();
    else if (this.activeModal === 'daily') this.renderDailyModal();
    else if (this.activeModal === 'perks') this.renderPerksModal(snap);
    else if (this.activeModal === 'zones') this.renderZonesModal(snap);
    else if (this.activeModal === 'bakery') this.renderBakeryModal();
    else if (this.activeModal === 'lucky') this.renderLuckyWheelModal();
    else if (this.activeModal === 'map') this.renderWorldMapModal(snap);
    else this.renderSettingsModal(snap);
  }

  private renderWorldMapModal(snap: HudSnapshot): void {
    const panel = document.createElement('div');
    panel.className = 'bb-modal bb-map-modal';
    this.modalEl.innerHTML = '';
    this.modalEl.appendChild(panel);
    renderWorldMapModalContent(panel, snap, this.mapFilter, {
      onFilterChange: (next) => {
        audioSystem.playUiClick();
        this.mapFilter = next;
        this.renderWorldMapModal(this.lastSnap ?? snap);
      },
      onFastTravel: (wpId) => {
        if (this.actions.onFastTravel(wpId)) {
          this.closeModal();
        }
      },
      onSetPin: (pin) => {
        audioSystem.playUiClick();
        this.actions.onSetPin(pin);
        window.setTimeout(() => {
          if (this.activeModal === 'map' && this.lastSnap) {
            this.renderWorldMapModal(this.lastSnap);
          }
        }, 10);
      },
      onClose: () => {
        audioSystem.playUiClick();
        this.closeModal();
      },
    });
  }

  private renderLuckyWheelModal(): void {
    const save = saveSystem.get();
    const canTicket = save.spinTickets > 0 && !this.wheelSpinning;
    const canCoins = save.coins >= 120 && !this.wheelSpinning;

    const legend = WHEEL_SLICES.map(
      (s) => `<span style="padding:3px 9px;border-radius:10px;background:${s.color};color:${s.textColor};border:2px solid #0B0F26;font-size:12px;">${s.label}</span>`
    ).join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal" style="width:min(540px,95vw);">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.wheel} LUCKY WHEEL</div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="bb-pill bb-currency-pill" style="font-size:14px;">${ICONS.wheel} ${save.spinTickets}</span>
            <span class="bb-pill bb-currency-pill" style="font-size:14px;">${ICONS.coin} ${save.coins}</span>
            <button type="button" class="bb-close-btn" data-close="1">X</button>
          </div>
        </div>
        <div class="bb-wheel-stage">
          <div class="bb-wheel-pointer"></div>
          <div class="bb-wheel-disc" data-el="wheel-disc" style="transform:rotate(${this.wheelAngle}deg);">
            <div class="bb-wheel-hub">SPIN!</div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;">${legend}</div>
        ${this.wheelLastPrize ? `<div class="bb-setting-row" style="justify-content:center;color:#FFD23F;font-family:'LilitaTitle',sans-serif;font-size:18px;">WON: ${this.wheelLastPrize}!</div>` : ''}
        <div class="bb-btn-row">
          <button type="button" class="bb-btn bb-btn-green" data-spin="ticket" ${canTicket ? '' : 'disabled'}>
            Free Spin (${save.spinTickets} Tickets)
          </button>
          <button type="button" class="bb-btn bb-btn-orange" data-spin="coins" ${canCoins ? '' : 'disabled'}>
            Spin • 120 Coins
          </button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-spin]').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.wheelSpinning) return;
        const useCoins = b.dataset.spin === 'coins';
        const prize = this.actions.onSpinWheel(useCoins);
        if (!prize) return;
        const idx = WHEEL_SLICES.findIndex((s) => s.id === prize.id);
        const targetSliceAngle = 360 - (idx * 60 + 30);
        this.wheelSpinning = true;
        this.wheelLastPrize = '';
        this.wheelAngle += 1440 + ((targetSliceAngle - (this.wheelAngle % 360) + 360) % 360);
        const disc = this.modalEl.querySelector<HTMLDivElement>('[data-el="wheel-disc"]');
        if (disc) disc.style.transform = `rotate(${this.wheelAngle}deg)`;
        window.setTimeout(() => {
          this.wheelSpinning = false;
          this.wheelLastPrize = prize.label;
          if (this.activeModal === 'lucky') this.renderLuckyWheelModal();
        }, 2250);
      });
    });
  }

  private renderBakeryModal(): void {
    const save = saveSystem.get();
    const cards = (['apple', 'drumstick', 'pie'] as FoodTypeId[])
      .map((id) => {
        const f = FOODS[id];
        const owned = save.foodBag[id] ?? 0;
        const canBuy = save.coins >= f.costCoins;
        return `
          <div class="bb-item-card" style="border-top:5px solid ${f.cssColor};">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong class="bb-title-font" style="font-size:18px;">${f.name}</strong>
              <span style="color:#FFD23F;">x${owned}</span>
            </div>
            <div style="font-size:14px;color:#CBD5F5;">
              Heals +${f.healHp} HP ${f.buffDurationSec > 0 ? `• +${Math.round(f.buffDamageBonus * 100)}% Power (${f.buffDurationSec}s)` : ''}
            </div>
            <button type="button" class="bb-btn ${canBuy ? 'bb-btn-green' : ''}" data-buy-food="${id}" ${canBuy ? '' : 'disabled'}>
              Buy • ${f.costCoins} Coins
            </button>
          </div>
        `;
      })
      .join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.apple} ROYAL BAKERY</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="bb-pill bb-currency-pill">${ICONS.coin} ${save.coins}</span>
            <button type="button" class="bb-close-btn" data-close="1">X</button>
          </div>
        </div>
        <div style="font-size:14px;color:#CBD5F5;">Stock up on Food! Press <strong>[H]</strong> anytime in battle to eat &amp; heal!</div>
        <div class="bb-grid-cards">${cards}</div>
        <div class="bb-btn-row">
          <button type="button" class="bb-btn bb-btn-orange" data-act="eat-now">Eat Best Food Now!</button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-buy-food]').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.actions.onBuyFood(b.dataset.buyFood as FoodTypeId)) {
          this.renderBakeryModal();
        }
      });
    });
    this.modalEl.querySelector('[data-act="eat-now"]')?.addEventListener('click', () => {
      this.actions.onEatFood();
      this.closeModal();
    });
  }

  private renderLevelUpModal(snap: HudSnapshot): void {
    this.modalEl.classList.remove('bb-hidden');
    const rarityColors: Record<string, string> = {
      common: '#FFFFFF',
      rare: '#2E9BFF',
      epic: '#8B5CF6',
      legendary: '#FFD23F',
    };

    const cards = snap.perkChoices
      .map((p, i) => {
        const col = rarityColors[p.rarity] ?? '#FFFFFF';
        return `
          <button type="button" class="bb-perk-card ${p.rarity}" data-pick="${i}">
            <div style="width:62px;height:62px;border-radius:14px;background:#141B3A;border:3px solid #0B0F26;display:grid;place-items:center;">
              ${this.getPerkIcon(p.icon)}
            </div>
            <div class="bb-title-font" style="font-size:20px;">${p.name}</div>
            <div style="font-size:14px;color:#CBD5F5;">${p.description}</div>
            <span class="bb-rarity-tag" style="background:${col};">${p.rarity.toUpperCase()}</span>
            <span class="bb-title-font" style="padding:4px 12px;border-radius:10px;background:#141B3A;border:2px solid #0B0F26;">${i + 1}</span>
          </button>
        `;
      })
      .join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header" style="justify-content:center;">
          <div style="text-align:center;">
            <div class="bb-title-font" style="font-size:36px;color:#FFD23F;text-shadow:0 4px 0 #0B0F26;">LEVEL UP!</div>
            <div style="font-size:16px;color:#CBD5F5;">Pick a perk (press 1, 2, 3 or click)</div>
          </div>
        </div>
        <div class="bb-perk-grid">${cards}</div>
        <div class="bb-btn-row">
          <button type="button" class="bb-btn" data-act="reroll" ${snap.rerollsLeft <= 0 ? 'disabled' : ''}>
            Reroll [R] (${snap.rerollsLeft})
          </button>
        </div>
      </div>
    `;

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => this.actions.onPickPerk(Number(btn.dataset.pick)));
    });
    this.modalEl.querySelector('[data-act="reroll"]')?.addEventListener('click', () => {
      this.actions.onRerollPerk();
    });
  }

  private renderWardrobeModal(): void {
    const save = saveSystem.get();

    const charGrid = CHARACTERS.map((c) => {
      const unlocked = save.unlockedCharacters.includes(c.id);
      const equipped = save.selectedCharacter === c.id;
      const canBuy = !unlocked && save.coins >= c.costCoins && save.gems >= c.costGems;
      const costText = c.costGems > 0 ? `${c.costGems} Gems` : `${c.costCoins} Coins`;
      const hex = '#' + c.shirtColor.toString(16).padStart(6, '0');
      const capeHex = '#' + c.capeColor.toString(16).padStart(6, '0');

      return `
        <div class="bb-item-card ${equipped ? 'equipped' : ''}">
          <div class="bb-char-avatar" style="background:${hex};border-bottom:6px solid ${capeHex};">${c.name}</div>
          <div style="font-size:14px;color:#CBD5F5;">${c.perkLabel}</div>
          <button type="button" class="bb-btn ${equipped ? 'bb-btn-green' : canBuy ? 'bb-btn-orange' : ''}"
            data-char="${c.id}" ${!unlocked && !canBuy ? 'disabled' : ''}>
            ${equipped ? 'Equipped' : unlocked ? 'Equip' : costText}
          </button>
        </div>
      `;
    }).join('');

    const skGrid = SIDEKICKS.map((s) => {
      const unlocked = save.unlockedSidekicks.includes(s.id);
      const equipped = save.selectedSidekick === s.id;
      const canBuy = !unlocked && save.coins >= s.costCoins;
      return `
        <div class="bb-item-card ${equipped ? 'equipped' : ''}">
          <div class="bb-char-avatar" style="background:${s.cssColor};color:#0B0F26;">${s.name}</div>
          <div style="font-size:14px;color:#CBD5F5;">${s.perkText}</div>
          <button type="button" class="bb-btn ${equipped ? 'bb-btn-green' : canBuy ? 'bb-btn-orange' : ''}"
            data-sk="${s.id}" ${!unlocked && !canBuy ? 'disabled' : ''}>
            ${equipped ? 'Equipped' : unlocked ? 'Equip' : `${s.costCoins} Coins`}
          </button>
        </div>
      `;
    }).join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.shirt} WARDROBE</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="bb-pill bb-currency-pill">${ICONS.coin} ${save.coins}</span>
            <span class="bb-pill bb-currency-pill">${ICONS.gem} ${save.gems}</span>
            <button type="button" class="bb-close-btn" data-close="1">X</button>
          </div>
        </div>
        <div class="bb-tabs">
          <button type="button" class="bb-tab ${this.wardrobeTab === 'characters' ? 'active' : ''}" data-wtab="characters">HEROES (6)</button>
          <button type="button" class="bb-tab ${this.wardrobeTab === 'sidekicks' ? 'active' : ''}" data-wtab="sidekicks">SIDEKICKS (4)</button>
        </div>
        <div class="bb-grid-cards">${this.wardrobeTab === 'characters' ? charGrid : skGrid}</div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-wtab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.wardrobeTab = b.dataset.wtab as 'characters' | 'sidekicks';
        this.renderWardrobeModal();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.char!;
        const c = CHARACTERS.find((item) => item.id === id);
        if (!c) return;
        if (save.unlockedCharacters.includes(id)) {
          save.selectedCharacter = id;
        } else if (save.coins >= c.costCoins && save.gems >= c.costGems) {
          save.coins -= c.costCoins;
          save.gems -= c.costGems;
          save.unlockedCharacters.push(id);
          save.selectedCharacter = id;
          audioSystem.playLevelUp();
        }
        saveSystem.saveNow();
        this.actions.onAppearanceChanged();
        this.renderWardrobeModal();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-sk]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.sk!;
        const s = SIDEKICKS.find((item) => item.id === id);
        if (!s) return;
        if (save.unlockedSidekicks.includes(id)) {
          save.selectedSidekick = id;
        } else if (save.coins >= s.costCoins) {
          save.coins -= s.costCoins;
          save.unlockedSidekicks.push(id);
          save.selectedSidekick = id;
          audioSystem.playLevelUp();
        }
        saveSystem.saveNow();
        this.actions.onAppearanceChanged();
        this.renderWardrobeModal();
      });
    });
  }

  private renderForgeModal(): void {
    const save = saveSystem.get();

    const weaponsHtml = BLADE_WEAPONS.map((w) => {
      const unlocked = save.unlockedWeapons.includes(w.id);
      const equipped = save.selectedWeapon === w.id;
      const canBuy = !unlocked && save.coins >= w.costCoins;
      return `
        <div class="bb-item-card ${equipped ? 'equipped' : ''}">
          <div style="display:flex;align-items:center;gap:8px;">
            ${w.shape === 'sword' ? ICONS.sword : ICONS.shuriken}
            <strong class="bb-title-font" style="font-size:17px;">${w.name}</strong>
          </div>
          <div style="font-size:14px;color:#3DDC5A;">${w.bonusLabel}</div>
          <button type="button" class="bb-btn ${equipped ? 'bb-btn-green' : canBuy ? 'bb-btn-orange' : ''}"
            data-wep="${w.id}" ${!unlocked && !canBuy ? 'disabled' : ''}>
            ${equipped ? 'Equipped' : unlocked ? 'Equip' : `Craft • ${w.costCoins}`}
          </button>
        </div>
      `;
    }).join('');

    const upgHtml = FORGE_UPGRADES.map((u) => {
      const lvl = save.forgeLevels[u.id] ?? 0;
      const maxed = lvl >= u.maxLevel;
      const cost = getForgeCost(u, lvl);
      const canBuy = !maxed && save.coins >= cost;
      return `
        <div class="bb-item-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong class="bb-title-font" style="font-size:17px;">${u.name}</strong>
            <span style="color:#FFD23F;">Lv.${lvl}/${u.maxLevel}</span>
          </div>
          <div style="font-size:14px;color:#CBD5F5;">${u.description}</div>
          <button type="button" class="bb-btn ${canBuy ? 'bb-btn-green' : ''}"
            data-fupg="${u.id}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? 'MAX' : `Upgrade • ${cost}`}
          </button>
        </div>
      `;
    }).join('');

    const enchHtml = ENCHANT_DEFS.map((en) => {
      const unlocked = save.unlockedEnchants.includes(en.id);
      const equipped = save.selectedEnchant === en.id;
      const canBuy = !unlocked && save.coins >= en.costCoins && save.gems >= en.costGems;
      const costText = en.costGems > 0 ? `${en.costGems} Gems` : `${en.costCoins} Coins`;
      return `
        <div class="bb-item-card ${equipped ? 'equipped' : ''}" style="border-top:5px solid ${en.cssColor};">
          <strong class="bb-title-font" style="font-size:17px;">${en.name}</strong>
          <div style="font-size:14px;color:#CBD5F5;">${en.description}</div>
          <button type="button" class="bb-btn ${equipped ? 'bb-btn-green' : canBuy ? 'bb-btn-orange' : ''}"
            data-ench="${en.id}" ${!unlocked && !canBuy ? 'disabled' : ''}>
            ${equipped ? 'Equipped' : unlocked ? 'Equip' : costText}
          </button>
        </div>
      `;
    }).join('');

    const canAscend = save.dragonsSlain >= 1 || (this.lastSnap?.level ?? save.level) >= 8;

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.anvil} FORGE</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="bb-pill bb-currency-pill">${ICONS.coin} ${save.coins}</span>
            <span class="bb-pill bb-currency-pill">${ICONS.gem} ${save.gems}</span>
            <button type="button" class="bb-close-btn" data-close="1">X</button>
          </div>
        </div>
        <div class="bb-tabs">
          <button type="button" class="bb-tab ${this.forgeTab === 'weapons' ? 'active' : ''}" data-ftab="weapons">BLADES (4)</button>
          <button type="button" class="bb-tab ${this.forgeTab === 'upgrades' ? 'active' : ''}" data-ftab="upgrades">UPGRADES (5)</button>
          <button type="button" class="bb-tab ${this.forgeTab === 'enchants' ? 'active' : ''}" data-ftab="enchants">ENCHANTS (4)</button>
        </div>
        <div class="bb-grid-cards">${this.forgeTab === 'weapons' ? weaponsHtml : this.forgeTab === 'upgrades' ? upgHtml : enchHtml}</div>
        <div class="bb-setting-row">
          <span>Ascend (+50% Permanent Damage • ${save.ascendCount}x)</span>
          <button type="button" class="bb-btn bb-btn-orange" data-act="ascend" ${canAscend ? '' : 'disabled'}>
            ${canAscend ? 'Ascend Now!' : 'Slay 1 Dragon / Lv 8'}
          </button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-ftab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.forgeTab = b.dataset.ftab as 'weapons' | 'upgrades' | 'enchants';
        this.renderForgeModal();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.ench as (typeof ENCHANT_DEFS)[number]['id'];
        const en = ENCHANT_DEFS.find((item) => item.id === id);
        if (!en) return;
        if (save.unlockedEnchants.includes(id)) {
          save.selectedEnchant = id;
        } else if (save.coins >= en.costCoins && save.gems >= en.costGems) {
          save.coins -= en.costCoins;
          save.gems -= en.costGems;
          save.unlockedEnchants.push(id);
          save.selectedEnchant = id;
          audioSystem.playLevelUp();
        }
        saveSystem.saveNow();
        this.actions.onAppearanceChanged();
        this.renderForgeModal();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-wep]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.wep!;
        const w = BLADE_WEAPONS.find((item) => item.id === id);
        if (!w) return;
        if (save.unlockedWeapons.includes(id)) {
          save.selectedWeapon = id;
        } else if (save.coins >= w.costCoins) {
          save.coins -= w.costCoins;
          save.unlockedWeapons.push(id);
          save.selectedWeapon = id;
          audioSystem.playLevelUp();
        }
        saveSystem.saveNow();
        this.actions.onAppearanceChanged();
        this.renderForgeModal();
      });
    });

    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-fupg]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.fupg!;
        const def = FORGE_UPGRADES.find((item) => item.id === id);
        if (!def) return;
        const lvl = save.forgeLevels[id] ?? 0;
        const cost = getForgeCost(def, lvl);
        if (lvl < def.maxLevel && save.coins >= cost) {
          save.coins -= cost;
          save.forgeLevels[id] = lvl + 1;
          saveSystem.saveNow();
          audioSystem.playLevelUp();
          this.actions.onAppearanceChanged();
          this.renderForgeModal();
        }
      });
    });

    this.modalEl.querySelector('[data-act="ascend"]')?.addEventListener('click', () => {
      if (this.actions.onAscendHero()) {
        this.activeModal = 'none';
        this.renderModal();
      }
    });
  }

  private renderDailyModal(): void {
    const save = saveSystem.get();
    const canClaim = saveSystem.canClaimDaily();
    const cur = save.dailyStreak.dayIndex;

    const days = DAILY_REWARD_DAYS.map((d, i) => {
      const isToday = canClaim && i === cur;
      const isClaimed = i < cur || (!canClaim && i === cur - 1);
      const icon = d.type === 'gems' ? ICONS.gem : d.type === 'chest' ? ICONS.chest : ICONS.coin;
      return `
        <div class="bb-day-card ${isToday ? 'today' : isClaimed ? 'claimed' : ''}">
          <span class="bb-title-font" style="font-size:15px;">Day ${d.day}</span>
          ${icon}
          <span class="bb-title-font" style="font-size:15px;">${d.label}</span>
          <span style="font-size:14px;">${isClaimed ? 'OK' : isToday ? 'NOW!' : ''}</span>
        </div>
      `;
    }).join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.gift} DAILY REWARDS</div>
          <button type="button" class="bb-close-btn" data-close="1">X</button>
        </div>
        <div class="bb-daily-grid">${days}</div>
        <div class="bb-btn-row">
          <button type="button" class="bb-btn bb-btn-green" data-act="claim" ${canClaim ? '' : 'disabled'}>
            ${canClaim ? 'Claim Reward!' : 'Claimed Today'}
          </button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('[data-act="claim"]')?.addEventListener('click', () => {
      const res = saveSystem.claimDaily();
      if (res.claimed) {
        audioSystem.playLevelUp();
        this.renderDailyModal();
      }
    });
  }

  private renderPerksModal(snap: HudSnapshot): void {
    const list =
      snap.activePerks.length === 0
        ? `<div class="bb-setting-row"><span>Defeat monsters to level up &amp; pick Perks!</span></div>`
        : `<div class="bb-grid-cards">${snap.activePerks
            .map(
              (p) => `
          <div class="bb-item-card">
            <div style="display:flex;align-items:center;gap:8px;">
              ${this.getPerkIcon(p.def.icon)}
              <strong class="bb-title-font">${p.def.name} x${p.stacks}</strong>
            </div>
            <div style="font-size:14px;color:#CBD5F5;">${p.def.description}</div>
          </div>
        `
            )
            .join('')}</div>`;

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.hat} ACTIVE PERKS</div>
          <button type="button" class="bb-close-btn" data-close="1">X</button>
        </div>
        ${list}
      </div>
    `;
    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
  }

  private renderZonesModal(snap: HudSnapshot): void {
    const save = saveSystem.get();

    const zonesHtml = ZONES.map((z) => {
      const unlocked = save.unlockedZones.includes(z.id) || save.level >= z.unlockLevel;
      const active = snap.zone.id === z.id;
      return `
        <div class="bb-item-card ${active ? 'equipped' : ''}" style="border-top:6px solid ${z.groundColor};">
          <div class="bb-title-font" style="font-size:19px;">${z.name}</div>
          <div style="font-size:14px;color:#CBD5F5;">${z.worldCode} • Dragon: ${z.dragonName}</div>
          <button type="button" class="bb-btn ${active ? 'bb-btn-green' : ''}"
            data-zone="${z.id}" ${unlocked ? '' : 'disabled'}>
            ${active ? 'Current Realm' : unlocked ? 'Travel Here' : `Slay Previous Dragon`}
          </button>
        </div>
      `;
    }).join('');

    const lbHtml = save.leaderboard
      .map(
        (row, idx) => `
      <div class="bb-setting-row">
        <span>#${idx + 1} ${row.name}</span>
        <strong class="bb-title-font" style="color:#FFD23F;">${row.score.toLocaleString()}</strong>
      </div>
    `
      )
      .join('');

    this.modalEl.innerHTML = `
      <div class="bb-modal">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.pin} REALMS &amp; RANKS</div>
          <button type="button" class="bb-close-btn" data-close="1">X</button>
        </div>
        <div class="bb-tabs">
          <button type="button" class="bb-tab ${this.rewardsTab === 'zones' ? 'active' : ''}" data-rtab="zones">ADVENTURE REALMS</button>
          <button type="button" class="bb-tab ${this.rewardsTab === 'leaderboard' ? 'active' : ''}" data-rtab="leaderboard">LEADERBOARD</button>
        </div>
        ${this.rewardsTab === 'zones' ? `<div class="bb-grid-cards">${zonesHtml}</div>` : lbHtml}
        <div class="bb-setting-row">
          <span>Endless Sky Spire (Climb Higher • Best Floor: ${save.bestSpireFloor})</span>
          <button type="button" class="bb-btn bb-btn-orange" data-act="enter-spire">Enter Sky Spire!</button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('[data-act="enter-spire"]')?.addEventListener('click', () => {
      audioSystem.playUiClick();
      this.activeModal = 'none';
      this.actions.onSpireEnter();
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-rtab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.rewardsTab = b.dataset.rtab as 'zones' | 'leaderboard';
        this.renderZonesModal(snap);
      });
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-zone]').forEach((b) => {
      b.addEventListener('click', () => {
        this.activeModal = 'none';
        this.actions.onZoneSwitch(b.dataset.zone as ZoneId);
      });
    });
  }

  private renderSettingsModal(snap: HudSnapshot): void {
    const save = saveSystem.get();
    const s = save.settings;
    const musicPct = Math.round(s.musicVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);

    this.modalEl.innerHTML = `
      <div class="bb-modal" style="width:min(480px,94vw);">
        <div class="bb-modal-header">
          <div class="bb-modal-title">${ICONS.cog} SETTINGS</div>
          <button type="button" class="bb-close-btn" data-close="1">X</button>
        </div>
        <div class="bb-setting-row">
          <span>Music (${musicPct}%)</span>
          <input type="range" min="0" max="100" value="${musicPct}" data-act="music" />
        </div>
        <div class="bb-setting-row">
          <span>SFX (${sfxPct}%)</span>
          <input type="range" min="0" max="100" value="${sfxPct}" data-act="sfx" />
        </div>
        <div class="bb-setting-row">
          <span>Low Quality (${snap.qualityTier.toUpperCase()})</span>
          <button type="button" class="bb-btn" style="min-height:36px;padding:6px 14px;" data-act="qual">
            ${s.lowQuality ? 'ON' : 'AUTO'}
          </button>
        </div>
        <div class="bb-setting-row">
          <span>Reduced Motion (No Shake)</span>
          <button type="button" class="bb-btn" style="min-height:36px;padding:6px 14px;" data-act="shake">
            ${s.cameraShake ? 'OFF' : 'ON'}
          </button>
        </div>
        <div class="bb-btn-row">
          <button type="button" class="bb-btn" data-act="resume">Resume</button>
          <button type="button" class="bb-btn bb-btn-red" data-act="restart">Restart</button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('[data-act="resume"]')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('[data-act="restart"]')?.addEventListener('click', () => {
      this.activeModal = 'none';
      this.actions.onRestart();
    });
    this.modalEl.querySelector<HTMLInputElement>('[data-act="music"]')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value) / 100;
      audioSystem.setMusicVolume(v);
      saveSystem.setSettings({ musicVolume: v });
    });
    this.modalEl.querySelector<HTMLInputElement>('[data-act="sfx"]')?.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value) / 100;
      audioSystem.setSfxVolume(v);
      saveSystem.setSettings({ sfxVolume: v });
    });
    this.modalEl.querySelector('[data-act="qual"]')?.addEventListener('click', () => {
      const nextLow = !save.settings.lowQuality;
      const mode: 'auto' | QualityTier = nextLow ? 'low' : 'auto';
      qualityScaler.setMode(mode);
      saveSystem.setSettings({ lowQuality: nextLow, qualityMode: mode });
      this.renderSettingsModal(snap);
    });
    this.modalEl.querySelector('[data-act="shake"]')?.addEventListener('click', () => {
      saveSystem.setSettings({ cameraShake: !save.settings.cameraShake });
      this.renderSettingsModal(snap);
    });
  }

  private renderSpireChoiceModal(snap: HudSnapshot): void {
    this.modalEl.classList.remove('bb-hidden');
    const nextFloor = snap.spireFloor + 1;
    const bonusCoins = snap.spireFloor * 140;
    const bonusGems = snap.spireFloor * 4;

    this.modalEl.innerHTML = `
      <div class="bb-modal" style="width:min(540px,95vw);">
        <div class="bb-modal-header" style="justify-content:center;">
          <div style="text-align:center;">
            <div class="bb-title-font" style="font-size:32px;color:#FFD23F;text-shadow:0 4px 0 #0B0F26;">
              SPIRE FLOOR ${snap.spireFloor} CLEARED!
            </div>
            <div style="font-size:15px;color:#CBD5F5;">
              Climb higher for wilder worlds &amp; bigger loot, or Cash Out safely!
            </div>
          </div>
        </div>
        <div class="bb-setting-row">
          <span>Current Cash-Out Bonus</span>
          <strong class="bb-title-font" style="color:#3DDC5A;">+${bonusCoins} Coins • +${bonusGems} Gems • +1 Ticket</strong>
        </div>
        <div class="bb-setting-row">
          <span>Best Spire Floor Record</span>
          <strong class="bb-title-font" style="color:#FFD23F;">Floor ${snap.bestSpireFloor}</strong>
        </div>
        <div class="bb-btn-row">
          <button type="button" class="bb-btn bb-btn-orange" data-act="spire-climb">
            CLIMB FLOOR ${nextFloor}! (+35% HP)
          </button>
          <button type="button" class="bb-btn bb-btn-green" data-act="spire-cashout">
            CASH OUT TO TOWN
          </button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-act="spire-climb"]')?.addEventListener('click', () => {
      audioSystem.playUiClick();
      this.activeModal = 'none';
      this.actions.onSpireClimb();
    });
    this.modalEl.querySelector('[data-act="spire-cashout"]')?.addEventListener('click', () => {
      audioSystem.playUiClick();
      this.activeModal = 'none';
      this.actions.onSpireCashOut();
    });
  }

  private renderRunEndModal(snap: HudSnapshot): void {
    this.modalEl.classList.remove('bb-hidden');
    const save = saveSystem.get();
    const isWin = snap.state === 'victory';
    const secs = Math.floor(snap.elapsedSec);
    const timeStr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

    const nextZone: ZoneId | null =
      snap.zone.id === 'meadow' ? 'sugar' : snap.zone.id === 'sugar' ? 'lava' : null;

    this.modalEl.innerHTML = `
      <div class="bb-modal" style="width:min(560px,94vw);">
        <div class="bb-modal-header" style="justify-content:center;">
          <div class="bb-title-font" style="font-size:34px;color:${isWin ? '#FFD23F' : '#FF4D8D'};text-shadow:0 4px 0 #0B0F26;">
            ${isWin ? 'DRAGON SLAIN — REALM COMPLETE!' : 'KNOCKED OUT!'}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;text-align:center;">
          <div class="bb-item-card">
            ${ICONS.coin}
            <strong class="bb-title-font" style="font-size:22px;color:#FFD23F;">${save.coins}</strong>
            <span style="font-size:14px;">Coins</span>
          </div>
          <div class="bb-item-card">
            ${ICONS.gem}
            <strong class="bb-title-font" style="font-size:22px;color:#3FE6FF;">${save.gems}</strong>
            <span style="font-size:14px;">Gems</span>
          </div>
          <div class="bb-item-card">
            ${ICONS.chest}
            <strong class="bb-title-font" style="font-size:22px;color:#3DDC5A;">${timeStr}</strong>
            <span style="font-size:14px;">Time</span>
          </div>
        </div>
        <div class="bb-btn-row">
          ${isWin && nextZone ? `<button type="button" class="bb-btn bb-btn-green" data-act="next-realm">NEXT REALM!</button>` : ''}
          <button type="button" class="bb-btn bb-btn-orange" data-act="retry">RETRY</button>
          <button type="button" class="bb-btn" data-act="wardrobe">Wardrobe</button>
          <button type="button" class="bb-btn" data-act="forge">Forge</button>
        </div>
      </div>
    `;

    this.modalEl.querySelector('[data-act="next-realm"]')?.addEventListener('click', () => {
      if (!nextZone) return;
      audioSystem.playUiClick();
      this.activeModal = 'none';
      this.actions.onZoneSwitch(nextZone);
    });
    this.modalEl.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
      audioSystem.playUiClick();
      this.activeModal = 'none';
      this.actions.onRestart();
    });
    this.modalEl.querySelector('[data-act="wardrobe"]')?.addEventListener('click', () => {
      this.activeModal = 'wardrobe';
      this.renderWardrobeModal();
    });
    this.modalEl.querySelector('[data-act="forge"]')?.addEventListener('click', () => {
      this.activeModal = 'forge';
      this.renderForgeModal();
    });
  }
}
