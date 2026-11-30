import { db } from "@/lib/firebase";
import { generateRoomCode, generateUUID } from "@/lib/utils";
import { Room, Player } from "@/types";
import { doc, setDoc } from "firebase/firestore";
import { NextResponse } from "next/server";
import { getDeckById } from "@/lib/decks";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { hostName, settings, deckId, questionCount } = body;

    if (!hostName) {
      return NextResponse.json({ error: "Host name is required" }, { status: 400 });
    }

    const roomCode = generateRoomCode();
    const hostId = generateUUID();

    const hostPlayer: Player = {
      id: hostId,
      name: hostName,
      score: 0,
      isHost: true,
      connected: true,
    };

    const selectedDeck = await getDeckById(deckId);
    if (!selectedDeck) {
        return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    // Sorteia N perguntas do deck (mantendo a ordem original entre as sorteadas)
    let questions = selectedDeck.questions || [];
    const wanted = Math.floor(Number(questionCount));
    if (wanted >= 1 && wanted < questions.length) {
      const picked = new Set<number>();
      const idx = questions.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      idx.slice(0, wanted).forEach((i) => picked.add(i));
      questions = questions.filter((_, i) => picked.has(i));
    }

    const newRoom: Room = {
      code: roomCode,
      hostId,
      status: 'waiting',
      players: [hostPlayer],
      questions,
      currentQuestionIndex: -1,
      settings: settings || {
        mode: 'time',
        timeLimitPerQuestion: 30,
        showResultsAfterQuestion: true
      },
      createdAt: Date.now(),
    };

    // Save to Firestore
    await setDoc(doc(db, "rooms", roomCode), newRoom);

    return NextResponse.json({ roomCode, hostId, room: newRoom });
  } catch (error) {
    console.error("Error creating room:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
