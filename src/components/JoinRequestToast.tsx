import { Check, Swords, X } from 'lucide-react';
import { FIGHTER_MAP, FIGHTERS } from '../game/fighters';
import { JoinRequest } from '../game/arenaTypes';

interface JoinRequestToastProps {
  request: JoinRequest | null;
  serverName: string;
  currentCount?: number;
  maxPlayers?: number;
  onAccept: () => void;
  onReject: () => void;
}

export function JoinRequestToast({
  request,
  serverName,
  currentCount,
  maxPlayers,
  onAccept,
  onReject,
}: JoinRequestToastProps) {
  if (!request) return null;
  const fighter = FIGHTER_MAP[request.guestFighterId] ?? FIGHTERS[0];

  return (
    <div className="fixed left-1/2 top-14 sm:top-16 z-[80] w-[min(420px,92vw)] -translate-x-1/2 animate-bounce-once">
      <div className="comic-panel border-[#b45309] bg-[#fff8e1] p-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
        <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wide text-[#b45309]">
          <span className="flex items-center gap-1.5 truncate">
            <span className="inline-block h-2 w-2 animate-ping rounded-full bg-[#dc2626]" />
            <Swords className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Kirish so‘rovi · {serverName}</span>
          </span>
          {typeof currentCount === 'number' && typeof maxPlayers === 'number' && (
            <span className="font-mono-num shrink-0 border border-[#b45309] bg-white px-1.5 py-0.5 text-[10px] font-black text-[#92400e]">
              {currentCount}/{maxPlayers}
            </span>
          )}
        </div>

        <p className="mt-1.5 font-display text-base font-extrabold text-[#141923]">
          «{request.guestName}» ({fighter.nameUz}) o‘yinga kirmoqchi!
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-[#475569]">
          «Ha» bossangiz qabul qilinadi va limit to‘lganda server avtomatik bloklanadi.
        </p>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onAccept}
            className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#16a34a] px-3 py-2 text-sm font-extrabold text-white cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>Ha (Qabul)</span>
          </button>
          <button
            type="button"
            onClick={onReject}
            className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#dc2626] px-3 py-2 text-sm font-extrabold text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>Yo‘q (Rad)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
