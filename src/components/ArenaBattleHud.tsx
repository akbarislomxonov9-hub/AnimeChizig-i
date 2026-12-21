import { Lock, LogOut, RotateCcw, Trophy } from 'lucide-react';
import { FIGHTER_MAP, FIGHTERS } from '../game/fighters';
import { MatchRoomState } from '../game/arenaTypes';

interface ArenaBattleHudProps {
  room: MatchRoomState;
  myClientId: string;
  onRematch: () => void;
  onLeave: () => void;
}

export function ArenaBattleHud({
  room,
  myClientId,
  onRematch,
  onLeave,
}: ArenaBattleHudProps) {
  if (!room.guest) return null;

  const isHost = room.host.id === myClientId;
  const me = isHost ? room.host : room.guest;
  const opp = isHost ? room.guest : room.host;
  const myFighter = FIGHTER_MAP[me.fighterId] ?? FIGHTERS[0];
  const oppFighter = FIGHTER_MAP[opp.fighterId] ?? FIGHTERS[0];

  const myPct = Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100));
  const oppPct = Math.max(0, Math.min(100, (opp.hp / opp.maxHp) * 100));
  const finished = room.status === 'finished';
  const iWon = finished && room.winnerId === myClientId;

  return (
    <>
      {/* Top 1v1 Fighter Health Bars */}
      <div className="pointer-events-none fixed left-1/2 top-14 z-30 flex w-[min(680px,95vw)] -translate-x-1/2 flex-col gap-1.5 sm:top-16">
        <div className="comic-panel flex items-center gap-2 px-3 py-2 sm:gap-3">
          {/* Player */}
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#141923]">
              <span className="truncate">
                {me.name} · {myFighter.nameUz}
              </span>
              <span className="font-mono-num shrink-0">
                {me.hp}/{me.maxHp}
              </span>
            </div>
            <div className="h-3.5 w-full border-2 border-[#141923] bg-[#d8d3c8]">
              <div
                className="h-full transition-[width] duration-150"
                style={{ width: `${myPct}%`, backgroundColor: myFighter.color }}
              />
            </div>
          </div>

          {/* Locked Server VS Badge */}
          <div className="flex shrink-0 flex-col items-center px-1">
            <span className="font-display text-sm font-black text-[#dc2626]">VS</span>
            <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#475569]">
              <Lock className="h-2.5 w-2.5" />
              Blok
            </span>
          </div>

          {/* Opponent */}
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#141923]">
              <span className="font-mono-num shrink-0">
                {opp.hp}/{opp.maxHp}
              </span>
              <span className="truncate">
                {opp.name} · {oppFighter.nameUz}
              </span>
            </div>
            <div className="h-3.5 w-full border-2 border-[#141923] bg-[#d8d3c8]">
              <div
                className="ml-auto h-full transition-[width] duration-150"
                style={{ width: `${oppPct}%`, backgroundColor: oppFighter.color }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="pointer-events-auto comic-btn shrink-0 bg-[#fee2e2] p-1.5 text-[#991b1b] cursor-pointer"
            title="Arenadan chiqish"
            aria-label="Arenadan chiqish"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Match Finished Victory / Defeat Overlay */}
      {finished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="comic-panel w-full max-w-sm p-6 text-center">
            <Trophy
              className={`mx-auto h-10 w-10 ${iWon ? 'text-[#f59e0b]' : 'text-[#64748b]'}`}
            />
            <h2 className="mt-2 font-display text-2xl font-black text-[#141923]">
              {iWon ? 'G‘alaba!' : 'Mag‘lubiyat'}
            </h2>
            <p className="mt-1 text-sm font-bold text-[#475569]">
              G‘olib: <strong className="text-[#141923]">{room.winnerName}</strong>
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onRematch}
                className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#1e6a45] px-3 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Qayta jang</span>
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#141923] px-3 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Chiqish</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
