"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogIn, Plus } from "lucide-react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function IndexPage() {
  const router = useRouter();
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const createRoom = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      if (!res.ok) throw new Error();
      const room = (await res.json()) as { code: string };
      router.push(`/room/${room.code}`);
    } catch {
      toast.error("Не удалось создать комнату. Попробуйте ещё раз");
      setBusy(false);
    }
  };

  const joinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = code.trim().toLowerCase();
    if (!/^[a-z0-9]{4}-[a-z0-9]{4}$/.test(normalized)) {
      toast.error("Код выглядит как «abcd-1234»");
      return;
    }
    router.push(`/room/${normalized}`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-4 text-center">
            <h1 className="sr-only">
              Смотрим вместе — синхронный просмотр видео с друзьями
            </h1>
            <Logo large className="justify-center" />
            <p className="text-muted-foreground">
              Синхронный просмотр видео с друзьями: YouTube, VK, Rutube или
              прямой файл — и общий чат рядом.
            </p>
          </div>

          <div className="space-y-3 rounded-[3px] border-2 border-foreground/70 bg-card p-5 shadow-retro sm:p-6">
            <Button
              size="lg"
              className="w-full gap-2"
              onClick={() => void createRoom()}
              disabled={busy}
            >
              <Plus className="h-4 w-4" />
              {busy ? "Создаём…" : "Создать комнату"}
            </Button>

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-widest text-muted-foreground">
              <span className="h-px flex-1 border-t border-dashed border-foreground/30" />
              или войдите по коду
              <span className="h-px flex-1 border-t border-dashed border-foreground/30" />
            </div>

            <form onSubmit={joinByCode} className="flex gap-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="abcd-1234"
                aria-label="Код комнаты"
                className="h-11 flex-1 text-center font-mono font-bold uppercase tracking-widest"
                maxLength={9}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
              <Button
                type="submit"
                variant="outline"
                className="h-11 gap-1.5"
                disabled={!code.trim()}
              >
                <LogIn className="h-4 w-4" />
                Войти
              </Button>
            </form>
          </div>
        </div>
      </main>

      <footer className="border-t-2 border-foreground/70 bg-card px-4 py-3 text-center text-xs text-muted-foreground">
        <p>Открытый проект под лицензией MIT. Собственный дизайн, без брендов сторонних сервисов.</p>
      </footer>
    </div>
  );
}
