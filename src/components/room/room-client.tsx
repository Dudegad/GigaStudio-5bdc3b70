"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Clapperboard, Copy, Users } from "lucide-react";
import { toast } from "sonner";

import { ChatPanel } from "@/components/room/chat-panel";
import { VideoPlayer } from "@/components/room/video-player";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Participant } from "@/lib/room/types";
import { useRoomConnection } from "@/lib/room/use-room";
import { cn } from "@/lib/utils";

type Me = { id: string; name: string };

const NAME_KEY = "watch:name";

const subscribeNone = () => () => {};

export function RoomClient({ code }: { code: string }) {
  const [me, setMe] = React.useState<Me | null>(null);
  const [nameDraft, setNameDraft] = React.useState<string | null>(null);
  const [joining, setJoining] = React.useState(false);
  const [roomMissing, setRoomMissing] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const { snapshot, connected, lastPlaybackActor, send } = useRoomConnection(
    code,
    me?.id ?? null
  );

  // Имя запоминаем, чтобы при следующем входе не вводить заново.
  const storedName = React.useSyncExternalStore(
    subscribeNone,
    () => window.sessionStorage.getItem(NAME_KEY) ?? "",
    () => ""
  );
  const nameValue = nameDraft ?? storedName;

  React.useEffect(() => {
    if (!me) return;
    const onHide = () => {
      void fetch(`/api/rooms/${encodeURIComponent(code)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "leave", clientId: me.id }),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [code, me]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joining) return;
    setJoining(true);
    try {
      const name = nameValue.trim().slice(0, 24) || "Гость";
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.status === 404) {
        setRoomMissing(true);
        return;
      }
      if (!res.ok) {
        toast.error("Не удалось войти. Попробуйте ещё раз");
        return;
      }
      const data = (await res.json()) as { participant: Participant };
      window.sessionStorage.setItem(NAME_KEY, name);
      setMe({ id: data.participant.id, name: data.participant.name });
    } catch {
      toast.error("Нет связи с сервером");
    } finally {
      setJoining(false);
    }
  };

  const copyLink = async () => {
    const link = `${window.location.origin}/room/${code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast("Ссылка скопирована");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(link);
    }
  };

  const setVideo = React.useCallback(
    async (url: string) => {
      const res = await send({ type: "set-video", url });
      if (!res.ok) toast.error("Ссылка не поддерживается");
      return res.ok;
    },
    [send]
  );

  const sendChat = React.useCallback(
    (text: string) => {
      void send({ type: "chat", text }).then((res) => {
        if (!res.ok) toast.error("Сообщение не отправлено");
      });
    },
    [send]
  );

  if (roomMissing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <h1 className="font-display text-2xl font-black uppercase tracking-wide">
          Комната не найдена
        </h1>
        <p className="text-muted-foreground">
          Возможно, код введён с ошибкой или комната уже закрылась.
        </p>
        <Button asChild className="mt-2">
          <Link href="/">На главную</Link>
        </Button>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-6 rounded-[3px] border-2 border-foreground/70 bg-card p-6 shadow-retro">
          <div className="space-y-1.5 text-center">
            <h1 className="font-display text-xl font-black uppercase tracking-wide">
              Вход в комнату
            </h1>
            <p className="text-sm text-muted-foreground">
              Комната <span className="font-mono font-bold text-foreground">{code}</span>
            </p>
          </div>
          <form onSubmit={join} className="space-y-3">
            <Input
              value={nameValue}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Ваше имя"
              aria-label="Ваше имя"
              maxLength={24}
            />
            <Button type="submit" className="w-full" disabled={joining}>
              {joining ? "Входим…" : "Войти"}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const participants = snapshot?.participants ?? [];

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-2 border-foreground/70 bg-card px-4 py-2.5">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide"
        >
          <Clapperboard className="h-4 w-4" />
          Смотрим вместе
        </Link>
        <div className="flex items-center gap-1">
          <code className="rounded-[2px] border border-foreground/40 bg-muted px-2.5 py-1 font-mono text-sm font-bold">
            {code}
          </code>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => void copyLink()}
            aria-label="Скопировать ссылку на комнату"
            title="Скопировать ссылку на комнату"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col px-4 py-4">
        <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-h-0 lg:overflow-y-auto lg:pr-1">
            <Card className="p-4 sm:p-5">
              <VideoPlayer
                playback={snapshot?.playback ?? null}
                myId={me.id}
                lastActor={lastPlaybackActor}
                onPlay={(position) => void send({ type: "play", position })}
                onPause={(position) => void send({ type: "pause", position })}
                onSeek={(position, playing) =>
                  void send({ type: "seek", position, playing })
                }
                onSetVideo={setVideo}
              />
            </Card>
          </div>

          <Card className="flex h-[65svh] min-h-0 flex-col lg:h-auto">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b px-4 py-3">
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                Участники
                <span className="font-sans font-normal normal-case tracking-normal text-muted-foreground">
                  · {participants.length}
                </span>
              </CardTitle>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  className={cn(
                    "h-2 w-2 border border-foreground/50",
                    connected ? "bg-emerald-500" : "bg-amber-500"
                  )}
                />
                {connected ? "На связи" : "Подключение…"}
              </span>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col gap-3 p-3">
              <div className="flex flex-wrap gap-1.5">
                {participants.length === 0 && (
                  <p className="text-xs text-muted-foreground">Пока никого нет</p>
                )}
                {participants.map((p) => (
                  <span
                    key={p.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[2px] border py-0.5 pl-1 pr-2 text-xs",
                      p.id === me.id
                        ? "border-primary/60 bg-accent text-foreground"
                        : "border-foreground/40 bg-muted"
                    )}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-foreground/40 bg-background text-[10px] font-black uppercase">
                      {p.name.slice(0, 1)}
                    </span>
                    {p.name}
                    {p.id === me.id && <span className="text-muted-foreground">(вы)</span>}
                  </span>
                ))}
              </div>
              <ChatPanel
                messages={snapshot?.messages ?? []}
                myId={me.id}
                onSend={sendChat}
                className="min-h-0 flex-1"
              />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
