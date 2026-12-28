import { NextResponse } from "next/server";

import { getRoom, snapshotOf } from "@/lib/room/store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const room = getRoom(code);
  if (!room) return NextResponse.json({ error: "Комната не найдена" }, { status: 404 });
  return NextResponse.json(snapshotOf(room));
}
