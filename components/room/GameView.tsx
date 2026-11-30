"use client";

import { motion } from "framer-motion";
import { Play, Loader2 } from "lucide-react";
import { Room, Player } from "@/types";
import { cn } from "@/lib/utils";
import { useSound } from "@/hooks/useSound";
import { useEffect, useState } from "react";
import { AnswerOptions, AnswerValue } from "@/components/game/AnswerOptions";
import { useHaptic } from "@/hooks/useHaptic";

interface GameViewProps {
  room: Room;
  currentPlayer?: Player;
  timeLeft: number | null;
  isHost: boolean;
  /** Resolve false se o servidor recusou a resposta. */
  onAnswer: (answer: string | boolean) => Promise<boolean>;
  onNextQuestion: () => void;
  advancing?: boolean;
}

export function GameView({ 
  room, 
  currentPlayer, 
  timeLeft, 
  isHost, 
  onAnswer, 
  onNextQuestion,
  advancing = false
}: GameViewProps) {
  const { play } = useSound();
  const { triggerSuccess, triggerError } = useHaptic();
  const allAnswered = room.players.every(p => p.currentAnswer !== undefined && p.currentAnswer !== null);
  const isTimeUp = (room.settings.mode === 'time' || room.settings.mode === 'all_answered') && timeLeft === 0;
  const isLastQuestion = room.currentQuestionIndex === room.questions.length - 1;

  // Tocar som de resultado quando revelado
  useEffect(() => {
    if (room.isShowingResults && currentPlayer?.currentAnswer !== undefined) {
        const isCorrect = currentPlayer.currentAnswer === room.questions[room.currentQuestionIndex].correctAnswer;
        if (isCorrect) {
            play('correct');
            triggerSuccess();
        } else {
            play('wrong');
            triggerError();
        }
    }
  }, [room.isShowingResults, currentPlayer?.currentAnswer, room.questions, room.currentQuestionIndex, play, triggerSuccess, triggerError]);

  // Tocar som de contagem regressiva nos últimos 3 segundos (apenas modo tempo)
  useEffect(() => {
    if (room.settings.mode === 'time' && timeLeft !== null && timeLeft > 0 && timeLeft <= 3 && !room.isShowingResults) {
        play('countdown');
    }
  }, [timeLeft, room.isShowingResults, play, room.settings.mode]);

  const currentQuestion = room.questions[room.currentQuestionIndex];
  const serverAnswer = currentPlayer?.currentAnswer ?? null;

  // 1º toque marca (só local, instantâneo); 2º toque na mesma opção confirma (definitivo).
  const [marked, setMarked] = useState<AnswerValue | null>(null);
  const [confirmedLocal, setConfirmedLocal] = useState<AnswerValue | null>(null);
  const confirmed: AnswerValue | null = serverAnswer ?? confirmedLocal;
  const hasAnswered = confirmed !== null;

  // Nova pergunta: limpa marcação local
  useEffect(() => {
    setMarked(null);
    setConfirmedLocal(null);
  }, [room.currentQuestionIndex, currentQuestion?.id]);

  const confirmAnswer = async (val: AnswerValue) => {
    setConfirmedLocal(val); // otimista: trava na hora
    const ok = await onAnswer(val);
    if (!ok) setConfirmedLocal(null);
  };

  const handlePick = (val: AnswerValue) => {
    if (hasAnswered) return;
    if (marked === val) {
      play('pop');
      confirmAnswer(val);
    } else {
      play('click');
      setMarked(val);
    }
  };

  const showNextButton = isHost && (allAnswered || isTimeUp || room.isShowingResults);
  const areOptionsDisabled = isTimeUp || !!room.isShowingResults;

  // Tempo acabou com uma opção marcada mas não confirmada: confirma automaticamente
  useEffect(() => {
    if (isTimeUp && !room.isShowingResults && marked !== null && !hasAnswered) {
      confirmAnswer(marked);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimeUp]);

  // Calcula porcentagem do tempo para a barra de progresso
  const timePercentage = room.settings.timeLimitPerQuestion && timeLeft !== null 
    ? (timeLeft / room.settings.timeLimitPerQuestion) * 100 
    : 100;

  return (
    <motion.div
        key="game"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="flex flex-col h-full gap-4"
    >
         {/* Question Card */}
        <div className="flex-1 flex flex-col justify-center">
             <motion.div 
                 key={room.currentQuestionIndex}
                 initial={{ opacity: 0, x: 20 }}
                 animate={{ opacity: 1, x: 0 }}
                 className="bg-white dark:bg-zinc-900 rounded-3xl p-6 shadow-xl border border-zinc-100 dark:border-zinc-800 min-h-[180px] flex flex-col items-center justify-center text-center gap-4 relative overflow-hidden"
             >
                {/* Timer Bar */}
                {room.settings.mode === 'time' && (
                    <div className="absolute top-0 left-0 w-full h-1 bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <motion.div 
                            className={cn(
                                "h-full transition-colors",
                                timeLeft !== null && timeLeft < 10 ? "bg-red-500" : "bg-blue-500"
                            )}
                            animate={{ width: `${timePercentage}%` }}
                            transition={{ ease: "linear", duration: 1 }}
                        />
                    </div>
                )}
                {room.settings.mode !== 'time' && (
                     <div className="absolute top-0 w-full h-1 bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-500" />
                )}

                <h2 className="text-xl sm:text-2xl font-bold text-zinc-800 dark:text-zinc-100 leading-snug">
                    {room.questions[room.currentQuestionIndex].text}
                </h2>
                {room.isShowingResults && (
                    <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-4 py-2 rounded-lg text-sm font-bold"
                    >
                        Resposta: {String(room.questions[room.currentQuestionIndex].correctAnswer)}
                    </motion.div>
                )}
             </motion.div>
        </div>

        {/* Options Grid */}
        <AnswerOptions
            options={currentQuestion.type === 'multiple_choice' ? (currentQuestion.options ?? []) : [true, false]}
            marked={marked}
            confirmed={confirmed}
            revealed={!!room.isShowingResults}
            correctAnswer={currentQuestion.correctAnswer}
            disabled={areOptionsDisabled}
            onPick={handlePick}
        />

        {!room.isShowingResults && !isTimeUp && !hasAnswered && (
            <p className="text-center text-xs text-zinc-400 -mt-2">
                Toque para marcar · toque de novo para confirmar
            </p>
        )}

        {/* Footer Actions */}
        <div className="min-h-[60px] flex items-center justify-center pb-8 flex-col gap-4">
            {showNextButton && (
                <motion.button
                    initial={{ opacity: 0, scale: 0.9, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    onClick={onNextQuestion}
                    disabled={advancing}
                    className={cn(
                        "fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-8 py-3 rounded-full font-bold text-white shadow-xl flex items-center gap-2 transition-all hover:scale-105 active:scale-95",
                        room.isShowingResults ? "bg-green-600 hover:bg-green-700 shadow-green-600/30" : "bg-zinc-800 hover:bg-zinc-900 shadow-zinc-900/30",
                        advancing && "opacity-70 pointer-events-none"
                    )}
                >
                    {room.isShowingResults 
                        ? (isLastQuestion ? "Ver Ranking Final" : "Próxima Pergunta") 
                        : "Ver Resultados"} {advancing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                </motion.button>
            )}
            {!isHost && !room.isShowingResults && hasAnswered && (
                 <span className="text-sm font-medium text-zinc-500 text-center">
                    {allAnswered ? 'Esperando host mostrar resultados' : 'Aguardando outros jogadores...'}
                    <span className="block text-xs text-zinc-400">Resposta confirmada</span>
                 </span>
            )}

            {/* Question Counter Footer */}
            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider text-center">
                 <span>Questão {room.currentQuestionIndex + 1}/{room.questions.length}</span>
            </div>
        </div>
    </motion.div>
  );
}
