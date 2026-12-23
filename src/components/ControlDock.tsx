import { useEffect, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  HelpCircle,
  RotateCcw,
  RotateCw,
  Scissors,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { SPELLS, SPELL_MAP } from '../game/spells';
import { CameraViewMode, HudSnapshot, SpellId, TeleportLandmark } from '../game/types';
import { TeleportMapModal } from './TeleportMapModal';

interface ControlDockProps {
  hud: HudSnapshot;
  cameraOpen: boolean;
  audioOn: boolean;
  viewMode: CameraViewMode;
  landmarks: TeleportLandmark[];
  onToggleCamera: () => void;
  onToggleAudio: () => void;
  onToggleSlashMode: () => void;
  onToggleFlightMode: () => void;
  onAdjustAltitude: (delta: number) => void;
  onToggleTeleportMode: () => void;
  onTeleportToCoords: (x: number, z: number, label?: string) => void;
  onOpenArena: () => void;
  arenaRoomCount: number;
  onToggleAutoRotate: () => void;
  onCycleView: () => void;
  onReset: () => void;
  onSelectSpell: (id: SpellId) => void;
  onTriggerSpell: (id: SpellId) => void;
}

export function ControlDock({
  hud,
  cameraOpen,
  audioOn,
  viewMode,
  landmarks,
  onToggleCamera,
  onToggleAudio,
  onToggleSlashMode,
  onToggleFlightMode,
  onAdjustAltitude,
  onToggleTeleportMode,
  onTeleportToCoords,
  onOpenArena,
  arenaRoomCount,
  onToggleAutoRotate,
  onCycleView,
  onReset,
  onSelectSpell,
  onTriggerSpell,
}: ControlDockProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showTeleportMenu, setShowTeleportMenu] = useState(false);
  const [spellTab, setSpellTab] = useState<'all' | 'anime' | 'marvel'>('all');

  const visibleSpells =
    spellTab === 'marvel'
      ? SPELLS.filter((s) => s.id.startsWith('marvel_'))
      : spellTab === 'anime'
        ? SPELLS.filter((s) => !s.id.startsWith('marvel_'))
        : SPELLS;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') setDockCollapsed((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const chargingSpell = hud.chargingSpellId ? SPELL_MAP[hud.chargingSpellId] : null;
  const activeSpell = SPELL_MAP[hud.activeSpellId];

  const viewLabel =
    viewMode === 'valley'
      ? 'Vodiy'
      : viewMode === 'aerial'
        ? 'Yuqori'
        : 'Yo‘l';

  return (
    <>
      {/* Minimal Top HUD Strip */}
      <header className="pointer-events-none fixed left-0 right-0 top-0 z-30 flex items-center justify-between gap-2 px-2.5 py-2.5 sm:px-4 sm:py-3">
        {/* Title + Unboxed Destruction Counter */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 comic-panel px-2.5 py-1.5 sm:px-3.5">
          <h1 className="font-display text-sm font-extrabold tracking-tight text-[#141923] whitespace-nowrap sm:text-base">
            Qo&apos;l Sehri
          </h1>
          <span className="text-[#8a909b]" aria-hidden="true">
            |
          </span>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#2a3140] whitespace-nowrap sm:text-xs">
            <span className="hidden sm:inline">Vayron:</span>
            <span className="font-mono-num font-bold text-[#141923]">
              {hud.destructionPct}%
            </span>
          </div>
          <span className="hidden text-[#8a909b] md:inline" aria-hidden="true">
            ·
          </span>
          <div className="hidden items-center gap-1 text-xs font-semibold text-[#2a3140] md:flex whitespace-nowrap">
            <span className="font-mono-num font-bold text-[#141923]">
              {hud.destroyedCount}/{hud.totalBuildings}
            </span>
            <span>bino</span>
          </div>
          <span className="hidden text-[#8a909b] lg:inline" aria-hidden="true">
            ·
          </span>
          <div className="hidden items-center gap-1 text-xs font-semibold text-[#2a3140] lg:flex whitespace-nowrap">
            <span className="font-mono-num font-bold text-[#141923]">
              {hud.slicedCliffs}/{hud.totalCliffs}
            </span>
            <span>tog&apos;</span>
          </div>
          <span className="hidden text-[#8a909b] xl:inline" aria-hidden="true">
            ·
          </span>
          <div className="hidden items-center gap-1 text-xs font-semibold text-[#2a3140] xl:flex whitespace-nowrap">
            <span className="font-mono-num font-bold text-[#141923]">
              {hud.scatteredEntities}/{hud.totalEntities}
            </span>
            <span>tirik</span>
          </div>
        </div>

        {/* Compact Action Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleCamera}
            className={`comic-btn flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer sm:px-3 sm:text-xs ${
              cameraOpen
                ? 'bg-[#1e6a45] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
          >
            <Camera className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{cameraOpen ? 'Kamera faol' : 'Kamera'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSlashMode}
            className={`comic-btn flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer sm:px-3 sm:text-xs ${
              hud.slashMode
                ? 'bg-[#c92a2a] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
            title="Kesish rejimini yoqish (X) — yoqilgach chiziq tortib kesing"
          >
            <Scissors className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">Kesish</span>
          </button>

          <button
            type="button"
            onClick={onToggleFlightMode}
            className={`comic-btn flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer sm:px-3 sm:text-xs ${
              hud.isFlying
                ? 'bg-[#0284c7] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
            title="Osmonda uchish (=) — Space ko‘tarilish, Ctrl tushish"
          >
            <span aria-hidden="true">🪽</span>
            <span className="hidden md:inline">{hud.isFlying ? 'Uchyapti' : 'Uchish'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenArena}
            className="comic-btn flex items-center gap-1 bg-[#dc2626] px-2.5 py-1.5 text-[11px] font-extrabold text-white whitespace-nowrap cursor-pointer sm:px-3 sm:text-xs"
            title="1 ga 1 serverlar va jang"
          >
            <Swords className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">1 ga 1</span>
            {arenaRoomCount > 0 && (
              <span className="font-mono-num bg-white px-1 text-[10px] font-black text-[#991b1b]">
                {arenaRoomCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowTeleportMenu(true)}
            className={`comic-btn flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer sm:px-3 sm:text-xs ${
              hud.teleportMode || showTeleportMenu
                ? 'bg-[#0284c7] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
            title="Teleport joyini tanlash (T)"
          >
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">Teleport</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoRotate}
            className={`comic-btn flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer sm:px-2.5 sm:text-xs ${
              hud.autoRotate
                ? 'bg-[#141923] text-[#f8f6f0]'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
            title="Avtomatik aylantirish"
            aria-label="Avtomatik aylantirish"
          >
            <RotateCw className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden lg:inline">Avto</span>
          </button>

          <button
            type="button"
            onClick={onCycleView}
            className="comic-btn hidden items-center gap-1.5 bg-[#f8f6f0] px-2.5 py-1.5 text-xs font-bold text-[#141923] whitespace-nowrap sm:flex cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span>{viewLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            className="comic-btn flex items-center justify-center bg-[#f8f6f0] p-1.5 text-[#141923] cursor-pointer"
            aria-label={audioOn ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
          >
            {audioOn ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#b42318]" />
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="comic-btn flex items-center gap-1 bg-[#f8f6f0] p-1.5 text-xs font-bold text-[#141923] whitespace-nowrap sm:px-2.5 cursor-pointer"
            title="Qishloqni qayta tiklash"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden lg:inline">Tiklash</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="comic-btn flex items-center justify-center bg-[#f8f6f0] p-1.5 text-[#141923] cursor-pointer"
            aria-label="Qo‘llanma"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Fast 1-click top Teleport Zone Strip */}
      <div className="pointer-events-none fixed left-1/2 top-[52px] z-20 hidden -translate-x-1/2 items-center gap-1 sm:flex">
        <div className="pointer-events-auto flex max-w-[92vw] items-center gap-1 overflow-x-auto no-scrollbar border-2 border-[#141923] bg-[#f8f6f0]/92 px-1.5 py-0.5 shadow-[2px_2px_0_#141923]">
          <button
            type="button"
            onClick={() => setShowTeleportMenu(true)}
            className="shrink-0 bg-[#0284c7] px-2 py-0.5 text-[10px] font-extrabold text-white cursor-pointer whitespace-nowrap"
          >
            🗺️ Xarita
          </button>
          {landmarks.map((lm) => (
            <button
              key={lm.id}
              type="button"
              onClick={() => onTeleportToCoords(lm.x, lm.z, lm.nameUz)}
              className="shrink-0 border border-[#141923]/30 bg-white px-2 py-0.5 text-[10px] font-bold text-[#141923] hover:bg-[#e0f2fe] cursor-pointer whitespace-nowrap"
              title={`Darhol teleport: ${lm.nameUz}`}
            >
              {lm.nameUz}
            </button>
          ))}
        </div>
      </div>

      {/* Giant Sphere Charge Progress Bar (grows up to 500% while held!) */}
      {chargingSpell && hud.chargeProgress > 0.02 && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 w-[min(390px,86vw)] -translate-x-1/2">
          <div className="comic-panel px-3 py-1.5">
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#141923]">
              <span className="truncate">
                {chargingSpell.nameUz} — qo&apos;yib yubormang, shar o&apos;smoqda!
              </span>
              <span className="font-mono-num">
                {Math.round(hud.chargePower * 100)}%
              </span>
            </div>
            <div className="h-3 w-full border border-[#141923] bg-[#d8d3c8]">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.min(100, Math.round((hud.chargePower / 5) * 100))}%`,
                  backgroundColor: chargingSpell.primaryColor,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Subtle Center Aim Crosshair */}
      <div
        className="pointer-events-none fixed left-1/2 top-1/2 z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 opacity-50"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-white shadow-[0_0_2px_#000]" />
        <div className="absolute left-0 top-1/2 h-[2px] w-full -translate-y-1/2 bg-white shadow-[0_0_2px_#000]" />
      </div>

      {/* Floating Altitude Controls while Flying */}
      {hud.isFlying && (
        <div className="fixed right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2">
          <button
            type="button"
            onClick={() => onAdjustAltitude(24)}
            className="comic-btn flex items-center gap-1 bg-[#0284c7] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
            title="Yuqoriga ko‘tarilish (Space)"
          >
            <span>↑</span>
            <span>Yuqoriga</span>
          </button>
          <button
            type="button"
            onClick={() => onAdjustAltitude(-24)}
            className="comic-btn flex items-center gap-1 bg-[#f8f6f0] px-3 py-2 text-xs font-extrabold text-[#141923] cursor-pointer"
            title="Pastga tushish (Ctrl)"
          >
            <span>↓</span>
            <span>Pastga</span>
          </button>
        </div>
      )}

      {/* Collapsible Bottom Dock with ALL 44 Spells + Anime / Marvel filter tabs */}
      <div
        className={`fixed bottom-0 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1 border-2 border-b-0 border-[#141923] bg-[#f8f6f0] px-3 py-1 text-[11px] font-bold text-[#141923] cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>{SPELLS.length} sehrni ochish</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>
                  {hud.teleportMode
                    ? 'Istalgan joyga chap bosing — Teleportatsiya!'
                    : hud.slashMode
                      ? 'Kesish faol: chap tugma bilan torting · o‘ng tugma — burilish'
                      : hud.isFlying
                        ? 'Uchish faol: WASD — uchish · Space — yuqoriga · Ctrl — pastga'
                        : `${activeSpell.nameUz}: ${activeSpell.descriptionUz}`}{' '}
                  · (H)
                </span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: `Barchasi (${SPELLS.length})` },
                  { id: 'anime', label: 'Anime' },
                  { id: 'marvel', label: 'Marvel (12)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSpellTab(tab.id)}
                  className={`border-2 border-b-0 border-[#141923] px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap ${
                    spellTab === tab.id
                      ? tab.id === 'marvel'
                        ? 'bg-[#dc2626] text-white'
                        : 'bg-[#141923] text-white'
                      : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#efeadd]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="comic-panel mb-2.5 flex max-w-[97vw] items-center gap-1.5 overflow-x-auto no-scrollbar px-2 py-1.5">
          {visibleSpells.map((spell) => {
            const isActive =
              (spell.id === 'flight_mode' && hud.isFlying) ||
              (spell.id === hud.activeSpellId && !hud.slashMode);
            return (
              <button
                key={spell.id}
                type="button"
                onClick={() => {
                  if (spell.id === 'flight_mode') {
                    onToggleFlightMode();
                  } else {
                    onSelectSpell(spell.id);
                  }
                }}
                onDoubleClick={() => {
                  if (spell.id !== 'flight_mode') onTriggerSpell(spell.id);
                }}
                className={`comic-btn flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-left cursor-pointer ${
                  isActive
                    ? spell.id.startsWith('marvel_')
                      ? 'bg-[#b91c1c] text-white'
                      : spell.id === 'flight_mode'
                        ? 'bg-[#0284c7] text-white'
                        : 'bg-[#141923] text-[#f8f6f0]'
                    : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#efeadd]'
                }`}
                title={`${spell.nameUz} — ${spell.gestureNameUz}`}
              >
                <span
                  className="inline-block h-3 w-3 shrink-0 border border-[#141923]"
                  style={{ backgroundColor: spell.primaryColor }}
                />
                <div className="flex flex-col leading-none">
                  <span className="text-[11px] font-extrabold whitespace-nowrap">
                    {spell.key}. {spell.nameUz}
                  </span>
                  <span
                    className={`mt-0.5 text-[9px] whitespace-nowrap ${
                      isActive ? 'text-white/85' : 'text-[#555e6f]'
                    }`}
                  >
                    {spell.gestureShort}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hand Gesture & Walking Guide Modal */}
      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="comic-panel max-h-[85vh] w-full max-w-2xl overflow-y-auto p-5">
            <div className="flex items-center justify-between border-b-2 border-[#141923] pb-3">
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#141923]">
                  Boshqaruv, uchish, anime va 12 Marvel qahramoni ({SPELLS.length} sehr)
                </h2>
                <p className="text-xs text-[#4d5563]">
                  Sichqonchaning o‘ng tugmasini bosib sursangiz kamera buriladi (o‘ngga/chapga). Chap tugma bilan o‘q / sehr otiladi — bosib tursangiz 500% gacha o‘sadi! Kesish uchun avval yuqoridagi «Kesish» tugmasini bosing (X). «Uchish» tugmasi (=) bilan osmonda erkin uching!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="comic-btn bg-[#f8f6f0] p-1.5 text-[#141923] cursor-pointer"
                aria-label="Yopish"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 border-2 border-[#141923] bg-[#efeadd] px-3 py-2 text-xs font-semibold text-[#141923]">
              Klaviatura: WASD / ↑↓ — yurish/uchish · = — Uchish · Space (uchganda) / Ctrl — ko‘tarilish/tushish · Q/E — burilish · Shift — tezlashtirish · T — teleport · X — kesish · R — tiklash
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SPELLS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectSpell(s.id);
                    setShowGuide(false);
                    onTriggerSpell(s.id);
                  }}
                  className="flex items-start justify-between gap-2 border-2 border-[#141923] bg-white p-3 text-left transition-colors hover:bg-[#f2ede0] cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 shrink-0 border border-[#141923]"
                        style={{ backgroundColor: s.primaryColor }}
                      />
                      <span className="font-display text-sm font-extrabold text-[#141923]">
                        {s.key}. {s.nameUz}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-[#1e293b]">
                      {s.descriptionUz}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#2a3140]">
                      Ishora: {s.gestureNameUz}
                    </p>
                    <p className="mt-0.5 text-[11px] italic text-[#555e6f]">
                      Ovoz: «{s.voiceLine}»
                    </p>
                  </div>
                  <span className="font-display shrink-0 text-sm font-extrabold text-[#141923]">
                    {s.kanji}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Interactive Valley Teleport Destination Picker */}
      <TeleportMapModal
        open={showTeleportMenu}
        playerX={hud.playerX}
        playerZ={hud.playerZ}
        playerYaw={hud.playerYaw}
        landmarks={landmarks}
        teleportMode={hud.teleportMode}
        onClose={() => setShowTeleportMenu(false)}
        onSelectSpot={onTeleportToCoords}
        onEnableAimMode={() => {
          if (!hud.teleportMode) onToggleTeleportMode();
        }}
      />
    </>
  );
}
