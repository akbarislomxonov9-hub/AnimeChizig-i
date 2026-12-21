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

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(
  lm: NormalizedLandmark[],
  tipIdx: number,
  pipIdx: number,
): boolean {
  const wrist = lm[0];
  return dist2D(lm[tipIdx], wrist) > dist2D(lm[pipIdx], wrist) * 1.12;
}

function countExtendedFingers(lm: NormalizedLandmark[]): {
  count: number;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
  thumb: boolean;
  pinchDist: number;
} {
  const index = isFingerExtended(lm, 8, 6);
  const middle = isFingerExtended(lm, 12, 10);
  const ring = isFingerExtended(lm, 16, 14);
  const pinky = isFingerExtended(lm, 20, 18);
  const thumb = dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.12;
  const palmSize = Math.max(0.05, dist2D(lm[0], lm[9]));
  const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
  const count = [index, middle, ring, pinky, thumb].filter(Boolean).length;
  return { count, index, middle, ring, pinky, thumb, pinchDist };
}

function fingerCurlRatio(
  lm: NormalizedLandmark[],
  tipIdx: number,
  mcpIdx: number,
): number {
  const wrist = lm[0];
  const tipDist = dist2D(lm[tipIdx], wrist);
  const mcpDist = Math.max(0.03, dist2D(lm[mcpIdx], wrist));
  // Fully extended ratio ~1.85..2.1; curled fist ratio ~0.85..1.1
  const ratio = tipDist / mcpDist;
  return Math.max(0, Math.min(1, (1.92 - ratio) / 0.92));
}

function extractHandPose(lm: NormalizedLandmark[]): TrackedHandPose {
  const wristX = 1 - lm[0].x;
  const wristY = lm[0].y;
  const palmX = 1 - lm[9].x;
  const palmY = lm[9].y;
  const palmScale = dist2D(lm[0], lm[9]);

  // Roll: 0 when fingers point straight up, positive when tilted right
  const roll = Math.atan2(palmX - wristX, wristY - palmY);
  // Rough pitch from z-depth difference between middle MCP and wrist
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

  return {
    x: palmX,
    y: palmY,
    scale: palmScale,
    roll,
    pitch,
    curls,
    thumbCurl,
    open,
  };
}

function isShakaTeleport(lm: NormalizedLandmark[]): boolean {
  const f = countExtendedFingers(lm);
  // Classic 🤙 Shaka / telephone gesture: thumb + pinky extended, index/middle/ring curled
  return f.thumb && f.pinky && !f.index && !f.middle && !f.ring;
}

function classifySingleHand(lm: NormalizedLandmark[]): SpellId {
  const f = countExtendedFingers(lm);

  if (f.pinchDist < 0.34 && (f.middle || f.ring)) return 'hollow_purple';
  if (!f.index && !f.middle && !f.ring && !f.pinky) return 'flame_arrow';
  if (f.index && !f.middle && !f.ring && !f.pinky) return 'lightning_blade';
  if (f.index && f.middle && !f.ring && !f.pinky) return 'crimson_slash';
  if (f.index && f.middle && f.ring && !f.pinky) return 'rasengan';
  if (f.index && f.middle && f.ring && f.pinky && !f.thumb) return 'domain_expansion';
  return 'almighty_push';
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

  private lastGesture: SpellId | null = null;
  private stableFrames = 0;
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
          width: { ideal: 480 },
          height: { ideal: 360 },
        },
        audio: false,
      });
      this.stream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      this.onUpdate(
        this.emptyState('Qo‘l aniqlagich yuklanmoqda...', 'Model yuklanmoqda', true),
      );

      const vision = await FilesetResolver.forVisionTasks('/wasm');
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
      });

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
        // skip occasional frame error
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private drawZoneGuides(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    // Walk forward/back & turn zone boxes
    ctx.strokeRect(w * 0.24, h * 0.26, w * 0.52, h * 0.48);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↑ Yurish', w * 0.5, 16);
    ctx.fillText('↓ Orqaga', w * 0.5, h - 8);
    ctx.textAlign = 'left';
    ctx.fillText('←', 8, h * 0.5 + 4);
    ctx.textAlign = 'right';
    ctx.fillText('→', w - 8, h * 0.5 + 4);
  }

  private processResults(hands: NormalizedLandmark[][]) {
    if (!this.canvas || !this.video) return;
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);
      this.drawZoneGuides(ctx, w, h);

      hands.forEach((lm, handIdx) => {
        ctx.strokeStyle = handIdx === 0 ? '#ffd54f' : '#38c5ff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        HAND_CONNECTIONS.forEach(([a, b]) => {
          const ax = (1 - lm[a].x) * w;
          const ay = lm[a].y * h;
          const bx = (1 - lm[b].x) * w;
          const by = lm[b].y * h;
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        });
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        lm.forEach((p, idx) => {
          const px = (1 - p.x) * w;
          const py = p.y * h;
          ctx.beginPath();
          ctx.arc(px, py, idx % 4 === 0 ? 3.2 : 1.9, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    }

    if (hands.length === 0) {
      this.stableFrames = 0;
      this.lastGesture = null;
      this.onUpdate(this.emptyState('Qo‘lingizni ko‘rsating', 'Kuzatilmoqda', true));
      return;
    }

    let detected: SpellId | null = null;
    let chargeSignal = 0;
    let teleportGesture = false;
    let aimX = 0;
    let aimY = 0;
    let moveForward = 0;
    let turnRate = 0;
    let slashSwipe = false;
    let leftHand: TrackedHandPose | null = null;
    let rightHand: TrackedHandPose | null = null;

    // Normalized mirrored palm coordinates [0..1]
    const primary = hands[0];
    const px = 1 - primary[9].x;
    const py = primary[9].y;

    // Fast lateral hand flick triggers instant slash!
    const swipeSpeed = Math.hypot(px - this.prevPalmX, py - this.prevPalmY);
    if (swipeSpeed > 0.125 && this.slashCooldown <= 0) {
      slashSwipe = true;
      this.slashCooldown = 14;
    }
    this.prevPalmX = px;
    this.prevPalmY = py;

    // Hand-zone walking & turning so mobile users can control EVERYTHING with hands!
    if (px < 0.24) turnRate = -((0.24 - px) / 0.24);
    else if (px > 0.76) turnRate = (px - 0.76) / 0.24;

    if (py < 0.26) moveForward = (0.26 - py) / 0.26;
    else if (py > 0.74) moveForward = -((py - 0.74) / 0.26);

    if (hands.length >= 2) {
      const p0 = extractHandPose(hands[0]);
      const p1 = extractHandPose(hands[1]);
      // Sort visually left vs right in mirrored camera space so hero hands match 1:1!
      if (p0.x <= p1.x) {
        leftHand = p0;
        rightHand = p1;
      } else {
        leftHand = p1;
        rightHand = p0;
      }

      const h0 = hands[0];
      const h1 = hands[1];
      const palmDist = dist2D(h0[9], h1[9]);
      const avgY = (h0[9].y + h1[9].y) * 0.5;
      const f0 = countExtendedFingers(h0);
      const f1 = countExtendedFingers(h1);

      aimX = (1 - (h0[9].x + h1[9].x) * 0.5 - 0.5) * 2;
      aimY = (0.5 - avgY) * 2;

      if (isShakaTeleport(h0) || isShakaTeleport(h1)) {
        teleportGesture = true;
      } else if (palmDist < 0.14) {
        detected = 'solar_pillar';
        chargeSignal = 1;
      } else if (avgY < 0.28) {
        // Two hands raised high -> Meteor Drop!
        detected = 'meteor_drop';
        chargeSignal = 1;
      } else if (f0.count <= 1 && f1.count <= 1) {
        // Two clenched fists -> Quake Shatter (Gura Gura)!
        detected = 'quake_shatter';
        chargeSignal = 1;
      } else if (dist2D(h0[0], h1[0]) < 0.2 && palmDist < 0.24) {
        detected = 'domain_expansion';
        chargeSignal = 1;
      } else {
        detected = classifySingleHand(h0);
        chargeSignal = 0.7;
      }
    } else {
      const pose0 = extractHandPose(primary);
      aimX = (px - 0.5) * 2;
      aimY = (0.5 - py) * 2;
      // Place the single tracked hand on whichever side of the screen it appears
      if (pose0.x < 0.45) leftHand = pose0;
      else rightHand = pose0;
      if (isShakaTeleport(primary)) {
        teleportGesture = true;
      } else {
        detected = classifySingleHand(primary);
        chargeSignal = detected === 'almighty_push' ? 0.85 : 0.7;
      }
    }

    if (detected && detected === this.lastGesture) {
      this.stableFrames++;
    } else if (detected) {
      this.lastGesture = detected;
      this.stableFrames = 1;
    } else {
      this.lastGesture = null;
      this.stableFrames = 0;
    }

    const spell = detected ? SPELL_MAP[detected] : null;
    const dirHint = teleportGesture
      ? 'Qo‘lni oching → Teleport!'
      : moveForward > 0.2
        ? 'Yurish ↑'
        : moveForward < -0.2
          ? 'Orqaga ↓'
          : turnRate < -0.2
            ? 'Chapga ←'
            : turnRate > 0.2
              ? 'O‘ngga →'
              : hands.length >= 2
                ? 'Ikki qo‘l'
                : 'Bir qo‘l';

    this.onUpdate({
      active: true,
      detectedGesture: !teleportGesture && detected && this.stableFrames >= 4 ? detected : null,
      gestureLabel: teleportGesture ? '🤙 Teleport joyi' : spell ? spell.nameUz : 'Qo‘lingizni ko‘rsating',
      handCount: hands.length,
      confidence: teleportGesture ? 1 : Math.min(1, this.stableFrames / 6),
      aimX: Math.max(-1, Math.min(1, aimX)),
      aimY: Math.max(-1, Math.min(1, aimY)),
      moveForward,
      turnRate,
      slashSwipe: teleportGesture ? false : slashSwipe,
      chargeSignal: teleportGesture ? 0 : chargeSignal,
      teleportGesture,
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
