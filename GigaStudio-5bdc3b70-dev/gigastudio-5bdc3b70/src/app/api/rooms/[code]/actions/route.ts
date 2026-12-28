import { NextResponse } from "next/server";

import type { ClientAction } from "@/lib/room/types";
import { applyAction, getRoom } from "@/lib/room/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const room = getRoom(code);
  if (!room) return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const action = body as ClientAction;
  if (!action || typeof action !== "object" || typeof action.type !== "string") {
    return NextResponse.json({ error: "Некорректное действие" }, { status: 400 });
  }
  const accepted = applyAction(room, action);
  if (!accepted) return NextResponse.json({ error: "Действие отклонено" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
