import { ImpactEvent } from '../game/types';

interface ImpactFrameOverlayProps {
  event: ImpactEvent | null;
}

const STYLE_CONFIG: Record<
  ImpactEvent['style'],
  { bg: string; line: string; accent: string; text: string }
> = {
  solar_bw: { bg: '#0c0d12', line: '#fff7d6', accent: '#ffae2b', text: '#ffffff' },
  crimson_cyan: { bg: '#071c26', line: '#3cf2ff', accent: '#ff2442', text: '#ffffff' },
  purple_invert: { bg: '#120821', line: '#e0c3ff', accent: '#a84dff', text: '#ffffff' },
  fire_bw: { bg: '#140c0a', line: '#ffe899', accent: '#ff5d17', text: '#fff5d6' },
  shock_radial: { bg: '#0d1421', line: '#f0f7ff', accent: '#63a8ff', text: '#ffffff' },
  lightning_cyan: { bg: '#051526', line: '#80e5ff', accent: '#e8fbff', text: '#e8fbff' },
  wind_ink: { bg: '#f6f8fa', line: '#10141d', accent: '#26a9ff', text: '#10141d' },
  domain_black: { bg: '#05050a', line: '#c7d2fe', accent: '#4c46e5', text: '#ffffff' },
};

export function ImpactFrameOverlay({ event }: ImpactFrameOverlayProps) {
  if (!event) return null;

  const cfg = STYLE_CONFIG[event.style];

  return (
    <div key={event.id} className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Crisp manga impact frame (speed lines + kanji SFX) */}
      <div
        className="animate-impact absolute inset-0"
        style={{ backgroundColor: cfg.bg }}
      >
        <svg
          className="h-full w-full"
          viewBox="0 0 1280 720"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          {/* Radial speed lines bursting from impact center */}
          {Array.from({ length: 42 }).map((_, i) => {
            const angle = (i / 42) * Math.PI * 2;
            const inner = 130 + (i % 4) * 35;
            const outer = 980;
            const x1 = 640 + Math.cos(angle) * inner;
            const y1 = 360 + Math.sin(angle) * inner;
            const x2 = 640 + Math.cos(angle) * outer;
            const y2 = 360 + Math.sin(angle) * outer;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={i % 3 === 0 ? cfg.accent : cfg.line}
                strokeWidth={i % 5 === 0 ? 11 : i % 2 === 0 ? 5 : 2.5}
              />
            );
          })}
          {/* Bold central manga ring */}
          <circle
            cx="640"
            cy="360"
            r="165"
            fill="none"
            stroke={cfg.accent}
            strokeWidth="12"
            strokeDasharray="48 18"
          />
          <circle
            cx="640"
            cy="360"
            r="220"
            fill="none"
            stroke={cfg.line}
            strokeWidth="3"
          />
        </svg>

        {/* Bold Japanese Manga Onomatopoeia */}
        <div
          className="font-display absolute left-8 top-24 text-6xl font-extrabold italic tracking-tighter md:text-8xl"
          style={{
            color: cfg.text,
            textShadow: `6px 6px 0 ${cfg.accent}, -3px -3px 0 #000000`,
          }}
        >
          {event.kanji}
        </div>
      </div>

      {/* Clean voiced technique subtitle callout banner */}
      <div
        className="animate-callout absolute left-1/2 top-20 z-30 flex flex-col items-center px-5 py-2 comic-panel"
        style={{ borderColor: '#141923' }}
      >
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 border border-[#141923]"
            style={{ backgroundColor: event.accentColor }}
          />
          <span className="font-display text-sm font-extrabold tracking-tight text-[#141923] sm:text-base whitespace-nowrap">
            {event.spellNameUz}
          </span>
          <span className="text-xs font-medium text-[#4d5563]">·</span>
          <span className="text-xs font-semibold text-[#3f4756] whitespace-nowrap">
            {event.animeTitle}
          </span>
        </div>
        <div className="mt-0.5 text-xs italic text-[#2a3140] whitespace-nowrap">
          «{event.voiceLine}»
        </div>
      </div>
    </div>
  );
}
