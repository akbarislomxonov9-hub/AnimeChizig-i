import mqtt, { type MqttClient } from 'mqtt';
import { FIGHTER_MAP, FIGHTERS, sanitizeAppearance } from './fighters';
import {
  ArenaAttackEvent,
  ClientToServerMsg,
  JoinRequest,
  MatchRoomState,
  MatchRoomStatus,
  MatchRoomSummary,
  ServerToClientMsg,
} from './arenaTypes';
import type { SpellId } from './types';

interface RetainedRoomRecord extends MatchRoomSummary {
  hostId: string;
  heartbeatAt: number;
}

type CtrlPacket =
  | { kind: 'join_request'; fromId: string; request: JoinRequest }
  | { kind: 'cancel_join'; fromId: string }
  | { kind: 'join_rejected'; fromId: string; targetId: string; reason: string }
  | { kind: 'match_started'; fromId: string; room: MatchRoomState }
  | { kind: 'room_state'; fromId: string; room: MatchRoomState }
  | {
      kind: 'attack_req';
      fromId: string;
      spellId: SpellId;
      targetX: number;
      targetZ: number;
      powerScale: number;
    }
  | { kind: 'attack_event'; fromId: string; event: ArenaAttackEvent; room: MatchRoomState }
  | { kind: 'match_ended'; fromId: string; room: MatchRoomState }
  | { kind: 'rematch_req'; fromId: string }
  | { kind: 'room_closed'; fromId: string; reason: string };

interface PosPacket {
  fromId: string;
  x: number;
  z: number;
  yaw: number;
}

const NAMESPACE = 'qol-sehri/arena/v2';
const ROOMS_WILDCARD = `${NAMESPACE}/rooms/+`;
const GLOBAL_LOCK_TOPIC = `${NAMESPACE}/global/lock`;
const HEARTBEAT_MS = 15_000;
const STALE_ROOM_MS = 75_000;
const ATTACK_COOLDOWN_MS = 260;

// Public WSS MQTT brokers (auto-failover if one is blocked/slow on a user's network)
const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const CUSTOM_WS_URL = (import.meta.env.VITE_ARENA_WS_URL as string | undefined)?.trim() || '';

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function cleanText(val: unknown, fallback: string, maxLen = 28): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function clampCoord(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-68, Math.min(68, n));
}

function getFighter(id: unknown) {
  if (typeof id === 'string' && FIGHTER_MAP[id]) return FIGHTER_MAP[id];
  return FIGHTERS[0];
}

function isValidStatus(s: unknown): s is MatchRoomStatus {
  return s === 'open' || s === 'pending' || s === 'locked' || s === 'finished';
}

function clampMaxPlayers(val: unknown): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 2;
  return Math.max(2, Math.min(10, n));
}

function parseRetainedRecord(raw: string): RetainedRoomRecord | null {
  try {
    const obj = JSON.parse(raw) as Partial<RetainedRoomRecord>;
    if (!obj || typeof obj.id !== 'string' || typeof obj.hostId !== 'string') return null;
    if (typeof obj.serverName !== 'string' || !isValidStatus(obj.status)) return null;
    const heartbeatAt = Number(obj.heartbeatAt);
    if (!Number.isFinite(heartbeatAt)) return null;
    const maxPlayers = clampMaxPlayers(obj.maxPlayers);
    const rawCount = Math.round(Number(obj.playerCount));
    const playerCount = Number.isFinite(rawCount)
      ? Math.max(1, Math.min(maxPlayers, rawCount))
      : 1;
    return {
      id: obj.id.slice(0, 40),
      hostId: obj.hostId.slice(0, 40),
      serverName: cleanText(obj.serverName, 'Arena', 32),
      status: obj.status,
      hostName: cleanText(obj.hostName, 'Jangchi 1', 20),
      hostFighterId: getFighter(obj.hostFighterId).id,
      guestName: typeof obj.guestName === 'string' ? cleanText(obj.guestName, 'Jangchi 2', 20) : null,
      guestFighterId:
        typeof obj.guestFighterId === 'string' ? getFighter(obj.guestFighterId).id : null,
      playerCount,
      maxPlayers,
      createdAt: Number.isFinite(Number(obj.createdAt)) ? Number(obj.createdAt) : Date.now(),
      heartbeatAt,
    };
  } catch {
    return null;
  }
}

function roomToSummary(room: MatchRoomState): RetainedRoomRecord {
  const extraCount = room.extraPlayers ? room.extraPlayers.length : 0;
  return {
    id: room.id,
    hostId: room.host.id,
    serverName: room.serverName,
    status: room.status,
    hostName: room.host.name,
    hostFighterId: room.host.fighterId,
    guestName: room.guest ? room.guest.name : room.pendingRequest ? room.pendingRequest.guestName : null,
    guestFighterId: room.guest
      ? room.guest.fighterId
      : room.pendingRequest
        ? room.pendingRequest.guestFighterId
        : null,
    playerCount: 1 + (room.guest ? 1 : 0) + extraCount,
    maxPlayers: clampMaxPlayers(room.maxPlayers),
    createdAt: room.createdAt,
    heartbeatAt: Date.now(),
  };
}

function cloneRoom(room: MatchRoomState): MatchRoomState {
  return {
    ...room,
    host: { ...room.host },
    guest: room.guest ? { ...room.guest } : null,
    pendingRequest: room.pendingRequest ? { ...room.pendingRequest } : null,
  };
}

/**
 * Universal real-time 1v1 arena client:
 * - Works out of the box on Vercel, static hosts, mobile, PC, and AI Studio via WSS MQTT Cloud Relay
 * - Optionally connects to a custom self-hosted WebSocket server when VITE_ARENA_WS_URL is set
 */
export class ArenaClient {
  private onMessage: (msg: ServerToClientMsg) => void;
  private onStatus: (connected: boolean) => void;

  // Custom raw WS mode (only when VITE_ARENA_WS_URL is provided)
  private ws: WebSocket | null = null;
  private wsReconnectTimer: number | null = null;

  // Cloud Relay (MQTT over WSS) mode — default everywhere incl. Vercel
  private client: MqttClient | null = null;
  private brokerIndex = 0;
  private connectTimeoutTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private closedManually = false;
  private connected = false;

  private readonly clientId: string;
  private directory = new Map<string, RetainedRoomRecord>();
  private activeRoom: MatchRoomState | null = null;
  private globalBlocked = false;
  private subscribedRoomId: string | null = null;
  private pendingJoinRoomId: string | null = null;
  private pendingJoinRequest: JoinRequest | null = null;
  private lastAttackAt = new Map<string, number>();

  private readonly handleUnload = () => {
    if (this.activeRoom && this.activeRoom.host.id === this.clientId) {
      this.publishRetainedRoom(this.activeRoom.id, null);
      this.publishCtrl(this.activeRoom.id, {
        kind: 'room_closed',
        fromId: this.clientId,
        reason: 'Server egasi sahifani yopdi',
      });
    } else if (this.pendingJoinRoomId) {
      this.publishCtrl(this.pendingJoinRoomId, {
        kind: 'cancel_join',
        fromId: this.clientId,
      });
    } else if (this.activeRoom && this.activeRoom.guest?.id === this.clientId) {
      this.publishCtrl(this.activeRoom.id, {
        kind: 'room_closed',
        fromId: this.clientId,
        reason: 'Raqib sahifani yopdi',
      });
    }
  };

  constructor(
    onMessage: (msg: ServerToClientMsg) => void,
    onStatus: (connected: boolean) => void,
  ) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.clientId = genId('p');
  }

  public connect() {
    this.closedManually = false;
    if (CUSTOM_WS_URL) {
      this.connectCustomWs();
      return;
    }
    window.addEventListener('pagehide', this.handleUnload);
    window.addEventListener('beforeunload', this.handleUnload);
    this.connectMqtt();
    if (this.pruneTimer === null) {
      this.pruneTimer = window.setInterval(() => this.pruneAndEmitRooms(), 10_000);
    }
  }

  public reconnectNow() {
    if (CUSTOM_WS_URL) {
      this.ws?.close();
      this.connectCustomWs();
      return;
    }
    if (this.connected) {
      this.pruneAndEmitRooms();
      return;
    }
    this.teardownMqttClient();
    this.brokerIndex = (this.brokerIndex + 1) % MQTT_BROKERS.length;
    this.connectMqtt();
  }

  public send(msg: ClientToServerMsg) {
    if (CUSTOM_WS_URL) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(msg));
      }
      return;
    }

    if (msg.type === 'list_rooms') {
      if (!this.connected) {
        this.reconnectNow();
        return;
      }
      this.pruneAndEmitRooms();
      return;
    }

    if (!this.client || !this.connected) {
      this.onMessage({
        type: 'error',
        message: 'Onlayn server bilan aloqa tiklanmoqda, biroz kuting...',
      });
      return;
    }

    if (msg.type === 'block_all_servers') {
      this.globalBlocked = Boolean(msg.blocked);
      this.client.publish(
        GLOBAL_LOCK_TOPIC,
        JSON.stringify({ blocked: this.globalBlocked, at: Date.now(), by: this.clientId }),
        { qos: 1, retain: true },
      );
      if (this.globalBlocked) {
        // Close/lock all currently tracked rooms locally & close our hosted room if open
        if (this.activeRoom && this.activeRoom.host.id === this.clientId) {
          this.activeRoom.status = 'locked';
          this.activeRoom.pendingRequest = null;
          this.publishRetainedRoom(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.directory.set(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.onMessage({ type: 'room_state', room: cloneRoom(this.activeRoom) });
        }
        for (const rec of this.directory.values()) {
          rec.status = 'locked';
        }
        this.emitRooms();
      } else {
        if (this.activeRoom && this.activeRoom.host.id === this.clientId && !this.activeRoom.guest) {
          this.activeRoom.status = 'open';
          this.publishRetainedRoom(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.directory.set(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.onMessage({ type: 'room_state', room: cloneRoom(this.activeRoom) });
        }
        this.emitRooms();
      }
      this.onMessage({ type: 'global_block_state', blocked: this.globalBlocked });
      return;
    }

    if (msg.type === 'create_room') {
      if (this.globalBlocked) {
        this.onMessage({
          type: 'error',
          message: 'Barcha serverlar bloklangan. Avval «Serverlarni ochish» tugmasini bosing.',
        });
        return;
      }
      this.leaveCurrentLocalState(true);
      const fighter = getFighter(msg.fighterId);
      const hostName = cleanText(msg.hostName, 'O‘yinchi 1', 20);
      const serverName = cleanText(msg.serverName, `${hostName} serveri`, 32);
      const maxPlayers = clampMaxPlayers(msg.maxPlayers ?? 2);
      const room: MatchRoomState = {
        id: genId('srv'),
        serverName,
        status: 'open',
        host: {
          id: this.clientId,
          name: hostName,
          fighterId: fighter.id,
          appearance: sanitizeAppearance(msg.appearance, fighter.id),
          hp: fighter.maxHp,
          maxHp: fighter.maxHp,
          x: 0,
          z: 26,
          yaw: 0,
        },
        guest: null,
        extraPlayers: [],
        maxPlayers,
        pendingRequest: null,
        winnerId: null,
        winnerName: null,
        createdAt: Date.now(),
      };
      this.activeRoom = room;
      this.subscribeRoom(room.id);
      this.publishRetainedRoom(room.id, roomToSummary(room));
      this.startHeartbeat();
      this.directory.set(room.id, roomToSummary(room));
      this.emitRooms();
      this.onMessage({ type: 'room_created', room: cloneRoom(room) });
      return;
    }

    if (msg.type === 'request_join') {
      if (this.globalBlocked) {
        this.onMessage({
          type: 'join_rejected',
          roomId: msg.roomId,
          reason: 'Barcha serverlar bloklangan!',
        });
        return;
      }
      const target = this.directory.get(msg.roomId);
      if (!target) {
        this.onMessage({ type: 'join_rejected', roomId: msg.roomId, reason: 'Server topilmadi.' });
        return;
      }
      if (target.hostId === this.clientId) return;
      if (target.playerCount >= target.maxPlayers) {
        this.onMessage({
          type: 'join_rejected',
          roomId: msg.roomId,
          reason: `Server to‘lgan (${target.playerCount}/${target.maxPlayers}).`,
        });
        return;
      }
      if (target.status === 'locked' && target.playerCount >= target.maxPlayers) {
        this.onMessage({
          type: 'join_rejected',
          roomId: msg.roomId,
          reason: 'Bu server bloklangan yoki to‘lgan.',
        });
        return;
      }
      if (target.status === 'pending') {
        this.onMessage({
          type: 'join_rejected',
          roomId: msg.roomId,
          reason: 'Bu serverda boshqa so‘rov ko‘rib chiqilmoqda.',
        });
        return;
      }

      this.leaveCurrentLocalState(true);
      const fighter = getFighter(msg.fighterId);
      const req: JoinRequest = {
        guestId: this.clientId,
        guestName: cleanText(msg.guestName, 'O‘yinchi 2', 20),
        guestFighterId: fighter.id,
        guestAppearance: sanitizeAppearance(msg.appearance, fighter.id),
        requestedAt: Date.now(),
      };
      this.pendingJoinRoomId = target.id;
      this.pendingJoinRequest = req;
      this.subscribeRoom(target.id);

      // Optimistic waiting state for the guest modal
      const waitingRoom: MatchRoomState = {
        id: target.id,
        serverName: target.serverName,
        status: 'pending',
        host: {
          id: target.hostId,
          name: target.hostName,
          fighterId: target.hostFighterId,
          appearance: sanitizeAppearance(null, target.hostFighterId),
          hp: getFighter(target.hostFighterId).maxHp,
          maxHp: getFighter(target.hostFighterId).maxHp,
          x: 0,
          z: 26,
          yaw: 0,
        },
        guest: null,
        extraPlayers: [],
        maxPlayers: target.maxPlayers,
        pendingRequest: req,
        winnerId: null,
        winnerName: null,
        createdAt: target.createdAt,
      };
      this.onMessage({ type: 'room_state', room: waitingRoom });

      // Wait briefly for room control subscription to be active before sending join request
      window.setTimeout(() => {
        if (this.pendingJoinRoomId === target.id) {
          this.publishCtrl(target.id, {
            kind: 'join_request',
            fromId: this.clientId,
            request: req,
          });
        }
      }, 120);
      return;
    }

    if (msg.type === 'cancel_join') {
      const targetId = this.pendingJoinRoomId ?? msg.roomId;
      if (targetId) {
        this.publishCtrl(targetId, { kind: 'cancel_join', fromId: this.clientId });
        this.unsubscribeRoom(targetId);
      }
      this.pendingJoinRoomId = null;
      this.pendingJoinRequest = null;
      return;
    }

    if (msg.type === 'respond_join') {
      const room = this.activeRoom;
      if (!room || room.id !== msg.roomId || room.host.id !== this.clientId) return;
      if (!room.pendingRequest || room.pendingRequest.guestId !== msg.guestId) return;

      const req = room.pendingRequest;
      room.pendingRequest = null;

      if (!msg.accept) {
        room.status = 'open';
        this.publishRetainedRoom(room.id, roomToSummary(room));
        this.directory.set(room.id, roomToSummary(room));
        this.emitRooms();
        this.publishCtrl(room.id, {
          kind: 'join_rejected',
          fromId: this.clientId,
          targetId: req.guestId,
          reason: 'Server egasi so‘rovni rad etdi (Yo‘q).',
        });
        this.onMessage({ type: 'room_state', room: cloneRoom(room) });
        return;
      }

      // Host pressed HA -> admit player! Lock room when player limit (maxPlayers) is reached.
      const hostFighter = getFighter(room.host.fighterId);
      const guestFighter = getFighter(req.guestFighterId);
      if (!room.extraPlayers) room.extraPlayers = [];
      if (!room.guest) {
        room.winnerId = null;
        room.winnerName = null;
        room.host.hp = hostFighter.maxHp;
        room.host.maxHp = hostFighter.maxHp;
        room.host.x = 0;
        room.host.z = 26;
        room.host.yaw = 0;
        room.guest = {
          id: req.guestId,
          name: req.guestName,
          fighterId: guestFighter.id,
          appearance: sanitizeAppearance(req.guestAppearance, guestFighter.id),
          hp: guestFighter.maxHp,
          maxHp: guestFighter.maxHp,
          x: 0,
          z: -26,
          yaw: Math.PI,
        };
      } else {
        room.extraPlayers.push({
          id: req.guestId,
          name: req.guestName,
          fighterId: guestFighter.id,
        });
      }
      const totalNow = 1 + (room.guest ? 1 : 0) + room.extraPlayers.length;
      room.status = totalNow >= room.maxPlayers ? 'locked' : 'locked';
      this.publishRetainedRoom(room.id, roomToSummary(room));
      this.directory.set(room.id, roomToSummary(room));
      this.emitRooms();
      this.publishCtrl(room.id, {
        kind: 'match_started',
        fromId: this.clientId,
        room: cloneRoom(room),
      });
      this.onMessage({ type: 'match_started', room: cloneRoom(room) });
      return;
    }

    if (msg.type === 'player_move') {
      const room = this.activeRoom;
      if (!room || room.id !== msg.roomId || room.status !== 'locked') return;
      const x = clampCoord(msg.x);
      const z = clampCoord(msg.z);
      const yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0;
      const slot = room.host.id === this.clientId ? room.host : room.guest;
      if (slot) {
        slot.x = x;
        slot.z = z;
        slot.yaw = yaw;
      }
      const pkt: PosPacket = { fromId: this.clientId, x, z, yaw };
      this.client.publish(`${NAMESPACE}/room/${room.id}/pos`, JSON.stringify(pkt), { qos: 0 });
      return;
    }

    if (msg.type === 'arena_attack') {
      const room = this.activeRoom;
      if (!room || room.id !== msg.roomId || room.status !== 'locked' || !room.guest) return;
      if (room.host.id === this.clientId) {
        this.processAuthoritativeAttack(
          room,
          this.clientId,
          msg.spellId,
          msg.targetX,
          msg.targetZ,
          msg.powerScale,
        );
      } else {
        this.publishCtrl(room.id, {
          kind: 'attack_req',
          fromId: this.clientId,
          spellId: msg.spellId,
          targetX: clampCoord(msg.targetX),
          targetZ: clampCoord(msg.targetZ),
          powerScale: Math.max(1, Math.min(5, Number(msg.powerScale) || 1)),
        });
      }
      return;
    }

    if (msg.type === 'rematch') {
      const room = this.activeRoom;
      if (!room || room.id !== msg.roomId || !room.guest) return;
      if (room.host.id === this.clientId) {
        this.runRematch(room);
      } else {
        this.publishCtrl(room.id, { kind: 'rematch_req', fromId: this.clientId });
      }
      return;
    }

    if (msg.type === 'leave_room') {
      this.leaveCurrentLocalState(true);
    }
  }

  public disconnect() {
    this.closedManually = true;
    window.removeEventListener('pagehide', this.handleUnload);
    window.removeEventListener('beforeunload', this.handleUnload);

    if (CUSTOM_WS_URL) {
      if (this.wsReconnectTimer !== null) {
        clearTimeout(this.wsReconnectTimer);
        this.wsReconnectTimer = null;
      }
      this.ws?.close();
      this.ws = null;
      return;
    }

    this.handleUnload();
    this.stopHeartbeat();
    if (this.pruneTimer !== null) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    this.teardownMqttClient();
  }

  // ---- Custom raw WebSocket mode (optional VITE_ARENA_WS_URL) ----
  private connectCustomWs() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const ws = new WebSocket(CUSTOM_WS_URL);
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      this.onStatus(true);
      this.send({ type: 'list_rooms' });
    };
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as ServerToClientMsg;
        this.onMessage(msg);
      } catch {
        // ignore malformed packet
      }
    };
    ws.onclose = () => {
      this.connected = false;
      this.onStatus(false);
      this.ws = null;
      if (!this.closedManually) {
        this.wsReconnectTimer = window.setTimeout(() => this.connectCustomWs(), 2000);
      }
    };
    ws.onerror = () => ws.close();
  }

  // ---- Universal MQTT over WSS Cloud Relay ----
  private connectMqtt() {
    if (this.closedManually) return;
    const brokerUrl = MQTT_BROKERS[this.brokerIndex % MQTT_BROKERS.length];
    const c = mqtt.connect(brokerUrl, {
      clientId: `qolsehri_${this.clientId}_${Math.random().toString(36).slice(2, 6)}`,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 0, // we manage failover explicitly
      connectTimeout: 5500,
    });
    this.client = c;

    if (this.connectTimeoutTimer !== null) clearTimeout(this.connectTimeoutTimer);
    this.connectTimeoutTimer = window.setTimeout(() => {
      if (!this.connected && !this.closedManually) {
        this.failoverToNextBroker();
      }
    }, 6000);

    c.on('connect', () => {
      if (this.client !== c) return;
      if (this.connectTimeoutTimer !== null) {
        clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      this.connected = true;
      this.onStatus(true);
      c.subscribe(ROOMS_WILDCARD, { qos: 1 });
      c.subscribe(GLOBAL_LOCK_TOPIC, { qos: 1 });
      if (this.activeRoom) {
        this.subscribeRoom(this.activeRoom.id);
        if (this.activeRoom.host.id === this.clientId) {
          this.publishRetainedRoom(this.activeRoom.id, roomToSummary(this.activeRoom));
        }
      } else if (this.pendingJoinRoomId) {
        this.subscribeRoom(this.pendingJoinRoomId);
      }
      this.onMessage({
        type: 'welcome',
        clientId: this.clientId,
        rooms: this.getSortedSummaries(),
      });
    });

    c.on('message', (topic, payloadBuf) => {
      if (this.client !== c) return;
      const raw =
        typeof payloadBuf === 'string'
          ? payloadBuf
          : new TextDecoder().decode(payloadBuf as Uint8Array);
      this.handleMqttMessage(topic, raw);
    });

    c.on('error', () => {
      if (this.client !== c) return;
      if (!this.connected) this.failoverToNextBroker();
    });

    c.on('close', () => {
      if (this.client !== c) return;
      this.connected = false;
      this.onStatus(false);
      if (!this.closedManually) {
        this.failoverToNextBroker();
      }
    });
  }

  private failoverToNextBroker() {
    this.teardownMqttClient();
    if (this.closedManually) return;
    this.brokerIndex = (this.brokerIndex + 1) % MQTT_BROKERS.length;
    window.setTimeout(() => {
      if (!this.closedManually && !this.client) this.connectMqtt();
    }, 900);
  }

  private teardownMqttClient() {
    if (this.connectTimeoutTimer !== null) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    const old = this.client;
    this.client = null;
    this.connected = false;
    if (old) {
      old.removeAllListeners();
      try {
        old.end(true);
      } catch {
        // ignore close error
      }
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.activeRoom && this.activeRoom.host.id === this.clientId && this.connected) {
        const rec = roomToSummary(this.activeRoom);
        this.directory.set(this.activeRoom.id, rec);
        this.publishRetainedRoom(this.activeRoom.id, rec);
      }
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private subscribeRoom(roomId: string) {
    if (!this.client || !this.connected) return;
    if (this.subscribedRoomId && this.subscribedRoomId !== roomId) {
      this.unsubscribeRoom(this.subscribedRoomId);
    }
    this.subscribedRoomId = roomId;
    this.client.subscribe(`${NAMESPACE}/room/${roomId}/ctrl`, { qos: 1 });
    this.client.subscribe(`${NAMESPACE}/room/${roomId}/pos`, { qos: 0 });
  }

  private unsubscribeRoom(roomId: string) {
    if (this.client && this.connected) {
      this.client.unsubscribe(`${NAMESPACE}/room/${roomId}/ctrl`);
      this.client.unsubscribe(`${NAMESPACE}/room/${roomId}/pos`);
    }
    if (this.subscribedRoomId === roomId) this.subscribedRoomId = null;
  }

  private publishRetainedRoom(roomId: string, summary: RetainedRoomRecord | null) {
    if (!this.client) return;
    const payload = summary ? JSON.stringify(summary) : '';
    this.client.publish(`${NAMESPACE}/rooms/${roomId}`, payload, {
      qos: 1,
      retain: true,
    });
  }

  private publishCtrl(roomId: string, packet: CtrlPacket) {
    if (!this.client) return;
    this.client.publish(`${NAMESPACE}/room/${roomId}/ctrl`, JSON.stringify(packet), {
      qos: 1,
    });
  }

  private leaveCurrentLocalState(notifyNetwork: boolean) {
    if (this.activeRoom) {
      const room = this.activeRoom;
      this.activeRoom = null;
      this.stopHeartbeat();
      if (notifyNetwork && this.connected) {
        if (room.host.id === this.clientId) {
          this.publishRetainedRoom(room.id, null);
          this.publishCtrl(room.id, {
            kind: 'room_closed',
            fromId: this.clientId,
            reason: 'Server egasi serverni yopdi.',
          });
          this.directory.delete(room.id);
          this.emitRooms();
        } else {
          this.publishCtrl(room.id, {
            kind: 'room_closed',
            fromId: this.clientId,
            reason: 'Raqib arenani tark etdi.',
          });
        }
      }
      this.unsubscribeRoom(room.id);
    }
    if (this.pendingJoinRoomId) {
      const pid = this.pendingJoinRoomId;
      this.pendingJoinRoomId = null;
      this.pendingJoinRequest = null;
      if (notifyNetwork && this.connected) {
        this.publishCtrl(pid, { kind: 'cancel_join', fromId: this.clientId });
      }
      this.unsubscribeRoom(pid);
    }
  }

  private handleMqttMessage(topic: string, raw: string) {
    if (topic === GLOBAL_LOCK_TOPIC) {
      try {
        const parsed = JSON.parse(raw) as { blocked?: boolean };
        this.globalBlocked = Boolean(parsed?.blocked);
        if (this.globalBlocked) {
          for (const rec of this.directory.values()) {
            rec.status = 'locked';
          }
          if (this.activeRoom && this.activeRoom.host.id === this.clientId) {
            this.activeRoom.pendingRequest = null;
            this.activeRoom.status = 'locked';
            this.onMessage({ type: 'room_state', room: cloneRoom(this.activeRoom) });
          }
          this.emitRooms();
        }
        this.onMessage({ type: 'global_block_state', blocked: this.globalBlocked });
      } catch {
        // ignore invalid global lock packet
      }
      return;
    }
    const roomsPrefix = `${NAMESPACE}/rooms/`;
    if (topic.startsWith(roomsPrefix)) {
      const roomId = topic.slice(roomsPrefix.length);
      if (!roomId || roomId.includes('/')) return;
      if (!raw) {
        this.directory.delete(roomId);
      } else {
        const rec = parseRetainedRecord(raw);
        if (rec && Date.now() - rec.heartbeatAt <= STALE_ROOM_MS) {
          if (this.globalBlocked) rec.status = 'locked';
          this.directory.set(rec.id, rec);
        } else {
          this.directory.delete(roomId);
        }
      }
      this.emitRooms();
      return;
    }

    const roomPrefix = `${NAMESPACE}/room/`;
    if (!topic.startsWith(roomPrefix)) return;
    const rest = topic.slice(roomPrefix.length);
    const slashIdx = rest.indexOf('/');
    if (slashIdx <= 0) return;
    const roomId = rest.slice(0, slashIdx);
    const channel = rest.slice(slashIdx + 1);

    if (channel === 'pos') {
      this.handlePosPacket(roomId, raw);
      return;
    }
    if (channel === 'ctrl') {
      this.handleCtrlPacket(roomId, raw);
    }
  }

  private handlePosPacket(roomId: string, raw: string) {
    const room = this.activeRoom;
    if (!room || room.id !== roomId || room.status !== 'locked' || !room.guest) return;
    try {
      const pkt = JSON.parse(raw) as Partial<PosPacket>;
      if (!pkt || typeof pkt.fromId !== 'string' || pkt.fromId === this.clientId) return;
      const opp =
        room.host.id === pkt.fromId
          ? room.host
          : room.guest.id === pkt.fromId
            ? room.guest
            : null;
      if (!opp) return;
      opp.x = clampCoord(pkt.x);
      opp.z = clampCoord(pkt.z);
      opp.yaw = Number.isFinite(Number(pkt.yaw)) ? Number(pkt.yaw) : 0;
      this.onMessage({ type: 'room_state', room: cloneRoom(room) });
    } catch {
      // ignore malformed pos packet
    }
  }

  private handleCtrlPacket(roomId: string, raw: string) {
    let pkt: CtrlPacket;
    try {
      pkt = JSON.parse(raw) as CtrlPacket;
    } catch {
      return;
    }
    if (!pkt || typeof pkt !== 'object' || typeof pkt.fromId !== 'string') return;
    if (pkt.fromId === this.clientId) return;

    const room = this.activeRoom;
    const isHost = Boolean(room && room.id === roomId && room.host.id === this.clientId);

    if (pkt.kind === 'join_request' && isHost && room) {
      const reqRaw = pkt.request;
      if (!reqRaw || typeof reqRaw.guestId !== 'string') return;
      const req: JoinRequest = {
        guestId: reqRaw.guestId.slice(0, 40),
        guestName: cleanText(reqRaw.guestName, 'O‘yinchi 2', 20),
        guestFighterId: getFighter(reqRaw.guestFighterId).id,
        guestAppearance: sanitizeAppearance(reqRaw.guestAppearance, reqRaw.guestFighterId),
        requestedAt: Date.now(),
      };
      const extraCount = room.extraPlayers ? room.extraPlayers.length : 0;
      const curCount = 1 + (room.guest ? 1 : 0) + extraCount;
      if (this.globalBlocked) {
        this.publishCtrl(room.id, {
          kind: 'join_rejected',
          fromId: this.clientId,
          targetId: req.guestId,
          reason: 'Barcha serverlar bloklangan!',
        });
        return;
      }
      if (curCount >= room.maxPlayers) {
        this.publishCtrl(room.id, {
          kind: 'join_rejected',
          fromId: this.clientId,
          targetId: req.guestId,
          reason: `Server to‘lgan (${curCount}/${room.maxPlayers}).`,
        });
        return;
      }
      room.pendingRequest = req;
      if (!room.guest) room.status = 'pending';
      this.publishRetainedRoom(room.id, roomToSummary(room));
      this.directory.set(room.id, roomToSummary(room));
      this.emitRooms();
      this.onMessage({ type: 'join_request', room: cloneRoom(room), request: req });
      return;
    }

    if (pkt.kind === 'cancel_join' && isHost && room) {
      if (room.pendingRequest?.guestId === pkt.fromId) {
        room.pendingRequest = null;
        room.status = 'open';
        this.publishRetainedRoom(room.id, roomToSummary(room));
        this.directory.set(room.id, roomToSummary(room));
        this.emitRooms();
        this.onMessage({ type: 'room_state', room: cloneRoom(room) });
      }
      return;
    }

    if (pkt.kind === 'join_rejected' && pkt.targetId === this.clientId) {
      if (this.pendingJoinRoomId === roomId) {
        this.pendingJoinRoomId = null;
        this.pendingJoinRequest = null;
        this.unsubscribeRoom(roomId);
        this.onMessage({
          type: 'join_rejected',
          roomId,
          reason: cleanText(pkt.reason, 'So‘rov rad etildi.', 80),
        });
      }
      return;
    }

    if (pkt.kind === 'match_started' && pkt.room && pkt.room.id === roomId) {
      // Guest receives match_started from host
      if (pkt.room.host.id !== pkt.fromId) return;
      if (pkt.room.guest?.id === this.clientId || this.pendingJoinRequest?.guestId === this.clientId) {
        this.pendingJoinRoomId = null;
        this.pendingJoinRequest = null;
        this.activeRoom = cloneRoom(pkt.room);
        this.onMessage({ type: 'match_started', room: cloneRoom(this.activeRoom) });
      }
      return;
    }

    if (pkt.kind === 'attack_req' && isHost && room && room.status === 'locked' && room.guest) {
      if (pkt.fromId !== room.guest.id) return;
      this.processAuthoritativeAttack(
        room,
        room.guest.id,
        pkt.spellId,
        pkt.targetX,
        pkt.targetZ,
        pkt.powerScale,
      );
      return;
    }

    if (pkt.kind === 'attack_event' && room && room.id === roomId && room.host.id === pkt.fromId) {
      this.activeRoom = cloneRoom(pkt.room);
      this.onMessage({
        type: 'attack_event',
        event: pkt.event,
        room: cloneRoom(this.activeRoom),
      });
      return;
    }

    if (pkt.kind === 'match_ended' && room && room.id === roomId && room.host.id === pkt.fromId) {
      this.activeRoom = cloneRoom(pkt.room);
      this.onMessage({ type: 'match_ended', room: cloneRoom(this.activeRoom) });
      return;
    }

    if (pkt.kind === 'rematch_req' && isHost && room && room.guest && pkt.fromId === room.guest.id) {
      this.runRematch(room);
      return;
    }

    if (pkt.kind === 'room_closed') {
      if (this.activeRoom && this.activeRoom.id === roomId) {
        const wasHost = this.activeRoom.host.id === this.clientId;
        if (wasHost && this.activeRoom.guest?.id === pkt.fromId) {
          // Guest left -> host reopens room cleanly
          this.activeRoom.guest = null;
          this.activeRoom.status = 'open';
          this.activeRoom.winnerId = null;
          this.activeRoom.winnerName = null;
          this.publishRetainedRoom(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.directory.set(this.activeRoom.id, roomToSummary(this.activeRoom));
          this.emitRooms();
          this.onMessage({
            type: 'room_closed',
            roomId,
            reason: cleanText(pkt.reason, 'Raqib serverni tark etdi.', 80),
          });
          this.stopHeartbeat();
          this.unsubscribeRoom(roomId);
          this.publishRetainedRoom(roomId, null);
          this.directory.delete(roomId);
          this.activeRoom = null;
          this.emitRooms();
        } else if (!wasHost && this.activeRoom.host.id === pkt.fromId) {
          this.activeRoom = null;
          this.unsubscribeRoom(roomId);
          this.onMessage({
            type: 'room_closed',
            roomId,
            reason: cleanText(pkt.reason, 'Server egasi chiqib ketdi.', 80),
          });
        }
      } else if (this.pendingJoinRoomId === roomId) {
        this.pendingJoinRoomId = null;
        this.pendingJoinRequest = null;
        this.unsubscribeRoom(roomId);
        this.onMessage({
          type: 'join_rejected',
          roomId,
          reason: 'Server egasi chiqib ketdi.',
        });
      }
    }
  }

  private processAuthoritativeAttack(
    room: MatchRoomState,
    attackerId: string,
    spellId: SpellId,
    targetX: number,
    targetZ: number,
    powerScale: number,
  ) {
    if (!room.guest || room.status !== 'locked') return;
    const now = Date.now();
    const prev = this.lastAttackAt.get(attackerId) ?? 0;
    if (now - prev < ATTACK_COOLDOWN_MS) return;
    this.lastAttackAt.set(attackerId, now);

    const isAttackerHost = room.host.id === attackerId;
    const attacker = isAttackerHost ? room.host : room.guest;
    const defender = isAttackerHost ? room.guest : room.host;
    const fighter = getFighter(attacker.fighterId);
    const clampedPower = Math.max(1, Math.min(5, Number(powerScale) || 1));
    const tx = clampCoord(targetX);
    const tz = clampCoord(targetZ);

    const dist = Math.hypot(defender.x - tx, defender.z - tz);
    const hitRadius = 18 + clampedPower * 4.5;
    let damage = 0;
    let knockbackX = 0;
    let knockbackZ = 0;
    let knockbackForce = 0;
    if (dist <= hitRadius) {
      const falloff = Math.max(0.45, 1 - dist / (hitRadius * 1.4));
      damage = Math.round(fighter.attackDmg * (0.75 + clampedPower * 0.42) * falloff);
      defender.hp = Math.max(0, defender.hp - damage);

      // Compute dramatic knockback launch direction away from impact/attacker
      let dx = defender.x - tx;
      let dz = defender.z - tz;
      const dLen = Math.hypot(dx, dz);
      if (dLen < 0.5) {
        dx = defender.x - attacker.x;
        dz = defender.z - attacker.z;
      }
      const norm = Math.max(0.01, Math.hypot(dx, dz));
      knockbackX = dx / norm;
      knockbackZ = dz / norm;
      knockbackForce = Math.round(28 + clampedPower * 14);
    }

    const event: ArenaAttackEvent = {
      id: genId('atk'),
      roomId: room.id,
      attackerId: attacker.id,
      attackerName: attacker.name,
      spellId,
      targetX: tx,
      targetZ: tz,
      damage,
      powerScale: clampedPower,
      knockbackX,
      knockbackZ,
      knockbackForce,
      timestamp: now,
    };

    const snapshot = cloneRoom(room);
    this.publishCtrl(room.id, {
      kind: 'attack_event',
      fromId: this.clientId,
      event,
      room: snapshot,
    });
    this.onMessage({ type: 'attack_event', event, room: snapshot });

    if (defender.hp <= 0) {
      room.status = 'finished';
      room.winnerId = attacker.id;
      room.winnerName = attacker.name;
      const ended = cloneRoom(room);
      this.publishRetainedRoom(room.id, roomToSummary(room));
      this.directory.set(room.id, roomToSummary(room));
      this.emitRooms();
      this.publishCtrl(room.id, {
        kind: 'match_ended',
        fromId: this.clientId,
        room: ended,
      });
      this.onMessage({ type: 'match_ended', room: ended });
    }
  }

  private runRematch(room: MatchRoomState) {
    if (!room.guest) return;
    const hf = getFighter(room.host.fighterId);
    const gf = getFighter(room.guest.fighterId);
    room.status = 'locked';
    room.winnerId = null;
    room.winnerName = null;
    room.host.hp = hf.maxHp;
    room.host.maxHp = hf.maxHp;
    room.host.x = 0;
    room.host.z = 26;
    room.host.yaw = 0;
    room.guest.hp = gf.maxHp;
    room.guest.maxHp = gf.maxHp;
    room.guest.x = 0;
    room.guest.z = -26;
    room.guest.yaw = Math.PI;
    const snap = cloneRoom(room);
    this.publishRetainedRoom(room.id, roomToSummary(room));
    this.directory.set(room.id, roomToSummary(room));
    this.emitRooms();
    this.publishCtrl(room.id, {
      kind: 'match_started',
      fromId: this.clientId,
      room: snap,
    });
    this.onMessage({ type: 'match_started', room: snap });
  }

  private getSortedSummaries(): MatchRoomSummary[] {
    const now = Date.now();
    return Array.from(this.directory.values())
      .filter((r) => now - r.heartbeatAt <= STALE_ROOM_MS)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(({ hostId: _hostId, heartbeatAt: _hb, ...summary }) => summary);
  }

  private pruneAndEmitRooms() {
    const now = Date.now();
    for (const [id, rec] of this.directory.entries()) {
      if (now - rec.heartbeatAt > STALE_ROOM_MS) {
        this.directory.delete(id);
      }
    }
    this.emitRooms();
  }

  private emitRooms() {
    this.onMessage({ type: 'rooms_update', rooms: this.getSortedSummaries() });
  }
}
