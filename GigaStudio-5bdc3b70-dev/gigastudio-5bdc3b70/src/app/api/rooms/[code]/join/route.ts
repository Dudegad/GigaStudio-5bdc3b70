import { NextResponse } from "next/server";

import { joinRoom } from "@/lib/room/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const name = typeof (body as { name?: unknown })?.name === "string" ? (body as { name: string }).name : "";
  const trimmed = name.trim().slice(0, 24) || "Гость";
  const result = joinRoom(code, trimmed);
  if (!result) return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });
  return NextResponse.json(result, { status: 201 });
}
