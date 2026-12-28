import type {
  ChatMessage,
  ClientAction,
  Participant,
  PlaybackState,
  RoomEvent,
  RoomSnapshot,
} from "@/lib/room/types";
import { parseVideoUrl } from "@/lib/video";

const CHAT_LIMIT = 200;
const ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomId(length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
  }
  return out;
}

export function newRoomCode(): string {
  return `${randomId(4)}-${randomId(4)}`;
}

export function newParticipantId(): string {
  return randomId(12);
}

export function newMessageId(): string {
  return randomId(16);
}

type Room = {
  code: string;
  playback: PlaybackState;
  messages: ChatMessage[];
  participants: Map<string, Participant>;
  createdAt: number;
  /** Обновление «последней активности» для очистки заброшенных комнат */
  touchedAt: number;
  subscribers: Set<(event: RoomEvent) => void>;
};

// Сохраняем состояние между перезагрузками модуля (hot reload в dev).
const globalStore = globalThis as unknown as { __watchRooms?: Map<string, Room> };
const rooms: Map<string, Room> = (globalStore.__watchRooms ??= new Map());

function now(): number {
  return Date.now();
}

function normalizePlayback(p: PlaybackState | undefined): PlaybackState {
  const t = now();
  if (!p) return { video: null, playing: false, position: 0, at: t };
  return { video: p.video, playing: p.playing, position: p.position, at: p.at || t };
}

export function createRoom(): RoomSnapshot {
  let code = newRoomCode();
  while (rooms.has(code)) code = newRoomCode();
  const room: Room = {
    code,
    playback: normalizePlayback(undefined),
    messages: [],
    participants: new Map(),
    createdAt: now(),
    touchedAt: now(),
    subscribers: new Set(),
  };
  rooms.set(code, room);
  return snapshotOf(room);
}

export function getRoom(code: string): Room | null {
  return rooms.get(code.toLowerCase()) ?? null;
}

export function snapshotOf(room: Room): RoomSnapshot {
  return {
    code: room.code,
    playback: room.playback,
    messages: room.messages,
    participants: [...room.participants.values()],
  };
}

export function listParticipants(room: Room): Participant[] {
  return [...room.participants.values()].sort((a, b) => a.joinedAt - b.joinedAt);
}

const PARTICIPANT_TTL = 2 * 60 * 1000;

/** Убираем участников без активности дольше двух минут (закрытая вкладка) */
function pruneParticipants(room: Room): void {
  const t = now();
  let changed = false;
  for (const [id, p] of room.participants) {
    if (t - p.lastSeen > PARTICIPANT_TTL) {
      room.participants.delete(id);
      changed = true;
    }
  }
  if (changed) {
    publish(room, { type: "participants", participants: listParticipants(room) });
    publish(room, { type: "notice", text: "Кто-то из участников отключился" });
  }
}

export function publish(room: Room, event: RoomEvent): void {
  room.touchedAt = now();
  for (const send of room.subscribers) {
    try {
      send(event);
    } catch {
      // Подписчик отвалился — при очистке соединения он сам отпишется.
    }
  }
}

export function subscribe(room: Room, send: (event: RoomEvent) => void): () => void {
  room.subscribers.add(send);
  return () => {
    room.subscribers.delete(send);
  };
}

export function joinRoom(code: string, name: string): { snapshot: RoomSnapshot; participant: Participant } | null {
  const room = getRoom(code);
  if (!room) return null;
  pruneParticipants(room);
  const participant: Participant = {
    id: newParticipantId(),
    name,
    micOn: false,
    joinedAt: now(),
    lastSeen: now(),
  };
  room.participants.set(participant.id, participant);
  publish(room, { type: "participants", participants: listParticipants(room) });
  publish(room, { type: "notice", text: `${participant.name} присоединился` });
  return { snapshot: snapshotOf(room), participant };
}

export function leaveRoom(code: string, clientId: string): void {
  const room = getRoom(code);
  if (!room) return;
  const participant = room.participants.get(clientId);
  if (!participant) return;
  room.participants.delete(clientId);
  publish(room, { type: "participants", participants: listParticipants(room) });
  publish(room, { type: "notice", text: `${participant.name} вышел` });
}

function applyPlayback(room: Room, actor: string | null, playing: boolean, position: number): void {
  room.playback = { video: room.playback.video, playing, position: Math.max(0, position), at: now() };
  publish(room, { type: "playback", playback: room.playback, actor });
}

/** Применяет действие клиента. Возвращает true, если действие принято. */
export function applyAction(room: Room, action: ClientAction): boolean {
  const actor = room.participants.get(action.clientId);
  if (actor) actor.lastSeen = now();
  pruneParticipants(room);
  switch (action.type) {
    case "set-video": {
      const source = parseVideoUrl(action.url);
      if (!source) return false;
      room.playback = { video: source, playing: true, position: source.startAt, at: now() };
      publish(room, { type: "playback", playback: room.playback, actor: action.clientId });
      return true;
    }
    case "play":
      if (!room.playback.video) return false;
      applyPlayback(room, action.clientId, true, action.position);
      return true;
    case "pause":
      if (!room.playback.video) return false;
      applyPlayback(room, action.clientId, false, action.position);
      return true;
    case "seek":
      if (!room.playback.video) return false;
      applyPlayback(room, action.clientId, action.playing, action.position);
      return true;
    case "chat": {
      const text = action.text.trim().slice(0, 500);
      if (!actor || !text) return false;
      const message: ChatMessage = {
        id: newMessageId(),
        authorId: actor.id,
        author: actor.name,
        text,
        at: now(),
      };
      room.messages.push(message);
      if (room.messages.length > CHAT_LIMIT) room.messages.splice(0, room.messages.length - CHAT_LIMIT);
      publish(room, { type: "chat", message });
      return true;
    }
    case "rename": {
      const name = action.name.trim().slice(0, 24);
      if (!actor || !name || name === actor.name) return false;
      const old = actor.name;
      actor.name = name;
      publish(room, { type: "participants", participants: listParticipants(room) });
      publish(room, { type: "notice", text: `${old} теперь ${name}` });
      return true;
    }
    case "mic": {
      if (!actor || actor.micOn === action.micOn) return false;
      actor.micOn = action.micOn;
      publish(room, { type: "participants", participants: listParticipants(room) });
      return true;
    }
    case "heartbeat":
      if (actor) room.touchedAt = now();
      return true;
    case "leave":
      leaveRoom(room.code, action.clientId);
      return true;
    case "signal":
      if (!room.participants.has(action.target)) return false;
      publish(room, {
        type: "signal",
        from: action.clientId,
        target: action.target,
        payload: action.payload,
      });
      return true;
    default:
      return false;
  }
}

/** Раз в минуту убираем комнаты без активности дольше суток */
export function cleanupRooms(): void {
  const cutoff = now() - 24 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.touchedAt < cutoff) rooms.delete(code);
  }
}
