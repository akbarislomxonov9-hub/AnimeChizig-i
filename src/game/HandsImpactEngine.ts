import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildAnimeVillage,
  groundHeightAt,
  isPointOnRoad,
  VillageWorld,
} from './villageBuilder';
import { createFirstPersonHands, FirstPersonHandsController } from './firstPersonHands';
import { VfxEngine } from './vfxEngine';
import { AnimeSoundEngine } from './soundEngine';
import { SPELL_MAP } from './spells';
import { FIGHTER_MAP, FIGHTERS } from './fighters';
import {
  CameraViewMode,
  HandDetectionState,
  HudSnapshot,
  ImpactEvent,
  SpellId,
  TeleportLandmark,
  TrackedHandPose,
} from './types';

interface CameraPreset {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  eyeOffset: number;
  label: string;
}

const CAMERA_PRESETS: Record<CameraViewMode, CameraPreset> = {
  valley: {
    pos: new THREE.Vector3(10, 26, 94),
    yaw: 0.08,
    pitch: -0.07,
    eyeOffset: 15.5,
    label: 'Vodiy',
  },
  aerial: {
    pos: new THREE.Vector3(-88, 96, 108),
    yaw: -0.62,
    pitch: -0.45,
    eyeOffset: 74,
    label: 'Yuqori',
  },
  courtyard: {
    pos: new THREE.Vector3(4, 10.5, 56),
    yaw: 0.04,
    pitch: 0.05,
    eyeOffset: 6.2,
    label: 'Yo‘l',
  },
};

export const TELEPORT_LANDMARKS: TeleportLandmark[] = [
  { id: 'castle', nameUz: "Qal'a", x: 0, z: 10, yaw: 0, pitch: 0.08, eyeOffset: 8.5 },
  { id: 'plaza', nameUz: 'Markaz', x: 6, z: 58, yaw: 0.05, pitch: 0.02, eyeOffset: 7.5 },
  { id: 'torii', nameUz: 'Torii', x: 2, z: 112, yaw: 0.02, pitch: 0.04, eyeOffset: 8.0 },
  { id: 'west', nameUz: "G'arbiy Bozor", x: -94, z: 22, yaw: -1.1, pitch: -0.02, eyeOffset: 9.0 },
  { id: 'east', nameUz: 'Sharqiy Qadamjo', x: 96, z: 20, yaw: 1.08, pitch: -0.02, eyeOffset: 9.0 },
  { id: 'ridge', nameUz: "Tog' Cho'qqisi", x: -175, z: -78, yaw: -1.15, pitch: -0.26, eyeOffset: 24 },
];

export class HandsImpactEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private village: VillageWorld;
  private hands: FirstPersonHandsController;
  private vfx: VfxEngine;
  public readonly sound = new AnimeSoundEngine();

  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Game state
  private activeSpellId: SpellId = 'solar_pillar';
  private chargingSpellId: SpellId | null = null;
  private chargeProgress = 0;
  /** Uncapped power scale (1.0 .. 5.0) while holding mouse or hand gesture! */
  private chargePower = 1.0;
  private pointerDown = false;
  private slashMode = false;
  private teleportMode = false;
  private autoRotate = false;
  private castKick = 0;
  private castCooldown = 0;
  private comboCount = 0;
  private impactCounter = 0;
  private currentImpact: ImpactEvent | null = null;
  private impactClearTimer = 0;
  private lastMilestone = 0;

  // Free-roam Player / Camera locomotion across the colossal 1200m valley
  private viewMode: CameraViewMode = 'valley';
  private playerX = CAMERA_PRESETS.valley.pos.x;
  private playerZ = CAMERA_PRESETS.valley.pos.z;
  private eyeHeightOffset = CAMERA_PRESETS.valley.eyeOffset;
  private targetEyeOffset = CAMERA_PRESETS.valley.eyeOffset;
  private playerYaw = CAMERA_PRESETS.valley.yaw;
  private playerPitch = CAMERA_PRESETS.valley.pitch;
  private walkBobPhase = 0;
  private footstepTimer = 0;
  private isWalking = false;

  private keys = new Set<string>();
  private shakeIntensity = 0;
  private fovKick = 0;

  // Aiming & Swipe Slash
  private pointerNdc = new THREE.Vector2(0, 0.08);
  private lastSwipeX = 0;
  private lastSwipeY = 0;
  private swipeAccum = 0;
  private swipeSlashCooldown = 0;
  private aimWorldTarget = new THREE.Vector3(0, 2, -6);

  // Hand tracking state
  private webcamAimX = 0;
  private webcamAimY = 0;
  private webcamActive = false;
  private webcamGesture: SpellId | null = null;
  private webcamChargeSignal = 0;
  private webcamMoveForward = 0;
  private webcamTurnRate = 0;
  private wasWebcamCharging = false;
  private webcamTeleportHeld = false;
  private handGestureLabel = 'Qo‘l kutilmoqda';
  private handStatusText = 'Kuzatilmoqda';
  private liveLeftHand: TrackedHandPose | null = null;
  private liveRightHand: TrackedHandPose | null = null;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.5);
  private aimReticleMesh: THREE.Mesh;
  private teleportBeacon: THREE.Group;

  // 1v1 Multiplayer Arena state
  private inArenaMode = false;
  private arenaRingMesh: THREE.Mesh;
  private opponentGroup: THREE.Group;
  private opponentBodyMat: THREE.MeshToonMaterial;
  private opponentAuraMat: THREE.MeshBasicMaterial;
  private opponentTargetPos = new THREE.Vector3(0, 0, -26);
  private opponentTargetYaw = Math.PI;
  private lastArenaMovePush = 0;
  private onArenaMove: ((x: number, z: number, yaw: number) => void) | null = null;
  private onArenaAttack:
    | ((spellId: SpellId, targetX: number, targetZ: number, powerScale: number) => void)
    | null = null;

  // Pre-allocated math helpers
  private _hit = new THREE.Vector3();
  private _handPos = new THREE.Vector3();
  private _ndc = new THREE.Vector2();
  private _lookDir = new THREE.Vector3();
  private _lookTarget = new THREE.Vector3();

  private onHudUpdate: (snap: HudSnapshot) => void;
  private lastHudPush = 0;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#95c4ee');
    // Light atmospheric perspective so colossal houses & distant mountains stay crisp across 1200m!
    this.scene.fog = new THREE.FogExp2('#c8dff2', 0.00165);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 1650);
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight('#a6d1ff', '#6c8a47', 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d2', 1.65);
    sun.position.set(132, 192, 114);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -195;
    sun.shadow.camera.right = 195;
    sun.shadow.camera.top = 195;
    sun.shadow.camera.bottom = -195;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 520;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#a8d8ff', 0.55);
    rim.position.set(-120, 72, -165);
    this.scene.add(rim);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.village = buildAnimeVillage(maxAniso);
    this.scene.add(this.village.root);

    this.hands = createFirstPersonHands();
    this.camera.add(this.hands.group);

    this.vfx = new VfxEngine();
    this.scene.add(this.vfx.group);

    const ringGeo = new THREE.RingGeometry(2.1, 2.85, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.aimReticleMesh = new THREE.Mesh(ringGeo, ringMat);
    this.aimReticleMesh.position.set(0, 1.5, -18);
    this.scene.add(this.aimReticleMesh);

    // Glowing cyan/purple Hiraishin beacon pillar shown when picking a 3D teleport spot!
    this.teleportBeacon = new THREE.Group();
    const pillarGeo = new THREE.CylinderGeometry(1.1, 2.6, 58, 16, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
    pillarMesh.position.y = 29;
    this.teleportBeacon.add(pillarMesh);

    const bRingGeo = new THREE.RingGeometry(4.2, 5.4, 32);
    bRingGeo.rotateX(-Math.PI / 2);
    const bRingMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bRingMesh = new THREE.Mesh(bRingGeo, bRingMat);
    bRingMesh.position.y = 0.7;
    this.teleportBeacon.add(bRingMesh);
    this.teleportBeacon.visible = false;
    this.scene.add(this.teleportBeacon);

    // 1v1 Arena glowing battle circle & articulated anime opponent avatar
    const arenaRingGeo = new THREE.RingGeometry(64, 68, 64);
    arenaRingGeo.rotateX(-Math.PI / 2);
    const arenaRingMat = new THREE.MeshBasicMaterial({
      color: 0xff2b4a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.arenaRingMesh = new THREE.Mesh(arenaRingGeo, arenaRingMat);
    this.arenaRingMesh.position.set(0, groundHeightAt(0, 0) + 0.55, 0);
    this.arenaRingMesh.visible = false;
    this.scene.add(this.arenaRingMesh);

    this.opponentGroup = new THREE.Group();
    this.opponentBodyMat = new THREE.MeshToonMaterial({ color: 0xff2b4a });
    const oppSkinMat = new THREE.MeshToonMaterial({ color: 0xf4c9a8 });
    const oppTorso = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.75, 4.4, 8), this.opponentBodyMat);
    oppTorso.position.y = 3.2;
    this.opponentGroup.add(oppTorso);
    const oppHead = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 10), oppSkinMat);
    oppHead.position.y = 6.3;
    this.opponentGroup.add(oppHead);
    const oppAuraGeo = new THREE.RingGeometry(2.6, 3.6, 28);
    oppAuraGeo.rotateX(-Math.PI / 2);
    this.opponentAuraMat = new THREE.MeshBasicMaterial({
      color: 0xffae2b,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const oppAura = new THREE.Mesh(oppAuraGeo, this.opponentAuraMat);
    oppAura.position.y = 0.25;
    this.opponentGroup.add(oppAura);
    const oppLeftArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.5, 0.65), this.opponentBodyMat);
    oppLeftArm.position.set(-1.9, 4.1, 0.8);
    oppLeftArm.rotation.x = -0.6;
    const oppRightArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.5, 0.65), this.opponentBodyMat);
    oppRightArm.position.set(1.9, 4.1, 0.8);
    oppRightArm.rotation.x = -0.6;
    this.opponentGroup.add(oppLeftArm, oppRightArm);
    this.opponentGroup.visible = false;
    this.scene.add(this.opponentGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.pushHud(true);
    this.tick();
  }

  private attachEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
  };

  private updateAimFromEvent(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (e: PointerEvent) => {
    const dx = e.clientX - this.lastSwipeX;
    const dy = e.clientY - this.lastSwipeY;
    this.lastSwipeX = e.clientX;
    this.lastSwipeY = e.clientY;

    if (e.buttons === 2) {
      this.playerYaw -= dx * 0.0055;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * 0.004, -0.58, 0.35);
      return;
    }

    this.updateAimFromEvent(e.clientX, e.clientY);

    // Swipe slicing ONLY when slashMode is active (so holding mouse lets sphere grow HUGE!)
    if (this.pointerDown && this.slashMode) {
      this.swipeAccum += Math.hypot(dx, dy);
      if (this.swipeAccum > 38 && this.swipeSlashCooldown <= 0) {
        this.swipeAccum = 0;
        this.swipeSlashCooldown = 0.08;
        this.performSlashAtAim(Math.atan2(dy, dx));
      }
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    this.lastSwipeX = e.clientX;
    this.lastSwipeY = e.clientY;
    this.swipeAccum = 0;
    if (e.button !== 0) return;

    this.updateAimFromEvent(e.clientX, e.clientY);
    this.pointerDown = true;

    if (this.teleportMode) {
      this.teleportToAim();
      return;
    }

    if (this.slashMode) {
      this.performSlashAtAim(0.35);
    } else {
      this.startCharging(this.activeSpellId);
    }
  };

  private handlePointerUp = () => {
    if (this.pointerDown) {
      this.pointerDown = false;
      // Release the GIANT sphere only when the user lets go!
      if (!this.slashMode && !this.teleportMode && this.chargingSpellId) {
        this.releaseSpell(this.chargingSpellId, this.chargePower);
      }
    }
  };

  /**
   * Accurate 3D aim raycast against tall giant houses, castle keeps, and towering
   * sliceable mountains first — falling back to the horizontal ground plane.
   */
  private updateAimTarget(aimX: number, aimY: number, smoothAlpha = 1) {
    this._ndc.set(aimX, aimY);
    this.raycaster.setFromCamera(this._ndc, this.camera);

    const targets: THREE.Object3D[] = [];
    for (let i = 0; i < this.village.buildings.length; i++) {
      const b = this.village.buildings[i];
      if (!b.destroyed) targets.push(b.group);
    }
    for (let i = 0; i < this.village.cliffs.length; i++) {
      const c = this.village.cliffs[i];
      if (!c.sliced) targets.push(c.group);
    }

    let found = false;
    if (targets.length > 0) {
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        this._hit.copy(hits[0].point);
        this._hit.x = THREE.MathUtils.clamp(this._hit.x, -340, 340);
        this._hit.z = THREE.MathUtils.clamp(this._hit.z, -340, 340);
        found = true;
      }
    }

    if (!found && this.raycaster.ray.intersectPlane(this.groundPlane, this._hit)) {
      this._hit.x = THREE.MathUtils.clamp(this._hit.x, -340, 340);
      this._hit.z = THREE.MathUtils.clamp(this._hit.z, -340, 340);
      this._hit.y = groundHeightAt(this._hit.x, this._hit.z);
      found = true;
    }

    if (found) {
      if (smoothAlpha >= 1) {
        this.aimWorldTarget.copy(this._hit);
      } else {
        this.aimWorldTarget.lerp(this._hit, smoothAlpha);
      }
    }
  }

  public performSlashAtAim(angleRad = 0) {
    const aimX = this.webcamActive ? this.webcamAimX : this.pointerNdc.x;
    const aimY = this.webcamActive ? this.webcamAimY : this.pointerNdc.y;
    this.updateAimTarget(aimX, aimY, 1);

    this.sound.playSwipeSlash();
    this.vfx.spawnSwipeSlash(this.aimWorldTarget, angleRad);
    this.applyDestruction(this.aimWorldTarget, 24, 'crimson_slash', 1.45);
    if (this.inArenaMode && this.onArenaAttack) {
      this.onArenaAttack('crimson_slash', this.aimWorldTarget.x, this.aimWorldTarget.z, 1.25);
    }
    this.castKick = 0.72;
    this.shakeIntensity = Math.min(1.5, this.shakeIntensity + 0.45);
  }

  public setArenaCallbacks(
    onMove: (x: number, z: number, yaw: number) => void,
    onAttack: (spellId: SpellId, targetX: number, targetZ: number, powerScale: number) => void,
  ) {
    this.onArenaMove = onMove;
    this.onArenaAttack = onAttack;
  }

  public enterArenaMode(
    opponentFighterId: string,
    myX: number,
    myZ: number,
    myYaw: number,
    oppX: number,
    oppZ: number,
    oppYaw: number,
  ) {
    const oppFighter = FIGHTER_MAP[opponentFighterId] ?? FIGHTERS[0];
    this.inArenaMode = true;
    this.teleportMode = false;
    this.slashMode = false;
    this.autoRotate = false;

    this.playerX = myX;
    this.playerZ = myZ;
    this.playerYaw = myYaw;
    this.playerPitch = 0.04;
    this.eyeHeightOffset = 8.2;
    this.targetEyeOffset = 8.2;

    this.opponentBodyMat.color.set(oppFighter.color);
    this.opponentAuraMat.color.set(oppFighter.accentColor);
    const oy = groundHeightAt(oppX, oppZ);
    this.opponentTargetPos.set(oppX, oy, oppZ);
    this.opponentTargetYaw = oppYaw;
    this.opponentGroup.position.set(oppX, oy, oppZ);
    this.opponentGroup.rotation.y = oppYaw;
    this.opponentGroup.visible = true;
    this.arenaRingMesh.visible = true;

    this.vfx.spawnTeleportFlash(
      new THREE.Vector3(myX, groundHeightAt(myX, myZ) + 2, myZ),
      new THREE.Vector3(oppX, oy + 2, oppZ),
    );
    this.sound.playTeleport();
    this.pushHud(true);
  }

  public exitArenaMode() {
    this.inArenaMode = false;
    this.opponentGroup.visible = false;
    this.arenaRingMesh.visible = false;
    this.pushHud(true);
  }

  public updateOpponentState(x: number, z: number, yaw: number) {
    this.opponentTargetPos.set(x, groundHeightAt(x, z), z);
    this.opponentTargetYaw = yaw;
  }

  public triggerRemoteAttack(
    spellId: SpellId,
    targetX: number,
    targetZ: number,
    powerScale: number,
    attackerName: string,
  ) {
    const spell = SPELL_MAP[spellId] ?? SPELL_MAP.solar_pillar;
    const target = new THREE.Vector3(targetX, groundHeightAt(targetX, targetZ), targetZ);
    const origin = this.opponentGroup.position.clone().add(new THREE.Vector3(0, 4.5, 0));
    this.sound.playImpact(spell);
    this.vfx.fireSpellEffect(
      spell,
      origin,
      target,
      (hitPos) => {
        this.applyDestruction(hitPos, spell.blastRadius * (0.85 + powerScale * 0.45), spellId, powerScale);
        this.shakeIntensity = Math.min(2.4, this.shakeIntensity + 0.75);
      },
      powerScale,
    );
    this.impactCounter++;
    this.currentImpact = {
      id: this.impactCounter,
      style: spell.impactStyle,
      kanji: spell.kanji,
      spellNameUz: `${attackerName}: ${spell.nameUz}`,
      animeTitle: spell.animeTitle,
      voiceLine: spell.voiceLine,
      accentColor: spell.primaryColor,
    };
    this.impactClearTimer = 1.25;
    this.pushHud(true);
  }

  public setTeleportMode(on: boolean) {
    this.sound.unlock();
    this.sound.playUiSelect();
    this.teleportMode = on;
    if (on) {
      this.slashMode = false;
      this.chargingSpellId = null;
      this.chargeProgress = 0;
      this.chargePower = 1.0;
    }
    this.pushHud(true);
  }

  public teleportTo(
    x: number,
    z: number,
    yaw?: number,
    pitch?: number,
    eyeOffset?: number,
    labelUz?: string,
  ) {
    this.sound.unlock();
    const fromPos = new THREE.Vector3(
      this.playerX,
      groundHeightAt(this.playerX, this.playerZ) + 2.5,
      this.playerZ,
    );

    const tx = THREE.MathUtils.clamp(x, -305, 305);
    const tz = THREE.MathUtils.clamp(z, -305, 305);
    const toGround = groundHeightAt(tx, tz);
    const toPos = new THREE.Vector3(tx, toGround + 2.5, tz);

    this.playerX = tx;
    this.playerZ = tz;
    if (typeof yaw === 'number') this.playerYaw = yaw;
    if (typeof pitch === 'number') this.playerPitch = pitch;
    if (typeof eyeOffset === 'number') {
      this.targetEyeOffset = eyeOffset;
      this.eyeHeightOffset = eyeOffset;
    }

    this.vfx.spawnTeleportFlash(fromPos, toPos);
    this.sound.playTeleport();
    this.sound.playTeleportVoice();
    this.fovKick = 12;
    this.shakeIntensity = Math.min(1.4, this.shakeIntensity + 0.55);
    this.castKick = 0.85;

    this.impactCounter++;
    this.currentImpact = {
      id: this.impactCounter,
      style: 'lightning_cyan',
      kanji: '瞬間移動!!',
      spellNameUz: labelUz ? `Teleport: ${labelUz}` : 'Teleportatsiya',
      animeTitle: 'Hiraishin / Shunkan Idō',
      voiceLine: '瞬間移動!',
      accentColor: '#38bdf8',
    };
    this.impactClearTimer = 1.05;
    this.pushHud(true);
  }

  public teleportToAim() {
    const aimX = this.webcamActive ? this.webcamAimX : this.pointerNdc.x;
    const aimY = this.webcamActive ? this.webcamAimY : this.pointerNdc.y;
    this.updateAimTarget(aimX, aimY, 1);

    // Step slightly back from tall building center so player doesn't spawn inside a wall
    const dx = this.playerX - this.aimWorldTarget.x;
    const dz = this.playerZ - this.aimWorldTarget.z;
    const dist = Math.hypot(dx, dz);
    const offset = dist > 18 ? 14 : 0;
    const nx = dist > 0.1 ? dx / dist : 0;
    const nz = dist > 0.1 ? dz / dist : 1;

    this.teleportTo(
      this.aimWorldTarget.x + nx * offset,
      this.aimWorldTarget.z + nz * offset,
      undefined,
      undefined,
      Math.max(7.2, Math.min(18, this.eyeHeightOffset)),
    );
  }

  public selectSpell(id: SpellId) {
    this.sound.unlock();
    this.sound.playUiSelect();
    this.activeSpellId = id;
    this.slashMode = false;
    this.teleportMode = false;
    this.pushHud(true);
  }

  public setSlashMode(on: boolean) {
    this.sound.unlock();
    this.sound.playUiSelect();
    this.slashMode = on;
    if (on) this.teleportMode = false;
    this.pushHud(true);
  }

  public setAutoRotate(on: boolean) {
    this.sound.unlock();
    this.sound.playUiSelect();
    this.autoRotate = on;
    this.pushHud(true);
  }

  public setCameraView(mode: CameraViewMode) {
    this.sound.playUiSelect();
    this.viewMode = mode;
    const p = CAMERA_PRESETS[mode];
    this.playerX = p.pos.x;
    this.playerZ = p.pos.z;
    this.playerYaw = p.yaw;
    this.playerPitch = p.pitch;
    this.targetEyeOffset = p.eyeOffset;
    this.pushHud(true);
  }

  public setAudioEnabled(enabled: boolean) {
    this.sound.setMuted(!enabled);
  }

  public applyHandDetection(state: HandDetectionState) {
    this.webcamActive = state.active && state.handCount > 0;
    this.webcamAimX = state.aimX;
    this.webcamAimY = state.aimY;
    this.webcamGesture = state.detectedGesture;
    this.webcamChargeSignal = state.chargeSignal;
    this.webcamMoveForward = state.moveForward;
    this.webcamTurnRate = state.turnRate;
    this.handGestureLabel = state.gestureLabel;
    this.handStatusText = state.statusText;
    this.liveLeftHand = state.active ? state.leftHand : null;
    this.liveRightHand = state.active ? state.rightHand : null;

    // Dedicated Shaka (🤙) Teleport Gesture: hold to pick destination beacon, open/release to WARP!
    if (state.teleportGesture && state.handCount > 0) {
      if (!this.webcamTeleportHeld) {
        this.webcamTeleportHeld = true;
        this.chargingSpellId = null;
        this.chargeProgress = 0;
        this.chargePower = 1.0;
        this.wasWebcamCharging = false;
        this.pushHud(true);
      }
      return;
    } else if (this.webcamTeleportHeld) {
      this.webcamTeleportHeld = false;
      if (state.active) {
        this.teleportToAim();
      }
      this.pushHud(true);
    }

    if (state.slashSwipe) {
      if (this.teleportMode) {
        this.teleportToAim();
      } else {
        this.performSlashAtAim(Math.random() * 1.4 - 0.7);
      }
    }

    if (state.detectedGesture && state.detectedGesture !== this.activeSpellId) {
      this.activeSpellId = state.detectedGesture;
      this.pushHud(true);
    }
  }

  public triggerSpellImmediate(id: SpellId) {
    this.sound.unlock();
    const aimX = this.webcamActive ? this.webcamAimX : this.pointerNdc.x;
    const aimY = this.webcamActive ? this.webcamAimY : this.pointerNdc.y;
    this.updateAimTarget(aimX, aimY, 1);
    this.activeSpellId = id;
    this.releaseSpell(id, 1.45);
  }

  public startCharging(id: SpellId) {
    if (this.castCooldown > 0) return;
    this.activeSpellId = id;
    this.chargingSpellId = id;
    this.chargePower = Math.max(1, this.chargePower);
  }

  public releaseSpell(id: SpellId, powerScale = 1) {
    const spell = SPELL_MAP[id];
    const finalPower = THREE.MathUtils.clamp(powerScale, 1, 5);
    this.chargingSpellId = null;
    this.chargeProgress = 0;
    this.chargePower = 1.0;
    this.castCooldown = 0.22;
    this.castKick = 1.0;
    this.sound.updateChargeHum(false, 0);

    this.sound.playSpellVoice(spell);
    this.sound.playImpact(spell);
    this.sound.playDebrisClatter();

    this._handPos.set(0.2, -0.3, -1.6).applyMatrix4(this.camera.matrixWorld);
    const target = this.aimWorldTarget.clone();
    const scaledRadius = spell.blastRadius * (0.95 + finalPower * 0.72);

    if (this.inArenaMode && this.onArenaAttack) {
      this.onArenaAttack(id, target.x, target.z, finalPower);
    }

    this.vfx.fireSpellEffect(
      spell,
      this._handPos,
      target,
      (hitPos) => {
        this.applyDestruction(hitPos, scaledRadius, id, finalPower);
        this.shakeIntensity = Math.min(2.8, this.shakeIntensity + 0.8 + finalPower * 0.45);
        this.fovKick = Math.min(14, 4.5 + finalPower * 2.2);
        this.comboCount++;
      },
      finalPower,
    );

    this.impactCounter++;
    this.currentImpact = {
      id: this.impactCounter,
      style: spell.impactStyle,
      kanji: spell.kanji,
      spellNameUz: finalPower > 1.8 ? `${spell.nameUz} (${Math.round(finalPower * 100)}%)` : spell.nameUz,
      animeTitle: spell.animeTitle,
      voiceLine: spell.voiceLine,
      accentColor: spell.primaryColor,
    };
    this.impactClearTimer = 1.9;
    this.pushHud(true);
  }

  private applyDestruction(
    center: THREE.Vector3,
    radius: number,
    spellId: SpellId,
    powerScale = 1,
  ) {
    let hitAny = false;
    const isMassive =
      powerScale >= 1.8 ||
      spellId === 'solar_pillar' ||
      spellId === 'domain_expansion' ||
      spellId === 'meteor_drop' ||
      spellId === 'quake_shatter' ||
      spellId === 'susanoo_blade' ||
      spellId === 'spirit_bomb' ||
      spellId === 'bijuu_bomb';

    // 1. Buildings
    this.village.buildings.forEach((b) => {
      if (b.destroyed) return;
      const dist = Math.hypot(b.position.x - center.x, b.position.z - center.z);
      if (dist <= radius + b.radius * 0.65) {
        b.hp -= isMassive ? 180 : 100;
        if (b.hp <= 0) {
          b.destroyed = true;
          hitAny = true;
          this.vfx.spawnBuildingDebris(
            b.position,
            b.roofColor,
            b.wallColor,
            b.isCastle ? 36 : 16,
            Math.min(1.8, 0.95 + powerScale * 0.25),
          );
          this.vfx.spawnDenseSmokePlume(
            b.position,
            b.isCastle ? 24 : 12,
            '#1d1e26',
            '#4f4b50',
            Math.min(1.75, (b.isCastle ? 1.35 : 0.9) * (0.85 + powerScale * 0.16)),
            spellId === 'flame_arrow' || spellId === 'solar_pillar' || spellId === 'meteor_drop' || spellId === 'amaterasu',
          );
        }
      }
    });

    // 2. Trees
    this.village.trees.forEach((t) => {
      if (t.destroyed) return;
      const dist = Math.hypot(t.position.x - center.x, t.position.z - center.z);
      if (dist <= radius + t.radius) {
        t.destroyed = true;
        t.fallDirX = t.position.x - center.x;
        t.fallDirZ = t.position.z - center.z;
        const len = Math.max(0.1, Math.hypot(t.fallDirX, t.fallDirZ));
        t.fallDirX /= len;
        t.fallDirZ /= len;
      }
    });

    // 3. Sliceable MOUNTAINS & CLIFFS ("togkarni ham kesib bolsin"!)
    this.village.cliffs.forEach((c) => {
      if (c.sliced) return;
      const dist = Math.hypot(c.position.x - center.x, c.position.z - center.z);
      const canSliceRange = radius + c.radius * (spellId === 'susanoo_blade' || isMassive ? 1.15 : 0.85);
      if (dist <= canSliceRange) {
        c.sliced = true;
        hitAny = true;
        const dx = c.position.x - center.x;
        const dz = c.position.z - center.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        c.slideDirX = dx / len;
        c.slideDirZ = dz / len;
        this.vfx.spawnDenseSmokePlume(c.position, 28, '#232024', '#6d625a', 1.9, false);
        this.vfx.spawnBuildingDebris(c.position, 0xbfa382, 0x6ea04a, 24, 1.55);
      }
    });

    // 4. Villagers & Animals ("odamlarni va hayvonlarni" — comical scatter & knockback!)
    this.village.entities.forEach((e) => {
      const dx = e.position.x - center.x;
      const dz = e.position.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius * 1.45 + 6) {
        e.scattered = true;
        const len = Math.max(0.2, dist);
        const nx = dx / len;
        const nz = dz / len;
        const boost = Math.min(2.2, 0.85 + powerScale * 0.3);

        if (dist <= radius * 0.92 + 4 && e.kind !== 'bird') {
          e.state = 'launched';
          e.vel.set(nx * 24 * boost, 18 * boost + Math.random() * 10, nz * 24 * boost);
          this.vfx.spawnDenseSmokePlume(e.position, 2, '#5c5955', '#87837e', 0.45, false);
        } else {
          e.state = 'flee';
          e.fleeTimer = 5.5;
          e.yaw = Math.atan2(nx, nz);
        }
        hitAny = true;
      }
    });

    if (hitAny) {
      const stats = this.getStats();
      const milestone = Math.floor(stats.pct / 25) * 25;
      if (milestone >= 25 && milestone > this.lastMilestone) {
        this.lastMilestone = milestone;
        this.sound.playMilestoneChime();
      }
      this.pushHud(true);
    }
  }

  public resetVillage() {
    this.sound.playUiSelect();
    this.village.reset();
    this.vfx.clearCraters();
    this.comboCount = 0;
    this.lastMilestone = 0;
    this.chargingSpellId = null;
    this.chargeProgress = 0;
    this.chargePower = 1.0;
    this.currentImpact = null;
    this.sound.updateChargeHum(false, 0);
    this.pushHud(true);
  }

  private getStats() {
    const total = this.village.buildings.length;
    let destroyed = 0;
    for (let i = 0; i < total; i++) {
      if (this.village.buildings[i].destroyed) destroyed++;
    }
    const totalCliffs = this.village.cliffs.length;
    let slicedCliffs = 0;
    for (let i = 0; i < totalCliffs; i++) {
      if (this.village.cliffs[i].sliced) slicedCliffs++;
    }
    const totalEntities = this.village.entities.length;
    let scatteredEntities = 0;
    for (let i = 0; i < totalEntities; i++) {
      if (this.village.entities[i].scattered) scatteredEntities++;
    }
    return {
      total,
      destroyed,
      pct: total > 0 ? Math.round((destroyed / total) * 100) : 0,
      totalCliffs,
      slicedCliffs,
      totalEntities,
      scatteredEntities,
    };
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 70) return;
    this.lastHudPush = now;
    const stats = this.getStats();
    this.onHudUpdate({
      destructionPct: stats.pct,
      destroyedCount: stats.destroyed,
      totalBuildings: stats.total,
      slicedCliffs: stats.slicedCliffs,
      totalCliffs: stats.totalCliffs,
      scatteredEntities: stats.scatteredEntities,
      totalEntities: stats.totalEntities,
      chargeProgress: this.chargeProgress,
      chargePower: this.chargePower,
      chargingSpellId: this.chargingSpellId,
      activeSpellId: this.activeSpellId,
      comboCount: this.comboCount,
      impactEvent: this.currentImpact,
      cameraYawLabel: CAMERA_PRESETS[this.viewMode].label,
      isWalking: this.isWalking,
      handControlActive: this.webcamActive,
      handGestureLabel: this.handGestureLabel,
      handStatusText: this.handStatusText,
      teleportAiming: this.teleportMode || this.webcamTeleportHeld,
      autoRotate: this.autoRotate,
      slashMode: this.slashMode,
      teleportMode: this.teleportMode,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    if (this.swipeSlashCooldown > 0) this.swipeSlashCooldown -= dt;
    if (this.castCooldown > 0) this.castCooldown -= dt;

    // 1. FREE-ROAM WALKING & TURNING across the HUGE 820m world
    let moveF = 0;
    let moveR = 0;
    let turnInput = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD')) moveR += 1;
    if (this.keys.has('KeyA')) moveR -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyE')) turnInput += 1;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyQ')) turnInput -= 1;

    if (this.webcamActive) {
      moveF += this.webcamMoveForward;
      turnInput += this.webcamTurnRate * 1.15;
    }

    if (this.autoRotate && Math.abs(turnInput) < 0.05) {
      turnInput = 0.24;
    }

    this.playerYaw += turnInput * 1.55 * dt;

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 64 : 34;
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);

    const walkLen = Math.hypot(moveF, moveR);
    if (walkLen > 0.08) {
      const nf = moveF / Math.max(1, walkLen);
      const nr = moveR / Math.max(1, walkLen);
      this.playerX += (sinY * nf + cosY * nr) * speed * dt;
      this.playerZ += (-cosY * nf + sinY * nr) * speed * dt;
      const bound = this.inArenaMode ? 62 : 305;
      this.playerX = THREE.MathUtils.clamp(this.playerX, -bound, bound);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -bound, bound);

      this.isWalking = true;
      this.walkBobPhase += dt * (speed > 45 ? 12 : 8.5);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = speed > 45 ? 0.25 : 0.38;
        this.sound.playFootstep(isPointOnRoad(this.playerX, this.playerZ));
      }
    } else {
      this.isWalking = false;
    }

    // Real-time 1v1 opponent avatar smooth interpolation & throttled player sync (~10 Hz)
    if (this.inArenaMode) {
      this.opponentGroup.position.lerp(this.opponentTargetPos, 1 - Math.exp(-10 * dt));
      this.opponentGroup.rotation.y = THREE.MathUtils.damp(
        this.opponentGroup.rotation.y,
        this.opponentTargetYaw,
        10,
        dt,
      );
      this.arenaRingMesh.rotation.z = this.elapsed * 0.25;
      const nowMs = performance.now();
      if (nowMs - this.lastArenaMovePush > 100 && this.onArenaMove) {
        this.lastArenaMovePush = nowMs;
        this.onArenaMove(this.playerX, this.playerZ, this.playerYaw);
      }
    }

    // 2. Smooth ground-hugging camera position
    this.eyeHeightOffset = THREE.MathUtils.damp(this.eyeHeightOffset, this.targetEyeOffset, 4.5, dt);
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    const bobY = this.isWalking ? Math.sin(this.walkBobPhase) * 0.26 : 0;

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 5.5, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 6.5, dt);
    this.castKick = THREE.MathUtils.damp(this.castKick, 0, 7.5, dt);

    const sx = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 1.2;

    this.camera.position.set(
      this.playerX + sx,
      groundY + this.eyeHeightOffset + bobY + sy,
      this.playerZ,
    );

    const aimX = this.webcamActive ? this.webcamAimX : this.pointerNdc.x;
    const aimY = this.webcamActive ? this.webcamAimY : this.pointerNdc.y;

    this._lookDir.set(
      Math.sin(this.playerYaw + aimX * 0.14) * Math.cos(this.playerPitch),
      Math.sin(this.playerPitch + aimY * 0.08),
      -Math.cos(this.playerYaw + aimX * 0.14) * Math.cos(this.playerPitch),
    );
    this._lookTarget.copy(this.camera.position).addScaledVector(this._lookDir, 60);
    this.camera.lookAt(this._lookTarget);

    // 3. Accurate 3D aim raycast onto giant houses, castle, sliceable cliffs & terrain!
    this.updateAimTarget(aimX, aimY, 1 - Math.exp(-16 * dt));

    this.aimReticleMesh.position.set(
      this.aimWorldTarget.x,
      this.aimWorldTarget.y + 0.45,
      this.aimWorldTarget.z,
    );
    const showingTeleportBeacon = this.teleportMode || this.webcamTeleportHeld;
    const activeSpell = SPELL_MAP[this.activeSpellId];
    (this.aimReticleMesh.material as THREE.MeshBasicMaterial).color.set(
      showingTeleportBeacon
        ? '#38bdf8'
        : this.slashMode
          ? '#ff2442'
          : this.chargingSpellId
            ? activeSpell.primaryColor
            : '#ffffff',
    );
    this.aimReticleMesh.scale.setScalar(
      showingTeleportBeacon
        ? 1.85 + Math.sin(this.elapsed * 9) * 0.25
        : this.chargingSpellId
          ? 1.6 + this.chargePower * 3.1
          : 1.0,
    );

    this.teleportBeacon.visible = showingTeleportBeacon;
    if (showingTeleportBeacon) {
      this.teleportBeacon.position.set(
        this.aimWorldTarget.x,
        this.aimWorldTarget.y,
        this.aimWorldTarget.z,
      );
      this.teleportBeacon.rotation.y = this.elapsed * 2.4;
      const bp = 1 + Math.sin(this.elapsed * 8) * 0.1;
      this.teleportBeacon.scale.set(bp, 1, bp);
    }

    // 4. HOLD-TO-GROW GIANT SPHERE (NEVER auto-fires while holding mouse OR hand pose!)
    const isWebcamCharging =
      this.webcamActive &&
      Boolean(this.webcamGesture) &&
      this.webcamChargeSignal > 0.65 &&
      Math.abs(this.webcamMoveForward) < 0.2 &&
      Math.abs(this.webcamTurnRate) < 0.2 &&
      !showingTeleportBeacon;

    if (isWebcamCharging && !this.pointerDown && !this.slashMode) {
      this.chargingSpellId = this.webcamGesture;
      this.wasWebcamCharging = true;
    } else if (!isWebcamCharging && this.wasWebcamCharging && !this.pointerDown) {
      // Hand released/opened! FIRE the gigantic sphere!
      this.wasWebcamCharging = false;
      if (this.chargingSpellId) {
        this.releaseSpell(this.chargingSpellId, this.chargePower);
      }
    }

    if (this.chargingSpellId && !this.slashMode) {
      const sp = SPELL_MAP[this.chargingSpellId];
      this.chargeProgress = Math.min(1, this.chargeProgress + dt / sp.chargeDuration);
      // Keep growing BIGGER & BIGGER while held (up to 5.0x -> 500%!)
      this.chargePower = Math.min(5.0, this.chargePower + dt * 0.95);
      this.sound.updateChargeHum(true, Math.min(1.5, this.chargePower * 0.35), sp);
      this.vfx.updateChargePreview(
        sp,
        this.aimWorldTarget,
        Math.min(1, this.chargeProgress) * (0.85 + this.chargePower * 0.2),
        this.elapsed,
      );
    } else {
      this.sound.updateChargeHum(false, 0);
      this.vfx.updateChargePreview(null, this.aimWorldTarget, 0, this.elapsed);
    }

    const targetFov = 54 + this.fovKick + Math.min(7, (this.chargePower - 1) * 1.8);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // 5. First-person anime hands with GIANT growing orb!
    const poseToShow = this.slashMode
      ? 'slash'
      : this.chargingSpellId
        ? SPELL_MAP[this.chargingSpellId].pose
        : this.castKick > 0.25
          ? 'push'
          : this.webcamActive
            ? SPELL_MAP[this.activeSpellId].pose
            : 'idle';

    this.hands.update(
      dt,
      this.elapsed,
      poseToShow,
      this.chargingSpellId || this.activeSpellId,
      this.chargeProgress,
      this.chargePower,
      aimX,
      aimY,
      this.castKick,
      this.liveLeftHand,
      this.liveRightHand,
    );

    // 6. Collapse buildings, topple trees & SLICE MOUNTAINS!
    for (let i = 0; i < this.village.buildings.length; i++) {
      const b = this.village.buildings[i];
      if (b.destroyed && b.collapseProgress < 1) {
        b.collapseProgress = Math.min(1, b.collapseProgress + dt * b.tiltSpeed);
        const p = b.collapseProgress;
        b.group.position.y = b.originalY - Math.pow(p, 1.5) * (b.height * 0.85);
        b.group.rotation.x = b.tiltAxis.x * p * 0.72;
        b.group.rotation.z = b.tiltAxis.z * p * 0.72;
        b.group.scale.set(1, Math.max(0.08, 1 - p * 0.65), 1);
        if (p >= 1) b.group.visible = false;
      }
    }

    for (let i = 0; i < this.village.trees.length; i++) {
      const t = this.village.trees[i];
      if (t.destroyed && t.fallAngle < Math.PI * 0.48) {
        t.fallAngle = Math.min(Math.PI * 0.48, t.fallAngle + dt * 3.8);
        t.group.rotation.x = t.originalRotX + t.fallDirZ * t.fallAngle;
        t.group.rotation.z = t.originalRotZ - t.fallDirX * t.fallAngle;
        t.group.position.y = Math.max(
          groundHeightAt(t.position.x, t.position.z) - 0.8,
          t.group.position.y - dt * 1.4,
        );
      }
    }

    for (let i = 0; i < this.village.cliffs.length; i++) {
      const c = this.village.cliffs[i];
      if (c.sliced && c.sliceProgress < 1) {
        c.sliceProgress = Math.min(1, c.sliceProgress + dt * 0.75);
        const p = c.sliceProgress;
        c.topHalf.position.x = c.slideDirX * p * 22;
        c.topHalf.position.z = c.slideDirZ * p * 22;
        c.topHalf.position.y = c.origTopY - Math.pow(p, 1.8) * 26;
        c.topHalf.rotation.z = -c.slideDirX * p * 0.85;
        c.topHalf.rotation.x = c.slideDirZ * p * 0.45;
      }
    }

    // 7. Animate Roaming Villagers, Animals & Soaring Birds
    for (let i = 0; i < this.village.entities.length; i++) {
      const e = this.village.entities[i];
      if (e.kind === 'bird') {
        const orbitA = this.elapsed * 0.26 + i * 0.8;
        const r = 74 + (i % 3) * 28;
        e.position.x = Math.cos(orbitA) * r;
        e.position.z = -48 + Math.sin(orbitA) * r;
        e.position.y = e.homePos.y + Math.sin(this.elapsed * 1.6 + i) * 4.5;
        e.group.position.copy(e.position);
        e.group.rotation.y = -orbitA;
        const flap = Math.sin(this.elapsed * 9 + i) * 0.48;
        e.limbs[0].rotation.z = flap;
        e.limbs[1].rotation.z = -flap;
        continue;
      }

      if (e.state === 'launched') {
        e.vel.y -= 28 * dt;
        e.position.addScaledVector(e.vel, dt);
        e.group.rotation.x += dt * 7;
        e.group.rotation.z += dt * 5;
        const gy = groundHeightAt(e.position.x, e.position.z);
        if (e.position.y < gy) {
          e.position.y = gy;
          e.vel.y *= -0.35;
          e.vel.x *= 0.6;
          e.vel.z *= 0.6;
          if (e.vel.length() < 2.2) {
            e.state = 'flee';
            e.fleeTimer = 3.5;
            e.group.rotation.set(0, e.yaw, 0);
          }
        }
        e.group.position.copy(e.position);
      } else {
        const moveSpd = e.state === 'flee' ? e.speed * 2.3 : e.speed;
        e.turnTimer -= dt;
        if (e.state === 'flee') {
          e.fleeTimer -= dt;
          if (e.fleeTimer <= 0) e.state = 'roam';
        } else if (e.turnTimer <= 0) {
          e.turnTimer = 2 + Math.random() * 3.5;
          e.yaw += (Math.random() - 0.5) * 2.1;
        }
        e.position.x += Math.sin(e.yaw) * moveSpd * dt;
        e.position.z += Math.cos(e.yaw) * moveSpd * dt;
        if (Math.abs(e.position.x) > 195 || Math.abs(e.position.z) > 195) {
          e.yaw += Math.PI * 0.7;
        }
        e.position.y = groundHeightAt(e.position.x, e.position.z);
        e.group.position.copy(e.position);
        e.group.rotation.y = e.yaw;

        e.walkPhase += dt * moveSpd * 3.2;
        const swing = Math.sin(e.walkPhase) * 0.45;
        if (e.limbs.length >= 4) {
          e.limbs[0].rotation.x = swing;
          e.limbs[1].rotation.x = -swing;
          e.limbs[2].rotation.x = -swing * 0.7;
          e.limbs[3].rotation.x = swing * 0.7;
        }
      }
    }

    // 8. Drift high anime clouds across the colossal 1200m sky
    for (let i = 0; i < this.village.clouds.length; i++) {
      const c = this.village.clouds[i];
      c.position.x += dt * (1.2 + i * 0.22);
      if (c.position.x > 390) c.position.x = -390;
    }

    this.vfx.update(dt, this.elapsed);

    if (this.impactClearTimer > 0) {
      this.impactClearTimer -= dt;
      if (this.impactClearTimer <= 0) {
        this.currentImpact = null;
        this.pushHud(true);
      }
    }

    if (this.chargingSpellId || this.impactClearTimer > 0 || this.isWalking) {
      this.pushHud(false);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);

    this.sound.dispose();
    this.hands.dispose();
    this.vfx.dispose();
    this.village.disposables.geometries.forEach((g) => g.dispose());
    this.village.disposables.materials.forEach((m) => m.dispose());
    this.village.disposables.textures.forEach((t) => t.dispose());
    this.aimReticleMesh.geometry.dispose();
    (this.aimReticleMesh.material as THREE.Material).dispose();
    this.teleportBeacon.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.arenaRingMesh.geometry.dispose();
    (this.arenaRingMesh.material as THREE.Material).dispose();
    this.opponentGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
