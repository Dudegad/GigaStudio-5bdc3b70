"use client";

import * as React from "react";
import { SendHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/room/types";

type Props = {
  messages: ChatMessage[];
  myId: string | null;
  onSend: (text: string) => void;
  className?: string;
};

function timeLabel(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function ChatPanel({ messages, myId, onSend, className }: Props) {
  const [draft, setDraft] = React.useState("");
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft("");
  };

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <ScrollArea className="min-h-0 flex-1 pr-3">
        <div className="flex flex-col gap-2 py-1">
          {messages.length === 0 && (
            <p className="px-1 py-4 text-center text-sm text-muted-foreground">
              Здесь появятся сообщения и события комнаты.
            </p>
          )}
          {messages.map((m) =>
            m.authorId === "" ? (
              <p key={m.id} className="px-1 text-center text-xs text-muted-foreground">
                {m.text}
              </p>
            ) : (
              <div key={m.id} className={cn("flex flex-col", m.authorId === myId ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-[2px] border px-3 py-1.5 text-sm shadow-retro-sm",
                    m.authorId === myId
                      ? "border-primary/70 bg-primary text-primary-foreground"
                      : "border-foreground/40 bg-muted text-foreground"
                  )}
                >
                  {m.authorId !== myId && (
                    <p className="text-xs font-medium opacity-70">{m.author}</p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                </div>
                <span className="px-1 text-[10px] tabular-nums text-muted-foreground">{timeLabel(m.at)}</span>
              </div>
            )
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <form onSubmit={submit} className="flex shrink-0 gap-2 border-t pt-3">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Написать сообщение…"
          aria-label="Сообщение"
          maxLength={500}
          className="h-9 flex-1"
        />
        <Button type="submit" size="icon" className="h-9 w-9 shrink-0" disabled={!draft.trim()} aria-label="Отправить">
          <SendHorizontal className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
