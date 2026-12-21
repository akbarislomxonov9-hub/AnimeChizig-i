import { Check, Swords, X } from 'lucide-react';
import { FIGHTER_MAP, FIGHTERS } from '../game/fighters';
import { JoinRequest } from '../game/arenaTypes';

interface JoinRequestToastProps {
  request: JoinRequest | null;
  serverName: string;
  onAccept: () => void;
  onReject: () => void;
}

export function JoinRequestToast({
  request,
  serverName,
  onAccept,
  onReject,
}: JoinRequestToastProps) {
  if (!request) return null;
  const fighter = FIGHTER_MAP[request.guestFighterId] ?? FIGHTERS[0];

  return (
    <div className="fixed left-1/2 top-16 z-[60] w-[min(420px,92vw)] -translate-x-1/2">
      <div className="comic-panel bg-[#fff8e1] p-4">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#b45309]">
          <Swords className="h-4 w-4" />
          <span>Kirish so‘rovi · {serverName}</span>
        </div>

        <p className="mt-1.5 font-display text-base font-extrabold text-[#141923]">
          «{request.guestName}» ({fighter.nameUz}) kirmoqchi!
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-[#475569]">
          «Ha» bossangiz, 1 ga 1 arena boshlanadi va server bloklanadi.
        </p>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onAccept}
            className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#16a34a] px-3 py-2 text-sm font-extrabold text-white cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>Ha</span>
          </button>
          <button
            type="button"
            onClick={onReject}
            className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#dc2626] px-3 py-2 text-sm font-extrabold text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>Yo‘q</span>
          </button>
        </div>
      </div>
    </div>
  );
}
