import type { VideoSource } from "@/lib/room/types";

const YT_ID = /^[A-Za-z0-9_-]{6,32}$/;
const RUTUBE_ID = /^[0-9a-f]{32}$/i;
const FILE_EXT = /\.(mp4|webm|ogv|ogg|mov|m4v)$/i;

const YT_HOST = /(^|\.)(youtube(-nocookie)?\.com|youtu\.be)$/;
const VK_HOST = /(^|\.)(vk\.com|vk\.ru|vkvideo\.ru)$/;
const RUTUBE_HOST = /(^|\.)rutube\.ru$/;

/** «1ч2м3с» или «90» → секунды */
function parseStart(value: string | null): number {
  if (!value) return 0;
  const m = value.match(/^(?:(\d+)h)?(?:(\d{1,2})m)?(?:(\d{1,2})s)?$/i);
  if (m && (m[1] || m[2] || m[3])) {
    return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  }
  const sec = Number(value);
  return Number.isFinite(sec) && sec >= 0 ? Math.floor(sec) : 0;
}

function parseYouTube(u: URL): VideoSource | null {
  const parts = u.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (u.hostname === "youtu.be") {
    id = parts[0] ?? null;
  } else {
    id = u.searchParams.get("v");
    if (!id && (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live" || parts[0] === "v")) {
      id = parts[1] ?? null;
    }
  }
  if (!id || !YT_ID.test(id)) return null;
  const start = parseStart(u.searchParams.get("t") ?? u.searchParams.get("start"));
  const embedUrl =
    `https://www.youtube-nocookie.com/embed/${id}` +
    `?enablejsapi=1&playsinline=1&rel=0&controls=0${start ? `&start=${start}` : ""}`;
  return { kind: "youtube", originalUrl: u.toString(), embedUrl, providerId: id, startAt: start };
}

function vkEmbed(oid: string, id: string, hash: string | null, originalUrl: string): VideoSource {
  const embedUrl =
    `https://vk.com/video_ext.php?oid=${encodeURIComponent(oid)}&id=${encodeURIComponent(id)}` +
    `${hash ? `&hash=${encodeURIComponent(hash)}` : ""}&js_api=1&hd=2`;
  return { kind: "vk", originalUrl, embedUrl, providerId: `${oid}_${id}`, startAt: 0 };
}

function parseVK(u: URL): VideoSource | null {
  if (u.pathname.endsWith("/video_ext.php")) {
    const oid = u.searchParams.get("oid");
    const id = u.searchParams.get("id");
    const hash = u.searchParams.get("hash");
    if (!oid || !id) return null;
    return vkEmbed(oid, id, hash, u.toString());
  }
  // z=video-123_456%2Fhash в ссылках вида /video.php, /clip.php
  const z = u.searchParams.get("z");
  let m = z ? z.match(/^video(-?\d+)_(\d+)(?:_([A-Za-z0-9]+))?/) : null;
  if (!m) {
    m = u.pathname.match(/\/(?:video|clip)(-?\d+)_(\d+)(?:_([A-Za-z0-9]+))?/);
  }
  if (!m) return null;
  return vkEmbed(m[1], m[2], m[3] ?? null, u.toString());
}

function parseRutube(u: URL): VideoSource | null {
  const m = u.pathname.match(/\/(?:video|shorts|play\/embed)\/([0-9a-f]{32})/i);
  const id = m?.[1];
  if (!id || !RUTUBE_ID.test(id)) return null;
  return {
    kind: "rutube",
    originalUrl: u.toString(),
    embedUrl: `https://rutube.ru/play/embed/${id}`,
    providerId: id,
    startAt: 0,
  };
}

/**
 * Распознаёт ссылку на видео: YouTube, VK, Rutube или прямой файл.
 * Возвращает null, если ссылка не поддерживается.
 */
export function parseVideoUrl(raw: string): VideoSource | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;

  const host = u.hostname.toLowerCase();
  if (YT_HOST.test(host)) return parseYouTube(u);
  if (VK_HOST.test(host)) return parseVK(u);
  if (RUTUBE_HOST.test(host)) return parseRutube(u);
  if (FILE_EXT.test(u.pathname)) {
    return { kind: "file", originalUrl: u.toString(), embedUrl: u.toString(), providerId: null, startAt: 0 };
  }
  return null;
}

/** «1:23:45» / «12:34» для таймеров плеера */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}
