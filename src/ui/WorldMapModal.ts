import {
  BIOME_DEFS,
  getBiomeAtWorldPos,
  getChunkKey,
  WORLD_LANDMARKS,
  WORLD_STREAM_CONFIG,
  WORLD_WAYPOINTS,
} from '../config/worldConfig';
import { HudSnapshot } from '../scenes/BladeBuddyGame';

export type MapFilter = 'all' | 'waypoints' | 'landmarks';

export function renderWorldMapModalContent(
  modalEl: HTMLElement,
  snap: HudSnapshot,
  filter: MapFilter,
  callbacks: {
    onFilterChange: (next: MapFilter) => void;
    onFastTravel: (wpId: string) => void;
    onSetPin: (pin: { x: number; z: number } | null) => void;
    onClose: () => void;
  }
): void {
  const worldSpan =
    (WORLD_STREAM_CONFIG.maxChunkCoord - WORLD_STREAM_CONFIG.minChunkCoord + 1) *
    WORLD_STREAM_CONFIG.chunkSize;
  const halfWorld = worldSpan * 0.5;
  const exploredSet = new Set(snap.exploredChunks);
  const discoveredSet = new Set(snap.discoveredWaypoints);
  const totalChunks =
    (WORLD_STREAM_CONFIG.maxChunkCoord - WORLD_STREAM_CONFIG.minChunkCoord + 1) ** 2;
  const pctExplored = Math.min(100, Math.round((exploredSet.size / totalChunks) * 100));

  const wpButtonsHtml = WORLD_WAYPOINTS.map((wp) => {
    const unlocked = wp.startDiscovered || discoveredSet.has(wp.id);
    const biomeCol = BIOME_DEFS[wp.biome].mapColor;
    const onCooldown = snap.fastTravelCd > 0.1;
    return `
      <button
        type="button"
        class="bb-map-wp-btn ${unlocked ? 'unlocked' : 'locked'}"
        data-wp-travel="${wp.id}"
        ${!unlocked || onCooldown ? 'disabled' : ''}
      >
        <span class="bb-map-wp-dot" style="background:${unlocked ? biomeCol : '#64748B'};"></span>
        <span class="bb-map-wp-name">${wp.name}</span>
        <span class="bb-map-wp-tag">${
          !unlocked ? 'LOCKED' : onCooldown ? `${Math.ceil(snap.fastTravelCd)}s` : 'TRAVEL'
        }</span>
      </button>
    `;
  }).join('');

  modalEl.innerHTML = `
    <div class="bb-modal-header">
      <span class="bb-modal-title">WORLD MAP • ${pctExplored}% EXPLORED</span>
      <button type="button" class="bb-close-btn" data-close-modal="1">X</button>
    </div>

    <div class="bb-map-toolbar">
      <div class="bb-tabs">
        <button type="button" class="bb-tab ${filter === 'all' ? 'active' : ''}" data-map-filter="all">ALL</button>
        <button type="button" class="bb-tab ${filter === 'waypoints' ? 'active' : ''}" data-map-filter="waypoints">WAYPOINTS</button>
        <button type="button" class="bb-tab ${filter === 'landmarks' ? 'active' : ''}" data-map-filter="landmarks">LANDMARKS</button>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <span class="bb-map-biome-tag">${snap.biomeName} • ${snap.dayPeriod}</span>
        ${
          snap.customPin
            ? '<button type="button" class="bb-btn bb-btn-red bb-btn-sm" data-clear-pin="1">CLEAR PIN</button>'
            : '<span class="bb-map-tip">Click map to drop pin</span>'
        }
      </div>
    </div>

    <div class="bb-map-body">
      <div class="bb-map-canvas-wrap">
        <canvas class="bb-map-canvas" data-el="world-map-canvas" width="460" height="460"></canvas>
      </div>
      <div class="bb-map-sidebar">
        <div class="bb-map-section-title">FAST TRAVEL WAYPOINTS</div>
        <div class="bb-map-wp-list">${wpButtonsHtml}</div>
      </div>
    </div>
  `;

  modalEl.querySelector('[data-close-modal="1"]')?.addEventListener('click', () => {
    callbacks.onClose();
  });

  modalEl.querySelectorAll<HTMLElement>('[data-map-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onFilterChange(btn.dataset.mapFilter as MapFilter);
    });
  });

  modalEl.querySelector('[data-clear-pin="1"]')?.addEventListener('click', () => {
    callbacks.onSetPin(null);
  });

  modalEl.querySelectorAll<HTMLElement>('[data-wp-travel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.wpTravel;
      if (id) callbacks.onFastTravel(id);
    });
  });

  const canvas = modalEl.querySelector<HTMLCanvasElement>('[data-el="world-map-canvas"]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  const cells = WORLD_STREAM_CONFIG.maxChunkCoord - WORLD_STREAM_CONFIG.minChunkCoord + 1;
  const cellPx = size / cells;

  // Background navy grid
  ctx.fillStyle = '#0B0F26';
  ctx.fillRect(0, 0, size, size);

  for (let cz = WORLD_STREAM_CONFIG.minChunkCoord; cz <= WORLD_STREAM_CONFIG.maxChunkCoord; cz++) {
    for (let cx = WORLD_STREAM_CONFIG.minChunkCoord; cx <= WORLD_STREAM_CONFIG.maxChunkCoord; cx++) {
      const gx = (cx - WORLD_STREAM_CONFIG.minChunkCoord) * cellPx;
      const gz = (cz - WORLD_STREAM_CONFIG.minChunkCoord) * cellPx;
      const key = getChunkKey(cx, cz);
      const wx = cx * WORLD_STREAM_CONFIG.chunkSize;
      const wz = cz * WORLD_STREAM_CONFIG.chunkSize;
      const biome = getBiomeAtWorldPos(wx, wz);

      if (exploredSet.has(key)) {
        ctx.fillStyle = biome.mapColor;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(gx + 1, gz + 1, cellPx - 2, cellPx - 2);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#171E3E';
        ctx.fillRect(gx + 1, gz + 1, cellPx - 2, cellPx - 2);
      }
    }
  }

  const toCanvas = (wx: number, wz: number) => ({
    x: ((wx + halfWorld) / worldSpan) * size,
    y: ((wz + halfWorld) / worldSpan) * size,
  });

  // Biome Labels
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('SUGAR CANYON', size * 0.2, 22);
  ctx.fillText('MEADOW MAYHEM', size * 0.5, 22);
  ctx.fillText('LAVA LAGOON', size * 0.8, 22);

  // Landmarks
  if (filter === 'all' || filter === 'landmarks') {
    for (const lm of WORLD_LANDMARKS) {
      const p = toCanvas(lm.x, lm.z);
      ctx.fillStyle = lm.color;
      ctx.strokeStyle = '#0B0F26';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Waypoints
  if (filter === 'all' || filter === 'waypoints') {
    for (const wp of WORLD_WAYPOINTS) {
      const p = toCanvas(wp.x, wp.z);
      const unlocked = wp.startDiscovered || discoveredSet.has(wp.id);
      ctx.fillStyle = unlocked ? '#3FE6FF' : '#94A3B8';
      ctx.strokeStyle = '#0B0F26';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 7);
      ctx.lineTo(p.x + 7, p.y);
      ctx.lineTo(p.x, p.y + 7);
      ctx.lineTo(p.x - 7, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Custom Pin
  if (snap.customPin) {
    const p = toCanvas(snap.customPin.x, snap.customPin.z);
    ctx.fillStyle = '#FF4D8D';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hero position
  const heroPos = toCanvas(snap.minimapHeroX, snap.minimapHeroZ);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0B0F26';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(heroPos.x, heroPos.y, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  canvas.addEventListener('click', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / rect.width;
    const ny = (ev.clientY - rect.top) / rect.height;
    const wx = Math.round((nx * worldSpan - halfWorld) * 10) / 10;
    const wz = Math.round((ny * worldSpan - halfWorld) * 10) / 10;
    callbacks.onSetPin({
      x: Math.max(-WORLD_STREAM_CONFIG.worldHalfExtent, Math.min(WORLD_STREAM_CONFIG.worldHalfExtent, wx)),
      z: Math.max(-WORLD_STREAM_CONFIG.worldHalfExtent, Math.min(WORLD_STREAM_CONFIG.worldHalfExtent, wz)),
    });
  });
}
