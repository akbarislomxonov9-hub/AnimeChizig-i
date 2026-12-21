import * as THREE from 'three';

export const INK_COLOR = 0x161a24;

let cachedToon3: THREE.DataTexture | null = null;
let cachedToon4: THREE.DataTexture | null = null;

export function getToonGradient(steps: 3 | 4 = 3): THREE.DataTexture {
  if (steps === 3 && cachedToon3) return cachedToon3;
  if (steps === 4 && cachedToon4) return cachedToon4;

  const data =
    steps === 3
      ? new Uint8Array([92, 178, 255])
      : new Uint8Array([70, 138, 204, 255]);

  const tex = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  if (steps === 3) cachedToon3 = tex;
  else cachedToon4 = tex;
  return tex;
}

export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.035,
  color = INK_COLOR,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

export function createPlasterWallTexture(
  baseHex = '#ede8db',
  beamHex = '#2f2928',
  maxAniso = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle hand-painted stucco mottling
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(130, 118, 98, 0.06)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(
      (i * 53) % 256,
      (i * 89) % 256,
      26 + (i % 18),
      14 + (i % 12),
    );
  }

  // Timber frame beams
  ctx.fillStyle = beamHex;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 236, 256, 20);
  ctx.fillRect(0, 118, 256, 10);
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  ctx.fillRect(122, 0, 12, 256);

  // Shoji window panes
  const drawWindow = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#313748';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#f2e4bd';
    ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
    ctx.strokeStyle = beamHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 5);
    ctx.lineTo(x + w / 2, y + h - 5);
    ctx.moveTo(x + 5, y + h / 2);
    ctx.lineTo(x + w - 5, y + h / 2);
    ctx.stroke();
  };

  drawWindow(34, 34, 68, 66);
  drawWindow(154, 34, 68, 66);
  drawWindow(34, 148, 68, 66);
  drawWindow(154, 148, 68, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createRoofTileTexture(
  baseHex = '#2e3f63',
  stripeHex = '#1f2b47',
  highlightHex = '#4b6496',
  maxAniso = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Tile ridges
  const cols = 12;
  const colW = 256 / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * colW;
    ctx.fillStyle = stripeHex;
    ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = highlightHex;
    ctx.fillRect(x + 5, 0, 3, 256);
  }

  // Horizontal overlapping tile rows
  const rows = 8;
  const rowH = 256 / rows;
  ctx.strokeStyle = 'rgba(15, 20, 34, 0.55)';
  ctx.lineWidth = 3;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createStoneWallTexture(maxAniso = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5a6069';
  ctx.fillRect(0, 0, 256, 256);

  const stoneColors = ['#7c828c', '#69707a', '#8c929c', '#5f646d', '#92979d'];
  let y = 0;
  let row = 0;
  while (y < 256) {
    const h = 28 + ((row * 17) % 18);
    let x = row % 2 === 0 ? 0 : -22;
    let col = 0;
    while (x < 256) {
      const w = 44 + (((row + col) * 23) % 30);
      ctx.fillStyle = stoneColors[(row * 3 + col) % stoneColors.length];
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      // Top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 2, y + 2, w - 4, 5);
      // Bottom shade
      ctx.fillStyle = 'rgba(20,24,34,0.22)';
      ctx.fillRect(x + 2, y + h - 6, w - 4, 4);
      x += w;
      col++;
    }
    y += h;
    row++;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createRoadTerrainTexture(
  worldSize: number,
  roadCenterXAtZ: (z: number) => number,
  maxAniso = 4,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Lush anime meadow base
  ctx.fillStyle = '#7bb44a';
  ctx.fillRect(0, 0, size, size);

  // Broad grass value bands
  for (let i = 0; i < 480; i++) {
    const px = ((i * 197.3) % 1) * size;
    const py = ((i * 311.7) % 1) * size;
    const r = 16 + (i % 40);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(139, 196, 82, 0.45)'
        : i % 3 === 1
          ? 'rgba(92, 148, 54, 0.35)'
          : 'rgba(176, 206, 92, 0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.4, r * 0.85, (i % 6) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const toCanvas = (x: number, z: number) => ({
    cx: ((x + worldSize / 2) / worldSize) * size,
    cy: ((z + worldSize / 2) / worldSize) * size,
  });

  // Dirt embankment edge along winding main road
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let z = -worldSize * 0.42; z <= worldSize * 0.48; z += 4) {
    const p = toCanvas(roadCenterXAtZ(z), z);
    if (z === -worldSize * 0.42) ctx.moveTo(p.cx, p.cy);
    else ctx.lineTo(p.cx, p.cy);
  }
  ctx.strokeStyle = '#9a8052';
  ctx.lineWidth = 42;
  ctx.stroke();

  // Cross road to West Market & East Shrine
  const cwL = toCanvas(-175, 4);
  const cwR = toCanvas(175, 4);
  ctx.beginPath();
  ctx.moveTo(cwL.cx, cwL.cy);
  ctx.lineTo(cwR.cx, cwR.cy);
  ctx.strokeStyle = '#9a8052';
  ctx.lineWidth = 34;
  ctx.stroke();

  // Ochre bumpy road core (main + cross)
  ctx.beginPath();
  for (let z = -worldSize * 0.42; z <= worldSize * 0.48; z += 4) {
    const p = toCanvas(roadCenterXAtZ(z), z);
    if (z === -worldSize * 0.42) ctx.moveTo(p.cx, p.cy);
    else ctx.lineTo(p.cx, p.cy);
  }
  ctx.strokeStyle = '#c8aa74';
  ctx.lineWidth = 28;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cwL.cx, cwL.cy);
  ctx.lineTo(cwR.cx, cwR.cy);
  ctx.strokeStyle = '#c8aa74';
  ctx.lineWidth = 23;
  ctx.stroke();

  // Worn lighter center path
  ctx.beginPath();
  for (let z = -worldSize * 0.42; z <= worldSize * 0.48; z += 4) {
    const p = toCanvas(roadCenterXAtZ(z), z);
    if (z === -worldSize * 0.42) ctx.moveTo(p.cx, p.cy);
    else ctx.lineTo(p.cx, p.cy);
  }
  ctx.strokeStyle = '#dcc593';
  ctx.lineWidth = 13;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cwL.cx, cwL.cy);
  ctx.lineTo(cwR.cx, cwR.cy);
  ctx.strokeStyle = '#dcc593';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Grand village courtyard plaza around castle forecourt
  const plaza = toCanvas(0, -10);
  ctx.fillStyle = '#a88d5d';
  ctx.beginPath();
  ctx.ellipse(plaza.cx, plaza.cy, 96, 80, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfc19d';
  ctx.beginPath();
  ctx.ellipse(plaza.cx, plaza.cy, 82, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cobblestone pavers & ruts along the giant bumpy road
  for (let z = -112; z <= 144; z += 3.2) {
    const rx = roadCenterXAtZ(z);
    for (let lane = -2; lane <= 2; lane++) {
      const jitter = Math.sin(z * 0.95 + lane * 4.3) * 1.6;
      const p = toCanvas(rx + lane * 2.8 + jitter, z + jitter * 0.5);
      const isDark = ((Math.floor(z * 2) + lane * 7) & 1) === 0;
      ctx.fillStyle = isDark
        ? 'rgba(122, 102, 74, 0.5)'
        : 'rgba(232, 218, 185, 0.52)';
      ctx.beginPath();
      ctx.ellipse(p.cx, p.cy, 5 + (lane === 0 ? 2 : 0), 3.5, jitter, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stylized grass tufts and tiny wildflower dots off road
  for (let i = 0; i < 620; i++) {
    const wx = (((i * 73.13) % 1) - 0.5) * worldSize * 0.86;
    const wz = (((i * 151.7) % 1) - 0.5) * worldSize * 0.86;
    if (Math.abs(wx - roadCenterXAtZ(wz)) < 14) continue;
    const p = toCanvas(wx, wz);
    ctx.fillStyle = i % 9 === 0 ? '#f6e788' : '#538a35';
    ctx.fillRect(p.cx, p.cy, i % 9 === 0 ? 3 : 4, i % 9 === 0 ? 3 : 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMagicCircleTexture(
  primaryHex: string,
  secondaryHex: string,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft outer glow
  const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 250);
  glow.addColorStop(0, `${secondaryHex}66`);
  glow.addColorStop(0.55, `${primaryHex}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = secondaryHex;
  ctx.shadowColor = primaryHex;
  ctx.shadowBlur = 14;

  // Outer rings
  const radii = [228, 206, 174, 128, 72];
  radii.forEach((r, idx) => {
    ctx.lineWidth = idx === 0 || idx === 2 ? 6 : 3;
    ctx.strokeStyle = idx % 2 === 0 ? secondaryHex : primaryHex;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 8-point sacred star (two rotated squares)
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.rotate((rot * Math.PI) / 4);
    ctx.lineWidth = 4;
    ctx.strokeStyle = secondaryHex;
    ctx.strokeRect(-122, -122, 244, 244);
    ctx.restore();
  }

  // 12 radial spokes & outer rune ticks
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 2 === 0 ? 174 : 206;
    const outer = 228;
    ctx.lineWidth = i % 2 === 0 ? 4 : 2.5;
    ctx.strokeStyle = i % 2 === 0 ? secondaryHex : primaryHex;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();

    // Small sacred diamond node
    if (i % 2 === 0) {
      const dr = 190;
      ctx.save();
      ctx.translate(Math.cos(a) * dr, Math.sin(a) * dr);
      ctx.rotate(a + Math.PI / 4);
      ctx.fillStyle = secondaryHex;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }

  // Inner hexagon
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 126;
    const y = Math.sin(a) * 126;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = primaryHex;
  ctx.stroke();

  // Center emblem
  ctx.fillStyle = secondaryHex;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCraterTexture(isBlueBasin = true): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
  if (isBlueBasin) {
    grad.addColorStop(0, '#4f86b8');
    grad.addColorStop(0.55, '#3b6d9c');
    grad.addColorStop(0.68, '#2b282b');
    grad.addColorStop(0.84, '#443b33');
    grad.addColorStop(1, 'rgba(68, 59, 51, 0)');
  } else {
    grad.addColorStop(0, '#171519');
    grad.addColorStop(0.45, '#2b2427');
    grad.addColorStop(0.74, '#4a3d34');
    grad.addColorStop(1, 'rgba(74, 61, 52, 0)');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  // Jagged scorch rim rays
  ctx.strokeStyle = 'rgba(20, 18, 22, 0.72)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.sin(i * 3.1) * 0.12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
    ctx.lineTo(
      cx + Math.cos(a) * (95 + (i % 3) * 14),
      cy + Math.sin(a) * (95 + (i % 3) * 14),
    );
    ctx.stroke();
  }

  // Sparkling impact flecks inside basin (matching video 00:38)
  if (isBlueBasin) {
    ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
    for (let i = 0; i < 28; i++) {
      const a = i * 2.399;
      const r = 14 + ((i * 19) % 52);
      ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
