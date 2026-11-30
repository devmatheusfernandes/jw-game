"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Home, Loader2, Play, RotateCcw, Trophy } from "lucide-react";
import { Question, GameMode } from "@/types";
import { AnswerOptions, AnswerValue } from "@/components/game/AnswerOptions";
import { useSound } from "@/hooks/useSound";
import { useHaptic } from "@/hooks/useHaptic";
import { triggerConfetti } from "@/lib/confetti";
import { cn } from "@/lib/utils";

export interface SoloSettings {
  mode: GameMode; // 'time' | 'all_answered' (zen = sem tempo)
  timeLimit: number;
  dynamicScoring: boolean;
}

interface SoloGameProps {
  title: string;
  questions: Question[];
  settings: SoloSettings;
  onRestart: () => void;
}

interface Result {
  question: Question;
  answer: AnswerValue | null;
  correct: boolean;
  points: number;
}

export function SoloGame({ title, questions, settings, onRestart }: SoloGameProps) {
  const router = useRouter();
  const { play } = useSound();
  const { triggerSuccess, triggerError, triggerVictory } = useHaptic();

  const timed = settings.mode === "time";
  const [index, setIndex] = useState(0);
  const [marked, setMarked] = useState<AnswerValue | null>(null);
  const [confirmed, setConfirmed] = useState<AnswerValue | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(timed ? settings.timeLimit : null);
  const startRef = useRef<number>(Date.now());

  const finished = index >= questions.length;
  const question = questions[index];
  const score = results.reduce((s, r) => s + r.points, 0);

  const reveal = useCallback(
    (answer: AnswerValue | null) => {
      if (!question) return;
      const correct = answer !== null && answer === question.correctAnswer;
      let points = 0;
      if (correct) {
        if (settings.dynamicScoring && timed) {
          const limit = settings.timeLimit * 1000;
          const elapsed = Math.min(Math.max(Date.now() - startRef.current, 0), limit);
          points = Math.round(100 + 900 * (1 - elapsed / limit));
        } else {
          points = 10;
        }
      }
      setConfirmed(answer);
      setRevealed(true);
      setResults((r) => [...r, { question, answer, correct, points }]);
      if (answer === null) {
        play("wrong");
        triggerError();
      } else if (correct) {
        play("correct");
        triggerSuccess();
      } else {
        play("wrong");
        triggerError();
      }
    },
    [question, settings, timed, play, triggerError, triggerSuccess]
  );

  const next = () => {
    setMarked(null);
    setConfirmed(null);
    setRevealed(false);
    startRef.current = Date.now();
    setTimeLeft(timed ? settings.timeLimit : null);
    setIndex((i) => i + 1);
  };

  // Cronômetro
  useEffect(() => {
    if (!timed || revealed || finished) return;
    const t = setInterval(() => {
      const remaining = Math.max(0, Math.ceil(settings.timeLimit - (Date.now() - startRef.current) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(t);
        reveal(marked); // confirma o que estava marcado (ou nada)
      }
    }, 250);
    return () => clearInterval(t);
  }, [timed, revealed, finished, index, marked, reveal, settings.timeLimit]);

  // Fim de jogo
  useEffect(() => {
    if (finished && results.length > 0) {
      play("victory");
      triggerVictory();
      if (results.filter((r) => r.correct).length / results.length >= 0.7) triggerConfetti();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const handlePick = (val: AnswerValue) => {
    if (revealed) return;
    if (marked === val) {
      play("pop");
      reveal(val); // 2º toque: definitivo
    } else {
      play("click");
      setMarked(val);
    }
  };

  const options = useMemo<AnswerValue[]>(
    () => (question ? (question.type === "multiple_choice" ? question.options ?? [] : [true, false]) : []),
    [question]
  );

  if (finished) {
    const hits = results.filter((r) => r.correct).length;
    const pct = results.length ? Math.round((hits / results.length) * 100) : 0;
    const wrong = results.filter((r) => !r.correct);
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-6 py-6">
        <Trophy className="w-20 h-20 text-yellow-400 drop-shadow-lg" />
        <div className="text-center space-y-1">
          <h1 className="text-3xl font-bold text-zinc-800 dark:text-white">Fim de jogo!</h1>
          <p className="text-zinc-500 dark:text-zinc-400">{title}</p>
        </div>
        <div className="grid grid-cols-3 gap-3 w-full max-w-md">
          {[
            ["Pontos", score],
            ["Acertos", `${hits}/${results.length}`],
            ["Aproveit.", `${pct}%`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 text-center shadow-sm">
              <div className="text-2xl font-extrabold text-zinc-900 dark:text-white">{v}</div>
              <div className="text-[11px] uppercase font-bold tracking-wide text-zinc-400">{k}</div>
            </div>
          ))}
        </div>

        {wrong.length > 0 && (
          <div className="w-full max-w-md space-y-2">
            <h2 className="text-sm font-bold text-zinc-700 dark:text-zinc-300">Para revisar ({wrong.length})</h2>
            {wrong.map((r, i) => (
              <div key={i} className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/50 dark:bg-red-900/10 p-3 text-sm">
                <p className="font-semibold text-zinc-900 dark:text-white">{r.question.text}</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Sua resposta: {r.answer === null ? "—" : String(r.answer) === "true" ? "Verdadeiro" : String(r.answer) === "false" ? "Falso" : String(r.answer)}
                  {" · "}
                  <span className="text-green-600 dark:text-green-400 font-bold">
                    Correta: {String(r.question.correctAnswer) === "true" ? "Verdadeiro" : String(r.question.correctAnswer) === "false" ? "Falso" : String(r.question.correctAnswer)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-3">
          <button onClick={onRestart} className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold flex items-center gap-2 shadow-lg shadow-blue-600/20 hover:bg-blue-700">
            <RotateCcw className="w-4 h-4" /> Jogar de novo
          </button>
          <button onClick={() => router.push("/")} className="px-6 py-3 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-bold flex items-center gap-2">
            <Home className="w-4 h-4" /> Início
          </button>
        </div>
      </motion.div>
    );
  }

  const isLast = index === questions.length - 1;
  const pctTime = timed && timeLeft !== null ? (timeLeft / settings.timeLimit) * 100 : 100;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-400 px-1">
        <span>Questão {index + 1}/{questions.length}</span>
        <span className="text-zinc-600 dark:text-zinc-300">{score} pts</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white dark:bg-zinc-900 rounded-3xl p-6 shadow-xl border border-zinc-100 dark:border-zinc-800 min-h-[160px] flex flex-col items-center justify-center text-center gap-4 relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-1 bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            {timed ? (
              <div
                className={cn("h-full transition-all duration-300 ease-linear", timeLeft !== null && timeLeft < 10 ? "bg-red-500" : "bg-blue-500")}
                style={{ width: `${pctTime}%` }}
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-500" />
            )}
          </div>
          {timed && timeLeft !== null && (
            <span className="text-xs font-bold text-zinc-400">{timeLeft}s</span>
          )}
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-800 dark:text-zinc-100 leading-snug">{question.text}</h2>
          {revealed && question.reference && (
            <p className="text-sm text-zinc-500">{question.reference}</p>
          )}
          {revealed && confirmed === null && (
            <p className="text-sm font-bold text-red-500">Tempo esgotado!</p>
          )}
        </motion.div>
      </AnimatePresence>

      <AnswerOptions
        options={options}
        marked={marked}
        confirmed={confirmed}
        revealed={revealed}
        correctAnswer={question.correctAnswer}
        disabled={revealed}
        onPick={handlePick}
      />

      {!revealed ? (
        <p className="text-center text-xs text-zinc-400 -mt-2">Toque para marcar · toque de novo para confirmar</p>
      ) : (
        <div className="flex justify-center pb-6">
          <button
            onClick={next}
            className="px-8 py-3 rounded-full font-bold text-white bg-green-600 hover:bg-green-700 shadow-xl shadow-green-600/30 flex items-center gap-2 active:scale-95 transition-transform"
          >
            {isLast ? "Ver resultado" : "Próxima pergunta"} <Play className="w-4 h-4 fill-current" />
          </button>
        </div>
      )}
    </div>
  );
}

export function SoloLoading() {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-zinc-50 dark:bg-zinc-950">
      <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
    </div>
  );
}
