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

/** Paint a crisp, expressive 512x512 cel-shaded anime face texture matching CharacterAppearance. */
export function drawFaceCanvas(
  canvas: HTMLCanvasElement,
  app: CharacterAppearance,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Base skin tone + soft anime cel shadow along jaw/forehead
  ctx.fillStyle = app.skinTone;
  ctx.fillRect(0, 0, w, h);

  const shadowTone = shadeHex(app.skinTone, 0.86);
  const blushTone = 'rgba(235, 110, 110, 0.16)';

  // Subtle side cheek cel shading
  ctx.fillStyle = shadowTone;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.96, w * 0.44, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm cheek tint for lifelike face
  ctx.fillStyle = blushTone;
  ctx.beginPath();
  ctx.ellipse(w * 0.25, h * 0.58, 36, 18, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.75, h * 0.58, 36, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Forehead mark / ninja crest
  if (app.scarStyle === 'forehead') {
    ctx.strokeStyle = '#9b1c1c';
    ctx.fillStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.21);
    ctx.lineTo(w * 0.54, h * 0.28);
    ctx.lineTo(w * 0.5, h * 0.35);
    ctx.lineTo(w * 0.46, h * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes (left & right mirrored cleanly across face center w*0.5)
  const eyeY = h * 0.48;
  const eyeOffX = w * 0.18;
  for (const side of [-1, 1]) {
    const cx = w * 0.5 + side * eyeOffX;
    ctx.save();
    ctx.translate(cx, eyeY);
    if (side === 1) ctx.scale(-1, 1);

    // Eye outer shape paths
    const eyeW = app.eyeShape === 'round' ? 46 : 52;
    const eyeH =
      app.eyeShape === 'round'
        ? 36
        : app.eyeShape === 'calm'
          ? 20
          : app.eyeShape === 'fierce'
            ? 24
            : 27;
    const slant = app.eyeShape === 'fierce' ? -10 : app.eyeShape === 'sharp' ? -6 : 0;

    // Sclera (white)
    ctx.fillStyle = '#fcfdff';
    ctx.beginPath();
    ctx.moveTo(-eyeW, -4 - slant);
    ctx.quadraticCurveTo(0, -eyeH * 1.15, eyeW, slant);
    ctx.quadraticCurveTo(0, eyeH * 1.05, -eyeW, 4 - slant);
    ctx.closePath();
    ctx.fill();

    // Clip iris inside eye
    ctx.save();
    ctx.clip();

    // Iris gradient
    const irisR = app.eyeShape === 'round' ? 28 : 24;
    const grad = ctx.createLinearGradient(0, -irisR, 0, irisR);
    grad.addColorStop(0, shadeHex(app.eyeColor, 0.55));
    grad.addColorStop(0.5, app.eyeColor);
    grad.addColorStop(1, shadeHex(app.eyeColor, 1.35));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(2, 1, irisR * 0.92, irisR, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#0d0f18';
    ctx.beginPath();
    ctx.ellipse(2, 1, irisR * 0.42, irisR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp anime upper eyelid shadow
    ctx.fillStyle = 'rgba(20, 22, 34, 0.25)';
    ctx.fillRect(-eyeW, -eyeH, eyeW * 2, eyeH * 0.55);

    // Dual crisp eye highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-8, -9, 9, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10, 9, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Upper bold eyelash ink line
    ctx.strokeStyle = '#11131d';
    ctx.lineWidth = app.eyeShape === 'calm' ? 7 : 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeW - 3, -3 - slant);
    ctx.quadraticCurveTo(0, -eyeH * 1.18, eyeW + 4, slant);
    ctx.stroke();

    // Subtle lower lash line
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-eyeW * 0.65, eyeH * 0.68);
    ctx.quadraticCurveTo(0, eyeH * 0.95, eyeW * 0.55, eyeH * 0.6);
    ctx.stroke();

    ctx.restore();
  }

  // Eyebrows
  ctx.strokeStyle = shadeHex(app.hairColor, 0.72);
  ctx.lineCap = 'round';
  ctx.lineWidth = app.browStyle === 'thick' ? 14 : 9.5;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(w * 0.5 + side * eyeOffX, h * 0.365);
    if (side === 1) ctx.scale(-1, 1);
    ctx.beginPath();
    if (app.browStyle === 'angry') {
      ctx.moveTo(-48, -14);
      ctx.quadraticCurveTo(0, -4, 46, 16);
    } else if (app.browStyle === 'arched') {
      ctx.moveTo(-44, 6);
      ctx.quadraticCurveTo(-4, -22, 42, -2);
    } else {
      ctx.moveTo(-46, -2);
      ctx.quadraticCurveTo(0, -10, 44, 3);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Nose bridge & cel-shaded tip
  const noseLen = app.noseSize === 'strong' ? 54 : app.noseSize === 'medium' ? 40 : 24;
  const noseW = app.noseSize === 'strong' ? 20 : app.noseSize === 'medium' ? 14 : 10;
  ctx.fillStyle = shadeHex(app.skinTone, 0.78);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.53);
  ctx.lineTo(w * 0.5 - noseW * 0.4, h * 0.53 + noseLen);
  ctx.lineTo(w * 0.5 + noseW, h * 0.53 + noseLen * 0.92);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b2822';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - noseW * 0.65, h * 0.53 + noseLen + 2);
  ctx.lineTo(w * 0.5 + noseW * 0.55, h * 0.53 + noseLen);
  ctx.stroke();

  // Scars
  if (app.scarStyle === 'eye_scar') {
    ctx.strokeStyle = '#a64d4d';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.28, h * 0.34);
    ctx.lineTo(w * 0.34, h * 0.66);
    ctx.stroke();
    ctx.strokeStyle = '#f8c8c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.284, h * 0.345);
    ctx.lineTo(w * 0.342, h * 0.655);
    ctx.stroke();
  } else if (app.scarStyle === 'cheek_cross') {
    ctx.strokeStyle = '#a64d4d';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.66, h * 0.58);
    ctx.lineTo(w * 0.78, h * 0.68);
    ctx.moveTo(w * 0.77, h * 0.57);
    ctx.lineTo(w * 0.67, h * 0.69);
    ctx.stroke();
  }

  // Facial Hair (behind/around mouth)
  if (app.beardStyle === 'stubble') {
    ctx.fillStyle = 'rgba(30, 28, 34, 0.22)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.85, 118, 68, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (app.beardStyle === 'goatee') {
    ctx.fillStyle = shadeHex(app.hairColor, 0.85);
    ctx.beginPath();
    ctx.moveTo(w * 0.41, h * 0.78);
    ctx.lineTo(w * 0.59, h * 0.78);
    ctx.lineTo(w * 0.53, h * 0.94);
    ctx.lineTo(w * 0.47, h * 0.94);
    ctx.closePath();
    ctx.fill();
  } else if (app.beardStyle === 'full') {
    ctx.fillStyle = shadeHex(app.hairColor, 0.85);
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.66);
    ctx.quadraticCurveTo(w * 0.5, h * 0.76, w * 0.78, h * 0.66);
    ctx.quadraticCurveTo(w * 0.82, h * 0.97, w * 0.5, h * 0.98);
    ctx.quadraticCurveTo(w * 0.18, h * 0.97, w * 0.22, h * 0.66);
    ctx.closePath();
    ctx.fill();
  }

  // Mouth
  const my = h * 0.745;
  ctx.strokeStyle = '#241518';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  if (app.mouthStyle === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(w * 0.41, my + 8);
    ctx.quadraticCurveTo(w * 0.52, my + 6, w * 0.62, my - 10);
    ctx.stroke();
  } else if (app.mouthStyle === 'smile') {
    ctx.fillStyle = '#fff9f5';
    ctx.beginPath();
    ctx.moveTo(w * 0.39, my - 4);
    ctx.quadraticCurveTo(w * 0.5, my + 24, w * 0.61, my - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (app.mouthStyle === 'battle') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(w * 0.38, my + 4);
    ctx.quadraticCurveTo(w * 0.5, my - 14, w * 0.62, my + 4);
    ctx.quadraticCurveTo(w * 0.5, my + 32, w * 0.38, my + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.41, my - 4, w * 0.18, 9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(w * 0.41, my);
    ctx.lineTo(w * 0.59, my + 2);
    ctx.stroke();
  }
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

  // Dynamic painted 3D anime face projected cleanly onto front hemisphere!
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  drawFaceCanvas(faceCanvas, app);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 4;

  const faceGeo = new THREE.SphereGeometry(1.078, 22, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.16, Math.PI * 0.68);
  // Rotate so face faces +Z forward
  faceGeo.rotateY(Math.PI * 0.5);
  const faceMat = new THREE.MeshToonMaterial({
    map: faceTexture,
    transparent: false,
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
