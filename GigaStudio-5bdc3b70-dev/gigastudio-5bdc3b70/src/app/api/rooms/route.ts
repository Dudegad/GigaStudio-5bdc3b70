import { NextResponse } from "next/server";

import { createRoom } from "@/lib/room/store";

export const dynamic = "force-dynamic";

export async function POST() {
  const snapshot = createRoom();
  return NextResponse.json(snapshot, { status: 201 });
}
