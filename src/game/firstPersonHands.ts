import * as THREE from 'three';
import { addInkOutline, createMagicCircleTexture, getToonGradient } from './toonTextures';
import { HandPoseId, SpellId, TrackedHandPose } from './types';
import { SPELL_MAP } from './spells';

interface HandRig {
  root: THREE.Group;
  wrist: THREE.Group;
  fingers: THREE.Group[];
  thumb: THREE.Group;
}

interface PoseTarget {
  leftPos: [number, number, number];
  leftRot: [number, number, number];
  leftCurl: number;
  rightPos: [number, number, number];
  rightRot: [number, number, number];
  rightCurl: number;
  /** Finger spread factor for palm pose */
  spread: number;
}

const POSES: Record<HandPoseId, PoseTarget> = {
  idle: {
    leftPos: [-0.95, -0.62, -1.65],
    leftRot: [0.18, 0.25, -0.18],
    leftCurl: 0.25,
    rightPos: [0.95, -0.62, -1.65],
    rightRot: [0.18, -0.25, 0.18],
    rightCurl: 0.25,
    spread: 1.0,
  },
  gassho: {
    leftPos: [-0.09, -0.34, -1.35],
    leftRot: [0.12, Math.PI * 0.48, 0.08],
    leftCurl: 0.05,
    rightPos: [0.09, -0.34, -1.35],
    rightRot: [0.12, -Math.PI * 0.48, -0.08],
    rightCurl: 0.05,
    spread: 0.3,
  },
  pinch: {
    leftPos: [-0.62, -0.58, -1.6],
    leftRot: [0.22, 0.38, -0.2],
    leftCurl: 0.55,
    rightPos: [0.22, -0.32, -1.38],
    rightRot: [0.15, -0.22, 0.12],
    rightCurl: 0.72,
    spread: 0.65,
  },
  slash: {
    leftPos: [-0.95, -0.68, -1.72],
    leftRot: [0.28, 0.35, -0.25],
    leftCurl: 0.85,
    rightPos: [0.28, -0.28, -1.36],
    rightRot: [-0.15, -0.15, 0.48],
    rightCurl: 0.32,
    spread: 0.85,
  },
  bow: {
    leftPos: [-0.28, -0.3, -1.52],
    leftRot: [0.05, 0.45, -0.1],
    leftCurl: 0.9,
    rightPos: [0.36, -0.36, -1.18],
    rightRot: [0.08, -0.52, 0.1],
    rightCurl: 1.0,
    spread: 0.35,
  },
  push: {
    leftPos: [-0.52, -0.36, -1.35],
    leftRot: [-0.28, 0.12, -0.1],
    leftCurl: 0.05,
    rightPos: [0.52, -0.36, -1.35],
    rightRot: [-0.28, -0.12, 0.1],
    rightCurl: 0.05,
    spread: 1.25,
  },
  blade: {
    leftPos: [-0.88, -0.64, -1.65],
    leftRot: [0.3, 0.32, -0.2],
    leftCurl: 0.75,
    rightPos: [0.28, -0.36, -1.34],
    rightRot: [-0.2, 0.02, 0.05],
    rightCurl: 0.05,
    spread: 0.2,
  },
  cupped: {
    leftPos: [-0.46, -0.58, -1.55],
    leftRot: [0.45, 0.48, -0.28],
    leftCurl: 0.55,
    rightPos: [0.24, -0.34, -1.34],
    rightRot: [0.65, -0.25, 0.15],
    rightCurl: 0.55,
    spread: 0.95,
  },
  domain: {
    leftPos: [-0.22, -0.34, -1.36],
    leftRot: [0.18, 0.35, -0.45],
    leftCurl: 0.45,
    rightPos: [0.22, -0.34, -1.36],
    rightRot: [0.18, -0.35, 0.45],
    rightCurl: 0.45,
    spread: 0.7,
  },
};

export interface FirstPersonHandsController {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    pose: HandPoseId,
    spellId: SpellId,
    chargeProgress: number,
    chargePower: number,
    aimX: number,
    aimY: number,
    castKick: number,
    liveLeft?: TrackedHandPose | null,
    liveRight?: TrackedHandPose | null,
  ) => void;
  dispose: () => void;
}

export function createFirstPersonHands(): FirstPersonHandsController {
  const group = new THREE.Group();
  const toon3 = getToonGradient(3);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Anime skin + dark navy suit sleeve + white shirt cuff (exact match to video!)
  const matSkin = trackMat(
    new THREE.MeshToonMaterial({ color: 0xf2c5a6, gradientMap: toon3 }),
  );
  const matSleeve = trackMat(
    new THREE.MeshToonMaterial({ color: 0x263252, gradientMap: toon3 }),
  );
  const matCuff = trackMat(
    new THREE.MeshToonMaterial({ color: 0xf5f2eb, gradientMap: toon3 }),
  );

  const buildHand = (side: -1 | 1): HandRig => {
    const root = new THREE.Group();

    // Forearm suit sleeve extending off bottom corner
    const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.115, 0.165, 1.4, 8));
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, matSleeve);
    sleeve.position.set(0, -0.1, 0.78);
    sleeve.rotation.x = 0.25;
    addInkOutline(sleeve, 1.045);
    root.add(sleeve);

    // Crisp white shirt cuff
    const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.122, 0.14, 8));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, matCuff);
    cuff.position.set(0, -0.02, 0.14);
    addInkOutline(cuff, 1.055);
    root.add(cuff);

    const wrist = new THREE.Group();
    root.add(wrist);

    // Palm
    const palmGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.26, 0.085));
    const palm = new THREE.Mesh(palmGeo, matSkin);
    palm.position.set(0, 0.12, 0);
    addInkOutline(palm, 1.06);
    wrist.add(palm);

    // 4 articulated fingers
    const fingers: THREE.Group[] = [];
    const fOffsets = [-0.086, -0.028, 0.028, 0.086];
    const fLengths = [0.22, 0.25, 0.23, 0.18];
    const fGeo = trackGeo(new THREE.CapsuleGeometry(0.026, 0.14, 4, 6));

    fOffsets.forEach((ox, idx) => {
      const fPivot = new THREE.Group();
      fPivot.position.set(ox * -side, 0.25, 0);
      const lenScale = fLengths[idx] / 0.2;
      const seg = new THREE.Mesh(fGeo, matSkin);
      seg.position.set(0, 0.1 * lenScale, 0);
      seg.scale.set(1, lenScale, 1);
      addInkOutline(seg, 1.09);
      fPivot.add(seg);
      wrist.add(fPivot);
      fingers.push(fPivot);
    });

    // Thumb
    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.135, 0.08, 0.01);
    const tSeg = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.03, 0.11, 4, 6)),
      matSkin,
    );
    tSeg.position.set(-side * 0.03, 0.06, 0.01);
    tSeg.rotation.z = side * 0.55;
    addInkOutline(tSeg, 1.09);
    thumb.add(tSeg);
    wrist.add(thumb);

    return { root, wrist, fingers, thumb };
  };

  const left = buildHand(-1);
  const right = buildHand(1);
  group.add(left.root, right.root);

  // Palm Magic Circle (glows between hands during Gassho / charge!)
  const circleTex = createMagicCircleTexture('#ffaa22', '#fff199');
  textures.push(circleTex);
  const palmCircleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: circleTex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const palmCircle = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.75, 0.75)),
    palmCircleMat,
  );
  palmCircle.position.set(0, -0.3, -1.24);
  group.add(palmCircle);

  // Orbiting energy core orb (for Hollow Purple blue+red, Rasengan, Chidori, Flame Arrow)
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0.08, -0.28, -1.3);
  const mainOrbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd54f,
      transparent: true,
      opacity: 0,
    }),
  );
  const mainOrb = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.11, 1)),
    mainOrbMat,
  );
  orbGroup.add(mainOrb);

  const blueOrbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38a3ff,
      transparent: true,
      opacity: 0,
    }),
  );
  const redOrbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff3055,
      transparent: true,
      opacity: 0,
    }),
  );
  const blueOrb = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.058, 1)),
    blueOrbMat,
  );
  const redOrb = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.058, 1)),
    redOrbMat,
  );
  orbGroup.add(blueOrb, redOrb);
  group.add(orbGroup);

  // Smooth damping helpers
  const curLeftPos = new THREE.Vector3(...POSES.idle.leftPos);
  const curRightPos = new THREE.Vector3(...POSES.idle.rightPos);
  const curLeftRot = new THREE.Euler(...POSES.idle.leftRot);
  const curRightRot = new THREE.Euler(...POSES.idle.rightRot);
  let curLeftCurl = POSES.idle.leftCurl;
  let curRightCurl = POSES.idle.rightCurl;
  const curLeftFingers = [0.25, 0.25, 0.25, 0.25];
  const curRightFingers = [0.25, 0.25, 0.25, 0.25];
  let curLeftThumb = 0.25;
  let curRightThumb = 0.25;
  let curSpread = POSES.idle.spread;
  const _tVec = new THREE.Vector3();
  const _curTexCache = new Map<SpellId, THREE.CanvasTexture>();

  const getSpellCircleTex = (spellId: SpellId) => {
    const existing = _curTexCache.get(spellId);
    if (existing) return existing;
    const sp = SPELL_MAP[spellId];
    const t = createMagicCircleTexture(sp.primaryColor, sp.secondaryColor);
    _curTexCache.set(spellId, t);
    textures.push(t);
    return t;
  };

  let lastSpellForCircle: SpellId = 'solar_pillar';

  const update = (
    dt: number,
    elapsed: number,
    pose: HandPoseId,
    spellId: SpellId,
    chargeProgress: number,
    chargePower: number,
    aimX: number,
    aimY: number,
    castKick: number,
    liveLeft?: TrackedHandPose | null,
    liveRight?: TrackedHandPose | null,
  ) => {
    const target = POSES[pose] || POSES.idle;
    const spell = SPELL_MAP[spellId];

    if (spellId !== lastSpellForCircle) {
      palmCircleMat.map = getSpellCircleTex(spellId);
      palmCircleMat.needsUpdate = true;
      lastSpellForCircle = spellId;
    }

    const bobX = Math.sin(elapsed * 1.8) * 0.02;
    const bobY = Math.cos(elapsed * 2.4) * 0.025;
    const shake =
      chargeProgress > 0.1 ? Math.sin(elapsed * 55) * 0.012 * chargeProgress : 0;

    // Aim parallax + kickback recoil
    const offsetX = aimX * 0.28;
    const offsetY = aimY * 0.18;
    const kickZ = castKick * -0.45;
    const kickSpread = castKick * 0.42;

    const lambda = liveLeft || liveRight ? 18 : 12;

    // Left hand: 1:1 mirror from webcam if detected, otherwise smooth spell pose
    if (liveLeft) {
      const lx = THREE.MathUtils.clamp((liveLeft.x - 0.5) * 2.25, -1.2, 0.55);
      const ly = THREE.MathUtils.clamp((0.5 - liveLeft.y) * 1.55 - 0.14, -0.95, 0.65);
      const lz = -1.42 + THREE.MathUtils.clamp((0.18 - liveLeft.scale) * 2.6, -0.35, 0.25);
      _tVec.set(lx - kickSpread + shake, ly, lz + kickZ);
      curLeftPos.lerp(_tVec, 1 - Math.exp(-lambda * dt));

      const targetRoll = THREE.MathUtils.clamp(-liveLeft.roll * 0.95, -1.25, 1.25);
      curLeftRot.x = THREE.MathUtils.damp(
        curLeftRot.x,
        0.12 + liveLeft.pitch * 0.65 - castKick * 0.35,
        lambda,
        dt,
      );
      curLeftRot.y = THREE.MathUtils.damp(curLeftRot.y, 0.18, lambda, dt);
      curLeftRot.z = THREE.MathUtils.damp(curLeftRot.z, targetRoll + castKick * 0.15, lambda, dt);
    } else {
      _tVec.set(
        target.leftPos[0] + bobX + offsetX - kickSpread + shake,
        target.leftPos[1] + bobY + offsetY,
        target.leftPos[2] + kickZ,
      );
      curLeftPos.lerp(_tVec, 1 - Math.exp(-lambda * dt));
      curLeftRot.x = THREE.MathUtils.damp(curLeftRot.x, target.leftRot[0] - castKick * 0.35, lambda, dt);
      curLeftRot.y = THREE.MathUtils.damp(curLeftRot.y, target.leftRot[1], lambda, dt);
      curLeftRot.z = THREE.MathUtils.damp(curLeftRot.z, target.leftRot[2] + castKick * 0.2, lambda, dt);
    }

    // Right hand: 1:1 mirror from webcam if detected, otherwise smooth spell pose
    if (liveRight) {
      const rx = THREE.MathUtils.clamp((liveRight.x - 0.5) * 2.25, -0.55, 1.2);
      const ry = THREE.MathUtils.clamp((0.5 - liveRight.y) * 1.55 - 0.14, -0.95, 0.65);
      const rz = -1.42 + THREE.MathUtils.clamp((0.18 - liveRight.scale) * 2.6, -0.35, 0.25);
      _tVec.set(rx + kickSpread - shake, ry, rz + kickZ);
      curRightPos.lerp(_tVec, 1 - Math.exp(-lambda * dt));

      const targetRoll = THREE.MathUtils.clamp(-liveRight.roll * 0.95, -1.25, 1.25);
      curRightRot.x = THREE.MathUtils.damp(
        curRightRot.x,
        0.12 + liveRight.pitch * 0.65 - castKick * 0.35,
        lambda,
        dt,
      );
      curRightRot.y = THREE.MathUtils.damp(curRightRot.y, -0.18, lambda, dt);
      curRightRot.z = THREE.MathUtils.damp(curRightRot.z, targetRoll - castKick * 0.15, lambda, dt);
    } else {
      _tVec.set(
        target.rightPos[0] - bobX + offsetX + kickSpread - shake,
        target.rightPos[1] + bobY + offsetY,
        target.rightPos[2] + kickZ,
      );
      curRightPos.lerp(_tVec, 1 - Math.exp(-lambda * dt));
      curRightRot.x = THREE.MathUtils.damp(curRightRot.x, target.rightRot[0] - castKick * 0.35, lambda, dt);
      curRightRot.y = THREE.MathUtils.damp(curRightRot.y, target.rightRot[1], lambda, dt);
      curRightRot.z = THREE.MathUtils.damp(curRightRot.z, target.rightRot[2] - castKick * 0.2, lambda, dt);
    }

    curLeftCurl = THREE.MathUtils.damp(curLeftCurl, target.leftCurl, lambda, dt);
    curRightCurl = THREE.MathUtils.damp(curRightCurl, target.rightCurl, lambda, dt);
    curSpread = THREE.MathUtils.damp(curSpread, target.spread, lambda, dt);

    left.root.position.copy(curLeftPos);
    left.root.rotation.copy(curLeftRot);
    right.root.position.copy(curRightPos);
    right.root.rotation.copy(curRightRot);

    // Individual articulated fingers: live mirror from webcam when available!
    left.fingers.forEach((f, idx) => {
      const targetCurl = liveLeft ? liveLeft.curls[idx] : curLeftCurl;
      curLeftFingers[idx] = THREE.MathUtils.damp(curLeftFingers[idx], targetCurl, 22, dt);
      f.rotation.x = curLeftFingers[idx] * (1.2 + idx * 0.06);
      f.rotation.z = (idx - 1.5) * -0.09 * (liveLeft ? 0.55 + liveLeft.open * 0.75 : curSpread);
    });
    right.fingers.forEach((f, idx) => {
      const targetCurl = liveRight ? liveRight.curls[idx] : curRightCurl;
      curRightFingers[idx] = THREE.MathUtils.damp(curRightFingers[idx], targetCurl, 22, dt);
      f.rotation.x = curRightFingers[idx] * (1.2 + idx * 0.06);
      f.rotation.z = (idx - 1.5) * 0.09 * (liveRight ? 0.55 + liveRight.open * 0.75 : curSpread);
    });

    const targetLThumb = liveLeft ? liveLeft.thumbCurl : curLeftCurl;
    const targetRThumb = liveRight ? liveRight.thumbCurl : curRightCurl;
    curLeftThumb = THREE.MathUtils.damp(curLeftThumb, targetLThumb, 22, dt);
    curRightThumb = THREE.MathUtils.damp(curRightThumb, targetRThumb, 22, dt);
    left.thumb.rotation.x = curLeftThumb * 0.72;
    right.thumb.rotation.x = curRightThumb * 0.72;

    // Palm Magic Circle animation
    const showCircle = chargeProgress > 0.02;
    palmCircle.visible = showCircle;
    if (showCircle) {
      palmCircle.position.set(offsetX, -0.28 + offsetY, -1.24);
      const sc = 0.45 + chargeProgress * 0.9;
      palmCircle.scale.setScalar(sc);
      palmCircle.rotation.z = elapsed * (2.6 + chargeProgress * 4.5);
      palmCircleMat.opacity = Math.min(0.95, chargeProgress * 1.4);
    }

    // Orbiting GIANT charging sphere ("qoyib yubormagunimcha katta shar bolsin"!)
    const showOrb = chargeProgress > 0.04;
    orbGroup.visible = showOrb;
    if (showOrb) {
      const powerBoost = Math.max(1, chargePower);
      const isOverheadBig =
        powerBoost > 1.65 ||
        spellId === 'spirit_bomb' ||
        spellId === 'bijuu_bomb' ||
        spellId === 'black_hole';
      orbGroup.position.set(
        isOverheadBig
          ? (curLeftPos.x + curRightPos.x) * 0.5
          : spellId === 'rasengan' || spellId === 'lightning_blade' || spellId === 'crimson_slash'
            ? curRightPos.x
            : (curLeftPos.x + curRightPos.x) * 0.5,
        (curLeftPos.y + curRightPos.y) * 0.5 + 0.14 + Math.min(0.75, (powerBoost - 1) * 0.2),
        -1.38 - Math.min(0.95, (powerBoost - 1) * 0.24),
      );
      mainOrbMat.color.set(spell.primaryColor);
      mainOrbMat.opacity = Math.min(0.98, 0.4 + chargeProgress * 0.65);
      const orbScale =
        (0.55 + chargeProgress * 1.1) *
        (1 + (powerBoost - 1) * 1.05) +
        Math.sin(elapsed * (28 + powerBoost * 4)) * 0.09 * powerBoost;
      mainOrb.scale.setScalar(orbScale);
      mainOrb.rotation.y = elapsed * (7 + powerBoost * 3);
      mainOrb.rotation.x = elapsed * 5;

      // Hollow Purple displays orbiting Azure + Crimson orbs converging!
      const isPurple = spellId === 'hollow_purple' || spellId === 'bijuu_bomb';
      blueOrb.visible = isPurple;
      redOrb.visible = isPurple;
      if (isPurple) {
        const orbitR = Math.max(0.14, (1 - chargeProgress * 0.55) * 0.34 * powerBoost);
        const a = elapsed * (6 + chargeProgress * 12);
        blueOrb.position.set(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 0);
        redOrb.position.set(Math.cos(a + Math.PI) * orbitR, Math.sin(a + Math.PI) * orbitR, 0);
        blueOrb.scale.setScalar(0.8 + (powerBoost - 1) * 0.45);
        redOrb.scale.setScalar(0.8 + (powerBoost - 1) * 0.45);
        blueOrbMat.opacity = Math.min(1, chargeProgress * 2);
        redOrbMat.opacity = Math.min(1, chargeProgress * 2);
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, update, dispose };
}
