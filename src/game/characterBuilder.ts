import * as THREE from 'three';
import { CharacterAppearance, FighterDefinition, sanitizeAppearance } from './fighters';

export interface CharacterAvatarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  auraRing: THREE.Mesh;
  nameSprite: THREE.Sprite | null;
  faceTexture: THREE.CanvasTexture;
}

function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

function addOutline(mesh: THREE.Mesh, thickness = 1.055, color = 0x14161f): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const hull = new THREE.Mesh(mesh.geometry, mat);
  hull.scale.setScalar(thickness);
  mesh.add(hull);
  return hull;
}

/** Paint a crisp, lifelike 512x512 realistic human face texture matching CharacterAppearance. */
export function drawFaceCanvas(
  canvas: HTMLCanvasElement,
  app: CharacterAppearance,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const skinDark = shadeHex(app.skinTone, 0.78);
  const skinMid = shadeHex(app.skinTone, 0.89);
  const skinLight = shadeHex(app.skinTone, 1.07);

  // 1. Base realistic skin with 3D spherical lighting gradient (lit forehead/cheekbones, shaded temples & jaw)
  ctx.fillStyle = app.skinTone;
  ctx.fillRect(0, 0, w, h);

  const faceGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.5, w * 0.56);
  faceGrad.addColorStop(0, skinLight);
  faceGrad.addColorStop(0.55, app.skinTone);
  faceGrad.addColorStop(0.84, skinMid);
  faceGrad.addColorStop(1, skinDark);
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, w, h);

  // Forehead soft light patch
  const fhGrad = ctx.createRadialGradient(w * 0.5, h * 0.25, 10, w * 0.5, h * 0.26, 120);
  fhGrad.addColorStop(0, 'rgba(255, 248, 238, 0.24)');
  fhGrad.addColorStop(1, 'rgba(255, 248, 238, 0)');
  ctx.fillStyle = fhGrad;
  ctx.fillRect(0, 0, w, h * 0.45);

  // Subtle jaw & under-chin shadow
  const jawGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  jawGrad.addColorStop(0, 'rgba(55, 30, 22, 0)');
  jawGrad.addColorStop(0.65, 'rgba(65, 36, 26, 0.12)');
  jawGrad.addColorStop(1, 'rgba(50, 26, 18, 0.34)');
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Realistic soft subsurface warmth across cheeks & nose bridge
  for (const cx of [w * 0.28, w * 0.72]) {
    const blush = ctx.createRadialGradient(cx, h * 0.58, 6, cx, h * 0.58, 64);
    blush.addColorStop(0, 'rgba(218, 108, 96, 0.20)');
    blush.addColorStop(1, 'rgba(218, 108, 96, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx, h * 0.58, 64, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft cheek/nasolabial subtle sculpting lines
  ctx.strokeStyle = 'rgba(92, 52, 40, 0.14)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + side * 34, h * 0.62);
    ctx.quadraticCurveTo(w * 0.5 + side * 52, h * 0.68, w * 0.5 + side * 46, h * 0.75);
    ctx.stroke();
  }

  // Forehead mark / ninja crest
  if (app.scarStyle === 'forehead') {
    ctx.strokeStyle = '#7f1d1d';
    ctx.fillStyle = '#dc2626';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.21);
    ctx.lineTo(w * 0.535, h * 0.275);
    ctx.lineTo(w * 0.5, h * 0.34);
    ctx.lineTo(w * 0.465, h * 0.275);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Realistic Human Eyes with shaded eye sockets, eyelids, limbal ring & fibered iris
  const eyeY = h * 0.475;
  const eyeOffX = w * 0.165;
  for (const side of [-1, 1]) {
    const cx = w * 0.5 + side * eyeOffX;
    ctx.save();
    ctx.translate(cx, eyeY);
    if (side === 1) ctx.scale(-1, 1);

    // Eye socket ambient shadow
    const sockGrad = ctx.createRadialGradient(0, -4, 8, 0, -2, 68);
    sockGrad.addColorStop(0, 'rgba(72, 42, 32, 0.24)');
    sockGrad.addColorStop(1, 'rgba(72, 42, 32, 0)');
    ctx.fillStyle = sockGrad;
    ctx.beginPath();
    ctx.ellipse(0, -2, 64, 42, 0, 0, Math.PI * 2);
    ctx.fill();

    const eyeW = app.eyeShape === 'round' ? 42 : 46;
    const eyeH =
      app.eyeShape === 'round'
        ? 25
        : app.eyeShape === 'calm'
          ? 17
          : app.eyeShape === 'fierce'
            ? 19
            : 21;
    const slant = app.eyeShape === 'fierce' ? -6 : app.eyeShape === 'sharp' ? -4 : 0;

    // Upper eyelid fold / crease
    ctx.strokeStyle = 'rgba(78, 44, 34, 0.42)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-eyeW * 0.85, -eyeH * 0.85 - slant * 0.5);
    ctx.quadraticCurveTo(0, -eyeH * 1.65, eyeW * 0.9, -eyeH * 0.5 + slant * 0.4);
    ctx.stroke();

    // Almond eye contour (sclera)
    const scleraPath = () => {
      ctx.beginPath();
      ctx.moveTo(-eyeW, 2 - slant);
      ctx.quadraticCurveTo(-eyeW * 0.15, -eyeH * 1.25, eyeW, 1 + slant);
      ctx.quadraticCurveTo(0, eyeH * 1.05, -eyeW, 2 - slant);
      ctx.closePath();
    };
    const scleraGrad = ctx.createLinearGradient(0, -eyeH, 0, eyeH);
    scleraGrad.addColorStop(0, '#cfd4de');
    scleraGrad.addColorStop(0.28, '#f4f6f9');
    scleraGrad.addColorStop(0.85, '#eceff5');
    scleraGrad.addColorStop(1, '#d8d2d0');
    ctx.fillStyle = scleraGrad;
    scleraPath();
    ctx.fill();

    // Clip inside eye
    ctx.save();
    scleraPath();
    ctx.clip();

    // Inner tear duct corner warmth (closest to nose = +eyeW in mirrored space? Actually side=-1 is left eye, nose is +x)
    const ductGrad = ctx.createRadialGradient(eyeW - 3, 2, 1, eyeW - 3, 2, 15);
    ductGrad.addColorStop(0, 'rgba(210, 120, 118, 0.72)');
    ductGrad.addColorStop(1, 'rgba(210, 120, 118, 0)');
    ctx.fillStyle = ductGrad;
    ctx.beginPath();
    ctx.arc(eyeW - 3, 2, 15, 0, Math.PI * 2);
    ctx.fill();

    // Detailed human iris with outer limbal ring + radial fibers + collarette
    const irisR = app.eyeShape === 'round' ? 21 : 19.5;
    const irisGrad = ctx.createRadialGradient(0, 0, irisR * 0.25, 0, 0, irisR);
    irisGrad.addColorStop(0, shadeHex(app.eyeColor, 0.45));
    irisGrad.addColorStop(0.55, app.eyeColor);
    irisGrad.addColorStop(0.86, shadeHex(app.eyeColor, 0.62));
    irisGrad.addColorStop(1, '#12151f');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(2, 1, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iris fiber spokes for lifelike realism
    ctx.strokeStyle = shadeHex(app.eyeColor, 1.38);
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.4;
    for (let f = 0; f < 16; f++) {
      const a = (f / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(2 + Math.cos(a) * irisR * 0.36, 1 + Math.sin(a) * irisR * 0.36);
      ctx.lineTo(2 + Math.cos(a) * irisR * 0.88, 1 + Math.sin(a) * irisR * 0.88);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Deep natural pupil
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.arc(2, 1, irisR * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid cast shadow over top of iris & sclera
    const lidShadow = ctx.createLinearGradient(0, -eyeH, 0, 4);
    lidShadow.addColorStop(0, 'rgba(20, 14, 18, 0.48)');
    lidShadow.addColorStop(1, 'rgba(20, 14, 18, 0)');
    ctx.fillStyle = lidShadow;
    ctx.fillRect(-eyeW, -eyeH - 2, eyeW * 2, eyeH + 6);

    // Crisp realistic specular sky catchlights
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.ellipse(-4, -5.5, 5.2, 4.0, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(7.5, 5.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Soft upper & lower lash lines + individual delicate lashes
    ctx.strokeStyle = '#191315';
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeW - 2, 1.5 - slant);
    ctx.quadraticCurveTo(-eyeW * 0.15, -eyeH * 1.25, eyeW + 2, 1 + slant);
    ctx.stroke();

    ctx.lineWidth = 2.1;
    ctx.strokeStyle = 'rgba(38, 26, 24, 0.68)';
    for (let l = 0; l < 5; l++) {
      const lx = -eyeW * 0.85 + l * 10;
      const ly = -eyeH * 0.65 - (l === 2 ? 4 : 0);
      ctx.beginPath();
      ctx.moveTo(lx, ly + 4);
      ctx.lineTo(lx - 4 + l * 0.6, ly - 5);
      ctx.stroke();
    }

    // Subtle lower lid rim
    ctx.strokeStyle = 'rgba(90, 56, 48, 0.42)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-eyeW * 0.72, eyeH * 0.66);
    ctx.quadraticCurveTo(0, eyeH * 1.0, eyeW * 0.7, eyeH * 0.56);
    ctx.stroke();

    ctx.restore();
  }

  // 3. Natural Feathered Eyebrows (individual hair strokes!)
  const browColor = shadeHex(app.hairColor, 0.68);
  ctx.strokeStyle = browColor;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(w * 0.5 + side * eyeOffX, h * 0.37);
    if (side === 1) ctx.scale(-1, 1);

    const thick = app.browStyle === 'thick' ? 12 : 8.5;
    // Soft brow base shadow
    ctx.fillStyle = browColor;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(-46, app.browStyle === 'angry' ? -12 : 2);
    ctx.quadraticCurveTo(0, app.browStyle === 'arched' ? -16 : -6, 44, app.browStyle === 'angry' ? 12 : 3);
    ctx.lineTo(44, (app.browStyle === 'angry' ? 12 : 3) + thick);
    ctx.quadraticCurveTo(0, (app.browStyle === 'arched' ? -16 : -6) + thick, -46, (app.browStyle === 'angry' ? -12 : 2) + thick * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Fine individual brow hairs
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      const bx = -44 + t * 88;
      const archY =
        app.browStyle === 'angry'
          ? -12 + t * 24
          : app.browStyle === 'arched'
            ? -12 * Math.sin(t * Math.PI) + 4
            : -6 * Math.sin(t * Math.PI) + 4;
      ctx.beginPath();
      ctx.moveTo(bx, archY + thick * 0.6);
      ctx.lineTo(bx + (t < 0.7 ? -6 : -3), archY - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Sculpted Human Nose Bridge, Tip Highlight & Realistic Nostrils
  const noseW = app.noseSize === 'strong' ? 24 : app.noseSize === 'medium' ? 19 : 14;
  const noseBottomY = app.noseSize === 'strong' ? h * 0.635 : app.noseSize === 'medium' ? h * 0.618 : h * 0.6;

  // Soft side bridge shading
  for (const s of [-1, 1]) {
    const sideGrad = ctx.createLinearGradient(w * 0.5 + s * noseW, h * 0.5, w * 0.5, h * 0.5);
    sideGrad.addColorStop(0, 'rgba(85, 48, 36, 0.25)');
    sideGrad.addColorStop(1, 'rgba(85, 48, 36, 0)');
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.45);
    ctx.lineTo(w * 0.5 + s * noseW * 1.15, noseBottomY + 4);
    ctx.lineTo(w * 0.5, noseBottomY + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Underside nose shadow
  const tipShadow = ctx.createRadialGradient(w * 0.5, noseBottomY + 4, 2, w * 0.5, noseBottomY + 5, noseW * 1.35);
  tipShadow.addColorStop(0, 'rgba(72, 38, 28, 0.40)');
  tipShadow.addColorStop(1, 'rgba(72, 38, 28, 0)');
  ctx.fillStyle = tipShadow;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, noseBottomY + 4, noseW * 1.45, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft bridge & tip highlight
  ctx.fillStyle = 'rgba(255, 248, 238, 0.34)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.54, 7, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.5, noseBottomY - 4, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Realistic nostrils
  ctx.fillStyle = 'rgba(54, 26, 20, 0.78)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(w * 0.5 + s * (noseW * 0.55), noseBottomY + 3, 5.2, 2.8, s * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scars
  if (app.scarStyle === 'eye_scar') {
    ctx.strokeStyle = '#994848';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.29, h * 0.34);
    ctx.lineTo(w * 0.34, h * 0.65);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(252, 212, 212, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.294, h * 0.345);
    ctx.lineTo(w * 0.344, h * 0.65);
    ctx.stroke();
  } else if (app.scarStyle === 'cheek_cross') {
    ctx.strokeStyle = '#994848';
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.66, h * 0.58);
    ctx.lineTo(w * 0.78, h * 0.68);
    ctx.moveTo(w * 0.77, h * 0.57);
    ctx.lineTo(w * 0.67, h * 0.69);
    ctx.stroke();
  }

  // Subtle philtrum groove between nose & upper lip
  ctx.fillStyle = 'rgba(85, 48, 36, 0.14)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, noseBottomY + 24, 9, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Facial Hair (behind/around mouth)
  if (app.beardStyle === 'stubble') {
    ctx.fillStyle = 'rgba(34, 28, 30, 0.18)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.85, 114, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(34, 28, 30, 0.35)';
    for (let i = 0; i < 180; i++) {
      const ang = (i * 2.3999) % (Math.PI * 2);
      const rad = Math.sqrt(i / 180);
      const sx = w * 0.5 + Math.cos(ang) * rad * 102;
      const sy = h * 0.84 + Math.sin(ang) * rad * 56;
      if (sy > h * 0.71 && sy < h * 0.96) {
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  } else if (app.beardStyle === 'goatee') {
    ctx.fillStyle = shadeHex(app.hairColor, 0.82);
    ctx.beginPath();
    ctx.moveTo(w * 0.41, h * 0.79);
    ctx.lineTo(w * 0.59, h * 0.79);
    ctx.lineTo(w * 0.53, h * 0.95);
    ctx.lineTo(w * 0.47, h * 0.95);
    ctx.closePath();
    ctx.fill();
  } else if (app.beardStyle === 'full') {
    ctx.fillStyle = shadeHex(app.hairColor, 0.82);
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.67);
    ctx.quadraticCurveTo(w * 0.5, h * 0.77, w * 0.78, h * 0.67);
    ctx.quadraticCurveTo(w * 0.82, h * 0.97, w * 0.5, h * 0.98);
    ctx.quadraticCurveTo(w * 0.18, h * 0.97, w * 0.22, h * 0.67);
    ctx.closePath();
    ctx.fill();
  }

  // 5. Realistic Human Lips (Cupid's bow, shaded upper lip, plump highlighted lower lip)
  const my = h * 0.742;
  const mouthW = 46;
  const lipUpper = '#b56c64';
  const lipLower = '#cf857b';

  if (app.mouthStyle === 'battle') {
    ctx.fillStyle = '#6f1d1d';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - mouthW, my + 2);
    ctx.quadraticCurveTo(w * 0.5, my - 15, w * 0.5 + mouthW, my + 2);
    ctx.quadraticCurveTo(w * 0.5, my + 30, w * 0.5 - mouthW, my + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f4f0';
    ctx.fillRect(w * 0.5 - 32, my - 6, 64, 9);
    ctx.strokeStyle = '#3b1818';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  } else {
    const smileLift = app.mouthStyle === 'smile' ? -9 : app.mouthStyle === 'smirk' ? -5 : 0;
    const leftLift = app.mouthStyle === 'smirk' ? 4 : smileLift;

    // Upper lip (Cupid's bow)
    ctx.fillStyle = lipUpper;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - mouthW, my + leftLift);
    ctx.quadraticCurveTo(w * 0.5 - 16, my - 11, w * 0.5, my - 6);
    ctx.quadraticCurveTo(w * 0.5 + 16, my - 11, w * 0.5 + mouthW, my + smileLift);
    ctx.quadraticCurveTo(w * 0.5, my + 4, w * 0.5 - mouthW, my + leftLift);
    ctx.closePath();
    ctx.fill();

    // Lower lip
    ctx.fillStyle = lipLower;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - mouthW * 0.88, my + leftLift + 2);
    ctx.quadraticCurveTo(w * 0.5, my + 22 + (app.mouthStyle === 'smile' ? 4 : 0), w * 0.5 + mouthW * 0.88, my + smileLift + 2);
    ctx.quadraticCurveTo(w * 0.5, my + 3, w * 0.5 - mouthW * 0.88, my + leftLift + 2);
    ctx.closePath();
    ctx.fill();

    // Warm lip moisture highlight
    ctx.fillStyle = 'rgba(255, 232, 224, 0.45)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, my + 10, 18, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp mouth crease line
    ctx.strokeStyle = 'rgba(62, 28, 26, 0.86)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - mouthW, my + leftLift);
    ctx.quadraticCurveTo(w * 0.5, my + (app.mouthStyle === 'smile' ? 7 : 2), w * 0.5 + mouthW, my + smileLift);
    ctx.stroke();

    // Under-lip chin shadow
    const chinS = ctx.createRadialGradient(w * 0.5, my + 24, 2, w * 0.5, my + 25, 26);
    chinS.addColorStop(0, 'rgba(68, 36, 26, 0.28)');
    chinS.addColorStop(1, 'rgba(68, 36, 26, 0)');
    ctx.fillStyle = chinS;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, my + 25, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

const VILLAGER_SKIN_PALETTE = ['#f2c8a7', '#e5b390', '#f6d6be', '#d8a17d', '#ecc2a0'];
const VILLAGER_EYE_PALETTE = ['#3b2a20', '#2b475c', '#4a3d28', '#222b38', '#4f3528'];
const VILLAGER_HAIR_PALETTE = ['#1e1b1d', '#3a2a22', '#523c2c', '#2b282b', '#6d6966'];

/** Generate a realistic varied human face CanvasTexture for village NPCs! */
export function createRealisticVillagerFaceTexture(variant: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const app: CharacterAppearance = {
    skinTone: VILLAGER_SKIN_PALETTE[variant % VILLAGER_SKIN_PALETTE.length],
    eyeColor: VILLAGER_EYE_PALETTE[(variant * 3) % VILLAGER_EYE_PALETTE.length],
    hairColor: VILLAGER_HAIR_PALETTE[(variant * 2) % VILLAGER_HAIR_PALETTE.length],
    hairStyle: variant % 3 === 0 ? 'bob' : variant % 3 === 1 ? 'slick' : 'ponytail',
    eyeShape: variant % 4 === 0 ? 'round' : variant % 4 === 1 ? 'calm' : variant % 4 === 2 ? 'sharp' : 'fierce',
    browStyle: variant % 3 === 0 ? 'thick' : variant % 3 === 1 ? 'arched' : 'normal',
    noseSize: variant % 3 === 0 ? 'small' : variant % 3 === 1 ? 'medium' : 'strong',
    mouthStyle: variant % 3 === 0 ? 'smile' : variant % 3 === 1 ? 'serious' : 'smirk',
    jawShape: variant % 3 === 0 ? 'narrow' : variant % 3 === 1 ? 'balanced' : 'wide',
    scarStyle: 'none',
    beardStyle: variant % 6 === 5 ? 'full' : variant % 6 === 3 ? 'stubble' : 'none',
  };
  drawFaceCanvas(canvas, app);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildHair(style: CharacterAppearance['hairStyle'], colorHex: string): THREE.Group {
  const hairGroup = new THREE.Group();
  const hairMat = new THREE.MeshToonMaterial({ color: colorHex });
  const darkHairMat = new THREE.MeshToonMaterial({ color: shadeHex(colorHex, 0.8) });

  // Base cap covering top & back of skull cleanly
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  cap.position.set(0, 0.08, -0.04);
  cap.rotation.x = -0.18;
  addOutline(cap, 1.045);
  hairGroup.add(cap);

  // Back hair shell
  const backCap = new THREE.Mesh(
    new THREE.SphereGeometry(1.14, 14, 10, Math.PI * 0.5, Math.PI, Math.PI * 0.2, Math.PI * 0.65),
    darkHairMat,
  );
  backCap.position.set(0, -0.05, -0.12);
  addOutline(backCap, 1.04);
  hairGroup.add(backCap);

  // Signature anime bangs along forehead (never covers eyes!)
  for (let i = -2; i <= 2; i++) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 6), hairMat);
    bang.position.set(i * 0.28, 0.72 - Math.abs(i) * 0.06, 0.94 - Math.abs(i) * 0.14);
    bang.rotation.x = Math.PI * 0.82;
    bang.rotation.z = -i * 0.14;
    addOutline(bang, 1.06);
    hairGroup.add(bang);
  }

  if (style === 'spiky') {
    const spikes = [
      { pos: [0, 1.48, -0.1], rot: [-0.25, 0, 0], s: [0.55, 1.35, 0.55] },
      { pos: [-0.65, 1.28, -0.05], rot: [-0.2, 0, 0.55], s: [0.48, 1.15, 0.48] },
      { pos: [0.65, 1.28, -0.05], rot: [-0.2, 0, -0.55], s: [0.48, 1.15, 0.48] },
      { pos: [-0.95, 0.75, -0.25], rot: [-0.35, 0.2, 1.05], s: [0.4, 1.05, 0.4] },
      { pos: [0.95, 0.75, -0.25], rot: [-0.35, -0.2, -1.05], s: [0.4, 1.05, 0.4] },
      { pos: [0, 1.12, -0.95], rot: [-1.1, 0, 0], s: [0.52, 1.25, 0.52] },
    ];
    for (const sp of spikes) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(sp.s[0], sp.s[1], 6), hairMat);
      m.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
      m.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
      addOutline(m, 1.06);
      hairGroup.add(m);
    }
  } else if (style === 'long') {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.55, 0.72), darkHairMat);
    drape.position.set(0, -0.95, -0.68);
    addOutline(drape, 1.04);
    hairGroup.add(drape);
    for (const s of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 1.75, 6), hairMat);
      sideLock.position.set(s * 0.96, -0.35, 0.28);
      addOutline(sideLock, 1.06);
      hairGroup.add(sideLock);
    }
  } else if (style === 'ponytail') {
    const knot = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 14), new THREE.MeshToonMaterial({ color: 0xffae2b }));
    knot.position.set(0, 0.65, -1.12);
    knot.rotation.x = Math.PI * 0.35;
    hairGroup.add(knot);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.25, 8), hairMat);
    tail.position.set(0, -0.2, -1.55);
    tail.rotation.x = -0.45;
    tail.rotation.z = Math.PI;
    addOutline(tail, 1.055);
    hairGroup.add(tail);
  } else if (style === 'bob') {
    for (const s of [-1, 1]) {
      const sideBob = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 1.05), hairMat);
      sideBob.position.set(s * 1.02, -0.1, -0.08);
      addOutline(sideBob, 1.05);
      hairGroup.add(sideBob);
    }
  } else {
    // slick back
    const sweep = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.65, 1.15), hairMat);
    sweep.position.set(0, 0.96, -0.42);
    sweep.rotation.x = -0.38;
    addOutline(sweep, 1.05);
    hairGroup.add(sweep);
  }

  return hairGroup;
}

function makeNameSprite(label: string, accentColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(20, 25, 35, 0.88)';
  ctx.fillRect(28, 14, 456, 82);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 14, 456, 82);
  ctx.fillStyle = '#f8f6f0';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 18), 256, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.4, 1.18, 1);
  sprite.position.set(0, 9.6, 0);
  return sprite;
}

export function buildCharacterAvatar(
  fighter: FighterDefinition,
  rawAppearance?: CharacterAppearance | null,
  labelName?: string,
): CharacterAvatarRig {
  const app = sanitizeAppearance(rawAppearance, fighter.id);
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshToonMaterial({ color: app.skinTone });
  const outfitMat = new THREE.MeshToonMaterial({ color: fighter.outfitColor });
  const primaryMat = new THREE.MeshToonMaterial({ color: fighter.color });
  const accentMat = new THREE.MeshToonMaterial({ color: fighter.accentColor });
  const darkMat = new THREE.MeshToonMaterial({ color: 0x161922 });

  // Ground Aura Ring
  const auraGeo = new THREE.RingGeometry(2.5, 3.45, 32);
  auraGeo.rotateX(-Math.PI / 2);
  const auraRing = new THREE.Mesh(
    auraGeo,
    new THREE.MeshBasicMaterial({
      color: fighter.color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraRing.position.y = 0.18;
  root.add(auraRing);

  // Legs + boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.62, 2.55, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.62, 2.55, 0);
  for (const leg of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.8, 0.82), outfitMat);
    thigh.position.y = -0.9;
    addOutline(thigh, 1.055);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.9, 1.15), darkMat);
    boot.position.set(0, -2.1, 0.18);
    addOutline(boot, 1.055);
    leg.add(thigh, boot);
    bodyPivot.add(leg);
  }

  // Torso (layered kimono/combat jacket + obi belt)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.75, 1.25), outfitMat);
  torso.position.y = 3.9;
  addOutline(torso, 1.045);
  bodyPivot.add(torso);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.55, 1.32), primaryMat);
  chestStripe.position.y = 3.9;
  bodyPivot.add(chestStripe);

  const obi = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.48, 1.36), accentMat);
  obi.position.y = 2.78;
  addOutline(obi, 1.04);
  bodyPivot.add(obi);

  // Shoulder pauldrons
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 1.15), primaryMat);
    pad.position.set(s * 1.4, 5.1, 0);
    pad.rotation.z = s * -0.22;
    addOutline(pad, 1.05);
    bodyPivot.add(pad);
  }

  // Arms + hands
  const leftArm = new THREE.Group();
  leftArm.position.set(-1.5, 4.95, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(1.5, 4.95, 0);
  for (const arm of [leftArm, rightArm]) {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.95, 0.72), outfitMat);
    sleeve.position.y = -0.95;
    addOutline(sleeve, 1.055);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.35, 0.76), primaryMat);
    cuff.position.y = -1.78;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), skinMat);
    fist.position.y = -2.18;
    addOutline(fist, 1.06);
    arm.add(sleeve, cuff, fist);
    bodyPivot.add(arm);
  }

  // Neck & sculpted Head with adjustable jaw width
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.65, 10), skinMat);
  neck.position.y = 5.55;
  addOutline(neck, 1.06);
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 6.72, 0);
  bodyPivot.add(headGroup);

  const jawScaleX = app.jawShape === 'wide' ? 1.12 : app.jawShape === 'narrow' ? 0.91 : 1.0;
  const jawScaleY = app.jawShape === 'narrow' ? 1.07 : 1.0;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.06, 20, 16), skinMat);
  skull.scale.set(jawScaleX, jawScaleY, 0.98);
  addOutline(skull, 1.048);
  headGroup.add(skull);

  // Subtle ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), skinMat);
    ear.position.set(s * 1.06 * jawScaleX, -0.05, -0.05);
    ear.scale.set(0.55, 1.15, 0.75);
    addOutline(ear, 1.08);
    headGroup.add(ear);
  }

  // Subtle sculpted 3D nose bridge for real facial depth
  const noseScale = app.noseSize === 'strong' ? 1.25 : app.noseSize === 'medium' ? 1.0 : 0.78;
  const noseMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.11 * noseScale, 0.36 * noseScale, 5),
    skinMat,
  );
  noseMesh.position.set(0, -0.08, 1.08);
  noseMesh.rotation.x = Math.PI * 0.48;
  headGroup.add(noseMesh);

  // Dynamic painted 3D realistic face projected cleanly onto front +Z hemisphere!
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  drawFaceCanvas(faceCanvas, app);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;

  const faceGeo = new THREE.SphereGeometry(1.078, 24, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.16, Math.PI * 0.68);
  // Rotate +PI/2 so Three.js SphereGeometry center phi=0 (-X) points cleanly toward +Z forward (front of the face!)
  faceGeo.rotateY(Math.PI * 0.5);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.72,
    metalness: 0.02,
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.scale.set(jawScaleX, jawScaleY, 0.982);
  headGroup.add(faceMesh);

  // Hair
  const hair = buildHair(app.hairStyle, app.hairColor);
  hair.scale.set(jawScaleX * 0.98, 1.0, 1.0);
  headGroup.add(hair);

  // Optional floating name badge in 1v1 Arena
  const nameSprite = labelName ? makeNameSprite(labelName, fighter.color) : null;
  if (nameSprite) root.add(nameSprite);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    auraRing,
    nameSprite,
    faceTexture,
  };
}

export function disposeCharacterAvatar(rig: CharacterAvatarRig | null) {
  if (!rig) return;
  rig.faceTexture.dispose();
  if (rig.nameSprite) {
    (rig.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
    rig.nameSprite.material.dispose();
  }
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose());
    }
  });
}
