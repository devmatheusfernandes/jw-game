"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Deck, getDeckById } from "@/lib/decks";
import { Question, GameMode } from "@/types";
import { SoloGame, SoloLoading, SoloSettings } from "@/components/game/SoloGame";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { SettingsDropdown } from "@/components/ui/SettingsDropdown";

function shuffleSample<T>(arr: T[], n: number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

function SoloContent({ deckId }: { deckId: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [round, setRound] = useState(0);

  const mode: GameMode = sp.get("m") === "all_answered" ? "all_answered" : "time";
  const settings: SoloSettings = {
    mode,
    timeLimit: Math.min(Math.max(Number(sp.get("t")) || 30, 5), 180),
    dynamicScoring: sp.get("d") === "1",
  };
  const n = Number(sp.get("n")) || 0;

  const draw = useCallback(
    (d: Deck) => {
      const all = d.questions || [];
      const count = n >= 1 && n < all.length ? n : all.length;
      setQuestions(shuffleSample(all, count)); // sorteia e embaralha a ordem
      setRound((r) => r + 1);
    },
    [n]
  );

  useEffect(() => {
    getDeckById(deckId)
      .then((d) => {
        if (d) {
          setDeck(d);
          draw(d);
        }
      })
      .finally(() => setLoading(false));
  }, [deckId, draw]);

  if (loading) return <SoloLoading />;

  if (!deck || questions.length === 0) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center flex-col gap-4 p-4 text-center bg-zinc-50 dark:bg-zinc-950">
        <AlertCircle className="w-12 h-12 text-red-500" />
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">Tema não encontrado</h1>
        <button onClick={() => router.push("/")} className="px-6 py-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl font-medium">
          Voltar ao Início
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-indigo-50 via-white to-blue-50 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950 flex flex-col relative overflow-hidden">
      <header className="sticky top-0 z-50 px-4 py-3 backdrop-blur-md bg-white/70 dark:bg-zinc-900/80 border-b border-zinc-200/50 dark:border-zinc-800 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 shrink-0 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xs">JW</div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">Modo Solo</span>
            <span className="text-sm font-bold text-zinc-900 dark:text-white leading-none truncate">{deck.title}</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SettingsDropdown />
          <ThemeToggle />
          <button onClick={() => router.push("/")} className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-white">
            Sair
          </button>
        </div>
      </header>
      <main className="flex-1 w-full max-w-3xl mx-auto p-4 z-10">
        <SoloGame key={round} title={deck.title} questions={questions} settings={settings} onRestart={() => draw(deck)} />
      </main>
    </div>
  );
}

export default function SoloPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = use(params);
  return (
    <Suspense fallback={<SoloLoading />}>
      <SoloContent deckId={deckId} />
    </Suspense>
  );
}
