"use client";

import { motion } from "framer-motion";
import { Check, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type AnswerValue = string | boolean;

interface AnswerOptionsProps {
  options: AnswerValue[];
  /** Opção marcada (1º toque), ainda não definitiva. */
  marked: AnswerValue | null;
  /** Resposta definitiva (2º toque). */
  confirmed: AnswerValue | null;
  revealed: boolean;
  correctAnswer: AnswerValue;
  disabled: boolean;
  onPick: (value: AnswerValue) => void;
}

const label = (v: AnswerValue) =>
  v === true || v === "true" ? "Verdadeiro" : v === false || v === "false" ? "Falso" : String(v);

export function AnswerOptions({
  options,
  marked,
  confirmed,
  revealed,
  correctAnswer,
  disabled,
  onPick,
}: AnswerOptionsProps) {
  const isLocked = confirmed !== null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4">
      {options.map((val, idx) => {
        const isConfirmed = confirmed === val;
        const isMarked = !isLocked && marked === val;
        const isCorrect = val === correctAnswer;
        const selected = isConfirmed || isMarked;

        let style =
          "bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20";

        if (revealed) {
          if (isCorrect)
            style =
              "bg-green-500 text-white border-green-600 shadow-green-500/30 shadow-lg ring-2 ring-green-500 ring-offset-2 dark:ring-offset-zinc-950";
          else if (isConfirmed || isMarked) style = "bg-red-500 text-white border-red-600 opacity-60";
          else style = "bg-zinc-100 dark:bg-zinc-800 border-transparent opacity-40";
        } else if (isConfirmed) {
          style =
            "bg-blue-600 text-white border-blue-700 shadow-lg shadow-blue-600/20 ring-2 ring-blue-600 ring-offset-2 dark:ring-offset-zinc-950";
        } else if (isMarked) {
          style =
            "bg-blue-50 dark:bg-blue-900/30 border-blue-500 border-dashed ring-2 ring-blue-500/40 scale-[1.02]";
        } else if (isLocked || disabled) {
          style =
            "bg-zinc-100 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 opacity-50 cursor-not-allowed";
        }

        const white = revealed ? isCorrect || isConfirmed || isMarked : isConfirmed;
        let animateProps = {};
        if (revealed) {
          if (isCorrect)
            animateProps = { scale: [1, 1.02, 1], transition: { repeat: Infinity, duration: 2, ease: "easeInOut" } };
          else if (isConfirmed || isMarked) animateProps = { x: [0, -4, 4, -4, 4, 0], transition: { duration: 0.4 } };
        }

        const canClick = !disabled && !isLocked && !revealed;

        return (
          <motion.button
            key={idx}
            onClick={() => canClick && onPick(val)}
            disabled={!canClick}
            animate={animateProps}
            whileTap={canClick ? { scale: 0.98 } : {}}
            className={cn(
              "relative p-4 rounded-2xl border-2 text-left transition-all duration-150 flex items-center justify-between gap-2 min-h-20 sm:min-h-24 h-auto touch-manipulation",
              style
            )}
          >
            <span className="flex flex-col min-w-0 flex-1">
              <span
                className={cn(
                  "font-semibold text-base sm:text-lg leading-snug break-words",
                  white ? "text-white" : "text-zinc-700 dark:text-zinc-300"
                )}
              >
                {label(val)}
              </span>
              {isMarked && !revealed && (
                <span className="text-[11px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-300">
                  Toque de novo para confirmar
                </span>
              )}
            </span>

            {revealed && (isCorrect || isConfirmed || isMarked) ? (
              <span className="h-6 w-6 shrink-0 rounded-full bg-white/20 flex items-center justify-center">
                {!isCorrect ? <X className="w-4 h-4 text-white" /> : <Check className="w-4 h-4 text-white" />}
              </span>
            ) : isConfirmed ? (
              <span className="h-6 w-6 shrink-0 rounded-full bg-white/20 flex items-center justify-center">
                <Lock className="w-3.5 h-3.5 text-white" />
              </span>
            ) : selected ? (
              <span className="h-6 w-6 shrink-0 rounded-full border-2 border-blue-500 flex items-center justify-center">
                <Check className="w-3.5 h-3.5 text-blue-500" />
              </span>
            ) : null}
          </motion.button>
        );
      })}
    </div>
  );
}
