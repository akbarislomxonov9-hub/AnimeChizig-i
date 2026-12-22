import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SPELLS } from '../game/spells';
import { HudSnapshot } from '../game/types';

interface MobileGestureGuideProps {
  hud: HudSnapshot;
}

const CORE_GESTURES = [
  { icon: '↑', label: 'Qo‘l yuqori', action: 'Oldinga yurish' },
  { icon: '↓', label: 'Qo‘l pastda', action: 'Orqaga yurish' },
  { icon: '← →', label: 'Chetga', action: 'Chap / o‘ngga burilish' },
  { icon: '⚡', label: 'Tez silkitish', action: 'Katana bilan kesish' },
  { icon: '🤙', label: 'Bosh + Jimjiloq', action: 'Teleport (oching → uchish!)' },
  { icon: '✋', label: 'Ushlab turish', action: 'Ulkan shar (500% gacha)' },
];

export function MobileGestureGuide({ hud }: MobileGestureGuideProps) {
  const [open, setOpen] = useState(true);

  return (
    <aside className="fixed bottom-2 right-0 top-2 z-30 flex items-start pointer-events-none">
      {/* Slim edge toggle handle */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto mt-10 flex items-center gap-0.5 border-2 border-r-0 border-[#141923] bg-[#f8f6f0] px-1.5 py-2.5 text-[10px] font-extrabold text-[#141923] cursor-pointer"
        aria-label={open ? 'Qo‘llanmani yopish' : 'Ishora qo‘llanmasi'}
      >
        {open ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronLeft className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Compact side gesture guide card */}
      {open && (
        <div className="pointer-events-auto comic-panel flex max-h-full w-[178px] flex-col overflow-hidden border-r-0 bg-[#f8f6f0]/95">
          {/* Live hand status strip (no buttons!) */}
          <div
            className={`border-b-2 border-[#141923] px-2 py-1.5 ${
              hud.teleportAiming
                ? 'bg-[#0284c7] text-white'
                : hud.handControlActive
                  ? 'bg-[#1e6a45] text-white'
                  : 'bg-[#141923] text-[#f8f6f0]'
            }`}
          >
            <div className="text-[10px] font-extrabold leading-tight truncate">
              {hud.handGestureLabel}
            </div>
            <div className="text-[9px] opacity-90 truncate">
              {hud.handStatusText}
            </div>
          </div>

          <div className="overflow-y-auto px-2 py-1.5 text-[10px] leading-tight">
            <div className="mb-1 font-display text-[10px] font-extrabold uppercase tracking-wide text-[#141923]">
              Boshqarish ishoralari
            </div>

            <div className="flex flex-col gap-1">
              {CORE_GESTURES.map((g) => {
                const isTeleportRow = g.icon === '🤙';
                return (
                  <div
                    key={g.label}
                    className={`flex items-start gap-1.5 border border-[#141923]/30 px-1.5 py-1 ${
                      isTeleportRow && hud.teleportAiming
                        ? 'border-[#0284c7] bg-[#e0f2fe] text-[#0c4a6e]'
                        : 'bg-white text-[#141923]'
                    }`}
                  >
                    <span className="shrink-0 font-extrabold text-[11px] leading-none">
                      {g.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{g.label}</div>
                      <div className="text-[9px] text-[#475569] leading-tight">
                        {g.action}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mb-1 mt-2 border-t border-[#141923]/25 pt-1.5 font-display text-[10px] font-extrabold uppercase tracking-wide text-[#141923]">
              31 sehr va tushuntirish
            </div>

            <div className="flex flex-col gap-1">
              {SPELLS.map((s) => {
                const active = hud.activeSpellId === s.id && !hud.teleportAiming;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center gap-1.5 border px-1.5 py-1 ${
                      active
                        ? 'border-[#141923] bg-[#141923] text-[#f8f6f0]'
                        : 'border-[#141923]/25 bg-white text-[#141923]'
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 border border-[#141923]"
                      style={{ backgroundColor: s.primaryColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-extrabold leading-tight">
                        {s.nameUz}
                      </div>
                      <div
                        className={`truncate text-[8.5px] font-semibold ${
                          active ? 'text-[#cbd2df]' : 'text-[#555e6f]'
                        }`}
                      >
                        {s.gestureShort}
                      </div>
                      <div
                        className={`mt-0.5 text-[8px] leading-snug ${
                          active ? 'text-[#e2e8f0]' : 'text-[#475569]'
                        }`}
                      >
                        {s.descriptionUz}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
