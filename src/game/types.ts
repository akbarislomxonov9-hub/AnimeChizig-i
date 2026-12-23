export type SpellId =
  | 'solar_pillar'
  | 'hollow_purple'
  | 'crimson_slash'
  | 'flame_arrow'
  | 'almighty_push'
  | 'lightning_blade'
  | 'rasengan'
  | 'domain_expansion'
  | 'meteor_drop'
  | 'quake_shatter'
  | 'spirit_bomb'
  | 'amaterasu'
  | 'susanoo_blade'
  | 'ice_dragon'
  | 'black_hole'
  | 'bijuu_bomb'
  | 'titan_colossus'
  | 'titan_inferno'
  | 'titan_armor'
  | 'bird_phoenix'
  | 'bird_crows'
  | 'bird_thunder'
  | 'elem_fire'
  | 'elem_water'
  | 'elem_earth'
  | 'elem_wind'
  | 'beast_wolf'
  | 'beast_dragon'
  | 'beast_nine_tails'
  | 'beast_turtle'
  | 'shadow_clone'
  | 'flight_mode'
  | 'marvel_ironman'
  | 'marvel_thor'
  | 'marvel_hulk'
  | 'marvel_cap'
  | 'marvel_strange'
  | 'marvel_wanda'
  | 'marvel_spiderman'
  | 'marvel_panther'
  | 'marvel_thanos'
  | 'marvel_antman'
  | 'marvel_wolverine'
  | 'marvel_groot'
  | 'marvel_supreme';

export type HandPoseId =
  | 'idle'
  | 'gassho'
  | 'pinch'
  | 'slash'
  | 'bow'
  | 'push'
  | 'blade'
  | 'cupped'
  | 'domain';

export type ImpactStyle =
  | 'solar_bw'
  | 'crimson_cyan'
  | 'purple_invert'
  | 'fire_bw'
  | 'shock_radial'
  | 'lightning_cyan'
  | 'wind_ink'
  | 'domain_black';

export interface SpellDefinition {
  id: SpellId;
  key: string;
  nameUz: string;
  descriptionUz: string;
  animeTitle: string;
  voiceLine: string;
  kanji: string;
  gestureNameUz: string;
  gestureShort: string;
  pose: HandPoseId;
  primaryColor: string;
  secondaryColor: string;
  smokeCoreColor: string;
  smokeOuterColor: string;
  chargeDuration: number;
  blastRadius: number;
  smokeCount: number;
  impactStyle: ImpactStyle;
}

export interface TrackedHandPose {
  /** Mirrored normalized position [0..1] (x=0 left, x=1 right, y=0 top, y=1 bottom) */
  x: number;
  y: number;
  /** Palm apparent scale (~0.10 far .. 0.30 close) */
  scale: number;
  /** Wrist roll in radians (upright = 0, tilted right > 0) */
  roll: number;
  /** Estimated palm tilt forward/back (-1..1) */
  pitch: number;
  /** Individual finger curl [index, middle, ring, pinky] (0=straight, 1=curled fist) */
  curls: [number, number, number, number];
  /** Thumb curl (0=open, 1=closed) */
  thumbCurl: number;
  open: number;
}

export interface HandDetectionState {
  active: boolean;
  detectedGesture: SpellId | null;
  gestureLabel: string;
  handCount: number;
  confidence: number;
  aimX: number;
  aimY: number;
  moveForward: number;
  turnRate: number;
  slashSwipe: boolean;
  swipeStart?: { x: number; y: number };
  swipeEnd?: { x: number; y: number };
  chargeSignal: number;
  teleportGesture: boolean;
  leftHand: TrackedHandPose | null;
  rightHand: TrackedHandPose | null;
  statusText: string;
}

export interface ImpactEvent {
  id: number;
  style: ImpactStyle;
  kanji: string;
  spellNameUz: string;
  animeTitle: string;
  voiceLine: string;
  accentColor: string;
}

export interface HudSnapshot {
  destructionPct: number;
  destroyedCount: number;
  totalBuildings: number;
  slicedCliffs: number;
  totalCliffs: number;
  scatteredEntities: number;
  totalEntities: number;
  chargeProgress: number;
  /** Uncapped power scale (1.0 .. 5.0) while holding mouse or hand */
  chargePower: number;
  chargingSpellId: SpellId | null;
  activeSpellId: SpellId;
  comboCount: number;
  impactEvent: ImpactEvent | null;
  cameraYawLabel: string;
  isWalking: boolean;
  handControlActive: boolean;
  handGestureLabel: string;
  handStatusText: string;
  teleportAiming: boolean;
  autoRotate: boolean;
  slashMode: boolean;
  teleportMode: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  isFlying: boolean;
  /** Full-screen blind white flash opacity (0..1) for the 1s lightning whiteout cinematic */
  stormWhiteout: number;
}

export interface TeleportLandmark {
  id: string;
  nameUz: string;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  eyeOffset?: number;
}

export type CameraViewMode = 'valley' | 'aerial' | 'courtyard';
