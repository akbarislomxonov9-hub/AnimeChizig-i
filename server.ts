import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { FIGHTER_MAP, FIGHTERS, sanitizeAppearance } from './src/game/fighters.ts';
import type {
  ClientToServerMsg,
  MatchRoomState,
  MatchRoomSummary,
  ServerToClientMsg,
} from './src/game/arenaTypes.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const clients = new Map<string, WebSocket>();
const rooms = new Map<string, MatchRoomState>();
const clientRoom = new Map<string, string>();
const attackCooldown = new Map<string, number>();
let globalBlocked = false;

function clampMaxPlayers(val: unknown): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 2;
  return Math.max(2, Math.min(10, n));
}

function cleanText(val: unknown, fallback: string, maxLen = 28): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function getFighter(id: string) {
  return FIGHTER_MAP[id] ?? FIGHTERS[0];
}

function summarizeRooms(): MatchRoomSummary[] {
  return Array.from(rooms.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((r) => {
      const extraCount = r.extraPlayers ? r.extraPlayers.length : 0;
      const maxPlayers = clampMaxPlayers(r.maxPlayers);
      return {
        id: r.id,
        serverName: r.serverName,
        status: globalBlocked ? 'locked' : r.status,
        hostName: r.host.name,
        hostFighterId: r.host.fighterId,
        guestName: r.guest ? r.guest.name : r.pendingRequest ? r.pendingRequest.guestName : null,
        guestFighterId: r.guest
          ? r.guest.fighterId
          : r.pendingRequest
            ? r.pendingRequest.guestFighterId
            : null,
        playerCount: 1 + (r.guest ? 1 : 0) + extraCount,
        maxPlayers,
        createdAt: r.createdAt,
      };
    });
}

function send(ws: WebSocket | undefined, msg: ServerToClientMsg) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function sendToClient(clientId: string, msg: ServerToClientMsg) {
  send(clients.get(clientId), msg);
}

function broadcastRooms() {
  const payload: ServerToClientMsg = {
    type: 'rooms_update',
    rooms: summarizeRooms(),
  };
  const encoded = JSON.stringify(payload);
  clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
  });
}

function broadcastAll(msg: ServerToClientMsg) {
  const encoded = JSON.stringify(msg);
  clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
  });
}

function sendToRoom(room: MatchRoomState, msg: ServerToClientMsg) {
  sendToClient(room.host.id, msg);
  if (room.guest) sendToClient(room.guest.id, msg);
  if (room.extraPlayers) {
    room.extraPlayers.forEach((p) => sendToClient(p.id, msg));
  }
}

function removeClientFromRoom(clientId: string, notifyReason = "Raqib serverni tark etdi") {
  const roomId = clientRoom.get(clientId);
  if (!roomId) return;
  clientRoom.delete(clientId);
  const room = rooms.get(roomId);
  if (!room) return;

  if (room.host.id === clientId) {
    // Host left -> notify guest / pending guest & close room
    if (room.guest) {
      clientRoom.delete(room.guest.id);
      sendToClient(room.guest.id, { type: 'room_closed', roomId, reason: notifyReason });
    }
    if (room.pendingRequest) {
      clientRoom.delete(room.pendingRequest.guestId);
      sendToClient(room.pendingRequest.guestId, {
        type: 'join_rejected',
        roomId,
        reason: 'Server egasi chiqib ketdi',
      });
    }
    rooms.delete(roomId);
    broadcastRooms();
    return;
  }

  if (room.guest?.id === clientId) {
    room.guest = null;
    room.status = 'open';
    room.winnerId = null;
    room.winnerName = null;
    room.host.hp = room.host.maxHp;
    sendToClient(room.host.id, { type: 'room_state', room });
    sendToClient(room.host.id, {
      type: 'error',
      message: `${notifyReason}. Server yana ochildi!`,
    });
    broadcastRooms();
    return;
  }

  if (room.pendingRequest?.guestId === clientId) {
    room.pendingRequest = null;
    if (!room.guest) room.status = 'open';
    sendToClient(room.host.id, { type: 'room_state', room });
    broadcastRooms();
    return;
  }

  if (room.extraPlayers?.some((p) => p.id === clientId)) {
    room.extraPlayers = room.extraPlayers.filter((p) => p.id !== clientId);
    sendToRoom(room, { type: 'room_state', room });
    broadcastRooms();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: summarizeRooms() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(6).toString('hex');
    clients.set(clientId, ws);

    send(ws, {
      type: 'welcome',
      clientId,
      rooms: summarizeRooms(),
    });
    if (globalBlocked) {
      send(ws, { type: 'global_block_state', blocked: true });
    }

    ws.on('message', (raw) => {
      let msg: ClientToServerMsg;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMsg;
      } catch {
        return;
      }

      if (msg.type === 'list_rooms') {
        send(ws, { type: 'rooms_update', rooms: summarizeRooms() });
        send(ws, { type: 'global_block_state', blocked: globalBlocked });
        return;
      }

      if (msg.type === 'block_all_servers') {
        globalBlocked = Boolean(msg.blocked);
        rooms.forEach((r) => {
          if (globalBlocked) {
            if (r.pendingRequest) {
              sendToClient(r.pendingRequest.guestId, {
                type: 'join_rejected',
                roomId: r.id,
                reason: 'Barcha serverlar bloklandi!',
              });
              clientRoom.delete(r.pendingRequest.guestId);
              r.pendingRequest = null;
            }
            if (r.status === 'open' || r.status === 'pending') {
              r.status = 'locked';
            }
          } else if (r.status === 'locked' && !r.guest) {
            r.status = 'open';
          }
        });
        broadcastAll({ type: 'global_block_state', blocked: globalBlocked });
        broadcastRooms();
        return;
      }

      if (msg.type === 'create_room') {
        if (globalBlocked) {
          send(ws, {
            type: 'error',
            message: 'Barcha serverlar bloklangan! Avval blokdan chiqaring.',
          });
          return;
        }
        removeClientFromRoom(clientId, 'Host yangi server yaratdi');
        const fighter = getFighter(msg.fighterId);
        const roomId = `srv_${crypto.randomBytes(4).toString('hex')}`;
        const room: MatchRoomState = {
          id: roomId,
          serverName: cleanText(msg.serverName, `${cleanText(msg.hostName, 'Jangchi')} arenasi`, 32),
          status: 'open',
          maxPlayers: clampMaxPlayers(msg.maxPlayers ?? 2),
          host: {
            id: clientId,
            name: cleanText(msg.hostName, 'O‘yinchi 1', 20),
            fighterId: fighter.id,
            appearance: sanitizeAppearance(msg.appearance, fighter.id),
            hp: fighter.maxHp,
            maxHp: fighter.maxHp,
            x: 0,
            z: 28,
            yaw: 0,
          },
          guest: null,
          extraPlayers: [],
          pendingRequest: null,
          winnerId: null,
          winnerName: null,
          createdAt: Date.now(),
        };
        rooms.set(roomId, room);
        clientRoom.set(clientId, roomId);
        send(ws, { type: 'room_created', room });
        broadcastRooms();
        return;
      }

      if (msg.type === 'request_join') {
        if (globalBlocked) {
          send(ws, {
            type: 'join_rejected',
            roomId: msg.roomId,
            reason: 'Barcha serverlar bloklangan!',
          });
          return;
        }
        const room = rooms.get(msg.roomId);
        if (!room) {
          send(ws, { type: 'error', message: 'Bu server topilmadi yoki yopilgan.' });
          return;
        }
        if (room.host.id === clientId) {
          send(ws, { type: 'error', message: 'O‘z serveringizga kira olmaysiz.' });
          return;
        }
        const curCount = 1 + (room.guest ? 1 : 0) + (room.extraPlayers ? room.extraPlayers.length : 0);
        const maxPlayers = clampMaxPlayers(room.maxPlayers);
        if (room.status === 'finished' || curCount >= maxPlayers) {
          send(ws, {
            type: 'join_rejected',
            roomId: room.id,
            reason: `Server to‘lgan (${curCount}/${maxPlayers} kishi)!`,
          });
          return;
        }
        if (room.pendingRequest && room.pendingRequest.guestId !== clientId) {
          send(ws, {
            type: 'join_rejected',
            roomId: room.id,
            reason: 'Hozir boshqa o‘yinchining so‘rovi ko‘rilmoqda.',
          });
          return;
        }

        removeClientFromRoom(clientId);
        const fighter = getFighter(msg.fighterId);
        const req = {
          guestId: clientId,
          guestName: cleanText(msg.guestName, 'O‘yinchi 2', 20),
          guestFighterId: fighter.id,
          guestAppearance: sanitizeAppearance(msg.appearance, fighter.id),
          requestedAt: Date.now(),
        };
        room.pendingRequest = req;
        if (!room.guest) room.status = 'pending';
        clientRoom.set(clientId, room.id);

        send(ws, { type: 'room_state', room });
        sendToClient(room.host.id, { type: 'join_request', room, request: req });
        broadcastRooms();
        return;
      }

      if (msg.type === 'cancel_join') {
        const room = rooms.get(msg.roomId);
        if (!room || room.pendingRequest?.guestId !== clientId) return;
        room.pendingRequest = null;
        if (!room.guest) room.status = globalBlocked ? 'locked' : 'open';
        clientRoom.delete(clientId);
        sendToClient(room.host.id, { type: 'room_state', room });
        broadcastRooms();
        return;
      }

      if (msg.type === 'respond_join') {
        const room = rooms.get(msg.roomId);
        if (!room || room.host.id !== clientId) return;
        if (!room.pendingRequest || room.pendingRequest.guestId !== msg.guestId) return;

        const req = room.pendingRequest;
        room.pendingRequest = null;

        if (!msg.accept) {
          if (!room.guest) room.status = globalBlocked ? 'locked' : 'open';
          clientRoom.delete(req.guestId);
          sendToClient(req.guestId, {
            type: 'join_rejected',
            roomId: room.id,
            reason: 'Server egasi so‘rovni rad etdi (Yo‘q).',
          });
          sendToClient(room.host.id, { type: 'room_state', room });
          broadcastRooms();
          return;
        }

        // If primary guest slot is already occupied, admit into extraPlayers up to maxPlayers
        if (room.guest) {
          if (!room.extraPlayers) room.extraPlayers = [];
          const curCount = 1 + 1 + room.extraPlayers.length;
          const maxPlayers = clampMaxPlayers(room.maxPlayers);
          if (curCount >= maxPlayers) {
            clientRoom.delete(req.guestId);
            sendToClient(req.guestId, {
              type: 'join_rejected',
              roomId: room.id,
              reason: `Server to‘lgan (${curCount}/${maxPlayers} kishi)!`,
            });
            sendToClient(room.host.id, { type: 'room_state', room });
            broadcastRooms();
            return;
          }
          room.extraPlayers.push({
            id: req.guestId,
            name: req.guestName,
            fighterId: req.guestFighterId,
          });
          sendToClient(req.guestId, { type: 'match_started', room });
          sendToRoom(room, { type: 'room_state', room });
          broadcastRooms();
          return;
        }

        // Accepted! Atomically LOCK the server & drop BOTH players into the 1v1 Arena!
        const hostFighter = getFighter(room.host.fighterId);
        const guestFighter = getFighter(req.guestFighterId);
        room.status = 'locked';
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

        sendToRoom(room, { type: 'match_started', room });
        broadcastRooms();
        return;
      }

      if (msg.type === 'player_move') {
        const room = rooms.get(msg.roomId);
        if (!room || room.status !== 'locked') return;
        const slot =
          room.host.id === clientId
            ? room.host
            : room.guest?.id === clientId
              ? room.guest
              : null;
        if (!slot) return;
        slot.x = Math.max(-68, Math.min(68, Number(msg.x) || 0));
        slot.z = Math.max(-68, Math.min(68, Number(msg.z) || 0));
        slot.yaw = Number(msg.yaw) || 0;
        const other = room.host.id === clientId ? room.guest : room.host;
        if (other) sendToClient(other.id, { type: 'room_state', room });
        return;
      }

      if (msg.type === 'arena_attack') {
        const room = rooms.get(msg.roomId);
        if (!room || room.status !== 'locked' || !room.guest) return;
        const isHost = room.host.id === clientId;
        const isGuest = room.guest.id === clientId;
        if (!isHost && !isGuest) return;

        const now = Date.now();
        const prevT = attackCooldown.get(clientId) ?? 0;
        if (now - prevT < 260) return;
        attackCooldown.set(clientId, now);

        const attacker = isHost ? room.host : room.guest;
        const defender = isHost ? room.guest : room.host;
        const fighter = getFighter(attacker.fighterId);
        const clampedPower = Math.max(1, Math.min(5, Number(msg.powerScale) || 1));
        const tx = Math.max(-68, Math.min(68, Number(msg.targetX) || 0));
        const tz = Math.max(-68, Math.min(68, Number(msg.targetZ) || 0));

        // Server-authoritative distance check, damage & knockback launch vector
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
          let dx = defender.x - tx;
          let dz = defender.z - tz;
          if (Math.hypot(dx, dz) < 0.5) {
            dx = defender.x - attacker.x;
            dz = defender.z - attacker.z;
          }
          const norm = Math.max(0.01, Math.hypot(dx, dz));
          knockbackX = dx / norm;
          knockbackZ = dz / norm;
          knockbackForce = Math.round(28 + clampedPower * 14);
        }

        const event = {
          id: `atk_${crypto.randomBytes(4).toString('hex')}`,
          roomId: room.id,
          attackerId: attacker.id,
          attackerName: attacker.name,
          spellId: msg.spellId,
          targetX: tx,
          targetZ: tz,
          damage,
          powerScale: clampedPower,
          knockbackX,
          knockbackZ,
          knockbackForce,
          timestamp: now,
        };

        sendToRoom(room, { type: 'attack_event', event, room });

        if (defender.hp <= 0) {
          room.status = 'finished';
          room.winnerId = attacker.id;
          room.winnerName = attacker.name;
          sendToRoom(room, { type: 'match_ended', room });
          broadcastRooms();
        }
        return;
      }

      if (msg.type === 'rematch') {
        const room = rooms.get(msg.roomId);
        if (!room || !room.guest) return;
        if (room.host.id !== clientId && room.guest.id !== clientId) return;
        const hf = getFighter(room.host.fighterId);
        const gf = getFighter(room.guest.fighterId);
        room.status = 'locked';
        room.winnerId = null;
        room.winnerName = null;
        room.host.hp = hf.maxHp;
        room.host.x = 0;
        room.host.z = 26;
        room.host.yaw = 0;
        room.guest.hp = gf.maxHp;
        room.guest.x = 0;
        room.guest.z = -26;
        room.guest.yaw = Math.PI;
        sendToRoom(room, { type: 'match_started', room });
        broadcastRooms();
        return;
      }

      if (msg.type === 'leave_room') {
        removeClientFromRoom(clientId);
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(clientId, 'Raqib aloqadan uzildi');
      clients.delete(clientId);
      attackCooldown.delete(clientId);
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Qo'l Sehri 1v1 Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
