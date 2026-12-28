"use client";

import * as React from "react";

import type { ClientActionInput, RoomEvent, RoomSnapshot } from "@/lib/room/types";

type SendResult = { ok: boolean };

type RoomConnection = {
  snapshot: RoomSnapshot | null;
  connected: boolean;
  /** null — инициатор сам уже в нужном состоянии */
  lastPlaybackActor: string | null;
  send: (action: ClientActionInput) => Promise<SendResult>;
};

export function useRoomConnection(code: string, clientId: string | null): RoomConnection {
  const [snapshot, setSnapshot] = React.useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = React.useState(false);
  const [lastPlaybackActor, setLastPlaybackActor] = React.useState<string | null>(null);

  const applyEvent = React.useCallback((event: RoomEvent) => {
    setSnapshot((prev) => {
      const base: RoomSnapshot = prev ?? {
        code,
        playback: { video: null, playing: false, position: 0, at: Date.now() },
        messages: [],
        participants: [],
      };
      switch (event.type) {
        case "playback":
          setLastPlaybackActor(event.actor);
          return { ...base, playback: event.playback };
        case "chat":
          return { ...base, messages: [...base.messages, event.message].slice(-200) };
        case "participants":
          return { ...base, participants: event.participants };
        case "notice":
          return {
            ...base,
            messages: [
              ...base.messages,
              { id: `notice-${Date.now()}-${Math.random()}`, authorId: "", author: "", text: event.text, at: Date.now() },
            ].slice(-200),
          };
        default:
          return base;
      }
    });
  }, [code]);

  React.useEffect(() => {
    if (!clientId) return;
    let disposed = false;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events`);
      es.onopen = () => setConnected(true);
      es.onmessage = (e) => {
        try {
          const event = JSON.parse(e.data) as RoomEvent | { type: "ping" };
          if (event.type === "ping") return;
          applyEvent(event as RoomEvent);
        } catch {
          // Игнорируем повреждённые события.
        }
      };
      es.onerror = () => {
        setConnected(false);
        es?.close();
        if (!disposed) retryTimer = setTimeout(connect, 1500);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [code, clientId, applyEvent]);

  const send = React.useCallback(
    async (action: ClientActionInput): Promise<SendResult> => {
      if (!clientId) return { ok: false };
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...action, clientId }),
        });
        return { ok: res.ok };
      } catch {
        return { ok: false };
      }
    },
    [code, clientId]
  );

  // Первичная загрузка состояния комнаты (до открытия потока).
  React.useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    fetch(`/api/rooms/${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: RoomSnapshot | null) => {
        if (!cancelled && snap) setSnapshot((prev) => prev ?? snap);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [code, clientId]);

  // Пульс, чтобы сервер считал участника активным.
  React.useEffect(() => {
    if (!clientId) return;
    const timer = setInterval(() => {
      void send({ type: "heartbeat" });
    }, 30_000);
    return () => clearInterval(timer);
  }, [clientId, send]);

  return { snapshot, connected, lastPlaybackActor, send };
}
