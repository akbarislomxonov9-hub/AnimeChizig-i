import * as THREE from 'three';
import { createRealisticVillagerFaceTexture } from './characterBuilder';
import {
  addInkOutline,
  createPlasterWallTexture,
  createRoadTerrainTexture,
  createRoofTileTexture,
  createStoneWallTexture,
  getToonGradient,
} from './toonTextures';

export const WORLD_SIZE = 7200;

/**
 * Winding road centerline X coordinate as a function of Z.
 * Sweeps gracefully across the colossal 4000m mega-valley toward the imperial castle keep.
 */
export function roadCenterXAtZ(z: number): number {
  return Math.sin(z * 0.008) * 52 + Math.cos(z * 0.0038) * 20;
}

export function isPointOnRoad(x: number, z: number): boolean {
  const rx = roadCenterXAtZ(z);
  const onMain = Math.abs(x - rx) < 28 && z > -760 && z < 820;
  const onCross = Math.abs(z - 18) < 24 && Math.abs(x) < 620;
  return onMain || onCross;
}

/**
 * Continuous bumpy ("gadr budr") valley heightfield scaled for the colossal 4000m mega-world.
 */
export function groundHeightAt(x: number, z: number): number {
  const rx = roadCenterXAtZ(z);
  const roadDist = Math.abs(x - rx);

  // Rolling natural bumps across the giant valley meadow
  const meadowBumps =
    Math.sin(x * 0.018) * Math.cos(z * 0.016) * 2.4 +
    Math.sin(x * 0.045 + z * 0.04) * 0.72;

  // Bumpy cobblestones & ruts right on the wide grand road
  let roadFactor = 0;
  let roadBump = 0;
  if (roadDist < 26) {
    roadFactor = 1 - THREE.MathUtils.smoothstep(roadDist, 12, 26);
    const rut = Math.sin((roadDist / 10.5) * Math.PI) * 0.35;
    const cobble =
      Math.sin(z * 0.42 + x * 0.25) * 0.26 +
      Math.cos(z * 0.85 - x * 0.55) * 0.14;
    roadBump = cobble - rut;
  }

  // Elevated plateau for the colossal central castle keep around (0, -240)
  const distCastle = Math.hypot(x * 0.9, (z + 240) * 1.05);
  const castlePlateau = (1 - THREE.MathUtils.smoothstep(distCastle, 68, 165)) * 18;

  // Gentle rise toward distant titanic mountain walls
  const edgeDist = Math.hypot(x, z + 60);
  const outerSlope = Math.max(0, edgeDist - 620) * 0.065;
  const sideHills = Math.max(0, Math.abs(x) - 480) * 0.04;

  return (
    meadowBumps * (1 - roadFactor * 0.55) +
    roadBump * roadFactor +
    castlePlateau +
    outerSlope +
    sideHills
  );
}

export interface DestructibleBuilding {
  id: string;
  name: string;
  group: THREE.Group;
  position: THREE.Vector3;
  radius: number;
  height: number;
  weight: number;
  destroyed: boolean;
  hp: number;
  maxHp: number;
  collapseProgress: number;
  tiltAxis: THREE.Vector3;
  tiltSpeed: number;
  originalY: number;
  originalScale: number;
  roofColor: number;
  wallColor: number;
  isCastle?: boolean;
  sliced?: boolean;
  sliceDirX?: number;
  sliceDirZ?: number;
}

export interface DestructibleTree {
  group: THREE.Group;
  position: THREE.Vector3;
  radius: number;
  destroyed: boolean;
  fallAngle: number;
  fallDirX: number;
  fallDirZ: number;
  originalRotX: number;
  originalRotZ: number;
}

export interface DestructibleCliff {
  id: string;
  group: THREE.Group;
  topHalf: THREE.Group;
  position: THREE.Vector3;
  radius: number;
  height: number;
  sliced: boolean;
  sliceProgress: number;
  slideDirX: number;
  slideDirZ: number;
  origTopY: number;
}

export interface LivingEntity {
  id: string;
  kind: 'villager' | 'sheep' | 'fox' | 'bird';
  group: THREE.Group;
  limbs: THREE.Object3D[];
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  speed: number;
  state: 'roam' | 'flee' | 'launched';
  walkPhase: number;
  turnTimer: number;
  fleeTimer: number;
  scattered: boolean;
}

export interface VillageWorld {
  root: THREE.Group;
  buildings: DestructibleBuilding[];
  trees: DestructibleTree[];
  cliffs: DestructibleCliff[];
  entities: LivingEntity[];
  clouds: THREE.Group[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
  reset: () => void;
}

export function buildAnimeVillage(maxAniso: number): VillageWorld {
  const root = new THREE.Group();
  const buildings: DestructibleBuilding[] = [];
  const trees: DestructibleTree[] = [];
  const cliffs: DestructibleCliff[] = [];
  const entities: LivingEntity[] = [];
  const clouds: THREE.Group[] = [];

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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const toon3 = getToonGradient(3);
  const toon4 = getToonGradient(4);

  // Shared cel-shaded textures
  const roadTex = trackTex(
    createRoadTerrainTexture(WORLD_SIZE, roadCenterXAtZ, maxAniso),
  );
  const whiteWallTex = trackTex(
    createPlasterWallTexture('#f2ede1', '#2c2726', maxAniso),
  );
  const creamWallTex = trackTex(
    createPlasterWallTexture('#e8dcc6', '#332b24', maxAniso),
  );
  const indigoRoofTex = trackTex(
    createRoofTileTexture('#2e406b', '#1b2642', '#4c679f', maxAniso),
  );
  const tealRoofTex = trackTex(
    createRoofTileTexture('#3d8571', '#245748', '#5fa891', maxAniso),
  );
  const stoneTex = trackTex(createStoneWallTexture(maxAniso));

  // Shared materials
  const matTerrain = trackMat(
    new THREE.MeshToonMaterial({
      map: roadTex,
      gradientMap: toon3,
    }),
  );
  const matWhiteWall = trackMat(
    new THREE.MeshToonMaterial({
      map: whiteWallTex,
      gradientMap: toon3,
    }),
  );
  const matCreamWall = trackMat(
    new THREE.MeshToonMaterial({
      map: creamWallTex,
      gradientMap: toon3,
    }),
  );
  const matIndigoRoof = trackMat(
    new THREE.MeshToonMaterial({
      map: indigoRoofTex,
      gradientMap: toon3,
    }),
  );
  const matTealRoof = trackMat(
    new THREE.MeshToonMaterial({
      map: tealRoofTex,
      gradientMap: toon3,
    }),
  );
  const matStone = trackMat(
    new THREE.MeshToonMaterial({
      map: stoneTex,
      gradientMap: toon3,
    }),
  );
  const matTimber = trackMat(
    new THREE.MeshToonMaterial({ color: 0x3b2d26, gradientMap: toon3 }),
  );
  const matGold = trackMat(
    new THREE.MeshToonMaterial({ color: 0xf4c44e, gradientMap: toon4 }),
  );
  const matCrimson = trackMat(
    new THREE.MeshToonMaterial({ color: 0xc93532, gradientMap: toon3 }),
  );
  const matCliffSand = trackMat(
    new THREE.MeshToonMaterial({ color: 0xbfa382, gradientMap: toon4 }),
  );
  const matCliffShade = trackMat(
    new THREE.MeshToonMaterial({ color: 0x998476, gradientMap: toon3 }),
  );
  const matCliffMoss = trackMat(
    new THREE.MeshToonMaterial({ color: 0x6ea04a, gradientMap: toon3 }),
  );
  const matDistantPeak = trackMat(
    new THREE.MeshToonMaterial({ color: 0x8ea4be, gradientMap: toon3 }),
  );
  const matBark = trackMat(
    new THREE.MeshToonMaterial({ color: 0x5c4230, gradientMap: toon3 }),
  );
  const matLeaf1 = trackMat(
    new THREE.MeshToonMaterial({ color: 0x4f913d, gradientMap: toon3 }),
  );
  const matLeaf2 = trackMat(
    new THREE.MeshToonMaterial({ color: 0x6bb048, gradientMap: toon3 }),
  );
  const matLeaf3 = trackMat(
    new THREE.MeshToonMaterial({ color: 0x3a7033, gradientMap: toon3 }),
  );

  // 1. SKY DOME (colossal 7200m world)
  const skyGeo = trackGeo(new THREE.SphereGeometry(5600, 32, 20));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#4787d6') },
        midColor: { value: new THREE.Color('#95c4ee') },
        bottomColor: { value: new THREE.Color('#f2e2c9') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(bottomColor, midColor, smoothstep(-0.08, 0.22, h));
          col = mix(col, topColor, smoothstep(0.18, 0.72, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const sky = new THREE.Mesh(skyGeo, skyMat);
  root.add(sky);

  // 2. BUMPY VALLEY TERRAIN (colossal 1200x1200 world)
  const terrainGeo = trackGeo(
    new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 148, 148),
  );
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, matTerrain);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Helper for curved anime Japanese pagoda roof
  const createCurvedRoof = (
    width: number,
    depth: number,
    height: number,
    mat: THREE.Material,
  ) => {
    const g = new THREE.Group();
    const hipGeo = trackGeo(new THREE.ConeGeometry(1, height, 4));
    hipGeo.rotateY(Math.PI / 4);
    hipGeo.scale(width * 0.76, 1, depth * 0.76);
    const hip = new THREE.Mesh(hipGeo, mat);
    hip.position.y = height * 0.5;
    hip.castShadow = true;
    hip.receiveShadow = true;
    addInkOutline(hip, 1.028);
    g.add(hip);

    // Flared lower eave trim
    const eaveGeo = trackGeo(
      new THREE.BoxGeometry(width * 1.04, 0.28, depth * 1.04),
    );
    const eave = new THREE.Mesh(eaveGeo, mat);
    eave.position.y = 0.08;
    eave.castShadow = true;
    addInkOutline(eave, 1.03);
    g.add(eave);

    // Top ridge beam
    const ridgeGeo = trackGeo(new THREE.BoxGeometry(width * 0.44, 0.34, 0.42));
    const ridge = new THREE.Mesh(ridgeGeo, matTimber);
    ridge.position.y = height * 0.96;
    addInkOutline(ridge, 1.04);
    g.add(ridge);

    return g;
  };

  // 3. COLOSSAL CENTRAL CASTLE KEEP (Tenshu) — 5.4x imperial titanic scale!
  const buildCastleKeep = () => {
    const group = new THREE.Group();
    const castleScale = 5.4;
    const cx = 0;
    const cz = -240;
    const groundY = groundHeightAt(cx, cz);

    // Sloped stone foundation bastion (Ishigaki)
    const baseGeo = trackGeo(new THREE.CylinderGeometry(8.2, 11.4, 6.2, 4));
    baseGeo.rotateY(Math.PI / 4);
    const base = new THREE.Mesh(baseGeo, matStone);
    base.position.y = 2.6;
    base.castShadow = true;
    base.receiveShadow = true;
    addInkOutline(base, 1.02);
    group.add(base);

    // Tier 1
    const t1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(10.5, 4.5, 9.2)),
      matWhiteWall,
    );
    t1.position.y = 7.7;
    t1.castShadow = true;
    t1.receiveShadow = true;
    addInkOutline(t1, 1.025);
    group.add(t1);

    const r1 = createCurvedRoof(13.8, 12.2, 2.8, matTealRoof);
    r1.position.y = 9.75;
    group.add(r1);

    // Tier 2
    const t2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.8, 4.0, 6.8)),
      matWhiteWall,
    );
    t2.position.y = 13.0;
    t2.castShadow = true;
    t2.receiveShadow = true;
    addInkOutline(t2, 1.028);
    group.add(t2);

    const r2 = createCurvedRoof(10.6, 9.4, 2.4, matTealRoof);
    r2.position.y = 14.8;
    group.add(r2);

    // Tier 3 (Top Tenshu Chamber)
    const t3 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.2, 3.6, 4.6)),
      matWhiteWall,
    );
    t3.position.y = 17.5;
    t3.castShadow = true;
    t3.receiveShadow = true;
    addInkOutline(t3, 1.03);
    group.add(t3);

    const r3 = createCurvedRoof(7.8, 6.8, 2.6, matTealRoof);
    r3.position.y = 19.15;
    group.add(r3);

    // Golden Shachihoko finials on castle peak
    for (const side of [-1, 1]) {
      const finial = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.32, 1.45, 5)),
        matGold,
      );
      finial.position.set(side * 1.45, 22.1, 0);
      finial.rotation.z = side * -0.22;
      addInkOutline(finial, 1.08);
      group.add(finial);
    }

    // Small gable dormer on front face
    const dormer = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(1.7, 1.4, 3)),
      matTealRoof,
    );
    dormer.position.set(0, 10.6, 5.1);
    dormer.rotation.x = Math.PI / 2;
    addInkOutline(dormer, 1.04);
    group.add(dormer);

    group.scale.setScalar(castleScale);
    group.position.set(cx, groundY - 2.6, cz);
    root.add(group);

    buildings.push({
      id: 'castle_keep',
      name: 'Markaziy Ulkan Qal‘a',
      group,
      position: new THREE.Vector3(cx, groundY + 18, cz),
      radius: 9.8 * castleScale,
      height: 22 * castleScale,
      weight: 5,
      destroyed: false,
      hp: 100,
      maxHp: 100,
      collapseProgress: 0,
      tiltAxis: new THREE.Vector3(1, 0, 0.25).normalize(),
      tiltSpeed: 0.72,
      originalY: groundY - 2.6,
      originalScale: castleScale,
      roofColor: 0x3d8571,
      wallColor: 0xf2ede1,
      isCastle: true,
    });
  };
  buildCastleKeep();

  // 4. GIANT TRADITIONAL JAPANESE VILLAGE MANSIONS (4.6x scale & 5.2x wider mega-city zones!)
  const HOUSE_SCALE = 4.6;
  const WORLD_SPREAD = 5.2;
  const addHouse = (
    id: string,
    name: string,
    rawX: number,
    rawZ: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
    stories = 1,
    tealRoof = false,
    scaleMul = 1,
  ) => {
    const x = rawX * WORLD_SPREAD;
    const z = rawZ * WORLD_SPREAD;
    const finalScale = HOUSE_SCALE * scaleMul;
    const group = new THREE.Group();
    const gy = groundHeightAt(x, z);
    const wallMat = stories > 1 ? matWhiteWall : matCreamWall;
    const roofMat = tealRoof ? matTealRoof : matIndigoRoof;

    // Deep stone plinth foundation so giant mansions never float on bumpy hills
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.7, 3.6, d + 0.7)),
      matStone,
    );
    plinth.position.y = -0.7;
    plinth.receiveShadow = true;
    addInkOutline(plinth, 1.025);
    group.add(plinth);

    // Ground story
    const body1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, h, d)),
      wallMat,
    );
    body1.position.y = 0.9 + h * 0.5;
    body1.castShadow = true;
    body1.receiveShadow = true;
    addInkOutline(body1, 1.03);
    group.add(body1);

    // Corner wooden pillars
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.32, h + 0.12, 0.32)),
          matTimber,
        );
        pillar.position.set(sx * (w * 0.5), 0.9 + h * 0.5, sz * (d * 0.5));
        group.add(pillar);
      }
    }

    if (stories === 1) {
      const roof = createCurvedRoof(w + 2.4, d + 2.3, 2.5, roofMat);
      roof.position.y = 0.9 + h - 0.1;
      group.add(roof);
    } else {
      const midRoof = createCurvedRoof(w + 2.2, d + 2.1, 1.8, roofMat);
      midRoof.position.y = 0.9 + h - 0.2;
      group.add(midRoof);

      const body2 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w * 0.8, h * 0.88, d * 0.8)),
        matWhiteWall,
      );
      body2.position.y = 0.9 + h + 0.7 + h * 0.44;
      body2.castShadow = true;
      addInkOutline(body2, 1.03);
      group.add(body2);

      const topRoof = createCurvedRoof(w * 1.02, d * 1.02, 2.6, roofMat);
      topRoof.position.y = 0.9 + h + 0.7 + h * 0.86;
      group.add(topRoof);
    }

    const porch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 0.58, 0.22, 1.35)),
      matTimber,
    );
    porch.position.set(0, 2.5, d * 0.5 + 0.58);
    group.add(porch);

    group.scale.setScalar(finalScale);
    group.position.set(x, gy - 0.75 * scaleMul, z);
    group.rotation.y = rotY;
    root.add(group);

    buildings.push({
      id,
      name,
      group,
      position: new THREE.Vector3(x, gy + h * 0.65 * finalScale, z),
      radius: Math.max(w, d) * 0.58 * finalScale,
      height: (h * stories + 2.8) * finalScale,
      weight: stories > 1 ? 1.8 : 1.2,
      destroyed: false,
      hp: stories > 1 ? 85 : 65,
      maxHp: stories > 1 ? 85 : 65,
      collapseProgress: 0,
      tiltAxis: new THREE.Vector3(
        Math.cos(rotY),
        0,
        Math.sin(rotY),
      ).normalize(),
      tiltSpeed: 1.35 + (Math.abs(x) % 0.5),
      originalY: gy - 0.75 * scaleMul,
      originalScale: finalScale,
      roofColor: tealRoof ? 0x3d8571 : 0x2e406b,
      wallColor: stories > 1 ? 0xf2ede1 : 0xe8dcc6,
    });
  };

  // Layout village houses across Central Plaza, West Market, East Shrine, South Road & North District!
  const houseSpecs: Array<[string, string, number, number, number, number, number, number, number, boolean]> = [
    // Central Village
    ['h1', 'Shahar uyi', -11, 2, 7.6, 3.8, 5.2, 0.25, 2, false],
    ['h2', 'Savdo uyi', -18, -7, 6.4, 3.4, 5.0, 0.55, 1, false],
    ['h3', 'Mehmonxona', -14, -18, 7.2, 3.6, 5.4, 0.18, 2, true],
    ['h4', 'Ustaxona', 11, 4, 7.2, 3.4, 4.8, -0.35, 1, false],
    ['h5', 'Choyxona', 16, -5, 6.8, 3.6, 5.2, -0.62, 2, false],
    ['h6', 'Qo‘riqchi uyi', 14, -16, 6.2, 3.5, 4.8, -0.22, 1, true],
    ['h7', 'Bozor rastasi', -8, 14, 6.4, 3.0, 4.6, 0.12, 1, false],
    ['h8', 'Temirchi uyi', 12, 14, 6.0, 3.1, 4.6, -0.18, 1, false],
    ['h9', 'G‘arb minorasi', -24, 6, 5.4, 4.0, 5.4, 0.4, 2, false],
    ['h10', 'Sharq hovlisi', 24, 4, 6.6, 3.3, 5.0, -0.45, 1, false],
    ['h11', 'Shinobi uyi', -25, -14, 6.2, 3.4, 4.8, 0.72, 1, false],
    ['h12', 'Bog‘ uyi', 25, -13, 6.0, 3.3, 4.6, -0.68, 1, true],
    ['h13', 'Darvoza uyi', -14, 20, 5.8, 3.0, 4.4, 0.08, 1, false],
    ['h14', 'Yo‘l bo‘yi uyi', 16, 22, 5.6, 3.0, 4.2, -0.3, 1, false],
    ['h15', 'Qal‘a ombori', -6, -13, 4.8, 3.2, 4.0, 0.06, 1, false],
    ['h16', 'Shrine paviloni', 6, -12, 4.8, 3.2, 4.0, -0.08, 1, true],
    // West Market District (for exploring & walking!)
    ['h17', 'G‘arb bozori', -36, 9, 7.8, 3.4, 5.2, 0.12, 2, false],
    ['h18', 'Tegirmon uyi', -42, -3, 6.6, 3.6, 5.0, 0.42, 1, false],
    ['h19', 'Kulol uyi', -38, -16, 6.0, 3.2, 4.6, -0.22, 1, false],
    ['h20', 'G‘arb qo‘rg‘oni', -48, 14, 7.4, 3.8, 5.6, 0.35, 2, true],
    ['h21', 'Karvonsaroy', -50, -8, 8.2, 3.5, 5.8, 0.05, 2, false],
    ['h22', 'Kichik uy', -32, 22, 5.8, 3.0, 4.4, -0.15, 1, false],
    ['h23', 'Yog‘och ombor', -44, 26, 6.4, 3.1, 4.8, 0.25, 1, false],
    // East Shrine District
    ['h24', 'Sharq ibodatxonasi', 36, -6, 7.6, 3.8, 5.4, -0.12, 2, true],
    ['h25', 'Ruhoniy uyi', 42, 8, 6.8, 3.4, 4.8, -0.3, 1, true],
    ['h26', 'Sharq bozori', 38, 19, 7.0, 3.2, 5.0, 0.18, 1, false],
    ['h27', 'Maktab uyi', 49, -15, 7.2, 3.6, 5.2, -0.42, 2, false],
    ['h28', 'Sovg‘a do‘koni', 52, 4, 6.2, 3.1, 4.6, -0.05, 1, false],
    ['h29', 'Shrine minorasi', 46, 26, 5.4, 4.2, 5.4, 0.3, 2, true],
    // South Entrance Village
    ['h30', 'Janubiy darvoza uyi', -16, 36, 6.8, 3.4, 4.8, 0.15, 1, false],
    ['h31', 'Yo‘lovchi choyxonasi', 18, 38, 7.0, 3.4, 5.0, -0.2, 2, false],
    ['h32', 'Otliqlar ombori', -22, 48, 7.6, 3.2, 5.2, 0.28, 1, false],
    ['h33', 'Soxta minora', 22, 52, 6.0, 3.8, 5.6, -0.25, 2, true],
    // North Back District behind Castle
    ['h34', 'Shimoliy pagoda', 0, -52, 8.2, 4.2, 7.2, 0, 2, true],
    ['h35', 'Shimoliy kazarma', -19, -46, 7.2, 3.5, 5.2, 0.1, 1, false],
    ['h36', 'Shimoliy ombor', 20, -48, 7.0, 3.5, 5.0, -0.15, 1, false],
  ];
  for (const s of houseSpecs) {
    addHouse(...s);
  }

  // Generate 120+ MORE colossal mansions, pagodas & towering sky-houses across 8 outer mega-cities (~160+ total!)
  const districtCenters: Array<{ prefix: string; name: string; cx: number; cz: number; teal: boolean; giant?: boolean }> = [
    { prefix: 'west_city', name: 'G‘arb shahri', cx: -110, cz: -10, teal: false },
    { prefix: 'east_city', name: 'Sharq shahri', cx: 112, cz: -8, teal: true },
    { prefix: 'south_city', name: 'Janubiy shahar', cx: 0, cz: 108, teal: false },
    { prefix: 'north_city', name: 'Shimoliy qal‘a', cx: 0, cz: -112, teal: true },
    // 4 NEW colossal outer diagonal mega-districts with giant 7x-8.5x houses!
    { prefix: 'nw_mega', name: 'Shimol-G‘arb Metropol', cx: -210, cz: -195, teal: true, giant: true },
    { prefix: 'ne_mega', name: 'Shimol-Sharq Metropol', cx: 215, cz: -190, teal: false, giant: true },
    { prefix: 'sw_mega', name: 'Janub-G‘arb Mega', cx: -215, cz: 185, teal: false, giant: true },
    { prefix: 'se_mega', name: 'Janub-Sharq Mega', cx: 210, cz: 190, teal: true, giant: true },
  ];
  districtCenters.forEach((d) => {
    const count = d.giant ? 14 : 18;
    for (let i = 0; i < count; i++) {
      const col = (i % (d.giant ? 5 : 6)) - (d.giant ? 2 : 2.5);
      const row = Math.floor(i / (d.giant ? 5 : 6)) - 1;
      const spacing = d.giant ? 26 : 19;
      const rx = d.cx + col * spacing + ((i % 3) - 1) * 4;
      const rz = d.cz + row * (d.giant ? 24 : 18) + (i % 2 === 0 ? 3 : -3);
      const stories = d.giant ? (i % 2 === 0 ? 2 : 1) : i % 3 === 0 ? 2 : 1;
      const teal = d.teal ? i % 3 !== 1 : i % 4 === 0;
      const rot = ((i * 0.45) % 1.2) - 0.6;
      const scaleMul = d.giant
        ? stories === 2
          ? 1.72
          : 1.42
        : stories === 2
          ? 1.24
          : 1.0 + (i % 3) * 0.12;
      addHouse(
        `${d.prefix}_${i}`,
        `${d.name} uyi`,
        rx,
        rz,
        7.2 + (i % 3) * 1.1,
        3.7 + (i % 2) * 0.6,
        5.5 + (i % 2) * 0.7,
        rot,
        stories,
        teal,
        scaleMul,
      );
    }
  });

  // 5. CRIMSON TORII GATE spanning the bumpy winding road in the foreground!
  const buildToriiGate = (x: number, z: number) => {
    const group = new THREE.Group();
    const gy = groundHeightAt(x, z);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 6.6, 8)),
        matCrimson,
      );
      col.position.set(side * 2.9, 3.2, 0);
      col.castShadow = true;
      addInkOutline(col, 1.06);
      group.add(col);
    }
    const lowerBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.8, 0.45, 0.48)),
      matCrimson,
    );
    lowerBeam.position.y = 5.3;
    addInkOutline(lowerBeam, 1.05);
    group.add(lowerBeam);

    const upperBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.2, 0.62, 0.72)),
      matTimber,
    );
    upperBeam.position.y = 6.55;
    addInkOutline(upperBeam, 1.04);
    group.add(upperBeam);

    const topRed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.6, 0.42, 0.62)),
      matCrimson,
    );
    topRed.position.y = 6.18;
    group.add(topRed);

    group.scale.setScalar(4.6);
    group.position.set(x, gy - 1.2, z);
    root.add(group);

    buildings.push({
      id: `torii_${Math.round(z)}`,
      name: 'Ulkan Torii Darvozasi',
      group,
      position: new THREE.Vector3(x, gy + 16, z),
      radius: 21,
      height: 32,
      weight: 1.2,
      destroyed: false,
      hp: 65,
      maxHp: 65,
      collapseProgress: 0,
      tiltAxis: new THREE.Vector3(0.4, 0, 1).normalize(),
      tiltSpeed: 1.6,
      originalY: gy - 1.2,
      originalScale: 4.6,
      roofColor: 0xc93532,
      wallColor: 0xc93532,
    });
  };
  buildToriiGate(roadCenterXAtZ(120), 120);
  buildToriiGate(roadCenterXAtZ(320), 320);
  buildToriiGate(roadCenterXAtZ(560), 560);
  buildToriiGate(roadCenterXAtZ(-45), -45);
  buildToriiGate(roadCenterXAtZ(-440), -440);
  buildToriiGate(roadCenterXAtZ(760), 760);

  // Monumental Stone Lanterns lining the giant winding road!
  const lanternPostGeo = trackGeo(new THREE.BoxGeometry(0.75, 3.6, 0.75));
  const lanternCapGeo = trackGeo(new THREE.ConeGeometry(1.2, 0.95, 4));
  const lanternLightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe48f }),
  );
  for (let lz = -16; lz <= 108; lz += 18) {
    const rx = roadCenterXAtZ(lz);
    for (const side of [-1, 1]) {
      const lx = rx + side * 9.5;
      const ly = groundHeightAt(lx, lz);
      const lGroup = new THREE.Group();
      const post = new THREE.Mesh(lanternPostGeo, matStone);
      post.position.y = 1.8;
      addInkOutline(post, 1.07);
      const glow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.55, 0.62, 0.55)),
        lanternLightMat,
      );
      glow.position.y = 3.85;
      const cap = new THREE.Mesh(lanternCapGeo, matStone);
      cap.position.y = 4.65;
      cap.rotation.y = Math.PI / 4;
      addInkOutline(cap, 1.06);
      lGroup.add(post, glow, cap);
      lGroup.position.set(lx, ly - 0.2, lz);
      root.add(lGroup);
    }
  }

  // 6. TITANIC SLICEABLE ANIME CLIFFS & ULTRA-DISTANT HORIZON MOUNTAINS (7200m world!)
  const cliffDefs: Array<[number, number, number, number, number, boolean]> = [
    [-640, -180, 130, 260, 115, false],
    [-860, -480, 175, 360, 145, false],
    [-540, -760, 155, 330, 135, false],
    [-980, 120, 155, 280, 135, false],
    [-820, 520, 165, 260, 140, false],
    [650, -170, 135, 280, 120, false],
    [880, -460, 185, 380, 150, false],
    [550, -770, 160, 320, 140, false],
    [990, 140, 155, 270, 135, false],
    [830, 510, 165, 250, 140, false],
    [-340, -1020, 200, 420, 165, false],
    [350, -1010, 210, 440, 170, false],
    [0, -1240, 260, 520, 195, false],
    // Far titanic mountain ring
    [-1620, -1480, 320, 560, 240, true],
    [1640, -1460, 340, 590, 250, true],
    [-1980, -160, 320, 510, 260, true],
    [1990, -160, 325, 520, 260, true],
    [-1740, 1260, 330, 470, 250, true],
    [1750, 1250, 335, 480, 255, true],
    [0, 1960, 380, 540, 260, true],
    [-840, 1880, 315, 460, 230, true],
    [860, 1880, 320, 470, 230, true],
    // ULTRA-DISTANT colossal horizon peaks ("juda olisda toglar" — 2400-3200m!)
    [-2500, -2400, 520, 980, 420, true],
    [0, -2950, 640, 1180, 480, true],
    [2550, -2380, 540, 1020, 440, true],
    [-2950, -400, 520, 900, 430, true],
    [2980, -360, 540, 920, 440, true],
    [-2650, 2100, 520, 840, 410, true],
    [2680, 2050, 530, 860, 420, true],
    [-1250, 2850, 540, 820, 410, true],
    [1280, 2880, 560, 860, 430, true],
    [-1450, -2780, 490, 940, 400, true],
    [1480, -2760, 510, 960, 410, true],
  ];

  cliffDefs.forEach(([x, z, r, h, d, distant], idx) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(x, z);
    const bodyMat = distant
      ? matDistantPeak
      : idx % 2 === 0
        ? matCliffSand
        : matCliffShade;

    // Split mountain into LOWER half + SLICEABLE TOP half!
    const lowH = h * 0.48;
    const topH = h * 0.54;

    const botGeo = trackGeo(new THREE.CylinderGeometry(r * 0.85, r * 1.18, lowH, 7));
    botGeo.scale(1, 1, d / r);
    const bot = new THREE.Mesh(botGeo, bodyMat);
    bot.position.y = lowH * 0.5;
    if (!distant) addInkOutline(bot, 1.018);
    g.add(bot);

    const topHalf = new THREE.Group();
    topHalf.position.y = lowH - 0.5;

    const topGeo = trackGeo(new THREE.CylinderGeometry(r * 0.56, r * 0.86, topH, 7));
    topGeo.scale(1, 1, d / r);
    const topMesh = new THREE.Mesh(topGeo, bodyMat);
    topMesh.position.y = topH * 0.5;
    if (!distant) addInkOutline(topMesh, 1.018);
    topHalf.add(topMesh);

    if (!distant) {
      const capGeo = trackGeo(
        new THREE.CylinderGeometry(r * 0.62, r * 0.68, 2.4, 7),
      );
      capGeo.scale(1, 1, d / r);
      const cap = new THREE.Mesh(capGeo, matCliffMoss);
      cap.position.y = topH - 0.4;
      addInkOutline(cap, 1.022);
      topHalf.add(cap);

      const shoulder = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(r * 0.36, 0)),
        matCliffSand,
      );
      shoulder.position.set(r * 0.48 * (x < 0 ? 1 : -1), topH * 0.25, d * 0.25);
      shoulder.scale.set(1.2, 1.5, 0.9);
      addInkOutline(shoulder, 1.03);
      topHalf.add(shoulder);
    }

    g.add(topHalf);
    g.position.set(x, gy - 3, z);
    g.rotation.y = idx * 1.1;
    root.add(g);

    cliffs.push({
      id: `cliff_${idx}`,
      group: g,
      topHalf,
      position: new THREE.Vector3(x, gy + lowH, z),
      radius: r * 1.08,
      height: h,
      sliced: false,
      sliceProgress: 0,
      slideDirX: x < 0 ? 1 : -1,
      slideDirZ: 0.35,
      origTopY: lowH - 0.5,
    });
  });

  // 7. STYLIZED ANIME TREES across the expanded valley (60+ trees!)
  const treeCoords: Array<[number, number, number]> = [
    [-6, 4, 1.05], [6, 1, 0.95], [-19, 12, 1.15], [19, 11, 1.1],
    [-25, -2, 1.25], [26, -3, 1.2], [-18, -24, 1.3], [18, -23, 1.35],
    [-9, -31, 1.2], [9, -30, 1.25], [-29, -18, 1.35], [30, -18, 1.4],
    [-12, 22, 1.0], [20, 22, 1.12], [-22, 21, 1.2], [5, 22, 0.95],
    [-4, -36, 1.4], [7, -37, 1.3], [-15, -36, 1.25], [20, -34, 1.3],
    [-31, 8, 1.2], [32, 8, 1.25], [12, -2, 0.85], [-11, -7, 0.82],
    [2, 9, 0.78], [-38, -24, 1.35], [-48, -22, 1.4], [-58, 4, 1.35],
    [-60, 22, 1.3], [-32, 34, 1.25], [-46, 38, 1.45], [-12, 46, 1.15],
    [14, 46, 1.2], [32, 36, 1.3], [48, 38, 1.4], [58, 16, 1.35],
    [60, -8, 1.45], [56, -26, 1.35], [36, -38, 1.4], [-34, -44, 1.3],
    [-12, -56, 1.35], [12, -56, 1.35], [-28, -58, 1.45], [32, -58, 1.5],
    [-64, -38, 1.5], [64, -38, 1.5], [-28, 56, 1.25], [30, 58, 1.28],
    [4, 62, 1.15], [-42, 54, 1.35], [44, 54, 1.35], [-70, 8, 1.4],
    [72, 6, 1.45], [-52, -48, 1.4], [52, -48, 1.4], [-18, 66, 1.25],
    [18, 68, 1.25], [-40, -64, 1.45], [40, -64, 1.45], [0, -68, 1.5],
  ];

  const leafMats = [matLeaf1, matLeaf2, matLeaf3];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.44, 3.2, 6));
  const puffGeo = trackGeo(new THREE.IcosahedronGeometry(1.85, 0));

  treeCoords.forEach(([x, z, scale], i) => {
    const group = new THREE.Group();
    const tx = x * 8.4;
    const tz = z * 8.4;
    const gy = groundHeightAt(tx, tz);

    const trunk = new THREE.Mesh(trunkGeo, matBark);
    trunk.position.y = 1.5;
    trunk.castShadow = true;
    addInkOutline(trunk, 1.06);
    group.add(trunk);

    const leafMat = leafMats[i % leafMats.length];
    const p1 = new THREE.Mesh(puffGeo, leafMat);
    p1.position.set(0, 3.7, 0);
    p1.scale.set(1.15, 0.88, 1.05);
    p1.castShadow = true;
    addInkOutline(p1, 1.045);
    group.add(p1);

    const p2 = new THREE.Mesh(puffGeo, leafMats[(i + 1) % 3]);
    p2.position.set(1.05, 3.2, 0.5);
    p2.scale.set(0.75, 0.68, 0.75);
    p2.castShadow = true;
    addInkOutline(p2, 1.05);
    group.add(p2);

    const p3 = new THREE.Mesh(puffGeo, leafMats[(i + 2) % 3]);
    p3.position.set(-0.95, 3.3, -0.4);
    p3.scale.set(0.8, 0.66, 0.72);
    p3.castShadow = true;
    addInkOutline(p3, 1.05);
    group.add(p3);

    group.position.set(tx, gy - 0.6, tz);
    group.scale.setScalar(scale * 5.2);
    const rx = Math.sin(i * 1.9) * 0.05;
    const rz = Math.cos(i * 2.3) * 0.05;
    group.rotation.set(rx, i * 0.8, rz);
    root.add(group);

    trees.push({
      group,
      position: new THREE.Vector3(tx, gy + 16 * scale, tz),
      radius: 16 * scale,
      destroyed: false,
      fallAngle: 0,
      fallDirX: Math.cos(i * 1.4),
      fallDirZ: Math.sin(i * 1.4),
      originalRotX: rx,
      originalRotZ: rz,
    });
  });

  // 8. INSTANCED BUMP-ROAD STONES & BOULDERS
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
  const rockCount = 64;
  const rockInst = new THREE.InstancedMesh(rockGeo, matStone, rockCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const z = -620 + (i / rockCount) * 1450;
    const side = i % 2 === 0 ? -1 : 1;
    const x =
      roadCenterXAtZ(z) + side * (58 + ((i * 24) % 96));
    const y = groundHeightAt(x, z);
    const sc = 2.6 + ((i * 1.4) % 4.5);
    dummy.position.set(x, y + sc * 0.18, z);
    dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
    dummy.scale.set(sc * 1.25, sc * 0.72, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  rockInst.receiveShadow = true;
  root.add(rockInst);

  // 9. DRIFTING FLAT-BOTTOM ANIME CLOUDS (high & sweeping across 1200m sky)
  const cloudMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfefaf2 }),
  );
  const cloudUndersideMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xd9e3f2 }),
  );
  const cloudDefs: Array<[number, number, number, number]> = [
    [-580, 440, -820, 10.5],
    [540, 480, -900, 11.8],
    [60, 540, -1040, 11.2],
    [-980, 390, -480, 9.5],
    [940, 420, -520, 10.0],
    [-380, 510, 320, 9.2],
    [640, 460, 360, 9.8],
    [0, 590, 640, 10.6],
  ];
  const cloudPuffGeo = trackGeo(new THREE.IcosahedronGeometry(6, 1));
  cloudDefs.forEach(([x, y, z, sc]) => {
    const c = new THREE.Group();
    const parts: Array<[number, number, number, number, number, number]> = [
      [0, 0, 0, 1.6, 0.75, 0.9],
      [-7.5, -0.9, 0.4, 1.1, 0.58, 0.8],
      [7.8, -1.0, -0.2, 1.2, 0.55, 0.75],
      [-3.5, 2.2, 0, 0.9, 0.7, 0.7],
      [3.8, 1.8, 0.2, 0.8, 0.65, 0.7],
    ];
    parts.forEach(([px, py, pz, sx, sy, sz], pi) => {
      const m = new THREE.Mesh(
        cloudPuffGeo,
        pi < 3 ? cloudUndersideMat : cloudMat,
      );
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      c.add(m);
    });
    c.position.set(x, y, z);
    c.scale.setScalar(sc);
    root.add(c);
    clouds.push(c);
  });

  // 10. ROAMING ANIME VILLAGERS ("odamlarni") & ANIMALS ("hayvonlarni")!
  const matSkin = trackMat(new THREE.MeshToonMaterial({ color: 0xf4c9a8, gradientMap: toon3 }));
  const matStrawHat = trackMat(new THREE.MeshToonMaterial({ color: 0xd9b36c, gradientMap: toon3 }));
  const matSheepWool = trackMat(new THREE.MeshToonMaterial({ color: 0xf5f3ee, gradientMap: toon3 }));
  const matSheepDark = trackMat(new THREE.MeshToonMaterial({ color: 0x383430, gradientMap: toon3 }));
  const matFoxOrange = trackMat(new THREE.MeshToonMaterial({ color: 0xd96b27, gradientMap: toon3 }));
  const matBird = trackMat(new THREE.MeshToonMaterial({ color: 0x2f3b52, gradientMap: toon3 }));
  const kimonoColors = [0x35589a, 0xc44536, 0x457b5b, 0x7b4c8d, 0xd49a38, 0x3c6e71];

  const villagerHeadGeo = trackGeo(new THREE.SphereGeometry(0.42, 16, 12));
  const villagerFaceGeo = trackGeo(
    new THREE.SphereGeometry(0.432, 16, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.16, Math.PI * 0.68),
  );
  villagerFaceGeo.rotateY(-Math.PI * 0.5);
  const villagerEarGeo = trackGeo(new THREE.SphereGeometry(0.085, 6, 6));
  const villagerNoseGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.14, 5));
  const villagerHairCapGeo = trackGeo(
    new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );
  const villagerBunGeo = trackGeo(new THREE.SphereGeometry(0.16, 8, 6));
  const villagerBodyGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.52, 1.25, 8));
  const villagerHatGeo = trackGeo(new THREE.ConeGeometry(0.72, 0.36, 8));
  const limbGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.65, 0.18));

  // Shared pool of 6 realistic varied human face textures for crisp performance
  const faceTextures: THREE.CanvasTexture[] = [];
  const faceMats: THREE.MeshStandardMaterial[] = [];
  for (let f = 0; f < 6; f++) {
    const tex = createRealisticVillagerFaceTexture(f);
    trackTex(tex);
    faceTextures.push(tex);
    faceMats.push(
      trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.72,
          metalness: 0.02,
        }),
      ),
    );
  }
  const hairPalette = [0x1e1b1d, 0x3a2a22, 0x523c2c, 0x2b282b, 0x6d6966];
  const hairMats = hairPalette.map((col) =>
    trackMat(new THREE.MeshToonMaterial({ color: col, gradientMap: toon3 })),
  );

  for (let i = 0; i < 24; i++) {
    const g = new THREE.Group();
    const robeMat = trackMat(
      new THREE.MeshToonMaterial({
        color: kimonoColors[i % kimonoColors.length],
        gradientMap: toon3,
      }),
    );

    const torso = new THREE.Mesh(villagerBodyGeo, robeMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    addInkOutline(torso, 1.08);
    g.add(torso);

    const head = new THREE.Mesh(villagerHeadGeo, matSkin);
    head.position.y = 2.02;
    addInkOutline(head, 1.07);
    g.add(head);

    // Realistic front-facing human face texture (+Z)
    const faceMesh = new THREE.Mesh(villagerFaceGeo, faceMats[i % faceMats.length]);
    faceMesh.position.y = 2.02;
    g.add(faceMesh);

    // Sculpted 3D nose + left/right ears
    const nose = new THREE.Mesh(villagerNoseGeo, matSkin);
    nose.position.set(0, 1.99, 0.42);
    nose.rotation.x = Math.PI * 0.48;
    g.add(nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(villagerEarGeo, matSkin);
      ear.position.set(s * 0.42, 2.01, -0.02);
      ear.scale.set(0.55, 1.15, 0.75);
      g.add(ear);
    }

    // Varied realistic hair cap + optional hair bun / straw hat
    const hMat = hairMats[i % hairMats.length];
    const hairCap = new THREE.Mesh(villagerHairCapGeo, hMat);
    hairCap.position.set(0, 2.06, -0.02);
    hairCap.rotation.x = -0.22;
    g.add(hairCap);

    if (i % 3 === 1) {
      const bun = new THREE.Mesh(villagerBunGeo, hMat);
      bun.position.set(0, 2.26, -0.38);
      g.add(bun);
    }

    if (i % 2 === 0) {
      const hat = new THREE.Mesh(villagerHatGeo, matStrawHat);
      hat.position.y = 2.44;
      addInkOutline(hat, 1.07);
      g.add(hat);
    }

    const leftLeg = new THREE.Mesh(limbGeo, robeMat);
    leftLeg.position.set(-0.2, 0.32, 0);
    const rightLeg = new THREE.Mesh(limbGeo, robeMat);
    rightLeg.position.set(0.2, 0.32, 0);
    const leftArm = new THREE.Mesh(limbGeo, robeMat);
    leftArm.position.set(-0.5, 1.2, 0);
    const rightArm = new THREE.Mesh(limbGeo, robeMat);
    rightArm.position.set(0.5, 1.2, 0);
    g.add(leftLeg, rightLeg, leftArm, rightArm);

    const ang = (i / 24) * Math.PI * 2;
    const rad = 110 + (i % 5) * 95;
    const vx = Math.cos(ang) * rad;
    const vz = Math.sin(ang) * rad + (i % 3 === 0 ? 180 : 40);
    const vy = groundHeightAt(vx, vz);
    g.position.set(vx, vy, vz);
    g.scale.setScalar(3.4);
    root.add(g);

    entities.push({
      id: `villager_${i}`,
      kind: 'villager',
      group: g,
      limbs: [leftLeg, rightLeg, leftArm, rightArm],
      position: new THREE.Vector3(vx, vy, vz),
      homePos: new THREE.Vector3(vx, vy, vz),
      vel: new THREE.Vector3(),
      yaw: ang,
      speed: 4.2 + (i % 3) * 0.9,
      state: 'roam',
      walkPhase: i * 0.9,
      turnTimer: 2 + (i % 4),
      fleeTimer: 0,
      scattered: false,
    });
  }

  // Sheep & Foxes roaming across ALL central & outer mega-districts (40 animals!)
  const sheepBodyGeo = trackGeo(new THREE.IcosahedronGeometry(0.68, 0));
  const foxBodyGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.52, 1.15));
  const tinyLegGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.45, 0.14));

  for (let i = 0; i < 40; i++) {
    const isFox = i % 3 === 0;
    const g = new THREE.Group();
    const matBody = isFox ? matFoxOrange : matSheepWool;

    const body = new THREE.Mesh(isFox ? foxBodyGeo : sheepBodyGeo, matBody);
    body.position.y = 0.72;
    body.scale.set(isFox ? 1 : 1.1, isFox ? 1 : 0.9, isFox ? 1 : 1.3);
    addInkOutline(body, 1.07);
    g.add(body);

    const head = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.4, 0.48)),
      isFox ? matFoxOrange : matSheepDark,
    );
    head.position.set(0, 0.96, 0.68);
    addInkOutline(head, 1.08);
    g.add(head);

    if (isFox) {
      const tail = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.24, 0.95, 5)),
        matFoxOrange,
      );
      tail.position.set(0, 0.85, -0.82);
      tail.rotation.x = -1.1;
      addInkOutline(tail, 1.07);
      g.add(tail);
    }

    const l1 = new THREE.Mesh(tinyLegGeo, matSheepDark);
    l1.position.set(-0.24, 0.25, 0.35);
    const l2 = new THREE.Mesh(tinyLegGeo, matSheepDark);
    l2.position.set(0.24, 0.25, 0.35);
    const l3 = new THREE.Mesh(tinyLegGeo, matSheepDark);
    l3.position.set(-0.24, 0.25, -0.35);
    const l4 = new THREE.Mesh(tinyLegGeo, matSheepDark);
    l4.position.set(0.24, 0.25, -0.35);
    g.add(l1, l2, l3, l4);

    const ringAng = (i / 40) * Math.PI * 2 + (i % 4) * 0.22;
    const ringDist = 200 + (i % 6) * 215;
    const ax = Math.cos(ringAng) * ringDist;
    const az = Math.sin(ringAng) * ringDist;
    const ay = groundHeightAt(ax, az);
    g.position.set(ax, ay, az);
    g.scale.setScalar(i % 5 === 0 ? 4.4 : 3.6);
    root.add(g);

    entities.push({
      id: `animal_${i}`,
      kind: isFox ? 'fox' : 'sheep',
      group: g,
      limbs: [l1, l2, l3, l4],
      position: new THREE.Vector3(ax, ay, az),
      homePos: new THREE.Vector3(ax, ay, az),
      vel: new THREE.Vector3(),
      yaw: ringAng,
      speed: isFox ? 7.2 : 3.8,
      state: 'roam',
      walkPhase: i * 1.1,
      turnTimer: 1.8 + (i % 3),
      fleeTimer: 0,
      scattered: false,
    });
  }

  // Soaring valley birds circling high above the colossal districts and distant mountains
  const wingGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.08, 0.42));
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, matBird);
    lw.position.set(-0.7, 0, 0);
    const rw = new THREE.Mesh(wingGeo, matBird);
    rw.position.set(0.7, 0, 0);
    g.add(lw, rw);
    const bx = Math.cos((i / 18) * Math.PI * 2) * (320 + (i % 4) * 280);
    const bz = Math.sin((i / 18) * Math.PI * 2) * (320 + (i % 3) * 280);
    const by = 220 + (i % 4) * 58;
    g.position.set(bx, by, bz);
    g.scale.setScalar(5.4);
    root.add(g);
    entities.push({
      id: `bird_${i}`,
      kind: 'bird',
      group: g,
      limbs: [lw, rw],
      position: new THREE.Vector3(bx, by, bz),
      homePos: new THREE.Vector3(bx, by, bz),
      vel: new THREE.Vector3(),
      yaw: i * 0.9,
      speed: 13 + (i % 3) * 3,
      state: 'roam',
      walkPhase: i * 1.4,
      turnTimer: 0,
      fleeTimer: 0,
      scattered: false,
    });
  }

  const reset = () => {
    buildings.forEach((b) => {
      b.destroyed = false;
      b.sliced = false;
      b.sliceDirX = 0;
      b.sliceDirZ = 0;
      b.hp = b.maxHp;
      b.collapseProgress = 0;
      b.group.visible = true;
      b.group.position.set(
        b.position.x,
        b.originalY,
        b.position.z,
      );
      b.group.rotation.x = 0;
      b.group.rotation.z = 0;
      b.group.scale.setScalar(b.originalScale);
    });
    trees.forEach((t) => {
      t.destroyed = false;
      t.fallAngle = 0;
      t.group.visible = true;
      t.group.rotation.x = t.originalRotX;
      t.group.rotation.z = t.originalRotZ;
      t.group.position.y = groundHeightAt(t.position.x, t.position.z) - 0.3;
    });
    cliffs.forEach((c) => {
      c.sliced = false;
      c.sliceProgress = 0;
      c.topHalf.position.set(0, c.origTopY, 0);
      c.topHalf.rotation.set(0, 0, 0);
    });
    entities.forEach((e) => {
      e.scattered = false;
      e.state = 'roam';
      e.fleeTimer = 0;
      e.vel.set(0, 0, 0);
      e.position.copy(e.homePos);
      e.group.visible = true;
      e.group.position.copy(e.homePos);
      e.group.rotation.set(0, e.yaw, 0);
    });
  };

  return {
    root,
    buildings,
    trees,
    cliffs,
    entities,
    clouds,
    disposables: { geometries, materials, textures },
    reset,
  };
}
