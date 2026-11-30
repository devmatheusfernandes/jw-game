import { db } from "@/lib/firebase";
import { Room } from "@/types";
import { doc, runTransaction } from "firebase/firestore";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function POST(req: Request) {
  try {
    const { code, playerId, answer, questionId } = await req.json();

    if (!code || !playerId || answer === undefined) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    const roomRef = doc(db, "rooms", code);

    // Transação: várias respostas simultâneas não se sobrescrevem
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) throw new HttpError(404, "Room not found");
      const room = snap.data() as Room;

      if (room.status !== "playing") throw new HttpError(400, "Game not active");

      const question = room.questions[room.currentQuestionIndex];
      if (!question || question.id !== questionId) throw new HttpError(400, "Question expired or invalid");

      if (room.isShowingResults) throw new HttpError(400, "Results already shown");

      // Depois do tempo (3s de tolerância para latência) não aceita
      if (room.questionStartTime) {
        const limitMs = (question.timeLimit || room.settings.timeLimitPerQuestion || 30) * 1000;
        if (Date.now() - room.questionStartTime > limitMs + 3000) throw new HttpError(400, "Time is up");
      }

      const idx = room.players.findIndex((p) => p.id === playerId);
      if (idx === -1) throw new HttpError(404, "Player not found");

      // A resposta confirmada é definitiva
      const current = room.players[idx].currentAnswer;
      if (current !== undefined && current !== null) return;

      const players = [...room.players];
      players[idx] = { ...players[idx], currentAnswer: answer, answerTimestamp: Date.now() };
      tx.update(roomRef, { players });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error submitting answer:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
