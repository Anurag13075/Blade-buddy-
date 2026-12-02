import { crazyGames } from '../sdk/crazyGames';

export interface MoveInput {
  x: number;
  z: number;
  orbitYawDelta: number;
  dashPressed: boolean;
  superPressed: boolean;
  cyclonePressed: boolean;
  pointerSteerActive: boolean;
  pointerNdcX: number;
  pointerNdcY: number;
}

export class InputManager {
  private keysDown = new Set<string>();
  private joyX = 0;
  private joyZ = 0;
  private rmbDown = false;
  private lmbDown = false;
  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private lastPointerX = 0;
  private orbitYawDelta = 0;
  private dashQueued = false;
  private superQueued = false;
  private cycloneQueued = false;
  private isMobile = false;

  private cleanupFns: Array<() => void> = [];

  public attach(
    canvas: HTMLCanvasElement,
    callbacks: {
      onPauseToggle: () => void;
      onMuteToggle: () => void;
      onOpenPerks: () => void;
      onOpenWardrobe: () => void;
      onOpenForge: () => void;
      onEatFood: () => void;
      onPickPerk: (index: number) => void;
      onRerollPerk: () => void;
      onAutoBlurPause: () => void;
      onUserGesture: () => void;
    }
  ): void {
    this.detach();
    this.isMobile = crazyGames.getDeviceType() !== 'desktop';

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.pointerNdcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      callbacks.onUserGesture();
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (e.repeat) {
        this.keysDown.add(e.code);
        return;
      }
      this.keysDown.add(e.code);

      if (e.code === 'Space') {
        this.dashQueued = true;
      } else if (e.code === 'KeyE') {
        this.superQueued = true;
      } else if (e.code === 'KeyQ') {
        this.cycloneQueued = true;
      } else if (e.code === 'KeyP') {
        callbacks.onOpenPerks();
      } else if (e.code === 'KeyB') {
        callbacks.onOpenWardrobe();
      } else if (e.code === 'KeyF') {
        callbacks.onOpenForge();
      } else if (e.code === 'KeyH') {
        callbacks.onEatFood();
      } else if (e.code === 'KeyM') {
        callbacks.onMuteToggle();
      } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
        callbacks.onPickPerk(0);
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        callbacks.onPickPerk(1);
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        callbacks.onPickPerk(2);
      } else if (e.code === 'KeyR') {
        callbacks.onRerollPerk();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        callbacks.onPauseToggle();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    };

    const onPointerDown = (e: PointerEvent) => {
      callbacks.onUserGesture();
      updateNdc(e.clientX, e.clientY);
      if (e.button === 2) {
        this.rmbDown = true;
        this.lastPointerX = e.clientX;
      } else if (e.button === 0 && !this.isMobile) {
        this.lmbDown = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e.clientX, e.clientY);
      if (this.rmbDown) {
        const dx = e.clientX - this.lastPointerX;
        this.lastPointerX = e.clientX;
        this.orbitYawDelta -= dx * 0.006;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) this.rmbDown = false;
      if (e.button === 0) this.lmbDown = false;
    };

    const onTouchEnd = () => callbacks.onUserGesture();
    const onWheel = (e: WheelEvent) => e.preventDefault();
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onVisibility = () => {
      if (document.hidden) {
        this.keysDown.clear();
        this.rmbDown = false;
        this.lmbDown = false;
        callbacks.onAutoBlurPause();
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('visibilitychange', onVisibility);

    this.cleanupFns = [
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => canvas.removeEventListener('pointerdown', onPointerDown),
      () => window.removeEventListener('pointermove', onPointerMove),
      () => window.removeEventListener('pointerup', onPointerUp),
      () => window.removeEventListener('touchend', onTouchEnd),
      () => window.removeEventListener('wheel', onWheel),
      () => window.removeEventListener('contextmenu', onContextMenu),
      () => document.removeEventListener('visibilitychange', onVisibility),
    ];
  }

  public queueDash(): void {
    this.dashQueued = true;
  }

  public queueSuper(): void {
    this.superQueued = true;
  }

  public queueCyclone(): void {
    this.cycloneQueued = true;
  }

  public setJoystick(x: number, z: number): void {
    this.joyX = x;
    this.joyZ = z;
  }

  public isMobileLayout(): boolean {
    return this.isMobile;
  }

  public sample(): MoveInput {
    let x = 0;
    let z = 0;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) x -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) x += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) z -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) z += 1;

    if (x === 0 && z === 0 && (this.joyX !== 0 || this.joyZ !== 0)) {
      x = this.joyX;
      z = this.joyZ;
    }

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }

    const yaw = this.orbitYawDelta;
    this.orbitYawDelta = 0;

    const dashPressed = this.dashQueued;
    this.dashQueued = false;
    const superPressed = this.superQueued;
    this.superQueued = false;
    const cyclonePressed = this.cycloneQueued;
    this.cycloneQueued = false;

    return {
      x,
      z,
      orbitYawDelta: yaw,
      dashPressed,
      superPressed,
      cyclonePressed,
      pointerSteerActive: x === 0 && z === 0 && this.lmbDown,
      pointerNdcX: this.pointerNdcX,
      pointerNdcY: this.pointerNdcY,
    };
  }

  public detach(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    this.keysDown.clear();
  }
}

export const inputManager = new InputManager();
