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
import { SummonEngine } from './summonEngine';
import { AnimeSoundEngine } from './soundEngine';
import { SPELL_MAP } from './spells';
import { CharacterAppearance, FIGHTER_MAP, FIGHTERS } from './fighters';
import {
  buildCharacterAvatar,
  CharacterAvatarRig,
  disposeCharacterAvatar,
} from './characterBuilder';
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
    pos: new THREE.Vector3(24, 96, 460),
    yaw: 0.04,
    pitch: -0.1,
    eyeOffset: 54,
    label: 'Vodiy',
  },
  aerial: {
    pos: new THREE.Vector3(-340, 320, 480),
    yaw: -0.58,
    pitch: -0.42,
    eyeOffset: 260,
    label: 'Yuqori',
  },
  courtyard: {
    pos: new THREE.Vector3(12, 34, 210),
    yaw: 0.02,
    pitch: 0.06,
    eyeOffset: 26,
    label: 'Yo‘l',
  },
};

export const TELEPORT_LANDMARKS: TeleportLandmark[] = [
  { id: 'castle', nameUz: "Qal'a", x: 0, z: -20, yaw: 0, pitch: 0.14, eyeOffset: 30 },
  { id: 'plaza', nameUz: 'Markaz', x: 18, z: 220, yaw: 0.03, pitch: 0.04, eyeOffset: 28 },
  { id: 'torii', nameUz: 'Torii', x: 8, z: 540, yaw: 0.01, pitch: 0.05, eyeOffset: 32 },
  { id: 'west', nameUz: "G'arb", x: -572, z: -52, yaw: -1.15, pitch: -0.04, eyeOffset: 44 },
  { id: 'east', nameUz: 'Sharq', x: 582, z: -42, yaw: 1.15, pitch: -0.04, eyeOffset: 44 },
  { id: 'north', nameUz: 'Shimol', x: 0, z: -582, yaw: 0, pitch: -0.08, eyeOffset: 46 },
  { id: 'south', nameUz: 'Janub', x: 0, z: 562, yaw: 0, pitch: 0.04, eyeOffset: 48 },
  { id: 'nw_mega', nameUz: 'ShG‘ Mega', x: -1092, z: -1014, yaw: -0.78, pitch: -0.06, eyeOffset: 56 },
  { id: 'ne_mega', nameUz: 'ShSh Mega', x: 1118, z: -988, yaw: 0.78, pitch: -0.06, eyeOffset: 56 },
  { id: 'sw_mega', nameUz: 'JG‘ Mega', x: -1118, z: 962, yaw: -2.35, pitch: -0.06, eyeOffset: 56 },
  { id: 'se_mega', nameUz: 'JSh Mega', x: 1092, z: 988, yaw: 2.35, pitch: -0.06, eyeOffset: 56 },
  { id: 'ridge', nameUz: "Tog'", x: -1450, z: -1240, yaw: -0.8, pitch: -0.18, eyeOffset: 160 },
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
  private summons: SummonEngine;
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

  // Sky lighting refs & dramatic lightning sky-rise blackout + 1.0s whiteout sequence
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private readonly baseSkyColor = new THREE.Color('#95c4ee');
  private readonly baseFogColor = new THREE.Color('#c8dff2');
  private readonly nightSkyColor = new THREE.Color('#020308');
  private stormPhaseTimer = 0;
  private stormWhiteout = 0;
  private stormSkyLift = 0;
  private lastPushedWhiteout = -1;

  // Free sky-flight mode ("uchush sehri")
  private isFlying = false;
  private flightAltitude = 64;

  // Aiming & Swipe Slash
  private pointerNdc = new THREE.Vector2(0, 0.08);
  private lastSwipeX = 0;
  private lastSwipeY = 0;
  private rightPointerDown = false;
  private lastTurnX = 0;
  private lastTurnY = 0;
  private swipeAccum = 0;
  private isDrawingSlash = false;
  private slashStartX = 0;
  private slashStartY = 0;
  private swipeSlashCooldown = 0;
  private aimWorldTarget = new THREE.Vector3(0, 2, -6);
  private cliffCutDamage = new Map<number, number>();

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

  // 1v1 Multiplayer Arena state & realistic customizable 3D opponent + knockback physics
  private inArenaMode = false;
  private arenaRingMesh: THREE.Mesh;
  private opponentGroup: THREE.Group;
  private opponentRig: CharacterAvatarRig | null = null;
  private opponentTargetPos = new THREE.Vector3(0, 0, -26);
  private opponentTargetYaw = Math.PI;
  private opponentAction: 'idle' | 'walk' | 'charge' | 'cast' | 'slash' = 'idle';
  private opponentPrevPos = new THREE.Vector3(0, 0, -26);
  private lastArenaMovePush = 0;
  private playerKnockVel = new THREE.Vector3();
  private playerAirY = 0;
  private playerKnockTilt = 0;
  private oppKnockVel = new THREE.Vector3();
  private oppAirY = 0;
  private oppKnockSpin = 0;
  private oppDustTimer = 0;
  private onArenaMove:
    | ((x: number, z: number, yaw: number, action?: 'idle' | 'walk' | 'charge' | 'cast' | 'slash') => void)
    | null = null;
  private onArenaAttack:
    | ((spellId: SpellId, targetX: number, targetZ: number, powerScale: number) => void)
    | null = null;

  // Live mirroring anime companion ("odamcha") & Kage Bunshin shadow clones!
  private mirrorClones: Array<{
    rig: CharacterAvatarRig;
    sideOffset: number;
    forwardOffset: number;
    isTemporary: boolean;
    life: number;
  }> = [];
  private slashAnimTimer = 0;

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
    // Wide atmospheric perspective so all 8 mega-districts & ultra-distant horizon mountains stay majestic across 7200m!
    this.scene.fog = new THREE.FogExp2('#c8dff2', 0.00026);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.5, 15000);
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight('#a6d1ff', '#6c8a47', 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d2', 1.65);
    this.sunLight.position.set(540, 780, 480);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -1100;
    this.sunLight.shadow.camera.right = 1100;
    this.sunLight.shadow.camera.top = 1100;
    this.sunLight.shadow.camera.bottom = -1100;
    this.sunLight.shadow.camera.near = 40;
    this.sunLight.shadow.camera.far = 2800;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#a8d8ff', 0.55);
    this.rimLight.position.set(-420, 260, -520);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.village = buildAnimeVillage(maxAniso);
    this.scene.add(this.village.root);

    this.hands = createFirstPersonHands();
    this.camera.add(this.hands.group);

    this.vfx = new VfxEngine();
    this.scene.add(this.vfx.group);

    this.summons = new SummonEngine(this.vfx);
    this.scene.add(this.summons.group);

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

    // Opponent container (populated with real customizable 3D anime fighter on arena entry)
    this.opponentGroup = new THREE.Group();
    this.opponentGroup.visible = false;
    this.scene.add(this.opponentGroup);

    // Spawn 1 default loyal mirroring companion ("odamcha") visible ahead-right of the camera!
    this.addMirrorClone(13, 28, false, 9999, '');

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
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleWindowBlur = () => {
    this.pointerDown = false;
    this.rightPointerDown = false;
    this.isDrawingSlash = false;
    this.keys.clear();
  };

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
    this.lastSwipeX = e.clientX;
    this.lastSwipeY = e.clientY;

    // Right mouse button drag turns the camera smoothly anytime (even while left-button spell stays charged!)
    if (this.rightPointerDown || (e.buttons & 2) !== 0) {
      const tdx = e.clientX - this.lastTurnX;
      const tdy = e.clientY - this.lastTurnY;
      this.lastTurnX = e.clientX;
      this.lastTurnY = e.clientY;
      this.playerYaw += tdx * 0.006;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - tdy * 0.004, -0.58, 0.35);
      this.updateAimFromEvent(e.clientX, e.clientY);
      return;
    }

    this.lastTurnX = e.clientX;
    this.lastTurnY = e.clientY;
    this.updateAimFromEvent(e.clientX, e.clientY);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    this.lastSwipeX = e.clientX;
    this.lastSwipeY = e.clientY;
    this.swipeAccum = 0;

    // Right mouse button: turn camera (never interrupts left-button shooting/charging!)
    if (e.button === 2) {
      this.rightPointerDown = true;
      this.lastTurnX = e.clientX;
      this.lastTurnY = e.clientY;
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore if capture is unsupported
      }
      return;
    }

    // Left mouse button: shoot/charge spell (or surgical cut when Kesish is enabled, or teleport)
    if (e.button !== 0) return;

    this.isDrawingSlash = false;
    const startLineSlash = this.slashMode;

    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }

    this.updateAimFromEvent(e.clientX, e.clientY);
    this.pointerDown = true;

    if (this.teleportMode) {
      this.teleportToAim();
      return;
    }

    if (startLineSlash) {
      this.isDrawingSlash = true;
      this.slashStartX = e.clientX;
      this.slashStartY = e.clientY;
      this.chargingSpellId = null;
      this.chargeProgress = 0;
      this.chargePower = 1.0;
      this.sound.updateChargeHum(false, 0);
    } else {
      this.startCharging(this.activeSpellId);
    }
  };

  private handlePointerUp = (e?: PointerEvent) => {
    if (e && e.button === 2) {
      this.rightPointerDown = false;
      if (!this.pointerDown) {
        try {
          if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
            this.renderer.domElement.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }
      return;
    }

    if (e?.type === 'pointercancel') {
      this.rightPointerDown = false;
    }

    if (e && !this.rightPointerDown) {
      try {
        if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    if (this.pointerDown && (!e || e.button === 0 || e.type === 'pointercancel')) {
      const wasDrawingSlash = this.isDrawingSlash;
      const endX = e ? e.clientX : this.lastSwipeX;
      const endY = e ? e.clientY : this.lastSwipeY;
      this.pointerDown = false;
      this.isDrawingSlash = false;

      if (wasDrawingSlash) {
        const lineLen = Math.hypot(endX - this.slashStartX, endY - this.slashStartY);
        if (lineLen >= 6) {
          this.performLineSlash(this.slashStartX, this.slashStartY, endX, endY);
        } else {
          // Tiny tap leaves only a tiny surgical nick right where tapped!
          this.performLineSlash(endX - 6, endY - 4, endX + 6, endY + 4);
        }
        return;
      }

      // Release left mouse button to fire the charged spell right where aimed!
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
        this._hit.x = THREE.MathUtils.clamp(this._hit.x, -2800, 2800);
        this._hit.z = THREE.MathUtils.clamp(this._hit.z, -2800, 2800);
        found = true;
      }
    }

    if (!found && this.raycaster.ray.intersectPlane(this.groundPlane, this._hit)) {
      this._hit.x = THREE.MathUtils.clamp(this._hit.x, -2800, 2800);
      this._hit.z = THREE.MathUtils.clamp(this._hit.z, -2800, 2800);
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

  private screenPointToWorld(clientX: number, clientY: number, fallbackDist = 360): THREE.Vector3 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this._ndc, this.camera);

    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      const dist = hit.distanceTo(this.camera.position);
      if (dist < 3200) {
        hit.x = THREE.MathUtils.clamp(hit.x, -2800, 2800);
        hit.z = THREE.MathUtils.clamp(hit.z, -2800, 2800);
        hit.y = groundHeightAt(hit.x, hit.z) + 18;
        return hit;
      }
    }
    return this.camera.position.clone().addScaledVector(this.raycaster.ray.direction, fallbackDist);
  }

  private distPointToSegment2D(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): number {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const lenSq = vx * vx + vy * vy;
    const t = lenSq > 0.0001 ? THREE.MathUtils.clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
    const cx = x1 + vx * t;
    const cy = y1 + vy * t;
    return Math.hypot(px - cx, py - cy);
  }

  /**
   * Surgical proportional raycast line slice:
   * - Small cut leaves ONLY a small persistent dark scar right where touched (building/cliff stays standing).
   * - Large cut (>=55–58% coverage) or repeated cuts reaching 0 HP cleanly butter-slice the target apart!
   */
  public performLineSlash(x1: number, y1: number, x2: number, y2: number) {
    this.camera.updateMatrixWorld();
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    const lineLenPx = Math.hypot(x2 - x1, y2 - y1);
    const angleRad = Math.atan2(y2 - y1, x2 - x1);
    const sizeFactor = THREE.MathUtils.clamp(lineLenPx / 260, 0.14, 1.35);

    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    camRight.y = 0;
    if (camRight.lengthSq() < 0.001) camRight.set(1, 0, 0);
    camRight.normalize();
    const swipeSign = x2 >= x1 ? 1 : -1;
    const sliceWorldDirX = camRight.x * swipeSign;
    const sliceWorldDirZ = camRight.z * swipeSign;
    const defaultTangent = camRight.clone().multiplyScalar(swipeSign);

    const targetGroups: THREE.Object3D[] = [];
    const buildingOwner = new Map<THREE.Object3D, VillageWorld['buildings'][number]>();
    const cliffOwner = new Map<THREE.Object3D, { cliff: VillageWorld['cliffs'][number]; idx: number }>();
    const treeOwner = new Map<THREE.Object3D, VillageWorld['trees'][number]>();

    this.village.buildings.forEach((b) => {
      if (b.destroyed) return;
      targetGroups.push(b.group);
      b.group.traverse((obj) => buildingOwner.set(obj, b));
    });
    this.village.cliffs.forEach((c, idx) => {
      if (c.sliced) return;
      targetGroups.push(c.group);
      c.group.traverse((obj) => cliffOwner.set(obj, { cliff: c, idx }));
    });
    this.village.trees.forEach((t) => {
      if (t.destroyed) return;
      targetGroups.push(t.group);
      t.group.traverse((obj) => treeOwner.set(obj, t));
    });

    interface HitSpan {
      firstPt: THREE.Vector3;
      lastPt: THREE.Vector3;
      normal: THREE.Vector3 | null;
      hits: number;
    }

    const hitBuildings = new Map<VillageWorld['buildings'][number], HitSpan>();
    const hitCliffs = new Map<number, { cliff: VillageWorld['cliffs'][number]; span: HitSpan }>();
    const hitTrees = new Map<VillageWorld['trees'][number], THREE.Vector3>();

    let firstHitWorld: THREE.Vector3 | null = null;
    let lastHitWorld: THREE.Vector3 | null = null;

    const samples = Math.max(8, Math.min(48, Math.ceil(lineLenPx / 6)));
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      const ndcX = ((sx - rect.left) / w) * 2 - 1;
      const ndcY = -((sy - rect.top) / h) * 2 + 1;
      this._ndc.set(ndcX, ndcY);
      this.raycaster.setFromCamera(this._ndc, this.camera);

      if (targetGroups.length === 0) continue;
      const hits = this.raycaster.intersectObjects(targetGroups, true);
      if (hits.length === 0) continue;

      const hit = hits[0];
      const hp = hit.point.clone();
      let worldNormal: THREE.Vector3 | null = null;
      if (hit.face) {
        worldNormal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
      }
      if (!firstHitWorld) firstHitWorld = hp;
      lastHitWorld = hp;

      const b = buildingOwner.get(hit.object);
      if (b) {
        const existing = hitBuildings.get(b);
        if (existing) {
          existing.lastPt.copy(hp);
          existing.hits++;
          if (worldNormal && !existing.normal) existing.normal = worldNormal;
        } else {
          hitBuildings.set(b, {
            firstPt: hp.clone(),
            lastPt: hp.clone(),
            normal: worldNormal,
            hits: 1,
          });
        }
        continue;
      }
      const cEntry = cliffOwner.get(hit.object);
      if (cEntry) {
        const existing = hitCliffs.get(cEntry.idx);
        if (existing) {
          existing.span.lastPt.copy(hp);
          existing.span.hits++;
          if (worldNormal && !existing.span.normal) existing.span.normal = worldNormal;
        } else {
          hitCliffs.set(cEntry.idx, {
            cliff: cEntry.cliff,
            span: {
              firstPt: hp.clone(),
              lastPt: hp.clone(),
              normal: worldNormal,
              hits: 1,
            },
          });
        }
        continue;
      }
      const tr = treeOwner.get(hit.object);
      if (tr && !hitTrees.has(tr)) {
        hitTrees.set(tr, hp);
      }
    }

    // Proportional 3D cut ribbon strictly between exact drawn start & end points!
    const startWorld = firstHitWorld ?? this.screenPointToWorld(x1, y1, 280);
    const endWorld = lastHitWorld ?? this.screenPointToWorld(x2, y2, 280);
    this.vfx.spawnLineSlash(startWorld, endWorld, lineLenPx);

    let slicedCount = 0;
    let smallCutCount = 0;
    let hitAny = false;

    // 1. Buildings: small cut -> persistent gash on exact spot; large/cumulative cut -> clean butter slice!
    hitBuildings.forEach((span, b) => {
      hitAny = true;
      const midHit = span.firstPt.clone().add(span.lastPt).multiplyScalar(0.5);
      const segVec = span.lastPt.clone().sub(span.firstPt);
      const segmentWorldLen =
        span.hits >= 2 && segVec.length() > 0.25
          ? segVec.length()
          : THREE.MathUtils.clamp(lineLenPx * 0.08, 1.4, Math.max(4, b.radius * 0.55));
      const tangentDir = segVec.lengthSq() > 0.04 ? segVec : defaultTangent;
      const coverage = THREE.MathUtils.clamp(
        segmentWorldLen / Math.max(4, b.radius * 1.9),
        0.06,
        1.0,
      );
      const dmg = Math.max(12, Math.round(coverage * 125));
      const cutThickness = 0.26 + 0.42 * coverage;

      this.vfx.spawnPersistentCutMark(
        midHit,
        span.normal,
        tangentDir,
        segmentWorldLen,
        cutThickness,
        false,
      );

      if (coverage < 0.58 && b.hp - dmg > 0) {
        // Small surgical gash — building stays standing!
        b.hp -= dmg;
        smallCutCount++;
        this.vfx.spawnSparks(midHit, '#ff2442', '#ffffff', Math.max(3, Math.round(coverage * 14)));
        this.vfx.spawnBuildingDebris(
          midHit,
          b.roofColor,
          b.wallColor,
          Math.max(2, Math.round(coverage * 9)),
          0.55 + coverage * 0.4,
        );
        this.vfx.spawnDenseSmokePlume(
          midHit,
          Math.max(1, Math.round(coverage * 4)),
          '#1b1720',
          '#5b4b52',
          0.35 + coverage * 0.35,
          false,
        );
      } else {
        // Full surgical butter-slice!
        b.hp = 0;
        b.destroyed = true;
        b.sliced = true;
        b.sliceDirX = sliceWorldDirX;
        b.sliceDirZ = sliceWorldDirZ;
        slicedCount++;

        this.vfx.spawnCutScar(midHit, angleRad, Math.max(10, segmentWorldLen * 1.15));
        this.vfx.spawnBuildingDebris(
          midHit,
          b.roofColor,
          b.wallColor,
          b.isCastle ? 26 : 12,
          1.2,
        );
        this.vfx.spawnDenseSmokePlume(
          midHit,
          b.isCastle ? 14 : 6,
          '#1b1720',
          '#5b4b52',
          b.isCastle ? 1.15 : 0.78,
          false,
        );
      }
    });

    // 2. Cliffs/mountains: small scratch leaves persistent rock gash; full/cumulative cut slices mountain top!
    hitCliffs.forEach(({ cliff: c, span }, idx) => {
      hitAny = true;
      const midHit = span.firstPt.clone().add(span.lastPt).multiplyScalar(0.5);
      const segVec = span.lastPt.clone().sub(span.firstPt);
      const segmentWorldLen =
        span.hits >= 2 && segVec.length() > 0.4
          ? segVec.length()
          : THREE.MathUtils.clamp(lineLenPx * 0.1, 1.8, Math.max(6, c.radius * 0.45));
      const tangentDir = segVec.lengthSq() > 0.04 ? segVec : defaultTangent;
      const coverage = THREE.MathUtils.clamp(
        segmentWorldLen / Math.max(8, c.radius * 1.75),
        0.05,
        1.0,
      );
      const prevDmg = this.cliffCutDamage.get(idx) ?? 0;
      const nextDmg = prevDmg + Math.max(10, Math.round(coverage * 120));
      this.cliffCutDamage.set(idx, nextDmg);

      this.vfx.spawnPersistentCutMark(
        midHit,
        span.normal,
        tangentDir,
        segmentWorldLen,
        0.38 + 0.85 * coverage,
        true,
      );

      if (coverage < 0.55 && nextDmg < 100) {
        smallCutCount++;
        this.vfx.spawnSparks(midHit, '#ff9f43', '#ffffff', Math.max(3, Math.round(coverage * 12)));
        this.vfx.spawnBuildingDebris(
          midHit,
          0xbfa382,
          0x6ea04a,
          Math.max(2, Math.round(coverage * 8)),
          0.6 + coverage * 0.4,
        );
        this.vfx.spawnDenseSmokePlume(
          midHit,
          Math.max(1, Math.round(coverage * 5)),
          '#232024',
          '#6d625a',
          0.5 + coverage * 0.4,
          false,
        );
      } else {
        c.sliced = true;
        c.slideDirX = sliceWorldDirX;
        c.slideDirZ = sliceWorldDirZ;
        slicedCount++;
        this.vfx.spawnCutScar(midHit, angleRad, Math.max(18, segmentWorldLen * 1.2));
        this.vfx.spawnDenseSmokePlume(midHit, 20, '#232024', '#6d625a', 1.55, false);
        this.vfx.spawnBuildingDebris(midHit, 0xbfa382, 0x6ea04a, 18, 1.35);
      }
    });

    // 3. Chop ONLY trees physically touched by the drawn line!
    hitTrees.forEach((hitPoint, tr) => {
      tr.destroyed = true;
      tr.fallDirX = sliceWorldDirX;
      tr.fallDirZ = sliceWorldDirZ;
      hitAny = true;
      slicedCount++;
      this.vfx.spawnSparks(hitPoint, '#ff2442', '#ffffff', 6);
    });

    // 4. Launch entities ONLY if the line passes right over them (tight 8px tolerance)!
    this.village.entities.forEach((e) => {
      if (e.kind === 'bird') return;
      const p = e.position.clone().add(new THREE.Vector3(0, 4, 0)).project(this.camera);
      if (p.z < -1 || p.z > 1) return;
      const sx = rect.left + (p.x * 0.5 + 0.5) * w;
      const sy = rect.top + (-p.y * 0.5 + 0.5) * h;
      const d = this.distPointToSegment2D(sx, sy, x1, y1, x2, y2);
      if (d <= 8) {
        e.scattered = true;
        e.state = 'launched';
        const impulse = 18 + 28 * sizeFactor;
        e.vel.set(sliceWorldDirX * impulse, 14 + 14 * sizeFactor, sliceWorldDirZ * impulse);
        hitAny = true;
      }
    });

    this.sound.playSwipeSlash();
    if (sizeFactor > 0.65) {
      window.setTimeout(() => {
        this.sound.playSwipeSlash();
      }, 95);
    }

    this.castKick = 0.45 + 0.55 * sizeFactor;
    this.slashAnimTimer = 0.3 + 0.16 * sizeFactor;
    const shakeAdd = 0.15 + 0.72 * sizeFactor + Math.min(0.9, slicedCount * 0.14);
    this.shakeIntensity = Math.min(2.4, this.shakeIntensity + shakeAdd);
    this.fovKick = Math.min(9, this.fovKick + 1.2 + 3.4 * sizeFactor);

    if (this.inArenaMode && this.onArenaAttack) {
      const midWorld = startWorld.clone().add(endWorld).multiplyScalar(0.5);
      this.onArenaAttack('crimson_slash', midWorld.x, midWorld.z, 0.8 + sizeFactor * 1.2);
    }

    if (slicedCount > 0) {
      this.comboCount += slicedCount;
      const stats = this.getStats();
      const milestone = Math.floor(stats.pct / 25) * 25;
      if (milestone >= 25 && milestone > this.lastMilestone) {
        this.lastMilestone = milestone;
        this.sound.playMilestoneChime();
      }
    }

    const label =
      slicedCount > 0
        ? `Aniq kesildi! (${slicedCount} ta)`
        : smallCutCount > 0
          ? 'Kichik kesildi!'
          : hitAny
            ? 'Kesildi!'
            : 'Kesish izi!';

    this.impactCounter++;
    this.currentImpact = {
      id: this.impactCounter,
      style: 'crimson_cyan',
      kanji: slicedCount > 0 ? '斬!!' : '切',
      spellNameUz: label,
      animeTitle: 'Fukuma Mizushi · Kai',
      voiceLine: slicedCount > 0 ? 'Kai!' : 'Shu!',
      accentColor: '#ff2442',
    };
    this.impactClearTimer = slicedCount > 0 ? 1.05 : 0.65;
    this.pushHud(true);
  }

  private addMirrorClone(
    sideOffset: number,
    forwardOffset: number,
    isTemporary: boolean,
    life: number,
    name: string,
  ) {
    const rig = buildCharacterAvatar(FIGHTERS[0], null, name);
    rig.root.scale.setScalar(isTemporary ? 1.55 : 1.65);
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const cx = this.playerX + sinY * forwardOffset + cosY * sideOffset;
    const cz = this.playerZ - cosY * forwardOffset + sinY * sideOffset;
    rig.root.position.set(cx, groundHeightAt(cx, cz), cz);
    rig.root.rotation.y = this.playerYaw + Math.PI;
    this.scene.add(rig.root);
    this.mirrorClones.push({ rig, sideOffset, forwardOffset, isTemporary, life });
    if (isTemporary) {
      this.vfx.spawnDenseSmokePlume(
        new THREE.Vector3(cx, groundHeightAt(cx, cz) + 4, cz),
        14,
        '#cbd5e1',
        '#ffffff',
        0.95,
        false,
      );
      this.vfx.spawnShockRing(new THREE.Vector3(cx, groundHeightAt(cx, cz) + 1, cz), '#f59e0b', 14, false, 0.5);
    }
  }

  public spawnShadowClones() {
    // Keep the permanent companion, refresh/add 3 extra Kage Bunshin clones!
    for (let i = this.mirrorClones.length - 1; i >= 0; i--) {
      if (this.mirrorClones[i].isTemporary) {
        this.scene.remove(this.mirrorClones[i].rig.root);
        disposeCharacterAvatar(this.mirrorClones[i].rig);
        this.mirrorClones.splice(i, 1);
      }
    }
    this.addMirrorClone(-18, 24, true, 32, 'Qiyofadosh 1');
    this.addMirrorClone(26, 20, true, 32, 'Qiyofadosh 2');
    this.addMirrorClone(0, 38, true, 32, 'Qiyofadosh 3');
  }

  public setArenaCallbacks(
    onMove: (x: number, z: number, yaw: number, action?: 'idle' | 'walk' | 'charge' | 'cast' | 'slash') => void,
    onAttack: (spellId: SpellId, targetX: number, targetZ: number, powerScale: number) => void,
  ) {
    this.onArenaMove = onMove;
    this.onArenaAttack = onAttack;
  }

  public enterArenaMode(
    opponentFighterId: string,
    opponentAppearance: CharacterAppearance | null | undefined,
    opponentName: string,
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
    this.playerKnockVel.set(0, 0, 0);
    this.playerAirY = 0;
    this.playerKnockTilt = 0;
    this.oppKnockVel.set(0, 0, 0);
    this.oppAirY = 0;
    this.oppKnockSpin = 0;

    // Rebuild opponent's exact realistic 3D anime fighter & custom face
    if (this.opponentRig) {
      this.opponentGroup.remove(this.opponentRig.root);
      disposeCharacterAvatar(this.opponentRig);
      this.opponentRig = null;
    }
    this.opponentRig = buildCharacterAvatar(oppFighter, opponentAppearance, opponentName);
    this.opponentGroup.add(this.opponentRig.root);

    const oy = groundHeightAt(oppX, oppZ);
    this.opponentTargetPos.set(oppX, oy, oppZ);
    this.opponentPrevPos.set(oppX, oy, oppZ);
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
    this.playerKnockVel.set(0, 0, 0);
    this.playerAirY = 0;
    this.playerKnockTilt = 0;
    this.oppKnockVel.set(0, 0, 0);
    this.oppAirY = 0;
    this.oppKnockSpin = 0;
    this.pushHud(true);
  }

  public updateOpponentState(
    x: number,
    z: number,
    yaw: number,
    action?: 'idle' | 'walk' | 'charge' | 'cast' | 'slash',
  ) {
    this.opponentTargetPos.set(x, groundHeightAt(x, z), z);
    this.opponentTargetYaw = yaw;
    if (action) this.opponentAction = action;
  }

  /** Dramatic anime knockback: launches the hit fighter flying through the air! */
  public applyArenaKnockback(hitIsMe: boolean, dirX: number, dirZ: number, force: number) {
    const clampedForce = Math.max(18, Math.min(92, force));
    if (hitIsMe) {
      this.playerKnockVel.set(dirX * clampedForce, clampedForce * 0.48 + 11, dirZ * clampedForce);
      this.playerKnockTilt = 0.34;
      this.shakeIntensity = Math.min(3.4, this.shakeIntensity + 1.8);
      this.fovKick = Math.min(18, this.fovKick + 12);
      const pPos = new THREE.Vector3(this.playerX, groundHeightAt(this.playerX, this.playerZ) + 2, this.playerZ);
      this.vfx.spawnDenseSmokePlume(pPos, 12, '#475569', '#e2e8f0', 0.9, false);
    } else {
      this.oppKnockVel.set(dirX * clampedForce, clampedForce * 0.56 + 13, dirZ * clampedForce);
      this.oppKnockSpin = 9.5;
      this.oppAirY = Math.max(this.oppAirY, 0.35);
      const oPos = this.opponentGroup.position.clone().add(new THREE.Vector3(0, 3.2, 0));
      this.vfx.spawnDenseSmokePlume(oPos, 14, '#334155', '#f8fafc', 1.0, false);
      this.vfx.spawnSparks(oPos, '#ffae2b', '#ffffff', 16);
    }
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
    const onRemoteHit = (hitPos: THREE.Vector3) => {
      this.applyDestruction(hitPos, spell.blastRadius * (0.85 + powerScale * 0.45), spellId, powerScale);
      this.shakeIntensity = Math.min(2.8, this.shakeIntensity + 0.9);
    };
    if (this.summons.isSummonSpell(spellId)) {
      this.summons.spawn(spell, target, powerScale, onRemoteHit);
    } else {
      this.vfx.fireSpellEffect(spell, origin, target, onRemoteHit, powerScale);
    }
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

    const tx = THREE.MathUtils.clamp(x, -2800, 2800);
    const tz = THREE.MathUtils.clamp(z, -2800, 2800);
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

    // Snap mirroring clones along with the player teleport!
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    this.mirrorClones.forEach((mc) => {
      const mx = tx + sinY * mc.forwardOffset + cosY * mc.sideOffset;
      const mz = tz - cosY * mc.forwardOffset + sinY * mc.sideOffset;
      const mFrom = mc.rig.root.position.clone().add(new THREE.Vector3(0, 3, 0));
      const mTo = new THREE.Vector3(mx, groundHeightAt(mx, mz) + 3, mz);
      mc.rig.root.position.set(mx, groundHeightAt(mx, mz), mz);
      this.vfx.spawnTeleportFlash(mFrom, mTo);
    });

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

  public setFlightMode(on: boolean) {
    this.sound.unlock();
    if (this.isFlying === on) return;
    this.isFlying = on;
    if (on) {
      this.flightAltitude = Math.max(this.eyeHeightOffset, 64);
      this.targetEyeOffset = this.flightAltitude;
      this.sound.playSpellVoice(SPELL_MAP.flight_mode);
      const pPos = new THREE.Vector3(
        this.playerX,
        groundHeightAt(this.playerX, this.playerZ) + this.eyeHeightOffset - 2,
        this.playerZ,
      );
      this.vfx.spawnShockRing(pPos, '#38bdf8', 18, false, 0.55);
      this.vfx.spawnSparks(pPos, '#38bdf8', '#ffffff', 22);
      this.fovKick = Math.min(12, this.fovKick + 6);
      this.impactCounter++;
      this.currentImpact = {
        id: this.impactCounter,
        style: 'wind_ink',
        kanji: '飛翔!!',
        spellNameUz: 'Uchish rejimi faol!',
        animeTitle: 'Sky Flight · Osmonda yurish',
        voiceLine: SPELL_MAP.flight_mode.voiceLine,
        accentColor: '#38bdf8',
      };
      this.impactClearTimer = 1.35;
    } else {
      this.targetEyeOffset = CAMERA_PRESETS[this.viewMode].eyeOffset;
      this.sound.playUiSelect();
      this.impactCounter++;
      this.currentImpact = {
        id: this.impactCounter,
        style: 'wind_ink',
        kanji: '着地',
        spellNameUz: 'Yerga tushilmoqda',
        animeTitle: 'Sky Flight',
        voiceLine: 'Touch down',
        accentColor: '#38bdf8',
      };
      this.impactClearTimer = 0.9;
    }
    this.pushHud(true);
  }

  public toggleFlightMode() {
    this.setFlightMode(!this.isFlying);
  }

  public adjustFlightAltitude(delta: number) {
    if (!this.isFlying) {
      this.setFlightMode(true);
    }
    this.flightAltitude = THREE.MathUtils.clamp(this.flightAltitude + delta, 14, 340);
    this.targetEyeOffset = this.flightAltitude;
    this.pushHud(false);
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
    const prevActive = this.webcamActive;
    const prevLabel = this.handGestureLabel;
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
      } else if (this.slashMode) {
        if (state.swipeStart && state.swipeEnd) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          const sx = rect.left + state.swipeStart.x * rect.width;
          const sy = rect.top + state.swipeStart.y * rect.height;
          const ex = rect.left + state.swipeEnd.x * rect.width;
          const ey = rect.top + state.swipeEnd.y * rect.height;
          this.performLineSlash(sx, sy, ex, ey);
        } else {
          this.performSlashAtAim(Math.random() * 1.4 - 0.7);
        }
      }
    }

    let changed = prevActive !== this.webcamActive || prevLabel !== this.handGestureLabel;
    if (state.detectedGesture && state.detectedGesture !== this.activeSpellId) {
      this.activeSpellId = state.detectedGesture;
      changed = true;
    }
    if (changed) {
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

    // Flight spell toggles sky-walking directly!
    if (id === 'flight_mode') {
      this.toggleFlightMode();
      return;
    }

    this.sound.playSpellVoice(spell);
    if (id === 'lightning_blade' || id === 'marvel_thor') {
      // Dramatic sky-rise blackout (0.0 -> 0.56s) -> 1.0s full blind whiteout -> smooth return!
      this.stormPhaseTimer = 2.45;
      this.stormWhiteout = 0;
      this.lastPushedWhiteout = -1;
      this.sound.playLightningGatherSound();
      window.setTimeout(() => {
        this.sound.playImpact(spell);
        this.sound.playDebrisClatter();
      }, 580);
    } else {
      this.sound.playImpact(spell);
      this.sound.playDebrisClatter();
    }

    this._handPos.set(0.2, -0.3, -1.6).applyMatrix4(this.camera.matrixWorld);
    const target = this.aimWorldTarget.clone();
    const scaledRadius = spell.blastRadius * (0.95 + finalPower * 0.72);

    if (this.inArenaMode && this.onArenaAttack) {
      this.onArenaAttack(id, target.x, target.z, finalPower);
    }

    const onCastHit = (hitPos: THREE.Vector3) => {
      this.applyDestruction(hitPos, scaledRadius, id, finalPower);
      this.shakeIntensity = Math.min(3.2, this.shakeIntensity + 0.85 + finalPower * 0.48);
      this.fovKick = Math.min(15, 4.8 + finalPower * 2.4);
      this.comboCount++;
    };
    // Special Shadow Clone spell: spawn 3 synchronized anime clones in smoke puffs!
    if (id === 'shadow_clone') {
      this.spawnShadowClones();
      this.impactCounter++;
      this.currentImpact = {
        id: this.impactCounter,
        style: spell.impactStyle,
        kanji: spell.kanji,
        spellNameUz: 'Qiyofadosh (3 ta klon)!',
        animeTitle: spell.animeTitle,
        voiceLine: spell.voiceLine,
        accentColor: spell.primaryColor,
      };
      this.impactClearTimer = 1.6;
      this.pushHud(true);
      return;
    }

    // Active clones echo sparkling chakra bursts when you fire a spell!
    this.mirrorClones.forEach((mc) => {
      const origin = mc.rig.root.position.clone().add(new THREE.Vector3(0, 4.5, 0));
      this.vfx.spawnSparks(origin, spell.primaryColor, spell.secondaryColor, 10);
      this.vfx.spawnShockRing(origin, spell.primaryColor, 8, false, 0.38);
    });

    if (this.summons.isSummonSpell(id)) {
      this.summons.spawn(spell, target, finalPower, onCastHit);
    } else {
      this.vfx.fireSpellEffect(spell, this._handPos, target, onCastHit, finalPower);
    }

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
      spellId === 'bijuu_bomb' ||
      spellId === 'elem_fire' ||
      spellId === 'elem_water' ||
      spellId === 'elem_earth' ||
      spellId === 'elem_wind' ||
      spellId === 'beast_wolf' ||
      spellId === 'beast_dragon' ||
      spellId === 'beast_nine_tails' ||
      spellId === 'beast_turtle' ||
      spellId === 'marvel_thor' ||
      spellId === 'marvel_hulk' ||
      spellId === 'marvel_thanos' ||
      spellId === 'marvel_antman' ||
      spellId === 'marvel_ironman' ||
      spellId === 'marvel_wanda' ||
      spellId === 'marvel_supreme';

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
    this.cliffCutDamage.clear();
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
      isFlying: this.isFlying,
      stormWhiteout: this.stormWhiteout,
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

    const baseSpeed = this.isFlying ? 150 : 88;
    const boostSpeed = this.isFlying ? 255 : 165;
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? boostSpeed : baseSpeed;
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);

    if (this.isFlying) {
      if (this.keys.has('Space')) {
        this.flightAltitude = Math.min(340, this.flightAltitude + 72 * dt);
      }
      if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) {
        this.flightAltitude = Math.max(14, this.flightAltitude - 72 * dt);
      }
    }

    const walkLen = Math.hypot(moveF, moveR);
    if (walkLen > 0.08) {
      const nf = moveF / Math.max(1, walkLen);
      const nr = moveR / Math.max(1, walkLen);
      this.playerX += (sinY * nf + cosY * nr) * speed * dt;
      this.playerZ += (-cosY * nf + sinY * nr) * speed * dt;
      const bound = this.inArenaMode ? 62 : 2800;
      this.playerX = THREE.MathUtils.clamp(this.playerX, -bound, bound);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -bound, bound);

      if (this.isFlying) {
        // Free pitch-following flight across the skies!
        this.flightAltitude = THREE.MathUtils.clamp(
          this.flightAltitude + Math.sin(this.playerPitch) * nf * speed * 0.72 * dt,
          14,
          340,
        );
        this.isWalking = false;
      } else {
        this.isWalking = true;
        this.walkBobPhase += dt * (speed > 110 ? 12 : 8.5);
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = speed > 110 ? 0.25 : 0.38;
          this.sound.playFootstep(isPointOnRoad(this.playerX, this.playerZ));
        }
      }
    } else {
      this.isWalking = false;
    }

    if (this.isFlying) {
      this.targetEyeOffset = this.flightAltitude;
    }

    // 1.1 Lightning Sky-Rise Blackout -> 1.0 Full Second Whiteout -> Smooth Restore!
    let stormHudDirty = false;
    if (this.stormPhaseTimer > 0) {
      this.stormPhaseTimer = Math.max(0, this.stormPhaseTimer - dt);
      const age = 2.45 - this.stormPhaseTimer; // 0 -> 2.45s
      let darkness = 0;
      let targetWhite = 0;
      let targetLift = 0;

      if (age < 0.56) {
        // Rise rapidly into the sky while the sky turns pitch black!
        const t = age / 0.56;
        const ease = t * t * (3 - 2 * t);
        darkness = ease;
        targetLift = ease * 72;
        targetWhite = t > 0.88 ? (t - 0.88) / 0.12 : 0;
      } else if (age < 1.56) {
        // 1 FULL SECOND complete blind-whiteout flash!
        darkness = 1.0;
        targetLift = 72;
        targetWhite = 1.0;
      } else {
        // Fade smoothly back to crisp anime daylight & glide down!
        const t = Math.min(1, (age - 1.56) / 0.89);
        const ease = 1 - Math.pow(1 - t, 2.2);
        darkness = 1 - ease;
        targetLift = (1 - ease) * 72;
        targetWhite = 1 - ease;
      }

      this.stormSkyLift = THREE.MathUtils.damp(this.stormSkyLift, targetLift, 11, dt);
      this.stormWhiteout = targetWhite;

      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.baseSkyColor).lerp(this.nightSkyColor, darkness);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.baseFogColor).lerp(this.nightSkyColor, darkness);
      }
      this.hemiLight.intensity = THREE.MathUtils.lerp(1.15, 0.08, darkness);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.65, 0.05, darkness);
      this.rimLight.intensity = THREE.MathUtils.lerp(0.55, 0.06, darkness);

      if (Math.abs(this.stormWhiteout - this.lastPushedWhiteout) > 0.02 || this.stormPhaseTimer === 0) {
        this.lastPushedWhiteout = this.stormWhiteout;
        stormHudDirty = true;
      }

      if (this.stormPhaseTimer === 0) {
        this.stormWhiteout = 0;
        this.stormSkyLift = 0;
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.copy(this.baseSkyColor);
        }
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.copy(this.baseFogColor);
        }
        this.hemiLight.intensity = 1.15;
        this.sunLight.intensity = 1.65;
        this.rimLight.intensity = 0.55;
        stormHudDirty = true;
      }
    } else if (this.stormSkyLift > 0.05) {
      this.stormSkyLift = THREE.MathUtils.damp(this.stormSkyLift, 0, 6, dt);
    }

    // Player flying knockback physics when hit by opponent spell
    if (this.playerAirY > 0 || this.playerKnockVel.lengthSq() > 0.25) {
      this.playerX += this.playerKnockVel.x * dt;
      this.playerZ += this.playerKnockVel.z * dt;
      this.playerAirY += this.playerKnockVel.y * dt;
      this.playerKnockVel.y -= 36 * dt;
      this.playerKnockVel.x *= Math.exp(-2.6 * dt);
      this.playerKnockVel.z *= Math.exp(-2.6 * dt);

      const bound = this.inArenaMode ? 62 : 2800;
      if (Math.abs(this.playerX) > bound) {
        this.playerX = THREE.MathUtils.clamp(this.playerX, -bound, bound);
        this.playerKnockVel.x *= -0.4;
      }
      if (Math.abs(this.playerZ) > bound) {
        this.playerZ = THREE.MathUtils.clamp(this.playerZ, -bound, bound);
        this.playerKnockVel.z *= -0.4;
      }
      if (this.playerAirY <= 0) {
        this.playerAirY = 0;
        if (Math.abs(this.playerKnockVel.y) > 9) {
          this.shakeIntensity = Math.min(2.6, this.shakeIntensity + 1.1);
          this.vfx.spawnDenseSmokePlume(
            new THREE.Vector3(this.playerX, groundHeightAt(this.playerX, this.playerZ) + 0.8, this.playerZ),
            10,
            '#64748b',
            '#f1f5f9',
            0.85,
            false,
          );
        }
        this.playerKnockVel.y = 0;
        this.playerKnockVel.x *= 0.45;
        this.playerKnockVel.z *= 0.45;
      }
    }
    this.playerKnockTilt = THREE.MathUtils.damp(this.playerKnockTilt, 0, 5.2, dt);

    // Real-time 1v1 opponent avatar animation, flying knockback tumble & throttled sync (~10 Hz)
    if (this.inArenaMode) {
      if (this.oppAirY > 0 || this.oppKnockVel.lengthSq() > 0.35) {
        this.opponentGroup.position.x += this.oppKnockVel.x * dt;
        this.opponentGroup.position.z += this.oppKnockVel.z * dt;
        this.opponentGroup.position.x = THREE.MathUtils.clamp(this.opponentGroup.position.x, -62, 62);
        this.opponentGroup.position.z = THREE.MathUtils.clamp(this.opponentGroup.position.z, -62, 62);
        this.oppAirY += this.oppKnockVel.y * dt;
        this.oppKnockVel.y -= 36 * dt;
        this.oppKnockVel.x *= Math.exp(-2.4 * dt);
        this.oppKnockVel.z *= Math.exp(-2.4 * dt);

        this.oppDustTimer -= dt;
        if (this.oppDustTimer <= 0) {
          this.oppDustTimer = 0.06;
          this.vfx.spawnDenseSmokePlume(
            this.opponentGroup.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
            3,
            '#cbd5e1',
            '#ffffff',
            0.6,
            false,
          );
        }

        if (this.oppAirY <= 0) {
          this.oppAirY = 0;
          this.oppKnockVel.y = 0;
          this.oppKnockVel.x *= 0.35;
          this.oppKnockVel.z *= 0.35;
          this.oppKnockSpin = 0;
          this.vfx.spawnDenseSmokePlume(
            this.opponentGroup.position.clone().add(new THREE.Vector3(0, 0.8, 0)),
            12,
            '#475569',
            '#e2e8f0',
            0.95,
            false,
          );
        }
        this.opponentGroup.position.y =
          groundHeightAt(this.opponentGroup.position.x, this.opponentGroup.position.z) + this.oppAirY;
      } else {
        this.opponentGroup.position.lerp(this.opponentTargetPos, 1 - Math.exp(-10 * dt));
      }

      this.opponentGroup.rotation.y = THREE.MathUtils.damp(
        this.opponentGroup.rotation.y,
        this.opponentTargetYaw,
        10,
        dt,
      );

      // Animate opponent limbs (idle breathing / walking stride / airborne knockback tumble)
      if (this.opponentRig) {
        const moveDist = this.opponentGroup.position.distanceTo(this.opponentPrevPos);
        this.opponentPrevPos.copy(this.opponentGroup.position);
        const moving = moveDist > 0.04;
        const rig = this.opponentRig;

        if (this.oppAirY > 0.05) {
          rig.bodyPivot.rotation.x -= this.oppKnockSpin * dt;
          rig.leftArm.rotation.x = -2.1;
          rig.rightArm.rotation.x = -1.7;
          rig.leftLeg.rotation.x = 0.65;
          rig.rightLeg.rotation.x = -0.45;
        } else {
          rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
          if (this.opponentAction === 'slash') {
            rig.rightArm.rotation.x = -2.2 + Math.sin(this.elapsed * 26) * 1.4;
            rig.leftArm.rotation.x = 0.35;
          } else if (this.opponentAction === 'cast') {
            rig.leftArm.rotation.x = -1.55;
            rig.rightArm.rotation.x = -1.55;
          } else if (this.opponentAction === 'charge') {
            const pulse = Math.sin(this.elapsed * 14) * 0.22;
            rig.leftArm.rotation.x = -2.35 + pulse;
            rig.rightArm.rotation.x = -2.35 - pulse;
          } else if (moving || this.opponentAction === 'walk') {
            const stride = Math.sin(this.elapsed * 11) * 0.65;
            rig.leftLeg.rotation.x = stride;
            rig.rightLeg.rotation.x = -stride;
            rig.leftArm.rotation.x = -stride * 0.7;
            rig.rightArm.rotation.x = stride * 0.7;
            rig.bodyPivot.position.y = Math.abs(Math.sin(this.elapsed * 11)) * 0.25;
          } else {
            const breath = Math.sin(this.elapsed * 2.8) * 0.08;
            rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 8, dt);
            rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 8, dt);
            rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.35 + breath, 8, dt);
            rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35 - breath, 8, dt);
            rig.bodyPivot.position.y = breath * 1.1;
          }
        }
        rig.auraRing.rotation.z = this.elapsed * 1.4;
      }

      this.arenaRingMesh.rotation.z = this.elapsed * 0.25;
      const nowMs = performance.now();
      if (nowMs - this.lastArenaMovePush > 100 && this.onArenaMove) {
        this.lastArenaMovePush = nowMs;
        const myAct: 'idle' | 'walk' | 'charge' | 'cast' | 'slash' =
          this.slashAnimTimer > 0
            ? 'slash'
            : this.castKick > 0.25
              ? 'cast'
              : this.chargingSpellId
                ? 'charge'
                : this.isWalking
                  ? 'walk'
                  : 'idle';
        this.onArenaMove(this.playerX, this.playerZ, this.playerYaw, myAct);
      }
    }

    // 1.5 Animate live mirroring anime companion ("odamcha") & Kage Bunshin clones copying EVERY move!
    if (this.slashAnimTimer > 0) this.slashAnimTimer -= dt;
    const mirrorSpellColor = SPELL_MAP[this.chargingSpellId || this.activeSpellId].primaryColor;
    for (let i = this.mirrorClones.length - 1; i >= 0; i--) {
      const mc = this.mirrorClones[i];
      if (mc.isTemporary) {
        mc.life -= dt;
        if (mc.life <= 0) {
          this.vfx.spawnDenseSmokePlume(
            mc.rig.root.position.clone().add(new THREE.Vector3(0, 3.5, 0)),
            10,
            '#cbd5e1',
            '#ffffff',
            0.85,
            false,
          );
          this.scene.remove(mc.rig.root);
          disposeCharacterAvatar(mc.rig);
          this.mirrorClones.splice(i, 1);
          continue;
        }
      }
      mc.rig.root.visible = !this.inArenaMode;
      if (this.inArenaMode) continue;

      const sinM = Math.sin(this.playerYaw);
      const cosM = Math.cos(this.playerYaw);
      const tx = this.playerX + sinM * mc.forwardOffset + cosM * mc.sideOffset;
      const tz = this.playerZ - cosM * mc.forwardOffset + sinM * mc.sideOffset;
      const ty = groundHeightAt(tx, tz);
      mc.rig.root.position.lerp(new THREE.Vector3(tx, ty, tz), 1 - Math.exp(-12 * dt));
      mc.rig.root.rotation.y = THREE.MathUtils.damp(
        mc.rig.root.rotation.y,
        this.playerYaw + Math.PI,
        12,
        dt,
      );

      const rig = mc.rig;
      if (this.slashAnimTimer > 0) {
        rig.rightArm.rotation.x = -2.2 + Math.sin(this.elapsed * 28) * 1.45;
        rig.leftArm.rotation.x = 0.4;
        rig.bodyPivot.rotation.x = 0.22;
      } else if (this.castKick > 0.25) {
        rig.leftArm.rotation.x = -1.65;
        rig.rightArm.rotation.x = -1.65;
        rig.bodyPivot.rotation.x = 0.14;
      } else if (this.chargingSpellId) {
        const p = Math.sin(this.elapsed * 16) * 0.24;
        rig.leftArm.rotation.x = -2.35 + p;
        rig.rightArm.rotation.x = -2.35 - p;
        rig.bodyPivot.rotation.x = -0.1;
      } else if (this.isWalking) {
        const stride = Math.sin(this.elapsed * 12) * 0.72;
        rig.leftLeg.rotation.x = stride;
        rig.rightLeg.rotation.x = -stride;
        rig.leftArm.rotation.x = -stride * 0.75;
        rig.rightArm.rotation.x = stride * 0.75;
        rig.bodyPivot.position.y = Math.abs(Math.sin(this.elapsed * 12)) * 0.3;
        rig.bodyPivot.rotation.x = 0.12;
      } else {
        const breath = Math.sin(this.elapsed * 3.0 + i) * 0.08;
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 8, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 8, dt);
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.35 + breath, 8, dt);
        rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35 - breath, 8, dt);
        rig.bodyPivot.position.y = breath * 1.1;
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 8, dt);
      }
      rig.auraRing.rotation.z = this.elapsed * (this.chargingSpellId ? 4.5 : 1.4);
      (rig.auraRing.material as THREE.MeshBasicMaterial).color.set(mirrorSpellColor);
    }

    // 2. Smooth ground-hugging camera position (+ airborne launch when knocked back!)
    this.eyeHeightOffset = THREE.MathUtils.damp(this.eyeHeightOffset, this.targetEyeOffset, 4.5, dt);
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    const bobY = this.isWalking && this.playerAirY <= 0.05 ? Math.sin(this.walkBobPhase) * 0.26 : 0;

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 5.5, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 6.5, dt);
    this.castKick = THREE.MathUtils.damp(this.castKick, 0, 7.5, dt);

    const sx = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 1.2;

    this.camera.position.set(
      this.playerX + sx,
      groundY + this.eyeHeightOffset + this.playerAirY + this.stormSkyLift + bobY + sy,
      this.playerZ,
    );

    const aimX = this.webcamActive ? this.webcamAimX : this.pointerNdc.x;
    const aimY = this.webcamActive ? this.webcamAimY : this.pointerNdc.y;

    this._lookDir.set(
      Math.sin(this.playerYaw + aimX * 0.14) * Math.cos(this.playerPitch + this.playerKnockTilt),
      Math.sin(this.playerPitch + this.playerKnockTilt + aimY * 0.08),
      -Math.cos(this.playerYaw + aimX * 0.14) * Math.cos(this.playerPitch + this.playerKnockTilt),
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

    // 6. Collapse or BUTTER-SLICE buildings, topple trees & SLICE MOUNTAINS!
    for (let i = 0; i < this.village.buildings.length; i++) {
      const b = this.village.buildings[i];
      if (b.destroyed && b.collapseProgress < 1) {
        b.collapseProgress = Math.min(1, b.collapseProgress + dt * (b.sliced ? 1.15 : b.tiltSpeed));
        const p = b.collapseProgress;
        const bs = b.originalScale;

        if (b.sliced) {
          // Clean butter-slice slide: pauses for a razor glint, then glides sideways & splits down smoothly!
          const slideP = Math.max(0, (p - 0.1) / 0.9);
          const ease = Math.pow(slideP, 1.55);
          const sx = b.sliceDirX ?? 1;
          const sz = b.sliceDirZ ?? 0;
          b.group.position.x = b.position.x + sx * ease * b.radius * 1.45;
          b.group.position.z = b.position.z + sz * ease * b.radius * 1.45;
          b.group.position.y = b.originalY - ease * (b.height * 0.95);
          b.group.rotation.z = -sx * ease * 0.62;
          b.group.rotation.x = sz * ease * 0.62;
          b.group.scale.set(bs, Math.max(0.06 * bs, bs * (1 - ease * 0.45)), bs);
        } else {
          b.group.position.y = b.originalY - Math.pow(p, 1.5) * (b.height * 0.85);
          b.group.rotation.x = b.tiltAxis.x * p * 0.72;
          b.group.rotation.z = b.tiltAxis.z * p * 0.72;
          b.group.scale.set(bs, Math.max(0.08 * bs, bs * (1 - p * 0.65)), bs);
        }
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
        const orbitA = this.elapsed * 0.22 + i * 0.8;
        const r = 320 + (i % 3) * 140;
        e.position.x = Math.cos(orbitA) * r;
        e.position.z = -200 + Math.sin(orbitA) * r;
        e.position.y = e.homePos.y + Math.sin(this.elapsed * 1.6 + i) * 12;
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
        if (Math.abs(e.position.x) > 1800 || Math.abs(e.position.z) > 1800) {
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

    // 8. Drift high anime clouds across the colossal 7200m sky
    for (let i = 0; i < this.village.clouds.length; i++) {
      const c = this.village.clouds[i];
      c.position.x += dt * (4.2 + i * 0.55);
      if (c.position.x > 2800) c.position.x = -2800;
    }

    this.vfx.update(dt, this.elapsed);
    this.summons.update(dt, this.elapsed);

    if (this.impactClearTimer > 0) {
      this.impactClearTimer -= dt;
      if (this.impactClearTimer <= 0) {
        this.currentImpact = null;
        this.pushHud(true);
      }
    }

    if (stormHudDirty) {
      this.pushHud(true);
    } else if (this.chargingSpellId || this.impactClearTimer > 0 || this.isWalking) {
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
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);

    this.sound.dispose();
    this.hands.dispose();
    this.vfx.dispose();
    this.summons.dispose();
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
    disposeCharacterAvatar(this.opponentRig);
    this.opponentRig = null;
    this.mirrorClones.forEach((mc) => {
      this.scene.remove(mc.rig.root);
      disposeCharacterAvatar(mc.rig);
    });
    this.mirrorClones = [];
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
