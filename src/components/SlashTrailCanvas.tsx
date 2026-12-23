import { useEffect, useRef } from 'react';

interface FlashLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  age: number;
  life: number;
  sparks: Array<{
    t: number;
    vx: number;
    vy: number;
    size: number;
  }>;
}

interface SlashTrailCanvasProps {
  active: boolean;
}

/**
 * Full-screen butter-slice cut-line overlay shown while in Kesish (slash) mode.
 * Draws a razor-sharp visible line from start point to end point while dragging,
 * then flashes and slices cleanly across the screen on mouse release!
 */
export function SlashTrailCanvas({ active }: SlashTrailCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const downRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0 });
  const endRef = useRef({ x: 0, y: 0 });
  const flashesRef = useRef<FlashLine[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onDown = (e: PointerEvent) => {
      // Cutting ONLY works after the user explicitly presses the Kesish button!
      if (!active || e.button !== 0) return;
      downRef.current = true;
      startRef.current = { x: e.clientX, y: e.clientY };
      endRef.current = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      if (!downRef.current) return;
      endRef.current = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!downRef.current || e.button !== 0) return;
      downRef.current = false;

      const x1 = startRef.current.x;
      const y1 = startRef.current.y;
      const x2 = e.clientX;
      const y2 = e.clientY;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 6) return;

      // Normal vector perpendicular to cut line; spark count scales with exact cut length!
      const nx = -dy / len;
      const ny = dx / len;
      const sparkCount = Math.min(26, Math.max(3, Math.floor(len / 20)));
      const speedScale = Math.min(1.25, 0.38 + len / 320);
      const sparks = Array.from({ length: sparkCount }, (_, i) => {
        const side = i % 2 === 0 ? 1 : -1;
        const speed = (65 + Math.random() * 145) * speedScale;
        return {
          t: Math.random(),
          vx: nx * side * speed + (Math.random() - 0.5) * 45 * speedScale,
          vy: ny * side * speed + (Math.random() - 0.5) * 45 * speedScale,
          size: Math.min(6, Math.max(1.8, (1.8 + Math.random() * 2.8) * speedScale)),
        };
      });

      flashesRef.current.push({
        x1,
        y1,
        x2,
        y2,
        age: 0,
        life: 0.44,
        sparks,
      });
    };

    const onCancel = () => {
      downRef.current = false;
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);

    let rafId = 0;
    let last = performance.now();

    const drawDiamond = (x: number, y: number, r: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = color;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 1. Live drawn guide line from start -> current mouse position
      if (downRef.current) {
        const { x: x1, y: y1 } = startRef.current;
        const { x: x2, y: y2 } = endRef.current;
        const len = Math.hypot(x2 - x1, y2 - y1);

        if (len > 4) {
          const pulse = 1 + Math.sin(now * 0.025) * 0.14;
          const sizeScale = Math.min(1.1, Math.max(0.32, len / 180));

          ctx.lineCap = 'round';
          // Outer crimson anime glow (scaled strictly with cut length!)
          ctx.strokeStyle = 'rgba(255, 36, 66, 0.32)';
          ctx.lineWidth = Math.max(4, 18 * sizeScale) * pulse;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Sharp mid blade aura
          ctx.strokeStyle = 'rgba(255, 36, 66, 0.92)';
          ctx.lineWidth = Math.max(2, 7.2 * sizeScale);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Razor-sharp white-hot core line
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.2, 2.6 * sizeScale);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Endpoint katana diamond glints
          drawDiamond(x1, y1, Math.max(3, 5.8 * sizeScale), '#ff2442');
          drawDiamond(x1, y1, Math.max(1.5, 2.8 * sizeScale), '#ffffff');
          drawDiamond(x2, y2, Math.max(3.2, 6.8 * sizeScale) * pulse, '#ff2442');
          drawDiamond(x2, y2, Math.max(1.6, 3.3 * sizeScale) * pulse, '#ffffff');
        }
      }

      // 2. Released butter-slice flash lines + flying sparks
      const flashes = flashesRef.current;
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        fl.age += dt;
        const f = fl.age / fl.life;
        if (f >= 1) {
          flashes.splice(i, 1);
          continue;
        }

        const flLen = Math.hypot(fl.x2 - fl.x1, fl.y2 - fl.y1);
        const sizeScale = Math.min(1.1, Math.max(0.28, flLen / 190));
        const alpha = 1 - f;
        // Brief explosive widening on release, then ultra-crisp razor taper
        const burst = f < 0.18 ? 1 + (f / 0.18) * 1.4 : 2.4 * Math.max(0.08, 1 - (f - 0.18) / 0.82);

        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(255, 36, 66, ${alpha * 0.85})`;
        ctx.lineWidth = Math.max(0.8, 12 * sizeScale * burst * alpha);
        ctx.beginPath();
        ctx.moveTo(fl.x1, fl.y1);
        ctx.lineTo(fl.x2, fl.y2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = Math.max(0.6, 5 * sizeScale * burst * alpha);
        ctx.beginPath();
        ctx.moveTo(fl.x1, fl.y1);
        ctx.lineTo(fl.x2, fl.y2);
        ctx.stroke();

        // Crisp dark anime center split slit right after flash peak!
        if (f > 0.1 && f < 0.65) {
          ctx.strokeStyle = `rgba(12, 10, 18, ${(1 - f) * 0.72})`;
          ctx.lineWidth = Math.max(0.6, 2.2 * sizeScale * (1 - Math.abs(f - 0.35) * 2.5));
          ctx.beginPath();
          ctx.moveTo(fl.x1, fl.y1);
          ctx.lineTo(fl.x2, fl.y2);
          ctx.stroke();
        }

        // Burst sparks along the entire sliced line
        fl.sparks.forEach((sp) => {
          const sx = fl.x1 + (fl.x2 - fl.x1) * sp.t + sp.vx * fl.age;
          const sy = fl.y1 + (fl.y2 - fl.y1) * sp.t + sp.vy * fl.age;
          ctx.fillStyle = alpha > 0.55 ? `rgba(255,255,255,${alpha})` : `rgba(255,58,82,${alpha})`;
          ctx.fillRect(sx - sp.size * 0.5, sy - sp.size * 0.5, sp.size, sp.size * 1.6);
        });
      }

      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-15"
      aria-hidden="true"
    />
  );
}
