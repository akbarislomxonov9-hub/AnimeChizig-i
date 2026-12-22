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
      className={`comic-panel fixed left-2 sm:left-4 z-30 overflow-hidden transition-transform duration-150 ${
        expanded
          ? 'bottom-2 sm:bottom-24 w-[min(320px,62vw)] sm:w-[340px]'
          : 'bottom-2 sm:bottom-24 w-[134px] sm:w-[216px]'
      }`}
    >
      {/* Compact camera header bar */}
      <div className="flex items-center justify-between border-b-2 border-[#141923] bg-[#f8f6f0] px-2.5 py-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {handCount > 0 ? (
            <Camera className="h-3.5 w-3.5 shrink-0 text-[#1b6e42]" />
          ) : (
            <CameraOff className="h-3.5 w-3.5 shrink-0 text-[#5a6270]" />
          )}
          <span className="truncate text-[11px] font-bold text-[#141923]">
            {gestureLabel}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              className="p-0.5 text-[#141923] hover:bg-[#e7e2d5] cursor-pointer"
              aria-label="Kamerani yashirish"
              title="Kamerani yashirib, qo‘l boshqaruvini davom ettirish"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-0.5 text-[#141923] hover:bg-[#e7e2d5] cursor-pointer"
            aria-label={expanded ? 'Kichraytirish' : 'Kattalashtirish'}
            title={expanded ? 'Kichraytirish' : 'Kattalashtirish'}
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 text-[#141923] hover:bg-[#e7e2d5] cursor-pointer"
            aria-label="Kamerani yopish"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live mirrored video + hand skeleton & walk/turn zone guides */}
      <div
        className={`relative w-full bg-[#1a202c] ${
          expanded ? 'h-[40vh] max-h-[240px] sm:h-[224px]' : 'h-[92px] sm:h-[132px]'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover"
        />
        <canvas
          ref={canvasRef}
          width={320}
          height={240}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[10px] font-semibold text-white">
          <span className="max-w-[160px] truncate bg-black/70 px-1.5 py-0.5">
            {status}
          </span>
          {handCount > 0 && (
            <span className="font-mono-num bg-black/75 px-1.5 py-0.5">
              {handCount} qo‘l
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between border-t-2 border-[#141923] bg-[#f8f6f0] px-2 py-0.5 text-[9px] font-bold text-[#141923]">
        <span>B·K·O·N·J</span>
        <span className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-0.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#22c55e]" />
            ochiq
          </span>
          <span className="inline-flex items-center gap-0.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#ef4444]" />
            yopiq
          </span>
        </span>
      </div>
    </div>
  );
}
