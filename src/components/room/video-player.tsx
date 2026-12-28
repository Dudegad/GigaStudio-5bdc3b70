"use client";

import * as React from "react";
import { Link2, Maximize2, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import type { PlaybackState } from "@/lib/room/types";
import { formatTime } from "@/lib/video";

type Props = {
  playback?: PlaybackState | null;
  myId: string | null;
  lastActor: string | null;
  onPlay: (position: number) => void;
  onPause: (position: number) => void;
  onSeek: (position: number, playing: boolean) => void;
  onSetVideo: (url: string) => Promise<boolean>;
};

type Driver = {
  play: (at: number) => void;
  pause: (at: number) => void;
  seek: (at: number) => void;
  setVolume: (v: number) => void;
  getCurrentTime: () => number | null;
  getDuration: () => number | null;
};

const EMPTY: PlaybackState = { video: null, playing: false, position: 0, at: 0 };

const subscribeNone = () => () => {};

export function VideoPlayer({
  playback: playbackProp,
  myId,
  lastActor,
  onPlay,
  onPause,
  onSeek,
  onSetVideo,
}: Props) {
  const playback = playbackProp ?? EMPTY;
  const video = playback.video;
  const frameRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  // Смещение часов: serverTime ≈ Date.now() + offset
  const clockOffset = React.useRef(0);
  const yt = React.useRef<{ current: number | null; duration: number | null; state: number }>({
    current: null,
    duration: null,
    state: -1,
  });
  const interacted = React.useRef(false);
  const [blocked, setBlocked] = React.useState(false);
  const [shownPosition, setShownPosition] = React.useState(0);
  const [mediaDuration, setMediaDuration] = React.useState<number | null>(null);
  const [volume, setVolume] = React.useState(1);
  const [muted, setMuted] = React.useState(false);
  const [dragging, setDragging] = React.useState<number | null>(null);
  const [urlDraft, setUrlDraft] = React.useState("");
  const origin = React.useSyncExternalStore(
    subscribeNone,
    () => window.location.origin,
    () => ""
  );
  const currentUrl = React.useRef<string | null>(null);

  React.useEffect(() => {
    const mark = () => {
      interacted.current = true;
    };
    window.addEventListener("pointerdown", mark, { once: true });
    return () => window.removeEventListener("pointerdown", mark);
  }, []);

  const expectedPosition = React.useCallback(() => {
    if (!video) return 0;
    const serverNow = Date.now() + clockOffset.current;
    const delta = playback.playing ? Math.max(0, (serverNow - playback.at) / 1000) : 0;
    return Math.max(0, playback.position + delta);
  }, [video, playback.playing, playback.position, playback.at]);

  const post = React.useCallback((payload: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(payload), "*");
  }, []);

  const ytCommand = React.useCallback(
    (func: string, args: unknown[] = []) => {
      post({ event: "command", func, args, id: 1, channel: "widget" });
    },
    [post]
  );

  // Применяем состояние к плееру
  React.useEffect(() => {
    if (!video) return;
    const isNewVideo = currentUrl.current !== video.originalUrl;
    const isMine = lastActor != null && lastActor === myId;
    if (isMine && !isNewVideo) {
      currentUrl.current = video.originalUrl;
      return;
    }
    const at = expectedPosition();
    if (isNewVideo) {
      currentUrl.current = video.originalUrl;
      yt.current = { current: null, duration: null, state: -1 };
    }
    const apply = () => {
      if (playback.playing) {
        if (video.kind === "file" && videoRef.current) {
          const el = videoRef.current;
          const start = () => {
            el.currentTime = at;
            el.play().catch(() => setBlocked(true));
          };
          if (el.readyState >= 1) start();
          else el.addEventListener("loadedmetadata", start, { once: true });
        } else if (video.kind === "youtube") {
          ytCommand("seekTo", [at, true]);
          ytCommand("playVideo");
        } else if (video.kind === "vk") {
          post({ method: "play", value: "" });
        } else if (video.kind === "rutube") {
          post({ type: "player:play" });
        }
        if ((video.kind === "vk" || video.kind === "rutube") && !interacted.current) setBlocked(true);
      } else {
        if (video.kind === "file" && videoRef.current) {
          const el = videoRef.current;
          const stop = () => {
            el.currentTime = at;
            el.pause();
          };
          if (el.readyState >= 1) stop();
          else el.addEventListener("loadedmetadata", stop, { once: true });
        } else if (video.kind === "youtube") {
          ytCommand("seekTo", [at, true]);
          ytCommand("pauseVideo");
        } else if (video.kind === "vk") {
          post({ method: "pause", value: "" });
        } else if (video.kind === "rutube") {
          post({ type: "player:pause" });
        }
        setBlocked(false);
      }
    };
    apply();
    // Задержка нужна, чтобы iframe успел загрузиться после смены видео.
    if (isNewVideo) {
      const t = setTimeout(apply, 2500);
      return () => clearTimeout(t);
    }
  }, [video, playback.playing, myId, lastActor, expectedPosition, ytCommand, post]);

  // Слушаем ответы YouTube-плеера
  React.useEffect(() => {
    if (video?.kind !== "youtube") return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      const data = e.data as { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number } };
      if (data?.event === "infoDelivery" && data.info) {
        yt.current.current = typeof data.info.currentTime === "number" ? data.info.currentTime : yt.current.current;
        if (typeof data.info.duration === "number") setMediaDuration(data.info.duration);
        yt.current.duration = typeof data.info.duration === "number" ? data.info.duration : yt.current.duration;
        yt.current.state = typeof data.info.playerState === "number" ? data.info.playerState : yt.current.state;
        if (playback.playing && yt.current.state === 1) setBlocked(false);
      }
      if (data?.event === "onReady") ytCommand("playVideo");
    };
    window.addEventListener("message", onMessage);
    const listen = setInterval(() => {
      post({ event: "listening", id: 1, channel: "widget" });
    }, 1500);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(listen);
    };
  }, [video?.kind, playback.playing, ytCommand, post]);

  // Такт: обновление времени и проверка рассинхрона
  React.useEffect(() => {
    const id = setInterval(() => {
      setShownPosition(expectedPosition());
      if (video?.kind === "file") setMediaDuration(videoRef.current?.duration ?? null);
      else if (video?.kind === "youtube") setMediaDuration(yt.current.duration);
      else setMediaDuration(null);
      clockOffset.current = 0; // единый сервер времени не гарантирован, считаем часы близкими
      if (!video || !playback.playing || dragging != null) return;
      const expected = expectedPosition();
      if (video.kind === "file" && videoRef.current) {
        const el = videoRef.current;
        if (!el.paused && Math.abs(el.currentTime - expected) > 2) el.currentTime = expected;
      }
      if (video.kind === "youtube" && yt.current.current != null) {
        if (yt.current.state === 1 && Math.abs(yt.current.current - expected) > 2) ytCommand("seekTo", [expected, true]);
        if (playback.playing && yt.current.state === 2 && interacted.current) setBlocked(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [video, playback.playing, dragging, expectedPosition, ytCommand]);

  // Громкость
  React.useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = muted;
    }
    if (video?.kind === "youtube") {
      ytCommand("setVolume", [Math.round(volume * 100)]);
      if (muted) ytCommand("mute");
      else ytCommand("unMute");
    }
  }, [volume, muted, video?.kind, ytCommand]);

  const duration = dragging ?? mediaDuration;
  const shown = dragging ?? shownPosition;
  const driver: Driver = {
    play: (at) => {
      if (video?.kind === "file" && videoRef.current) {
        videoRef.current.currentTime = at;
        videoRef.current.play().catch(() => setBlocked(true));
      } else if (video?.kind === "youtube") {
        ytCommand("seekTo", [at, true]);
        ytCommand("playVideo");
      } else if (video?.kind === "vk") post({ method: "play", value: "" });
      else if (video?.kind === "rutube") post({ type: "player:play" });
      setBlocked(false);
    },
    pause: (at) => {
      if (video?.kind === "file" && videoRef.current) {
        videoRef.current.currentTime = at;
        videoRef.current.pause();
      } else if (video?.kind === "youtube") {
        ytCommand("seekTo", [at, true]);
        ytCommand("pauseVideo");
      } else if (video?.kind === "vk") post({ method: "pause", value: "" });
      else if (video?.kind === "rutube") post({ type: "player:pause" });
    },
    seek: (at) => {
      if (video?.kind === "file" && videoRef.current) videoRef.current.currentTime = at;
      else if (video?.kind === "youtube") ytCommand("seekTo", [at, true]);
      else if (video?.kind === "vk") post({ method: "seek", value: at });
      else if (video?.kind === "rutube") post({ type: "player:seek", value: at });
    },
    setVolume: () => {},
    getCurrentTime: () => {
      if (video?.kind === "file") return videoRef.current?.currentTime ?? null;
      if (video?.kind === "youtube") return yt.current.current;
      return null;
    },
    getDuration: () => duration,
  };

  const togglePlay = () => {
    if (!video) return;
    const at = expectedPosition();
    if (playback.playing) {
      driver.pause(at);
      onPause(at);
    } else {
      driver.play(at);
      onPlay(at);
    }
  };

  const resync = () => {
    const at = expectedPosition();
    driver.seek(at);
    if (playback.playing) driver.play(at);
    toast("Позиция синхронизирована");
  };

  const submitUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlDraft.trim()) return;
    const ok = await onSetVideo(urlDraft.trim());
    if (ok) setUrlDraft("");
  };

  const canControl = video != null;
  const knownDuration = duration != null && Number.isFinite(duration) && duration > 0;

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <form onSubmit={submitUrl} className="flex gap-2">
        <Input
          value={urlDraft}
          onChange={(e) => setUrlDraft(e.target.value)}
          placeholder="Вставьте ссылку: YouTube, VK, Rutube или файл .mp4"
          aria-label="Ссылка на видео"
          className="h-9 flex-1"
        />
        <Button type="submit" size="sm" className="h-9 gap-1.5">
          <Link2 className="h-4 w-4" />
          Включить
        </Button>
      </form>

      <div
        ref={frameRef}
        className="relative aspect-video w-full overflow-hidden rounded-[3px] border-2 border-foreground/80 bg-black shadow-retro"
      >
        {video == null && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
            <p className="font-display text-sm font-black uppercase tracking-wide text-zinc-300">
              Пока ничего не включено
            </p>
            <p className="text-xs">
              Вставьте ссылку на видео — оно запустится у всех участников комнаты.
            </p>
          </div>
        )}

        {video?.kind === "file" && (
          <video
            ref={videoRef}
            src={video.embedUrl}
            className="h-full w-full"
            playsInline
            onDurationChange={(e) => setMediaDuration(e.currentTarget.duration)}
          />
        )}

        {(video?.kind === "youtube" || video?.kind === "vk" || video?.kind === "rutube") && (
          <iframe
            ref={iframeRef}
            key={video.embedUrl}
            src={
              video.kind === "youtube" && origin
                ? `${video.embedUrl}&origin=${encodeURIComponent(origin)}`
                : video.embedUrl
            }
            title="Видео"
            className="h-full w-full"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
        )}

        {video && blocked && playback.playing && (
          <button
            type="button"
            onClick={() => {
              interacted.current = true;
              const at = expectedPosition();
              driver.play(at);
              onPlay(at);
            }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-white transition-colors hover:bg-black/50"
          >
            <Play className="h-10 w-10" />
            <span className="text-sm font-medium">Нажмите, чтобы включить звук и воспроизведение</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0"
          onClick={togglePlay}
          disabled={!canControl}
          aria-label={playback.playing ? "Пауза" : "Воспроизвести"}
        >
          {playback.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>

        <span className="w-14 shrink-0 text-center font-mono text-xs tabular-nums text-muted-foreground">
          {video ? formatTime(shown) : "--:--"}
        </span>

        <Slider
          className="min-w-32 flex-1"
          value={[knownDuration ? Math.min(shown, duration!) : 0]}
          max={knownDuration ? duration! : 1}
          step={1}
          disabled={!canControl || !knownDuration}
          onValueChange={([v]) => setDragging(v)}
          onValueCommit={([v]) => {
            setDragging(null);
            if (!canControl) return;
            driver.seek(v);
            onSeek(v, playback.playing);
          }}
          aria-label="Позиция видео"
        />

        <span className="w-14 shrink-0 text-center font-mono text-xs tabular-nums text-muted-foreground">
          {knownDuration ? formatTime(duration!) : "--:--"}
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Включить звук" : "Выключить звук"}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
          <div className="w-20">
            <Slider
              value={[Math.round((muted ? 0 : volume) * 100)]}
              max={100}
              step={1}
              onValueChange={([v]) => {
                setVolume(v / 100);
                setMuted(v === 0);
              }}
              aria-label="Громкость"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={resync}
            disabled={!canControl}
            aria-label="Синхронизировать"
            title="Синхронизировать позицию с комнатой"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => {
              const el = frameRef.current;
              if (!el) return;
              if (document.fullscreenElement) void document.exitFullscreen();
              else void el.requestFullscreen().catch(() => {});
            }}
            aria-label="На весь экран"
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {video && (video.kind === "vk" || video.kind === "rutube") && (
        <p className="text-xs text-muted-foreground">
          Плееры VK и Rutube управляются самим окном видео. Если позиция разошлась — нажмите «Синхронизировать».
        </p>
      )}
    </div>
  );
}
