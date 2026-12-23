import { useState } from 'react';
import { Lock, Plus, RefreshCw, Swords, Users, X } from 'lucide-react';
import {
  CharacterAppearance,
  FIGHTER_MAP,
  FIGHTERS,
} from '../game/fighters';
import { MatchRoomState, MatchRoomSummary } from '../game/arenaTypes';
import { CharacterEditorPanel } from './CharacterEditorPanel';

interface ArenaLobbyModalProps {
  open: boolean;
  connected: boolean;
  rooms: MatchRoomSummary[];
  currentRoom: MatchRoomState | null;
  myClientId: string | null;
  statusMessage: string | null;
  allBlocked: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onToggleBlockAll: () => void;
  onCreateRoom: (
    serverName: string,
    hostName: string,
    fighterId: string,
    appearance: CharacterAppearance,
    maxPlayers: number,
  ) => void;
  onRequestJoin: (
    roomId: string,
    guestName: string,
    fighterId: string,
    appearance: CharacterAppearance,
  ) => void;
  onCancelJoin: (roomId: string) => void;
  onLeaveRoom: (roomId: string) => void;
}

export function ArenaLobbyModal({
  open,
  connected,
  rooms,
  currentRoom,
  myClientId,
  statusMessage,
  allBlocked,
  onClose,
  onRefresh,
  onToggleBlockAll,
  onCreateRoom,
  onRequestJoin,
  onCancelJoin,
  onLeaveRoom,
}: ArenaLobbyModalProps) {
  const [tab, setTab] = useState<'list' | 'create'>('list');
  const [serverName, setServerName] = useState('Kuchlilar Arenasi');
  const [playerName, setPlayerName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [selectedFighter, setSelectedFighter] = useState(FIGHTERS[0].id);
  const [appearance, setAppearance] = useState<CharacterAppearance>({
    ...FIGHTERS[0].defaultAppearance,
  });
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  if (!open) return null;

  const currentFighterDef = FIGHTER_MAP[selectedFighter] ?? FIGHTERS[0];

  const handleSelectFighter = (fighterId: string) => {
    setSelectedFighter(fighterId);
    const f = FIGHTER_MAP[fighterId] ?? FIGHTERS[0];
    setAppearance({ ...f.defaultAppearance });
  };

  const isHostWaiting =
    currentRoom && currentRoom.host.id === myClientId && currentRoom.status !== 'locked';
  const isGuestWaiting =
    currentRoom &&
    currentRoom.pendingRequest?.guestId === myClientId &&
    currentRoom.status === 'pending';

  const handleCreate = () => {
    const cleanName = playerName.trim() || 'Jangchi 1';
    const cleanSrv = serverName.trim() || `${cleanName} serveri`;
    onCreateRoom(cleanSrv, cleanName, selectedFighter, appearance, maxPlayers);
    setTab('list');
  };

  const handleConfirmJoin = () => {
    if (!joiningRoomId) return;
    const cleanName = playerName.trim() || 'Jangchi 2';
    onRequestJoin(joiningRoomId, cleanName, selectedFighter, appearance);
    setJoiningRoomId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
      <div className="comic-panel flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden p-4 sm:p-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#141923] pb-2.5">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-[#dc2626]" />
            <h2 className="font-display text-lg font-extrabold text-[#141923]">
              1 ga 1 Serverlar
            </h2>
            <span
              className={`border border-[#141923] px-1.5 py-0.5 text-[10px] font-bold ${
                connected ? 'bg-[#dcfce7] text-[#166534]' : 'bg-[#fee2e2] text-[#991b1b]'
              }`}
            >
              {connected ? 'Onlayn' : 'Ulanmoqda...'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleBlockAll}
              className={`comic-btn flex items-center gap-1 px-2 py-1 text-[10px] font-extrabold whitespace-nowrap cursor-pointer ${
                allBlocked
                  ? 'bg-[#16a34a] text-white'
                  : 'bg-[#dc2626] text-white'
              }`}
              title={
                allBlocked
                  ? 'Barcha serverlarni qayta ochish'
                  : 'Barcha serverlarni bir zarbada yopish va bloklash'
              }
            >
              <Lock className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline">
                {allBlocked ? 'Serverlarni ochish' : 'Barcha serverlarni bloklash'}
              </span>
              <span className="sm:hidden">
                {allBlocked ? 'Ochish' : 'Bloklash'}
              </span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="comic-btn bg-[#f8f6f0] p-1.5 text-[#141923] cursor-pointer"
              title="Yangilash"
              aria-label="Serverlarni yangilash"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="comic-btn bg-[#f8f6f0] p-1.5 text-[#141923] cursor-pointer"
              aria-label="Yopish"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Global blocked warning banner */}
        {allBlocked && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-2 border-[#991b1b] bg-[#fee2e2] px-3 py-2 text-xs font-extrabold text-[#991b1b]">
            <span className="flex items-center gap-1.5">
              <Lock className="h-4 w-4 shrink-0" />
              Barcha serverlar bloklangan va yopib qo‘yilgan!
            </span>
          </div>
        )}

        {/* Status banner */}
        {statusMessage && (
          <div className="mt-2.5 border-2 border-[#141923] bg-[#fef3c7] px-3 py-1.5 text-xs font-bold text-[#92400e]">
            {statusMessage}
          </div>
        )}

        {/* Active waiting states */}
        {isHostWaiting && currentRoom && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-2 border-[#141923] bg-[#e0f2fe] px-3 py-2 text-xs font-bold text-[#0c4a6e]">
            <span>
              Serveringiz ochiq: <strong>{currentRoom.serverName}</strong> — raqib so‘rovi kutilmoqda...
            </span>
            <button
              type="button"
              onClick={() => onLeaveRoom(currentRoom.id)}
              className="comic-btn bg-[#fee2e2] px-2.5 py-1 text-[11px] font-extrabold text-[#991b1b] cursor-pointer"
            >
              Yopish
            </button>
          </div>
        )}

        {isGuestWaiting && currentRoom && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-2 border-[#141923] bg-[#e0f2fe] px-3 py-2 text-xs font-bold text-[#0c4a6e]">
            <span>
              <strong>{currentRoom.host.name}</strong> dan javob kutilmoqda (Ha / Yo‘q)...
            </span>
            <button
              type="button"
              onClick={() => onCancelJoin(currentRoom.id)}
              className="comic-btn bg-[#fee2e2] px-2.5 py-1 text-[11px] font-extrabold text-[#991b1b] cursor-pointer"
            >
              Bekor
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('list');
              setJoiningRoomId(null);
            }}
            className={`comic-btn flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-extrabold cursor-pointer ${
              tab === 'list' ? 'bg-[#141923] text-[#f8f6f0]' : 'bg-[#f8f6f0] text-[#141923]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Barcha serverlar ({rooms.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setJoiningRoomId(null);
            }}
            className={`comic-btn flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-extrabold cursor-pointer ${
              tab === 'create' ? 'bg-[#1e6a45] text-white' : 'bg-[#f8f6f0] text-[#141923]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Server yaratish</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="mt-3 flex-1 overflow-y-auto pr-0.5">
          {tab === 'list' && !joiningRoomId && (
            <div className="flex flex-col gap-2">
              {rooms.length === 0 ? (
                <div className="border-2 border-dashed border-[#141923]/30 bg-white p-6 text-center text-xs font-semibold text-[#475569]">
                  Hozircha serverlar yo‘q. <strong>«Server yaratish»</strong> bo‘limidan o‘zingizning 1 ga 1 serveringizni oching!
                </div>
              ) : (
                rooms.map((room) => {
                  const hostFighter = FIGHTER_MAP[room.hostFighterId] ?? FIGHTERS[0];
                  const isFull = room.playerCount >= room.maxPlayers;
                  const isLocked = allBlocked || isFull || room.status === 'finished';
                  const isPending = room.status === 'pending';
                  const isMine = currentRoom?.id === room.id;
                  return (
                    <div
                      key={room.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#141923] bg-white p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 shrink-0 border border-[#141923]"
                            style={{ backgroundColor: hostFighter.color }}
                          />
                          <span className="font-display text-sm font-extrabold text-[#141923] truncate">
                            {room.serverName}
                          </span>
                          {isLocked ? (
                            <span className="inline-flex items-center gap-0.5 border border-[#141923] bg-[#fee2e2] px-1.5 py-0.5 text-[10px] font-extrabold text-[#991b1b]">
                              <Lock className="h-2.5 w-2.5" />
                              {isFull ? 'To‘lgan' : 'Bloklangan'}
                            </span>
                          ) : isPending ? (
                            <span className="border border-[#141923] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#92400e]">
                              Kutilmoqda
                            </span>
                          ) : (
                            <span className="border border-[#141923] bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#166534]">
                              Ochiq
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-[#475569]">
                          Egasi: <strong className="text-[#141923]">{room.hostName}</strong> ({hostFighter.nameUz}) ·{' '}
                          <span className="font-mono-num font-bold text-[#141923]">
                            {room.playerCount}/{room.maxPlayers} kishi
                          </span>
                        </div>
                      </div>

                      {!isMine && !isLocked && !isPending && (
                        <button
                          type="button"
                          disabled={!connected}
                          onClick={() => setJoiningRoomId(room.id)}
                          className="comic-btn bg-[#0284c7] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
                        >
                          Tanlash
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Join form: enter name & choose 1v1 fighter */}
          {tab === 'list' && joiningRoomId && (
            <div className="border-2 border-[#141923] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-sm font-extrabold text-[#141923]">
                  Nom kiriting va jangchi tanlang
                </h3>
                <button
                  type="button"
                  onClick={() => setJoiningRoomId(null)}
                  className="text-xs font-bold text-[#475569] underline cursor-pointer"
                >
                  Orqaga
                </button>
              </div>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ismingiz (masalan: Ali)"
                maxLength={20}
                className="w-full border-2 border-[#141923] bg-[#fdfbf6] px-3 py-2 text-sm font-bold text-[#141923] outline-none"
              />
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FIGHTERS.map((f) => {
                  const active = selectedFighter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFighter(f.id)}
                      className={`border-2 border-[#141923] p-2 text-left transition-colors cursor-pointer ${
                        active ? 'bg-[#141923] text-[#f8f6f0]' : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#efeadd]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 shrink-0 border border-[#141923]"
                          style={{ backgroundColor: f.color }}
                        />
                        <span className="truncate text-xs font-extrabold">{f.nameUz}</span>
                      </div>
                      <div className={`mt-1 text-[10px] ${active ? 'text-[#cbd2df]' : 'text-[#555e6f]'}`}>
                        HP {f.maxHp} · Zarba {f.attackDmg}
                      </div>
                    </button>
                  );
                })}
              </div>

              <CharacterEditorPanel
                fighter={currentFighterDef}
                appearance={appearance}
                onChange={setAppearance}
              />

              <button
                type="button"
                onClick={handleConfirmJoin}
                className="comic-btn mt-3 flex w-full items-center justify-center gap-2 bg-[#0284c7] px-4 py-2.5 text-sm font-extrabold text-white cursor-pointer"
              >
                <Swords className="h-4 w-4" />
                <span>Kirish so‘rovi yuborish</span>
              </button>
            </div>
          )}

          {/* Create Server tab */}
          {tab === 'create' && (
            <div className="border-2 border-[#141923] bg-white p-3.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold text-[#141923]">
                    Server nomi
                  </label>
                  <input
                    type="text"
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    placeholder="Masalan: Toshkent Arenasi"
                    maxLength={32}
                    className="w-full border-2 border-[#141923] bg-[#fdfbf6] px-3 py-2 text-sm font-bold text-[#141923] outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-extrabold text-[#141923]">
                    Ismingiz
                  </label>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Masalan: Aziz"
                    maxLength={20}
                    className="w-full border-2 border-[#141923] bg-[#fdfbf6] px-3 py-2 text-sm font-bold text-[#141923] outline-none"
                  />
                </div>
              </div>

              {/* Configurable Max Players Limit */}
              <div className="mt-3">
                <label className="mb-1 block text-[11px] font-extrabold text-[#141923]">
                  Nechta odam kira olsin? (maksimal o‘yinchilar)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[2, 3, 4, 6, 8, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxPlayers(num)}
                      className={`comic-btn px-3 py-1 text-xs font-extrabold cursor-pointer ${
                        maxPlayers === num
                          ? 'bg-[#0284c7] text-white'
                          : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#efeadd]'
                      }`}
                    >
                      {num} kishi
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 text-[11px] font-extrabold text-[#141923]">
                1 ga 1 qahramoningizni tanlang:
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FIGHTERS.map((f) => {
                  const active = selectedFighter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFighter(f.id)}
                      className={`border-2 border-[#141923] p-2 text-left transition-colors cursor-pointer ${
                        active ? 'bg-[#141923] text-[#f8f6f0]' : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#efeadd]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 shrink-0 border border-[#141923]"
                          style={{ backgroundColor: f.color }}
                        />
                        <span className="truncate text-xs font-extrabold">{f.nameUz}</span>
                      </div>
                      <div className={`mt-1 text-[10px] ${active ? 'text-[#cbd2df]' : 'text-[#555e6f]'}`}>
                        {f.signatureSkillUz} · HP {f.maxHp}
                      </div>
                    </button>
                  );
                })}
              </div>

              <CharacterEditorPanel
                fighter={currentFighterDef}
                appearance={appearance}
                onChange={setAppearance}
              />

              <button
                type="button"
                onClick={handleCreate}
                disabled={!connected}
                className="comic-btn mt-3.5 flex w-full items-center justify-center gap-2 bg-[#1e6a45] px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Server yaratish va kutish</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
