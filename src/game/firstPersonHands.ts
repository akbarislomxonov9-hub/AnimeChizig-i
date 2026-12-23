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

  // Diverse spell-specific charging shapes (NO more one-size-fits-all round ball!)
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0.08, -0.28, -1.3);

  const primaryFxMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.92 }),
  );
  const secondaryFxMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }),
  );

  // 1. Star Prism (solar, spirit_bomb, shadow_clone, default)
  const fxStar = new THREE.Group();
  const starA = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.11, 0)), primaryFxMat);
  const starB = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.11, 0)), secondaryFxMat);
  starB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
  const starRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.17, 0.012, 6, 20)), secondaryFxMat);
  const starRing2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.21, 0.008, 6, 20)), primaryFxMat);
  starRing2.rotation.x = Math.PI / 2;
  fxStar.add(starA, starB, starRing, starRing2);

  // 2. Spiral Lightning Cage (lightning_blade, bird_thunder)
  const fxLightning = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22),
      new THREE.Vector3(Math.cos(a + 0.9) * 0.14, 0.09, Math.sin(a + 0.9) * 0.14),
      new THREE.Vector3(Math.cos(a + 1.8) * 0.08, -0.05, Math.sin(a + 1.8) * 0.08),
      new THREE.Vector3(0, -0.14, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const bolt = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 10, 0.012, 5, false)),
      i % 2 === 0 ? primaryFxMat : secondaryFxMat,
    );
    fxLightning.add(bolt);
  }
  const boltCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.06, 0)), secondaryFxMat);
  boltCore.position.y = -0.12;
  fxLightning.add(boltCore);

  // 3. Wind Rasenshuriken (rasengan, elem_wind)
  const fxShuriken = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.045, 0.26, 4)), primaryFxMat);
    const ang = (i / 4) * Math.PI * 2;
    blade.position.set(Math.cos(ang) * 0.12, 0, Math.sin(ang) * 0.12);
    blade.rotation.z = Math.PI / 2;
    blade.rotation.y = -ang;
    fxShuriken.add(blade);
  }
  fxShuriken.add(new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.075, 0)), secondaryFxMat));

  // 4. Katana Crescent Arc (crimson_slash, susanoo_blade)
  const fxBlade = new THREE.Group();
  const arcOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.18, 0.022, 6, 18, Math.PI * 1.1)),
    primaryFxMat,
  );
  const arcInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.17, 0.009, 6, 18, Math.PI * 1.05)),
    secondaryFxMat,
  );
  fxBlade.add(arcOuter, arcInner);

  // 5. Pointed Lance Arrow (flame_arrow, bijuu_bomb)
  const fxArrow = new THREE.Group();
  const arrowShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 6)), primaryFxMat);
  arrowShaft.rotation.x = Math.PI / 2;
  const arrowHead = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.062, 0.14, 5)), secondaryFxMat);
  arrowHead.rotation.x = -Math.PI / 2;
  arrowHead.position.z = -0.22;
  fxArrow.add(arrowShaft, arrowHead);

  // 6. Flickering Flame Crown (elem_fire, amaterasu, bird_phoenix, beast_nine_tails)
  const fxFlame = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const h = i === 0 ? 0.28 : 0.2;
    const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.048, h, 5)), i % 2 === 0 ? primaryFxMat : secondaryFxMat);
    spike.position.set(i === 0 ? 0 : Math.cos(a) * 0.075, h * 0.35 - 0.08, i === 0 ? 0 : Math.sin(a) * 0.075);
    fxFlame.add(spike);
  }

  // 7. Angular Rock/Crystal Monoliths (elem_earth, quake_shatter, titan_*, beast_turtle)
  const fxEarth = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.18, 0.055)), i % 2 === 0 ? primaryFxMat : secondaryFxMat);
    shard.position.set(Math.cos(a) * 0.11, Math.sin(i * 1.5) * 0.04, Math.sin(a) * 0.11);
    shard.rotation.set(0.3, a, 0.25);
    fxEarth.add(shard);
  }

  // 8. Void Wireframe Cube (domain_expansion, black_hole, hollow_purple)
  const fxVoid = new THREE.Group();
  const cubeFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.18)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.9 })),
  );
  const voidDisk = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.21, 0.018, 6, 22)), primaryFxMat);
  voidDisk.rotation.x = Math.PI * 0.4;
  fxVoid.add(cubeFrame, voidDisk);

  // 9. Twin water/ice ring vortex (elem_water, ice_dragon, beast_wolf)
  const fxWater = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const wr = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.09 + i * 0.045, 0.016, 6, 20)), i % 2 === 0 ? primaryFxMat : secondaryFxMat);
    wr.rotation.x = Math.PI / 2 + i * 0.28;
    wr.position.y = (i - 1) * 0.055;
    fxWater.add(wr);
  }

  // 10. Captain America Vibranium Shield Disc
  const fxShield = new THREE.Group();
  const shRed = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.025, 8, 28)), trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 })));
  const shWhite = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.13, 0.022, 8, 24)), trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })));
  const shBlue = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.095, 20)), trackMat(new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })));
  fxShield.add(shRed, shWhite, shBlue);

  // 11. Doctor Strange Orange Sling-Ring Mandala
  const fxPortal = new THREE.Group();
  const pRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.19, 0.02, 8, 28)), trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 })));
  const pSq = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 4, 1, true)), trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })));
  pSq.rotation.x = Math.PI / 2;
  fxPortal.add(pRing, pSq);

  // 12. Scarlet Witch Crimson Hex Reality Cage
  const fxHex = new THREE.Group();
  const hexCage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.18, 6, 1, true)), trackMat(new THREE.MeshBasicMaterial({ color: 0xdc2626, wireframe: true })));
  const hexInner = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), trackMat(new THREE.MeshBasicMaterial({ color: 0xfda4af })));
  fxHex.add(hexCage, hexInner);

  // 13. Spider-Man Radial White Silk Web Spinner
  const fxWeb = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4)), trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })));
    spoke.rotation.z = a;
    fxWeb.add(spoke);
  }
  fxWeb.add(new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.12, 0.01, 6, 12)), trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }))));
  fxWeb.add(new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.01, 6, 12)), trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }))));

  // 14. Wolverine / Black Panther Triple Parallel Claws
  const fxClaws = new THREE.Group();
  for (let c = -1; c <= 1; c++) {
    const claw = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.34, 4)), primaryFxMat);
    claw.position.set(c * 0.075, 0, -0.06);
    claw.rotation.x = -Math.PI * 0.42;
    fxClaws.add(claw);
  }

  // 15. Thanos 6 Colored Infinity Stones Orbit
  const fxGauntlet = new THREE.Group();
  const gemColors = [0xa855f7, 0x2563eb, 0xef4444, 0xf97316, 0x22c55e, 0xfacc15];
  gemColors.forEach((col, i) => {
    const a = (i / 6) * Math.PI * 2;
    const gMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.042, 0)), trackMat(new THREE.MeshBasicMaterial({ color: col })));
    gMesh.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
    fxGauntlet.add(gMesh);
  });

  // 16. Sorcerer Supreme King: Emerald Eye of Agamotto + Golden Royal Crown
  const fxCrown = new THREE.Group();
  const crEye = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981 })));
  const crHalo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.17, 0.018, 6, 24)), trackMat(new THREE.MeshBasicMaterial({ color: 0xeab308 })));
  fxCrown.add(crEye, crHalo);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const spk = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.025, 0.12, 4)), trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 })));
    spk.position.set(Math.cos(a) * 0.13, 0.17, Math.sin(a) * 0.13);
    fxCrown.add(spk);
  }

  const allFxGroups = [
    fxStar,
    fxLightning,
    fxShuriken,
    fxBlade,
    fxArrow,
    fxFlame,
    fxEarth,
    fxVoid,
    fxWater,
    fxShield,
    fxPortal,
    fxHex,
    fxWeb,
    fxClaws,
    fxGauntlet,
    fxCrown,
  ];
  allFxGroups.forEach((g) => {
    g.visible = false;
    orbGroup.add(g);
  });

  const blueOrbMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x38a3ff, transparent: true, opacity: 0 }),
  );
  const redOrbMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff3055, transparent: true, opacity: 0 }),
  );
  const blueOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), blueOrbMat);
  const redOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), redOrbMat);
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

    // Distinct spell-shaped charging formation ("hamma sehr har hilcha bolsin"!)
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
      primaryFxMat.color.set(spell.primaryColor);
      secondaryFxMat.color.set(spell.secondaryColor);
      primaryFxMat.opacity = Math.min(0.98, 0.42 + chargeProgress * 0.65);
      secondaryFxMat.opacity = Math.min(1.0, 0.52 + chargeProgress * 0.65);

      allFxGroups.forEach((g) => {
        g.visible = false;
      });

      const activeFx =
        spellId === 'marvel_supreme'
          ? fxCrown
          : spellId === 'marvel_cap'
            ? fxShield
            : spellId === 'marvel_strange'
              ? fxPortal
              : spellId === 'marvel_wanda'
                ? fxHex
                : spellId === 'marvel_spiderman'
                  ? fxWeb
                  : spellId === 'marvel_wolverine' || spellId === 'marvel_panther'
                    ? fxClaws
                    : spellId === 'marvel_thanos'
                      ? fxGauntlet
                      : spellId === 'lightning_blade' ||
                          spellId === 'bird_thunder' ||
                          spellId === 'marvel_thor'
                        ? fxLightning
                        : spellId === 'rasengan' || spellId === 'elem_wind'
                          ? fxShuriken
                          : spellId === 'crimson_slash' || spellId === 'susanoo_blade'
                            ? fxBlade
                            : spellId === 'flame_arrow' ||
                                spellId === 'bijuu_bomb' ||
                                spellId === 'marvel_ironman'
                              ? fxArrow
                              : spellId === 'elem_fire' ||
                                  spellId === 'amaterasu' ||
                                  spellId === 'bird_phoenix' ||
                                  spellId === 'beast_nine_tails'
                                ? fxFlame
                                : spellId === 'elem_earth' ||
                                    spellId === 'quake_shatter' ||
                                    spellId === 'titan_colossus' ||
                                    spellId === 'titan_inferno' ||
                                    spellId === 'titan_armor' ||
                                    spellId === 'beast_turtle' ||
                                    spellId === 'marvel_hulk' ||
                                    spellId === 'marvel_antman' ||
                                    spellId === 'marvel_groot'
                                  ? fxEarth
                                  : spellId === 'domain_expansion' ||
                                      spellId === 'black_hole' ||
                                      spellId === 'hollow_purple'
                                    ? fxVoid
                                    : spellId === 'elem_water' ||
                                        spellId === 'ice_dragon' ||
                                        spellId === 'beast_wolf' ||
                                        spellId === 'flight_mode'
                                      ? fxWater
                                      : fxStar;

      activeFx.visible = true;
      const fxScale =
        (0.65 + chargeProgress * 1.15) *
        (1 + (powerBoost - 1) * 0.85) +
        Math.sin(elapsed * (26 + powerBoost * 4)) * 0.08 * powerBoost;
      activeFx.scale.setScalar(fxScale);

      if (activeFx === fxLightning) {
        activeFx.rotation.y = elapsed * (11 + powerBoost * 5);
        activeFx.rotation.x = Math.sin(elapsed * 22) * 0.14;
      } else if (activeFx === fxShuriken) {
        activeFx.rotation.y = elapsed * 18;
        activeFx.rotation.x = 0.35;
      } else if (activeFx === fxBlade) {
        activeFx.rotation.z = elapsed * 9.5;
        activeFx.rotation.x = 0.25;
      } else if (activeFx === fxArrow) {
        activeFx.rotation.set(0, 0, elapsed * 6.5);
      } else if (activeFx === fxFlame) {
        activeFx.rotation.y = elapsed * 7.5;
        activeFx.scale.y = fxScale * (1.15 + Math.sin(elapsed * 24) * 0.22);
      } else if (activeFx === fxEarth) {
        activeFx.rotation.y = elapsed * 3.8;
        activeFx.rotation.x = elapsed * 1.8;
      } else if (activeFx === fxVoid) {
        activeFx.rotation.y = elapsed * 4.5;
        activeFx.rotation.x = elapsed * 3.2;
      } else if (activeFx === fxWater) {
        activeFx.rotation.y = elapsed * 7.5;
        activeFx.rotation.z = Math.sin(elapsed * 4) * 0.25;
      } else {
        activeFx.rotation.y = elapsed * (6 + powerBoost * 2.5);
        activeFx.rotation.x = elapsed * 2.8;
      }

      // Hollow Purple & Bijuu Bomb display counter-orbiting Azure + Crimson polyhedrons!
      const isPurple = spellId === 'hollow_purple' || spellId === 'bijuu_bomb';
      blueOrb.visible = isPurple;
      redOrb.visible = isPurple;
      if (isPurple) {
        const orbitR = Math.max(0.14, (1 - chargeProgress * 0.55) * 0.34 * powerBoost);
        const a = elapsed * (6 + chargeProgress * 12);
        blueOrb.position.set(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 0);
        redOrb.position.set(Math.cos(a + Math.PI) * orbitR, Math.sin(a + Math.PI) * orbitR, 0);
        blueOrb.rotation.set(elapsed * 8, elapsed * 6, 0);
        redOrb.rotation.set(-elapsed * 8, elapsed * 6, 0);
        blueOrb.scale.setScalar(0.85 + (powerBoost - 1) * 0.45);
        redOrb.scale.setScalar(0.85 + (powerBoost - 1) * 0.45);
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
