import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, EyeOff, Maximize2, Minimize2, X } from 'lucide-react';
import { WebcamHandTracker } from '../game/handTracker';
import { HandDetectionState } from '../game/types';

interface WebcamPipProps {
  open: boolean;
  /** When true, camera runs silently in the background with ZERO visible preview box! */
  hidden?: boolean;
  defaultExpanded?: boolean;
  onClose: () => void;
  onHide?: () => void;
  onDetection: (state: HandDetectionState) => void;
}

export function WebcamPip({
  open,
  hidden = false,
  defaultExpanded = false,
  onClose,
  onHide,
  onDetection,
}: WebcamPipProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef<WebcamHandTracker | null>(null);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [status, setStatus] = useState<string>('Tayyorlanmoqda...');
  const [gestureLabel, setGestureLabel] = useState<string>('Qo‘l kutilmoqda');
  const [handCount, setHandCount] = useState<number>(0);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded, open]);

  useEffect(() => {
    if (!open) {
      trackerRef.current?.stop();
      trackerRef.current = null;
      return;
    }

    const tracker = new WebcamHandTracker((state) => {
      setStatus(state.statusText);
      setGestureLabel(state.gestureLabel);
      setHandCount(state.handCount);
      onDetection(state);
    });
    trackerRef.current = tracker;

    if (videoRef.current && canvasRef.current) {
      tracker.start(videoRef.current, canvasRef.current);
    }

    return () => {
      tracker.stop();
      trackerRef.current = null;
    };
  }, [open, onDetection]);

  if (!open) return null;

  // Stealth / invisible camera container: sized 160x120 at near-zero opacity so iOS Safari & Chrome NEVER throttle frame decoding!
  if (hidden) {
    return (
      <div
        className="pointer-events-none fixed left-0 top-0 -z-10 h-[120px] w-[160px] overflow-hidden opacity-[0.001]"
        aria-hidden="true"
      >
        <video ref={videoRef} autoPlay playsInline muted className="h-[120px] w-[160px] object-cover" />
        <canvas ref={canvasRef} width={320} height={240} />
      </div>
    );
  }

  return (
    <div
      className={`fixed left-2 sm:left-4 z-30 overflow-hidden rounded-xl border-2 border-[#141923] bg-[#0f172a] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-all duration-150 ${
        expanded
          ? 'bottom-2 sm:bottom-24 w-[min(320px,68vw)] sm:w-[336px]'
          : 'bottom-2 sm:bottom-24 w-[138px] sm:w-[224px]'
      }`}
    >
      {/* Compact translucent header with live green JONLI badge */}
      <div className="flex items-center justify-between gap-1 border-b border-white/15 bg-[#0f172a]/95 px-2 py-1 text-white">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
              handCount > 0 ? 'animate-pulse bg-[#22c55e]' : 'bg-[#facc15]'
            }`}
          />
          <span className="shrink-0 text-[9px] font-black tracking-wider text-[#22c55e]">
            JONLI
          </span>
          <span className="hidden truncate text-[10px] font-bold text-white/90 sm:inline">
            · {gestureLabel}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              className="rounded p-0.5 text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Kamerani yashirish"
              title="Kamerani yashirib, qo‘l boshqaruvini davom ettirish"
            >
              <EyeOff className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded p-0.5 text-white/85 hover:bg-white/15 cursor-pointer"
            aria-label={expanded ? 'Kichraytirish' : 'Kattalashtirish'}
            title={expanded ? 'Kichraytirish' : 'Kattalashtirish'}
          >
            {expanded ? (
              <Minimize2 className="h-3 w-3" />
            ) : (
              <Maximize2 className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-white/85 hover:bg-red-500/30 cursor-pointer"
            aria-label="Kamerani yopish"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Live mirrored video clearly showing what the person is doing + hand skeleton */}
      <div
        className={`relative w-full bg-[#111827] ${
          expanded ? 'h-[40vh] max-h-[240px] sm:h-[224px]' : 'h-[104px] sm:h-[144px]'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover object-center"
        />
        <canvas
          ref={canvasRef}
          width={320}
          height={240}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <div className="pointer-events-none absolute bottom-1 left-1 right-1 flex items-center justify-between gap-1 text-[9px] font-bold text-white">
          <span className="max-w-[100px] sm:max-w-[155px] truncate rounded bg-black/70 px-1.5 py-0.5 backdrop-blur-sm">
            {gestureLabel}
          </span>
          {handCount > 0 ? (
            <span className="font-mono-num shrink-0 rounded bg-[#16a34a]/90 px-1.5 py-0.5 text-white">
              {handCount}✋
            </span>
          ) : (
            <span className="shrink-0 rounded bg-black/60 px-1 py-0.5 text-white/80">
              {handCount === 0 && status.includes('Xato') ? 'Xato' : ''}
            </span>
          )}
        </div>
      </div>

      {/* Subtle status footer on desktop / expanded mobile */}
      <div className={`items-center justify-between border-t border-white/10 bg-[#0f172a] px-2 py-0.5 text-[9px] font-semibold text-white/80 ${expanded ? 'flex' : 'hidden sm:flex'}`}>
        <span className="flex items-center gap-1 truncate">
          {handCount > 0 ? (
            <Camera className="h-2.5 w-2.5 shrink-0 text-[#22c55e]" />
          ) : (
            <CameraOff className="h-2.5 w-2.5 shrink-0 text-white/50" />
          )}
          <span className="truncate">{status}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 pl-1">
          <span className="inline-flex items-center gap-0.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
            ochiq
          </span>
          <span className="inline-flex items-center gap-0.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
            yopiq
          </span>
        </span>
      </div>
    </div>
  );
}
