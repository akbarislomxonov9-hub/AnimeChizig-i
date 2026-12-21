import { Camera, Play, RotateCw, Swords } from 'lucide-react';

interface EntryOverlayProps {
  onStartWithCamera: () => void;
  onStartDirect: () => void;
  onOpenArena?: () => void;
  arenaRoomCount?: number;
}

export function EntryOverlay({
  onStartWithCamera,
  onStartDirect,
  onOpenArena,
  arenaRoomCount = 0,
}: EntryOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="comic-panel w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-2 inline-block border-2 border-[#141923] bg-[#ffae2b] px-2.5 py-0.5 text-[11px] font-extrabold text-[#141923]">
          Anime 3D · Qo‘l Boshqaruvi
        </div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#141923] sm:text-4xl">
          Qo&apos;l Sehri
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#3a4252] sm:text-sm">
          Ulkan anime vodiyida qo‘l ishoralari bilan yuring, buriling, kesing, 🤙 ishora bilan teleport qiling va 16 ta qahramon sehrini ishlating.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onStartWithCamera}
            className="comic-btn flex w-full items-center justify-center gap-2 bg-[#1e6a45] px-4 py-3 text-sm font-extrabold text-white cursor-pointer"
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>Faqat qo‘l bilan boshlash (Kamera yashirin)</span>
          </button>

          <button
            type="button"
            onClick={onStartDirect}
            className="comic-btn flex w-full items-center justify-center gap-2 bg-[#141923] px-4 py-3 text-sm font-extrabold text-[#f8f6f0] cursor-pointer"
          >
            <Play className="h-4 w-4 shrink-0" />
            <span>O&apos;yinga kirish (Sichqoncha / Klaviatura)</span>
          </button>

          {onOpenArena && (
            <button
              type="button"
              onClick={onOpenArena}
              className="comic-btn flex w-full items-center justify-center gap-2 bg-[#dc2626] px-4 py-3 text-sm font-extrabold text-white cursor-pointer"
            >
              <Swords className="h-4 w-4 shrink-0" />
              <span>
                1 ga 1 Arena (Serverlar)
                {arenaRoomCount > 0 ? ` · ${arenaRoomCount}` : ''}
              </span>
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#4d5563]">
          <span>🤙 — Teleport</span>
          <span>·</span>
          <span>WASD — yurish</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <RotateCw className="h-3 w-3" />
            Avto-ekran tayyor
          </span>
        </div>
      </div>
    </div>
  );
}
