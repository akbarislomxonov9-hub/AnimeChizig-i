import { useEffect, useRef } from 'react';

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface SlashTrailCanvasProps {
  active: boolean;
}

export function SlashTrailCanvas({ active }: SlashTrailCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<TrailPoint[]>([]);
  const downRef = useRef(false);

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
      if (e.button !== 0) return;
      downRef.current = true;
      pointsRef.current.push({ x: e.clientX, y: e.clientY, age: 0 });
    };
    const onMove = (e: PointerEvent) => {
      if (!downRef.current && !active) return;
      if (downRef.current) {
        pointsRef.current.push({ x: e.clientX, y: e.clientY, age: 0 });
        if (pointsRef.current.length > 26) {
          pointsRef.current.shift();
        }
      }
    };
    const onUp = () => {
      downRef.current = false;
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let rafId = 0;
    let last = performance.now();
    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const pts = pointsRef.current;
      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].age += dt;
        if (pts[i].age > 0.28) pts.splice(i, 1);
      }

      if (pts.length > 1) {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const life = Math.max(0, 1 - b.age / 0.28);
          const taper = (i / pts.length) * life;

          // Crimson anime aura stroke
          ctx.strokeStyle = `rgba(255, 36, 66, ${life * 0.9})`;
          ctx.lineWidth = Math.max(1, taper * 18);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          // Blazing white katana core
          ctx.strokeStyle = `rgba(255, 255, 255, ${life})`;
          ctx.lineWidth = Math.max(1, taper * 6.5);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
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
