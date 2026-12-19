import { db } from "@/lib/firebase";
import { Room } from "@/types";
import { doc, runTransaction } from "firebase/firestore";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { code, hostId, playerId } = await req.json();
    if (!code || !hostId || !playerId) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    const roomRef = doc(db, "rooms", code);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return { status: 404, error: "Room not found" };
      const room = snap.data() as Room;
      if (room.hostId !== hostId) return { status: 403, error: "Unauthorized" };
      if (playerId === room.hostId) return { status: 400, error: "Cannot remove host" };
      tx.update(roomRef, { players: room.players.filter((p) => p.id !== playerId) });
      return null;
    });

    if (result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error kicking player:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
