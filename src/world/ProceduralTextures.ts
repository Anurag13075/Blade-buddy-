import * as THREE from 'three';

export type HeroMouthState = 'neutral' | 'determined' | 'hurt' | 'happy';

export function createStudTexture(
  baseHex: string,
  shadeHex: string,
  highlightHex: string,
  repeat = 28
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = shadeHex;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.18;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.globalAlpha = 1;

  const positions = [32, 96];
  for (const x of positions) {
    for (const y of positions) {
      ctx.fillStyle = shadeHex;
      ctx.beginPath();
      ctx.arc(x, y + 3, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = baseHex;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = highlightHex;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 12, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCastleBrickTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9AA6B8';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#6F7B8F';
  ctx.lineWidth = 4;
  for (let y = 0; y < size; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBlobShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(11, 15, 38, 0.52)');
  g.addColorStop(0.65, 'rgba(11, 15, 38, 0.25)');
  g.addColorStop(1, 'rgba(11, 15, 38, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createHeroFaceTexture(
  mouth: HeroMouthState,
  skinHex = '#FFCFA4',
  browHex = '#592B14'
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(255, 110, 140, 0.38)';
  ctx.beginPath();
  ctx.ellipse(48, 156, 22, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(208, 156, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = '#0B0F26';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 21, 27, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#141B3A';
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy + 2, 13, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 8, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 7, cy + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  };

  drawEye(82, 112);
  drawEye(174, 112);

  ctx.strokeStyle = browHex;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  if (mouth === 'determined') {
    ctx.beginPath();
    ctx.moveTo(52, 64);
    ctx.lineTo(104, 78);
    ctx.moveTo(204, 64);
    ctx.lineTo(152, 78);
    ctx.stroke();
  } else if (mouth === 'hurt') {
    ctx.beginPath();
    ctx.moveTo(52, 78);
    ctx.lineTo(104, 66);
    ctx.moveTo(204, 78);
    ctx.lineTo(152, 66);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(58, 66);
    ctx.quadraticCurveTo(82, 56, 104, 66);
    ctx.moveTo(152, 66);
    ctx.quadraticCurveTo(174, 56, 198, 66);
    ctx.stroke();
  }

  ctx.strokeStyle = '#0B0F26';
  ctx.fillStyle = '#E11D48';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  if (mouth === 'neutral') {
    ctx.beginPath();
    ctx.arc(128, 176, 24, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (mouth === 'determined') {
    ctx.beginPath();
    ctx.moveTo(102, 178);
    ctx.quadraticCurveTo(128, 196, 156, 174);
    ctx.stroke();
  } else if (mouth === 'hurt') {
    ctx.fillStyle = '#0B0F26';
    ctx.beginPath();
    ctx.ellipse(128, 186, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(128, 172, 28, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSlimeFaceTexture(
  bodyHex = '#4DE067',
  angry = true
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bodyHex;
  ctx.fillRect(0, 0, size, size);

  // Glossy slime dome highlight
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.ellipse(90, 48, 42, 16, -0.35, 0, Math.PI * 2);
  ctx.fill();

  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = '#0B0F26';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0B0F26';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  };

  drawEye(92, 118);
  drawEye(164, 118);

  if (angry) {
    ctx.strokeStyle = '#0B0F26';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64, 82);
    ctx.lineTo(108, 98);
    ctx.moveTo(192, 82);
    ctx.lineTo(148, 98);
    ctx.stroke();
  }

  // Cute frown/grin
  ctx.strokeStyle = '#0B0F26';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 182, 22, Math.PI + 0.35, -0.35);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(text: string, bgHex: string, textHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#0B0F26';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 114);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGolemFaceTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, 0, size, size);

  // Cracked stone brow & jaw
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(22, 46);
  ctx.lineTo(106, 86);
  ctx.lineTo(150, 86);
  ctx.lineTo(234, 46);
  ctx.stroke();

  // Glowing purple eyes!
  ctx.fillStyle = '#0B0F26';
  ctx.fillRect(42, 84, 64, 42);
  ctx.fillRect(150, 84, 64, 42);
  ctx.fillStyle = '#D946EF';
  ctx.fillRect(52, 94, 44, 24);
  ctx.fillRect(160, 94, 44, 24);

  // Chiseled zig-zag jaw
  ctx.fillStyle = '#0B0F26';
  ctx.beginPath();
  ctx.moveTo(46, 178);
  ctx.lineTo(78, 198);
  ctx.lineTo(106, 176);
  ctx.lineTo(150, 176);
  ctx.lineTo(178, 198);
  ctx.lineTo(210, 178);
  ctx.lineTo(210, 222);
  ctx.lineTo(46, 222);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2E9BFF';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#5FD1FF';
  for (let i = 0; i < 16; i++) {
    const x = (i * 53) % 210;
    const y = (i * 37) % 230;
    ctx.fillRect(x, y, 42, 12);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 10; i++) {
    const x = (i * 71 + 15) % 210;
    const y = (i * 49 + 12) % 235;
    ctx.fillRect(x, y, 24, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
