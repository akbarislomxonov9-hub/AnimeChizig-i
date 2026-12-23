import { SpellId } from './types';
import { CharacterAppearance } from './fighters';

export type MatchRoomStatus = 'open' | 'pending' | 'locked' | 'finished';

export interface PlayerSlot {
  id: string;
  name: string;
  fighterId: string;
  appearance: CharacterAppearance;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  yaw: number;
}

export interface JoinRequest {
  guestId: string;
  guestName: string;
  guestFighterId: string;
  guestAppearance: CharacterAppearance;
  requestedAt: number;
}

export interface MatchRoomSummary {
  id: string;
  serverName: string;
  status: MatchRoomStatus;
  hostName: string;
  hostFighterId: string;
  guestName: string | null;
  guestFighterId: string | null;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface MatchRoomState {
  id: string;
  serverName: string;
  status: MatchRoomStatus;
  host: PlayerSlot;
  guest: PlayerSlot | null;
  extraPlayers?: Array<{ id: string; name: string; fighterId: string }>;
  maxPlayers: number;
  pendingRequest: JoinRequest | null;
  winnerId: string | null;
  winnerName: string | null;
  createdAt: number;
}

export interface ArenaAttackEvent {
  id: string;
  roomId: string;
  attackerId: string;
  attackerName: string;
  spellId: SpellId;
  targetX: number;
  targetZ: number;
  damage: number;
  powerScale: number;
  /** Normalized knockback direction & launch speed when defender takes a hit */
  knockbackX: number;
  knockbackZ: number;
  knockbackForce: number;
  timestamp: number;
}

export type ServerToClientMsg =
  | { type: 'welcome'; clientId: string; rooms: MatchRoomSummary[] }
  | { type: 'rooms_update'; rooms: MatchRoomSummary[] }
  | { type: 'global_block_state'; blocked: boolean }
  | { type: 'room_created'; room: MatchRoomState }
  | { type: 'room_state'; room: MatchRoomState }
  | { type: 'join_request'; room: MatchRoomState; request: JoinRequest }
  | { type: 'join_rejected'; roomId: string; reason: string }
  | { type: 'match_started'; room: MatchRoomState }
  | { type: 'attack_event'; event: ArenaAttackEvent; room: MatchRoomState }
  | { type: 'match_ended'; room: MatchRoomState }
  | { type: 'room_closed'; roomId: string; reason: string }
  | { type: 'error'; message: string };

export type ClientToServerMsg =
  | { type: 'list_rooms' }
  | {
      type: 'create_room';
      serverName: string;
      hostName: string;
      fighterId: string;
      maxPlayers?: number;
      appearance?: CharacterAppearance;
    }
  | {
      type: 'request_join';
      roomId: string;
      guestName: string;
      fighterId: string;
      appearance?: CharacterAppearance;
    }
  | { type: 'cancel_join'; roomId: string }
  | { type: 'respond_join'; roomId: string; guestId: string; accept: boolean }
  | { type: 'block_all_servers'; blocked: boolean }
  | {
      type: 'player_move';
      roomId: string;
      x: number;
      z: number;
      yaw: number;
      action?: 'idle' | 'walk' | 'charge' | 'cast' | 'slash';
    }
  | {
      type: 'arena_attack';
      roomId: string;
      spellId: SpellId;
      targetX: number;
      targetZ: number;
      powerScale: number;
    }
  | { type: 'leave_room'; roomId: string }
  | { type: 'rematch'; roomId: string };
