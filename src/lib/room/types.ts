/** Общие типы комнаты: используются и на сервере (API), и в браузере. */

export type VideoKind = "youtube" | "vk" | "rutube" | "file";

export type VideoSource = {
  kind: VideoKind;
  /** Ссылка, вставленная пользователем */
  originalUrl: string;
  /** Ссылка для встраивания плеера */
  embedUrl: string;
  /** Идентификатор видео у провайдера, если есть */
  providerId: string | null;
  /** Начальная позиция из ссылки, секунды */
  startAt: number;
};

export type PlaybackState = {
  video: VideoSource | null;
  playing: boolean;
  /** Позиция в секундах на момент at */
  position: number;
  /** Метка серверного времени (мс), когда зафиксирована позиция */
  at: number;
};

export type ChatMessage = {
  id: string;
  authorId: string;
  author: string;
  text: string;
  /** Метка времени (мс) */
  at: number;
};

export type Participant = {
  id: string;
  name: string;
  micOn: boolean;
  /** Когда участник вошёл (мс) */
  joinedAt: number;
  /** Последняя активность (мс), для очистки »призраков» */
  lastSeen: number;
};

export type RoomSnapshot = {
  code: string;
  playback: PlaybackState;
  messages: ChatMessage[];
  participants: Participant[];
};

/** Сообщения сигналинга WebRTC для голосового общения */
export type SignalPayload =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit | null };

/** Действие клиента, отправляемое на сервер комнаты */
export type ClientAction =
  | { type: "set-video"; clientId: string; url: string }
  | { type: "play"; clientId: string; position: number }
  | { type: "pause"; clientId: string; position: number }
  | { type: "seek"; clientId: string; position: number; playing: boolean }
  | { type: "chat"; clientId: string; text: string }
  | { type: "rename"; clientId: string; name: string }
  | { type: "mic"; clientId: string; micOn: boolean }
  | { type: "heartbeat"; clientId: string }
  | { type: "leave"; clientId: string }
  | { type: "signal"; clientId: string; target: string; payload: SignalPayload };

/** Действие без clientId: клиентское приложение дополняет им при отправке */
type WithoutClientId<T> = T extends unknown ? Omit<T, "clientId"> : never;
export type ClientActionInput = WithoutClientId<ClientAction>;

/** Событие комнаты, рассылаемое подписчикам */
export type RoomEvent =
  | { type: "hello"; snapshot: RoomSnapshot }
  | { type: "playback"; playback: PlaybackState; actor: string | null }
  | { type: "chat"; message: ChatMessage }
  | { type: "participants"; participants: Participant[] }
  | { type: "signal"; from: string; target: string; payload: SignalPayload }
  | { type: "notice"; text: string };
