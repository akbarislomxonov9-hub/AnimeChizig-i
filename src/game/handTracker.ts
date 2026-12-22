import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { HandDetectionState, SpellId, TrackedHandPose } from './types';
import { SPELL_MAP } from './spells';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERTIPS = [4, 8, 12, 16, 20];

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Cosine of angle at joint B formed by segments A->B and B->C. ~1 means straight, <0 means bent sharply. */
function jointStraightness(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark,
): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const lenA = Math.hypot(abx, aby);
  const lenB = Math.hypot(bcx, bcy);
  if (lenA < 1e-5 || lenB < 1e-5) return 0;
  // Straight finger: vectors (a-b) and (c-b) point opposite directions -> dot ~ -1 -> negate => +1
  return -(abx * bcx + aby * bcy) / (lenA * lenB);
}

/** Rotation- & scale-invariant finger extension test combining wrist distance ratio + joint straightness. */
function isFingerExtended(
  lm: NormalizedLandmark[],
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  tipIdx: number,
): boolean {
  const wrist = lm[0];
  const dTip = dist2D(lm[tipIdx], wrist);
  const dPip = dist2D(lm[pipIdx], wrist);
  const dMcp = Math.max(0.025, dist2D(lm[mcpIdx], wrist));
  const straight =
    jointStraightness(lm[mcpIdx], lm[pipIdx], lm[dipIdx]) * 0.5 +
    jointStraightness(lm[pipIdx], lm[dipIdx], lm[tipIdx]) * 0.5;

  // Extended if tip is clearly beyond PIP AND finger joints are mostly straight
  if (dTip > dPip * 1.1 && dTip / dMcp > 1.38 && straight > 0.25) return true;
  // Also tolerate slight camera foreshortening when straightness is very high
  if (straight > 0.72 && dTip > dPip * 1.03) return true;
  return false;
}

interface FingerState {
  count: number;
  fourCount: number;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
  thumb: boolean;
  palmSize: number;
  pinchDist: number;
  midPinchDist: number;
  indexSideways: boolean;
}

function analyzeFingers(lm: NormalizedLandmark[]): FingerState {
  const palmSize = Math.max(0.045, dist2D(lm[0], lm[9]));
  const index = isFingerExtended(lm, 5, 6, 7, 8);
  const middle = isFingerExtended(lm, 9, 10, 11, 12);
  const ring = isFingerExtended(lm, 13, 14, 15, 16);
  const pinky = isFingerExtended(lm, 17, 18, 19, 20);

  // Accurate rotation-invariant thumb check: away from index MCP AND pinky MCP + fairly straight
  const thumbToPinky = dist2D(lm[4], lm[17]) / palmSize;
  const thumbIpToPinky = dist2D(lm[3], lm[17]) / palmSize;
  const thumbToIndexMcp = dist2D(lm[4], lm[5]) / palmSize;
  const thumbStraight = jointStraightness(lm[1], lm[2], lm[4]);
  const thumb =
    (thumbToPinky > thumbIpToPinky * 1.12 && thumbToIndexMcp > 0.55) ||
    (thumbStraight > 0.52 && thumbToIndexMcp > 0.62);

  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  const midPinchDist = dist2D(lm[4], lm[12]) / palmSize;

  // Sideways pointing index (for Ice Dragon vs vertical Lightning Blade)
  const idxDx = Math.abs(lm[8].x - lm[5].x);
  const idxDy = Math.abs(lm[8].y - lm[5].y);
  const indexSideways = index && idxDx > idxDy * 1.35;

  const fourCount = [index, middle, ring, pinky].filter(Boolean).length;
  const count = fourCount + (thumb ? 1 : 0);

  return {
    count,
    fourCount,
    index,
    middle,
    ring,
    pinky,
    thumb,
    palmSize,
    pinchDist,
    midPinchDist,
    indexSideways,
  };
}

function fingerCurlRatio(
  lm: NormalizedLandmark[],
  tipIdx: number,
  mcpIdx: number,
): number {
  const wrist = lm[0];
  const tipDist = dist2D(lm[tipIdx], wrist);
  const mcpDist = Math.max(0.03, dist2D(lm[mcpIdx], wrist));
  const ratio = tipDist / mcpDist;
  return Math.max(0, Math.min(1, (1.92 - ratio) / 0.92));
}

function extractHandPose(lm: NormalizedLandmark[]): TrackedHandPose {
  const wristX = 1 - lm[0].x;
  const wristY = lm[0].y;
  const palmX = 1 - lm[9].x;
  const palmY = lm[9].y;
  const palmScale = dist2D(lm[0], lm[9]);

  const roll = Math.atan2(palmX - wristX, wristY - palmY);
  const dz = (lm[9].z ?? 0) - (lm[0].z ?? 0);
  const pitch = Math.max(-1, Math.min(1, dz * -4.2));

  const curls: [number, number, number, number] = [
    fingerCurlRatio(lm, 8, 5),
    fingerCurlRatio(lm, 12, 9),
    fingerCurlRatio(lm, 16, 13),
    fingerCurlRatio(lm, 20, 17),
  ];

  const thumbExt = dist2D(lm[4], lm[17]) / Math.max(0.04, palmScale);
  const thumbCurl = Math.max(0, Math.min(1, (1.35 - thumbExt) / 0.65));
  const open = 1 - (curls[0] + curls[1] + curls[2] + curls[3]) * 0.25;

  return { x: palmX, y: palmY, scale: palmScale, roll, pitch, curls, thumbCurl, open };
}

function isShakaTeleport(f: FingerState): boolean {
  // 🤙 Shaka / phone sign: thumb + pinky clearly out, index/middle/ring curled
  return f.thumb && f.pinky && !f.index && !f.middle && !f.ring;
}

function classifySingleHand(f: FingerState): { spell: SpellId; strong: boolean } {
  // 🤌 Black Hole: thumb + index + middle all pinched together tightly
  if (f.pinchDist < 0.36 && f.midPinchDist < 0.42 && !f.ring) {
    return { spell: 'black_hole', strong: true };
  }
  // 👌 Hollow Purple: OK / thumb+index pinch with middle or ring extended
  if (f.pinchDist < 0.38 && (f.middle || f.ring || f.pinky)) {
    return { spell: 'hollow_purple', strong: true };
  }
  // 🤟 Phoenix: thumb + index + pinky up (middle & ring curled)
  if (f.thumb && f.index && f.pinky && !f.middle && !f.ring) {
    return { spell: 'bird_phoenix', strong: true };
  }
  // 🤘 Amaterasu: Rock-on horns (index + pinky up, thumb tucked)
  if (!f.thumb && f.index && f.pinky && !f.middle && !f.ring) {
    return { spell: 'amaterasu', strong: true };
  }
  // 👍 Armored Titan: Thumbs up (only thumb extended)
  if (f.thumb && f.fourCount === 0) {
    return { spell: 'titan_armor', strong: true };
  }
  // ✊ Flame Arrow: tight fist
  if (f.fourCount === 0) {
    return { spell: 'flame_arrow', strong: true };
  }
  // 🦅 Thunderbird: eagle claw (thumb + index + middle spread, ring & pinky curled)
  if (f.thumb && f.index && f.middle && !f.ring && !f.pinky) {
    return { spell: 'bird_thunder', strong: true };
  }
  // 🐦‍⬛ Crow Swarm: middle + ring + pinky extended (index curled)
  if (!f.index && f.middle && f.ring && f.pinky) {
    return { spell: 'bird_crows', strong: true };
  }
  // 👉 Ice Dragon: single index finger pointing horizontally
  if (f.index && !f.middle && !f.ring && !f.pinky && f.indexSideways) {
    return { spell: 'ice_dragon', strong: true };
  }
  // 👆 Lightning Blade: single index finger pointing UP
  if (f.index && !f.middle && !f.ring && !f.pinky) {
    return { spell: 'lightning_blade', strong: true };
  }
  // 🐺 Silver Wolf: thumb + ring (B+N)
  if (f.thumb && f.ring && !f.index && !f.middle && !f.pinky) {
    return { spell: 'beast_wolf', strong: true };
  }
  // 🐉 Green Dragon: index + ring (K+N)
  if (!f.thumb && f.index && f.ring && !f.middle && !f.pinky) {
    return { spell: 'beast_dragon', strong: true };
  }
  // 🦊 Nine-Tails Fox: thumb + middle (B+O)
  if (f.thumb && f.middle && !f.index && !f.ring && !f.pinky) {
    return { spell: 'beast_nine_tails', strong: true };
  }
  // 🐢 Armored Turtle: middle + pinky (O+J)
  if (!f.thumb && f.middle && f.pinky && !f.index && !f.ring) {
    return { spell: 'beast_turtle', strong: true };
  }
  // 👥 Shadow Clone: thumb + index + ring + pinky (B+K+N+J, middle tucked)
  if (f.thumb && f.index && !f.middle && f.ring && f.pinky) {
    return { spell: 'shadow_clone', strong: true };
  }
  // 🌊 Water Element: middle + ring (O+N)
  if (!f.thumb && !f.index && f.middle && f.ring && !f.pinky) {
    return { spell: 'elem_water', strong: true };
  }
  // 🪨 Earth Element: ring finger only (N)
  if (!f.thumb && !f.index && !f.middle && f.ring && !f.pinky) {
    return { spell: 'elem_earth', strong: true };
  }
  // 🌪️ Wind Element: pinky only (J)
  if (!f.thumb && !f.index && !f.middle && !f.ring && f.pinky) {
    return { spell: 'elem_wind', strong: true };
  }
  // ✌️ Crimson Slash: 2 fingers (index + middle)
  if (f.index && f.middle && !f.ring && !f.pinky) {
    return { spell: 'crimson_slash', strong: true };
  }
  // 3 fingers (index+middle+ring): Rasengan
  if (f.index && f.middle && f.ring && !f.pinky) {
    return { spell: 'rasengan', strong: true };
  }
  // 4 fingers (thumb tucked): Domain Expansion
  if (f.fourCount === 4 && !f.thumb) {
    return { spell: 'domain_expansion', strong: true };
  }
  // ✋ Full open palm: Almighty Push
  return { spell: 'almighty_push', strong: f.count >= 5 };
}

function classifyTwoHands(
  h0: NormalizedLandmark[],
  h1: NormalizedLandmark[],
  f0: FingerState,
  f1: FingerState,
): { spell: SpellId; charge: number; strong: boolean } {
  const avgPalm = Math.max(0.05, (f0.palmSize + f1.palmSize) * 0.5);
  const palmDistNorm = dist2D(h0[9], h1[9]) / avgPalm;
  const wristDistNorm = dist2D(h0[0], h1[0]) / avgPalm;
  const avgY = (h0[9].y + h1[9].y) * 0.5;

  // 🙏 Solar Pillar (Gassho): palms brought close together at ANY distance from camera
  if (palmDistNorm < 1.55) {
    return { spell: 'solar_pillar', charge: 1, strong: true };
  }
  // ⚔️ Susanoo Blade: crossed wrists with blades
  if (wristDistNorm < 1.65 && (f0.index && f1.index && !f0.ring && !f1.ring)) {
    return { spell: 'susanoo_blade', charge: 1, strong: true };
  }
  // 👍👍 Armored Titan: both thumbs up
  if (f0.thumb && f0.fourCount === 0 && f1.thumb && f1.fourCount === 0) {
    return { spell: 'titan_armor', charge: 1, strong: true };
  }
  // ✊✊↑ Inferno Titan: both fists raised HIGH above chest!
  if (f0.fourCount === 0 && f1.fourCount === 0 && avgY < 0.42) {
    return { spell: 'titan_inferno', charge: 1, strong: true };
  }
  // ✊✊ Quake Shatter: both fists clenched chest/mid level
  if (f0.fourCount === 0 && f1.fourCount === 0) {
    return { spell: 'quake_shatter', charge: 1, strong: true };
  }
  // 🔥 Fire Element: fist + open palm held LOWER (avgY > 0.54)
  if (
    ((f0.fourCount === 0 && f1.fourCount >= 4) ||
      (f1.fourCount === 0 && f0.fourCount >= 4)) &&
    avgY > 0.54
  ) {
    return { spell: 'elem_fire', charge: 1, strong: true };
  }
  // ✊+✋ Colossus Titan: martial-arts fist + open palm salute!
  if (
    (f0.fourCount === 0 && f1.fourCount >= 4) ||
    (f1.fourCount === 0 && f0.fourCount >= 4)
  ) {
    return { spell: 'titan_colossus', charge: 1, strong: true };
  }
  // 🙌 Spirit Bomb: two open hands raised wide apart
  if (f0.fourCount >= 4 && f1.fourCount >= 4 && avgY < 0.48 && palmDistNorm > 3.2) {
    return { spell: 'spirit_bomb', charge: 1, strong: true };
  }
  // 🙌 Meteor Drop: two hands raised high above head/shoulders
  if (avgY < 0.29 && f0.fourCount >= 2 && f1.fourCount >= 2) {
    return { spell: 'meteor_drop', charge: 1, strong: true };
  }
  // 🤲 Bijuu Bomb: palms cupped/facing each other at mid-distance
  if (palmDistNorm >= 1.55 && palmDistNorm <= 2.95 && f0.fourCount >= 2 && f1.fourCount >= 2) {
    return { spell: 'bijuu_bomb', charge: 0.95, strong: true };
  }
  // Fallback: classify primary dominant hand immediately
  const single = classifySingleHand(f0);
  return { spell: single.spell, charge: 0.85, strong: single.strong };
}

export class WebcamHandTracker {
  private landmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private running = false;
  private rafId = 0;
  private lastVideoTime = -1;
  private onUpdate: (state: HandDetectionState) => void;

  // Instant recognition with short majority window (no lag, no bounce!)
  private voteBuffer: SpellId[] = [];
  private activeGesture: SpellId | null = null;
  private shakaMissingFrames = 0;
  private shakaActive = false;

  private prevPalmX = 0.5;
  private prevPalmY = 0.5;
  private slashCooldown = 0;

  constructor(onUpdate: (state: HandDetectionState) => void) {
    this.onUpdate = onUpdate;
  }

  private emptyState(gestureLabel: string, statusText: string, active = false): HandDetectionState {
    return {
      active,
      detectedGesture: null,
      gestureLabel,
      handCount: 0,
      confidence: 0,
      aimX: 0,
      aimY: 0,
      moveForward: 0,
      turnRate: 0,
      slashSwipe: false,
      chargeSignal: 0,
      teleportGesture: false,
      leftHand: null,
      rightHand: null,
      statusText,
    };
  }

  private async createLandmarker(delegate: 'GPU' | 'CPU'): Promise<HandLandmarker> {
    const vision = await FilesetResolver.forVisionTasks('/wasm');
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.38,
    });
  }

  public async start(videoEl: HTMLVideoElement, overlayCanvas: HTMLCanvasElement): Promise<boolean> {
    this.stop();
    this.video = videoEl;
    this.canvas = overlayCanvas;

    this.onUpdate(this.emptyState('Kamera ochilmoqda...', 'Ruxsat kutilmoqda'));

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Brauzer kamerani qo‘llamaydi');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 60, min: 24 },
        },
        audio: false,
      });
      this.stream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      this.onUpdate(
        this.emptyState('Tezkor qo‘l aniqlagich yuklanmoqda...', 'Model yuklanmoqda', true),
      );

      // Prefer GPU for instant detection, automatically fall back to CPU on older phones
      try {
        this.landmarker = await this.createLandmarker('GPU');
      } catch {
        this.landmarker = await this.createLandmarker('CPU');
      }

      this.running = true;
      this.loop();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kamera ochilmadi';
      this.onUpdate(
        this.emptyState(
          'Barmoq / sichqoncha rejimi',
          msg.includes('denied') || msg.includes('Permission')
            ? 'Kamera ruxsati berilmadi'
            : 'Kamera tayyor emas',
        ),
      );
      return false;
    }
  }

  private loop = () => {
    if (!this.running || !this.video || !this.landmarker || !this.canvas) return;
    const now = performance.now();
    if (this.slashCooldown > 0) this.slashCooldown--;
    if (this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      try {
        const res = this.landmarker.detectForVideo(this.video, now);
        this.processResults(res.landmarks);
      } catch {
        // skip occasional transient frame error
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawZoneGuides(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(w * 0.22, h * 0.22, w * 0.56, h * 0.56);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ Yurish', w * 0.5, 14);
    ctx.fillText('↓ Orqaga', w * 0.5, h - 7);
    ctx.textAlign = 'left';
    ctx.fillText('←', 6, h * 0.5 + 4);
    ctx.textAlign = 'right';
    ctx.fillText('→', w - 6, h * 0.5 + 4);
  }

  private drawHandMarkers(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    lm: NormalizedLandmark[],
    f: FingerState,
    label: string,
    accent: string,
    isHandLeft: boolean,
  ) {
    // Compute mirrored bounding box
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    lm.forEach((p) => {
      const px = (1 - p.x) * w;
      const py = p.y * h;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    });
    const pad = 10;
    minX = Math.max(2, minX - pad);
    minY = Math.max(20, minY - pad);
    maxX = Math.min(w - 2, maxX + pad);
    maxY = Math.min(h - 2, maxY + pad);

    // Crisp corner-bracketed hand box
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);

    // Skeleton lines
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    HAND_CONNECTIONS.forEach(([a, b]) => {
      ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
      ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
    });
    ctx.stroke();

    // Pinch distance line between Thumb (4) and Index (8) when close
    if (f.pinchDist < 0.48) {
      ctx.strokeStyle = '#f042ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo((1 - lm[4].x) * w, lm[4].y * h);
      ctx.lineTo((1 - lm[8].x) * w, lm[8].y * h);
      ctx.stroke();
    }

    // Joint dots
    lm.forEach((p, idx) => {
      if (FINGERTIPS.includes(idx)) return;
      ctx.fillStyle = idx === 0 ? accent : '#ffffff';
      ctx.beginPath();
      ctx.arc((1 - p.x) * w, p.y * h, idx === 0 ? 4.2 : 2.0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Color-coded fingertip badges: B (Bosh), K (Ko'rsatkich), O (O'rta), N (Nomsiz), J (Jimjiloq)
    const tipDefs: Array<{ idx: number; code: string; on: boolean }> = [
      { idx: 4, code: 'B', on: f.thumb },
      { idx: 8, code: 'K', on: f.index },
      { idx: 12, code: 'O', on: f.middle },
      { idx: 16, code: 'N', on: f.ring },
      { idx: 20, code: 'J', on: f.pinky },
    ];
    tipDefs.forEach((t) => {
      const tx = (1 - lm[t.idx].x) * w;
      const ty = lm[t.idx].y * h;
      ctx.fillStyle = t.on ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.arc(tx, ty, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#141923';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.code, tx, ty + 0.3);
    });

    // Binary finger signature header badge above hand box
    const sig = `[${f.thumb ? 1 : 0}${f.index ? 1 : 0}${f.middle ? 1 : 0}${f.ring ? 1 : 0}${f.pinky ? 1 : 0}]`;
    const tagText = `${isHandLeft ? 'CHAP' : 'O‘NG'} ${sig} ${label}`;
    ctx.font = 'bold 9.5px sans-serif';
    const tw = Math.min(w - 6, ctx.measureText(tagText).width + 10);
    const bx = Math.max(2, Math.min(w - tw - 2, minX));
    const by = Math.max(2, minY - 17);
    ctx.fillStyle = 'rgba(20, 25, 35, 0.88)';
    ctx.fillRect(bx, by, tw, 15);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx, by, tw, 15);
    ctx.fillStyle = '#f8f6f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, bx + 5, by + 8);
  }

  private processResults(hands: NormalizedLandmark[][]) {
    if (!this.canvas || !this.video) return;
    const ctx = this.canvas.getContext('2d');
    const fingerStates = hands.map((lm) => analyzeFingers(lm));

    if (hands.length === 0) {
      if (ctx) {
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.drawZoneGuides(ctx, this.canvas.width, this.canvas.height);
      }
      this.voteBuffer = [];
      this.activeGesture = null;
      if (this.shakaActive) {
        this.shakaMissingFrames++;
        if (this.shakaMissingFrames >= 3) {
          this.shakaActive = false;
          this.shakaMissingFrames = 0;
        }
      }
      this.onUpdate({
        ...this.emptyState('Qo‘lingizni ko‘rsating', 'Kuzatilmoqda', true),
        teleportGesture: this.shakaActive,
      });
      return;
    }

    let rawDetected: SpellId | null = null;
    let strongMatch = false;
    let chargeSignal = 0;
    let shakaNow = false;
    let aimX = 0;
    let aimY = 0;
    let moveForward = 0;
    let turnRate = 0;
    let slashSwipe = false;
    let leftHand: TrackedHandPose | null = null;
    let rightHand: TrackedHandPose | null = null;

    const primary = hands[0];
    const px = 1 - primary[9].x;
    const py = primary[9].y;

    // Fast lateral/diagonal hand flick triggers exact line slash WITHOUT pressing Kesish!
    const swipeSpeed = Math.hypot(px - this.prevPalmX, py - this.prevPalmY);
    let swipeStart: { x: number; y: number } | undefined;
    let swipeEnd: { x: number; y: number } | undefined;
    if (swipeSpeed > 0.11 && this.slashCooldown <= 0) {
      slashSwipe = true;
      swipeStart = { x: this.prevPalmX, y: this.prevPalmY };
      swipeEnd = { x: px, y: py };
      this.slashCooldown = 11;
    }
    this.prevPalmX = px;
    this.prevPalmY = py;

    // Slightly wider deadzone (0.22..0.78) so spell poses don't accidentally walk
    if (px < 0.22) turnRate = -((0.22 - px) / 0.22);
    else if (px > 0.78) turnRate = (px - 0.78) / 0.22;

    if (py < 0.22) moveForward = (0.22 - py) / 0.22;
    else if (py > 0.78) moveForward = -((py - 0.78) / 0.22);

    if (hands.length >= 2) {
      const p0 = extractHandPose(hands[0]);
      const p1 = extractHandPose(hands[1]);
      if (p0.x <= p1.x) {
        leftHand = p0;
        rightHand = p1;
      } else {
        leftHand = p1;
        rightHand = p0;
      }

      const h0 = hands[0];
      const h1 = hands[1];
      const f0 = fingerStates[0];
      const f1 = fingerStates[1];

      aimX = (1 - (h0[9].x + h1[9].x) * 0.5 - 0.5) * 2;
      aimY = (0.5 - (h0[9].y + h1[9].y) * 0.5) * 2;

      if (isShakaTeleport(f0) || isShakaTeleport(f1)) {
        shakaNow = true;
      } else {
        const res = classifyTwoHands(h0, h1, f0, f1);
        rawDetected = res.spell;
        chargeSignal = res.charge;
        strongMatch = res.strong;
      }
    } else {
      const pose0 = extractHandPose(primary);
      const f0 = fingerStates[0];
      aimX = (px - 0.5) * 2;
      aimY = (0.5 - py) * 2;

      if (pose0.x < 0.48) leftHand = pose0;
      else rightHand = pose0;

      if (isShakaTeleport(f0)) {
        shakaNow = true;
      } else {
        const res = classifySingleHand(f0);
        rawDetected = res.spell;
        strongMatch = res.strong;
        chargeSignal = res.spell === 'almighty_push' ? 0.9 : 0.8;
      }
    }

    // Instant entry into Shaka teleport (1 frame!) with 3-frame drop guard on exit
    if (shakaNow) {
      this.shakaActive = true;
      this.shakaMissingFrames = 0;
    } else if (this.shakaActive) {
      this.shakaMissingFrames++;
      if (this.shakaMissingFrames >= 3) {
        this.shakaActive = false;
        this.shakaMissingFrames = 0;
      }
    }

    // Instant recognition: strong unambiguous poses switch in 1 frame!
    if (rawDetected && !this.shakaActive) {
      this.voteBuffer.push(rawDetected);
      if (this.voteBuffer.length > 3) this.voteBuffer.shift();

      if (strongMatch) {
        this.activeGesture = rawDetected;
      } else {
        const counts = new Map<SpellId, number>();
        for (const g of this.voteBuffer) counts.set(g, (counts.get(g) ?? 0) + 1);
        let best = rawDetected;
        let bestC = 0;
        counts.forEach((c, g) => {
          if (c > bestC) {
            bestC = c;
            best = g;
          }
        });
        if (bestC >= 2 || !this.activeGesture) {
          this.activeGesture = best;
        }
      }
    }

    // Suppress accidental walking while raising both hands for Meteor / Spirit Bomb!
    const isHighTwoHandSpell =
      hands.length >= 2 &&
      (this.activeGesture === 'meteor_drop' || this.activeGesture === 'spirit_bomb');
    if (isHighTwoHandSpell) {
      moveForward = 0;
      turnRate = 0;
    }

    const chosenSpell = !this.shakaActive ? this.activeGesture : null;
    const spell = chosenSpell ? SPELL_MAP[chosenSpell] : null;
    const activeLabel = this.shakaActive ? '🤙 Teleport' : spell ? spell.nameUz : '';

    // Draw rich per-hand landmark markers, CHAP/O'NG boxes, B/K/O/N/J badges & binary code!
    if (ctx) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);
      this.drawZoneGuides(ctx, w, h);

      hands.forEach((lm, idx) => {
        const mirroredX = 1 - lm[9].x;
        const isLeft = hands.length >= 2 ? idx === ( (1 - hands[0][9].x) <= (1 - hands[1][9].x) ? 0 : 1 ) : mirroredX < 0.48;
        const accent = this.shakaActive
          ? '#38bdf8'
          : isLeft
            ? '#ffd54f'
            : '#22c55e';
        this.drawHandMarkers(ctx, w, h, lm, fingerStates[idx], activeLabel, accent, isLeft);
      });
    }

    // Compact live finger-code hint for HUD / mobile guide
    const pf = fingerStates[0];
    const fingerCodes = [
      pf.thumb ? 'B' : '',
      pf.index ? 'K' : '',
      pf.middle ? 'O' : '',
      pf.ring ? 'N' : '',
      pf.pinky ? 'J' : '',
    ].filter(Boolean).join('+') || 'Musht';

    const dirHint = this.shakaActive
      ? 'B+J → Qo‘lni oching (Teleport!)'
      : moveForward > 0.2
        ? `${fingerCodes} · Yurish ↑`
        : moveForward < -0.2
          ? `${fingerCodes} · Orqaga ↓`
          : turnRate < -0.2
            ? `${fingerCodes} · Chapga ←`
            : turnRate > 0.2
              ? `${fingerCodes} · O‘ngga →`
              : `${hands.length} qo‘l · [${fingerCodes}]`;

    this.onUpdate({
      active: true,
      detectedGesture: chosenSpell,
      gestureLabel: this.shakaActive
        ? '🤙 Teleport joyi'
        : spell
          ? spell.nameUz
          : 'Qo‘lingizni ko‘rsating',
      handCount: hands.length,
      confidence: this.shakaActive || strongMatch ? 1 : 0.85,
      aimX: Math.max(-1, Math.min(1, aimX)),
      aimY: Math.max(-1, Math.min(1, aimY)),
      moveForward,
      turnRate,
      slashSwipe: this.shakaActive ? false : slashSwipe,
      swipeStart: this.shakaActive ? undefined : swipeStart,
      swipeEnd: this.shakaActive ? undefined : swipeEnd,
      chargeSignal: this.shakaActive ? 0 : chargeSignal,
      teleportGesture: this.shakaActive,
      leftHand,
      rightHand,
      statusText: dirHint,
    });
  }

  public stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    try {
      this.landmarker?.close();
    } catch {
      // ignore
    }
    this.landmarker = null;
  }
}
