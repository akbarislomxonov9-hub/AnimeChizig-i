import { useCallback, useEffect, useRef, useState } from 'react';
import { HandsImpactEngine, TELEPORT_LANDMARKS } from './game/HandsImpactEngine';
import { SPELLS } from './game/spells';
import {
  CameraViewMode,
  HandDetectionState,
  HudSnapshot,
  SpellId,
} from './game/types';
import { ControlDock } from './components/ControlDock';
import { WebcamPip } from './components/WebcamPip';
import { ImpactFrameOverlay } from './components/ImpactFrameOverlay';
import { SlashTrailCanvas } from './components/SlashTrailCanvas';
import { EntryOverlay } from './components/EntryOverlay';
import { MobileGestureGuide } from './components/MobileGestureGuide';
import { ArenaLobbyModal } from './components/ArenaLobbyModal';
import { JoinRequestToast } from './components/JoinRequestToast';
import { ArenaBattleHud } from './components/ArenaBattleHud';
import { TeleportMapModal } from './components/TeleportMapModal';
import { ArenaClient } from './game/arenaClient';
import {
  JoinRequest,
  MatchRoomState,
  MatchRoomSummary,
  ServerToClientMsg,
} from './game/arenaTypes';

const INITIAL_HUD: HudSnapshot = {
  destructionPct: 0,
  destroyedCount: 0,
  totalBuildings: 40,
  slicedCliffs: 0,
  totalCliffs: 22,
  scatteredEntities: 0,
  totalEntities: 48,
  chargeProgress: 0,
  chargePower: 1,
  chargingSpellId: null,
  activeSpellId: 'solar_pillar',
  comboCount: 0,
  impactEvent: null,
  cameraYawLabel: 'Vodiy',
  isWalking: false,
  handControlActive: false,
  handGestureLabel: 'Qo‘l kutilmoqda',
  handStatusText: 'Kuzatilmoqda',
  teleportAiming: false,
  autoRotate: false,
  slashMode: false,
  teleportMode: false,
  isFlying: false,
  stormWhiteout: 0,
  playerX: 10,
  playerZ: 94,
  playerYaw: 0.08,
};

const VIEW_ORDER: CameraViewMode[] = ['valley', 'courtyard', 'aerial'];

async function requestMobileLandscape() {
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    const orient = screen.orientation as unknown as {
      lock?: (mode: string) => Promise<void>;
    };
    if (orient?.lock) {
      await orient.lock('landscape').catch(() => {});
    }
  } catch {
    // safe fallback when device doesn't allow orientation lock
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HandsImpactEngine | null>(null);

  const [entered, setEntered] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraHidden, setCameraHidden] = useState(false);
  const [expandCameraOnOpen, setExpandCameraOnOpen] = useState(false);
  const [audioOn, setAudioOn] = useState(true);
  const [viewMode, setViewMode] = useState<CameraViewMode>('valley');
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth < 900 || 'ontouchstart' in window
      : false,
  );

  // Real-time 1v1 Arena Server State
  const arenaClientRef = useRef<ArenaClient | null>(null);
  const myClientIdRef = useRef<string | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const [arenaOpen, setArenaOpen] = useState(false);
  const [arenaConnected, setArenaConnected] = useState(false);
  const [myClientId, setMyClientId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<MatchRoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<MatchRoomState | null>(null);
  const [incomingRequest, setIncomingRequest] = useState<JoinRequest | null>(null);
  const [arenaStatusMsg, setArenaStatusMsg] = useState<string | null>(null);
  const [allBlocked, setAllBlocked] = useState(false);
  const [mobileTeleportOpen, setMobileTeleportOpen] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsMobile(window.innerWidth < 900 || 'ontouchstart' in window);
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new HandsImpactEngine(container, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;

    const handleArenaMsg = (msg: ServerToClientMsg) => {
      if (msg.type === 'welcome') {
        myClientIdRef.current = msg.clientId;
        setMyClientId(msg.clientId);
        setRooms(msg.rooms);
        return;
      }
      if (msg.type === 'rooms_update') {
        setRooms(msg.rooms);
        return;
      }
      if (msg.type === 'global_block_state') {
        setAllBlocked(msg.blocked);
        if (msg.blocked) {
          setIncomingRequest(null);
          setArenaStatusMsg('Barcha serverlar bloklandi va yopildi!');
        } else {
          setArenaStatusMsg('Serverlar qayta ochildi!');
        }
        return;
      }
      if (msg.type === 'room_created') {
        activeRoomIdRef.current = msg.room.id;
        setCurrentRoom(msg.room);
        setIncomingRequest(null);
        setArenaStatusMsg(
          `«${msg.room.serverName}» yaratildi (${msg.room.maxPlayers} kishilik)! O‘ynashda davom eting — so‘rov kelsa ekranda chiqadi!`,
        );
        return;
      }
      if (msg.type === 'join_request') {
        setCurrentRoom(msg.room);
        setIncomingRequest(msg.request);
        engine.sound.playMilestoneChime();
        return;
      }
      if (msg.type === 'join_rejected') {
        activeRoomIdRef.current = null;
        setCurrentRoom(null);
        setIncomingRequest(null);
        setArenaStatusMsg(msg.reason);
        setArenaOpen(true);
        return;
      }
      if (msg.type === 'match_started') {
        const room = msg.room;
        activeRoomIdRef.current = room.id;
        setCurrentRoom(room);
        setIncomingRequest(null);
        setArenaStatusMsg(null);
        setArenaOpen(false);
        setEntered(true);

        if (room.guest) {
          const isHost = room.host.id === myClientIdRef.current;
          const me = isHost ? room.host : room.guest;
          const opp = isHost ? room.guest : room.host;
          engine.enterArenaMode(
            opp.fighterId,
            opp.appearance,
            opp.name,
            me.x,
            me.z,
            me.yaw,
            opp.x,
            opp.z,
            opp.yaw,
          );
        }
        return;
      }
      if (msg.type === 'room_state') {
        setCurrentRoom(msg.room);
        if (!msg.room.pendingRequest) setIncomingRequest(null);
        if (msg.room.status === 'locked' && msg.room.guest) {
          const isHost = msg.room.host.id === myClientIdRef.current;
          const opp = isHost ? msg.room.guest : msg.room.host;
          engine.updateOpponentState(opp.x, opp.z, opp.yaw);
        }
        return;
      }
      if (msg.type === 'attack_event') {
        setCurrentRoom(msg.room);
        const ev = msg.event;
        const iAmAttacker = ev.attackerId === myClientIdRef.current;
        if (!iAmAttacker) {
          engine.triggerRemoteAttack(
            ev.spellId,
            ev.targetX,
            ev.targetZ,
            ev.powerScale,
            ev.attackerName,
          );
        }
        if (ev.damage > 0 && ev.knockbackForce > 0) {
          engine.applyArenaKnockback(
            !iAmAttacker,
            ev.knockbackX,
            ev.knockbackZ,
            ev.knockbackForce,
          );
        }
        return;
      }
      if (msg.type === 'match_ended') {
        setCurrentRoom(msg.room);
        engine.sound.playMilestoneChime();
        return;
      }
      if (msg.type === 'room_closed') {
        activeRoomIdRef.current = null;
        setCurrentRoom(null);
        setIncomingRequest(null);
        engine.exitArenaMode();
        setArenaStatusMsg(msg.reason);
        setArenaOpen(true);
        return;
      }
      if (msg.type === 'error') {
        setArenaStatusMsg(msg.message);
      }
    };

    const client = new ArenaClient(handleArenaMsg, (connected) => {
      setArenaConnected(connected);
    });
    client.connect();
    arenaClientRef.current = client;

    engine.setArenaCallbacks(
      (x, z, yaw, action) => {
        if (activeRoomIdRef.current) {
          client.send({
            type: 'player_move',
            roomId: activeRoomIdRef.current,
            x,
            z,
            yaw,
            action,
          });
        }
      },
      (spellId, targetX, targetZ, powerScale) => {
        if (activeRoomIdRef.current) {
          client.send({
            type: 'arena_attack',
            roomId: activeRoomIdRef.current,
            spellId,
            targetX,
            targetZ,
            powerScale,
          });
        }
      },
    );

    return () => {
      client.disconnect();
      arenaClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (1–9, 0 spells, Space fire, R reset, C camera, V view, X slash mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const engine = engineRef.current;
      if (!engine) return;

      const spellMatch = SPELLS.find((s) => s.key.toUpperCase() === e.key.toUpperCase());
      if (spellMatch) {
        if (spellMatch.id === 'flight_mode') {
          engine.toggleFlightMode();
        } else {
          engine.selectSpell(spellMatch.id);
        }
        return;
      }
      if (e.key === '=' || e.key === '+') {
        engine.toggleFlightMode();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!hud.isFlying) {
          engine.triggerSpellImmediate(hud.activeSpellId);
        }
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        engine.resetVillage();
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        setCameraOpen((v) => !v);
        return;
      }
      if (e.key === 'x' || e.key === 'X') {
        engine.setSlashMode(!hud.slashMode);
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        engine.teleportToAim();
        return;
      }
      if (e.key === 'v' || e.key === 'V') {
        setViewMode((prev) => {
          const next = VIEW_ORDER[(VIEW_ORDER.indexOf(prev) + 1) % VIEW_ORDER.length];
          engine.setCameraView(next);
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.activeSpellId, hud.slashMode, hud.isFlying]);

  const handleStartWithCamera = useCallback(() => {
    engineRef.current?.sound.unlock();
    const mobile = window.innerWidth < 900 || 'ontouchstart' in window;
    setIsMobile(mobile);
    if (mobile) {
      requestMobileLandscape();
      // Keep a compact visible camera PiP window on phone!
      setCameraHidden(false);
      setExpandCameraOnOpen(false);
    } else {
      setCameraHidden(false);
    }
    setCameraOpen(true);
    setEntered(true);
  }, []);

  const handleStartDirect = useCallback(() => {
    engineRef.current?.sound.unlock();
    const mobile = window.innerWidth < 900 || 'ontouchstart' in window;
    setIsMobile(mobile);
    if (mobile) {
      requestMobileLandscape();
      // Auto-start compact visible camera PiP on mobile for instant hand tracking
      setCameraHidden(false);
      setExpandCameraOnOpen(false);
      setCameraOpen(true);
    }
    setEntered(true);
  }, []);

  const handleDetection = useCallback((state: HandDetectionState) => {
    engineRef.current?.applyHandDetection(state);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioOn((prev) => {
      const next = !prev;
      engineRef.current?.setAudioEnabled(next);
      return next;
    });
  }, []);

  const handleToggleSlashMode = useCallback(() => {
    engineRef.current?.setSlashMode(!hud.slashMode);
  }, [hud.slashMode]);

  const handleToggleFlightMode = useCallback(() => {
    engineRef.current?.toggleFlightMode();
  }, []);

  const handleAdjustAltitude = useCallback((delta: number) => {
    engineRef.current?.adjustFlightAltitude(delta);
  }, []);

  const handleToggleTeleportMode = useCallback(() => {
    engineRef.current?.setTeleportMode(!hud.teleportMode);
  }, [hud.teleportMode]);

  const handleTeleportToCoords = useCallback((x: number, z: number, label?: string) => {
    engineRef.current?.teleportTo(x, z, undefined, undefined, undefined, label);
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    engineRef.current?.setAutoRotate(!hud.autoRotate);
  }, [hud.autoRotate]);

  const handleCycleView = useCallback(() => {
    setViewMode((prev) => {
      const next = VIEW_ORDER[(VIEW_ORDER.indexOf(prev) + 1) % VIEW_ORDER.length];
      engineRef.current?.setCameraView(next);
      return next;
    });
  }, []);

  const handleSelectSpell = useCallback((id: SpellId) => {
    engineRef.current?.selectSpell(id);
  }, []);

  const handleTriggerSpell = useCallback((id: SpellId) => {
    engineRef.current?.triggerSpellImmediate(id);
  }, []);

  const handleReset = useCallback(() => {
    engineRef.current?.resetVillage();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#87b5e3]">
      {/* Dedicated WebGL canvas container */}
      <div
        ref={mountRef}
        className="h-full w-full cursor-crosshair touch-none"
        aria-label="3D anime qishloq sahnasi"
      />

      {/* Glowing live finger/mouse slash trail */}
      <SlashTrailCanvas active={hud.slashMode} />

      {/* Manga impact frames + voiced subtitle callouts */}
      <ImpactFrameOverlay event={hud.impactEvent} />

      {/* 1.0 FULL SECOND Lightning Blind-Whiteout Flash */}
      {hud.stormWhiteout > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-40 bg-white"
          style={{
            opacity: Math.min(1, hud.stormWhiteout),
            boxShadow: 'inset 0 0 120px rgba(125,211,252,0.85)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Webcam hand tracker: 100% invisible on mobile so full 3D field shows! */}
      <WebcamPip
        open={cameraOpen}
        hidden={cameraHidden}
        defaultExpanded={expandCameraOnOpen}
        onClose={() => {
          setCameraOpen(false);
          setCameraHidden(false);
        }}
        onHide={() => setCameraHidden(true)}
        onDetection={handleDetection}
      />

      {/* Mobile: fast top Teleport button + instant zone jump strip! */}
      {isMobile && entered && (
        <div className="fixed left-2 top-2 right-[188px] z-30 flex items-center gap-1 overflow-x-auto no-scrollbar pointer-events-auto">
          <button
            type="button"
            onClick={() => setMobileTeleportOpen(true)}
            className="comic-btn shrink-0 bg-[#0284c7] px-2.5 py-1 text-[10px] font-extrabold text-white cursor-pointer whitespace-nowrap"
          >
            ⚡ Teleport
          </button>
          <button
            type="button"
            onClick={handleToggleSlashMode}
            className={`comic-btn shrink-0 px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap ${
              hud.slashMode
                ? 'bg-[#c92a2a] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
          >
            ✂️ Kesish
          </button>
          <button
            type="button"
            onClick={handleToggleFlightMode}
            className={`comic-btn shrink-0 px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap ${
              hud.isFlying
                ? 'bg-[#0284c7] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
          >
            🪽 {hud.isFlying ? 'Uchyapti' : 'Uchish'}
          </button>
          <button
            type="button"
            onClick={() => setCameraHidden((v) => !v)}
            className="comic-btn shrink-0 bg-[#f8f6f0] px-2 py-1 text-[10px] font-extrabold text-[#141923] cursor-pointer whitespace-nowrap"
          >
            {cameraHidden ? '📷 Ochish' : '📷 Yashir'}
          </button>
          {TELEPORT_LANDMARKS.slice(0, 6).map((lm) => (
            <button
              key={lm.id}
              type="button"
              onClick={() => handleTeleportToCoords(lm.x, lm.z, lm.nameUz)}
              className="comic-btn shrink-0 bg-[#f8f6f0]/90 px-2 py-1 text-[9.5px] font-bold text-[#141923] cursor-pointer whitespace-nowrap"
            >
              {lm.nameUz}
            </button>
          ))}
        </div>
      )}

      {/* Mobile: compact floating altitude buttons while flying */}
      {isMobile && entered && hud.isFlying && (
        <div className="fixed right-2.5 bottom-28 z-30 flex flex-col gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => handleAdjustAltitude(24)}
            className="comic-btn bg-[#0284c7] px-3 py-2 text-xs font-black text-white cursor-pointer"
            aria-label="Yuqoriga uchish"
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => handleAdjustAltitude(-24)}
            className="comic-btn bg-[#f8f6f0] px-3 py-2 text-xs font-black text-[#141923] cursor-pointer"
            aria-label="Pastga tushish"
          >
            ↓
          </button>
        </div>
      )}

      {/* Mobile: compact side-edge gesture & full spell explanation guide */}
      {isMobile && entered && !currentRoom?.guest && <MobileGestureGuide hud={hud} />}

      {/* Mobile Teleport Map Modal */}
      {isMobile && (
        <TeleportMapModal
          open={mobileTeleportOpen}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          landmarks={TELEPORT_LANDMARKS}
          teleportMode={hud.teleportMode}
          onClose={() => setMobileTeleportOpen(false)}
          onSelectSpot={handleTeleportToCoords}
          onEnableAimMode={() => {
            if (!hud.teleportMode) handleToggleTeleportMode();
          }}
        />
      )}

      {/* Active 1v1 Arena Battle Health Bars & Victory Overlay */}
      {currentRoom &&
        myClientId &&
        (currentRoom.status === 'locked' || currentRoom.status === 'finished') && (
          <ArenaBattleHud
            room={currentRoom}
            myClientId={myClientId}
            onRematch={() =>
              arenaClientRef.current?.send({ type: 'rematch', roomId: currentRoom.id })
            }
            onLeave={() => {
              arenaClientRef.current?.send({ type: 'leave_room', roomId: currentRoom.id });
              activeRoomIdRef.current = null;
              setCurrentRoom(null);
              engineRef.current?.exitArenaMode();
              setArenaOpen(true);
            }}
          />
        )}

      {/* Host Join Approval Notification — ALWAYS visible live during active gameplay! */}
      {incomingRequest && currentRoom && (
        <JoinRequestToast
          request={incomingRequest}
          serverName={currentRoom.serverName}
          currentCount={
            1 +
            (currentRoom.guest ? 1 : 0) +
            (currentRoom.extraPlayers ? currentRoom.extraPlayers.length : 0)
          }
          maxPlayers={currentRoom.maxPlayers}
          onAccept={() => {
            arenaClientRef.current?.send({
              type: 'respond_join',
              roomId: currentRoom.id,
              guestId: incomingRequest.guestId,
              accept: true,
            });
            setIncomingRequest(null);
          }}
          onReject={() => {
            arenaClientRef.current?.send({
              type: 'respond_join',
              roomId: currentRoom.id,
              guestId: incomingRequest.guestId,
              accept: false,
            });
            setIncomingRequest(null);
          }}
        />
      )}

      {/* 1v1 Server Browser & Creator Modal */}
      <ArenaLobbyModal
        open={arenaOpen}
        connected={arenaConnected}
        rooms={rooms}
        currentRoom={currentRoom}
        myClientId={myClientId}
        statusMessage={arenaStatusMsg}
        allBlocked={allBlocked}
        onClose={() => setArenaOpen(false)}
        onRefresh={() => arenaClientRef.current?.reconnectNow()}
        onToggleBlockAll={() => {
          arenaClientRef.current?.send({
            type: 'block_all_servers',
            blocked: !allBlocked,
          });
        }}
        onCreateRoom={(serverName, hostName, fighterId, appearance, maxPlayers) => {
          setArenaStatusMsg(null);
          arenaClientRef.current?.send({
            type: 'create_room',
            serverName,
            hostName,
            fighterId,
            maxPlayers,
            appearance,
          });
        }}
        onRequestJoin={(roomId, guestName, fighterId, appearance) => {
          setArenaStatusMsg('So‘rov yuborildi — server egasi tasdiqlashini kuting...');
          arenaClientRef.current?.send({
            type: 'request_join',
            roomId,
            guestName,
            fighterId,
            appearance,
          });
        }}
        onCancelJoin={(roomId) => {
          arenaClientRef.current?.send({ type: 'cancel_join', roomId });
          activeRoomIdRef.current = null;
          setCurrentRoom(null);
          setArenaStatusMsg(null);
        }}
        onLeaveRoom={(roomId) => {
          arenaClientRef.current?.send({ type: 'leave_room', roomId });
          activeRoomIdRef.current = null;
          setCurrentRoom(null);
          engineRef.current?.exitArenaMode();
          setArenaStatusMsg(null);
        }}
      />

      {/* Desktop: Full comic HUD, teleport map & collapsible 16-spell dock */}
      {!isMobile && (
        <ControlDock
          hud={hud}
          cameraOpen={cameraOpen}
          audioOn={audioOn}
          viewMode={viewMode}
          landmarks={TELEPORT_LANDMARKS}
          onToggleCamera={() => {
            if (cameraOpen && cameraHidden) {
              setCameraHidden(false);
            } else {
              setCameraOpen((v) => !v);
            }
          }}
          onToggleAudio={handleToggleAudio}
          onToggleSlashMode={handleToggleSlashMode}
          onToggleFlightMode={handleToggleFlightMode}
          onAdjustAltitude={handleAdjustAltitude}
          onToggleTeleportMode={handleToggleTeleportMode}
          onTeleportToCoords={handleTeleportToCoords}
          onOpenArena={() => {
            setArenaStatusMsg(null);
            setArenaOpen(true);
            arenaClientRef.current?.send({ type: 'list_rooms' });
          }}
          arenaRoomCount={rooms.length}
          onToggleAutoRotate={handleToggleAutoRotate}
          onCycleView={handleCycleView}
          onReset={handleReset}
          onSelectSpell={handleSelectSpell}
          onTriggerSpell={handleTriggerSpell}
        />
      )}

      {/* Clean Entry / Kirish screen */}
      {!entered && !arenaOpen && (
        <EntryOverlay
          onStartWithCamera={handleStartWithCamera}
          onStartDirect={handleStartDirect}
          onOpenArena={() => {
            setArenaStatusMsg(null);
            setArenaOpen(true);
            arenaClientRef.current?.send({ type: 'list_rooms' });
          }}
          arenaRoomCount={rooms.length}
        />
      )}
    </div>
  );
}
