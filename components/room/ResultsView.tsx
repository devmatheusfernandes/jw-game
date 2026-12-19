import { motion } from "framer-motion";
import { Trophy, Home, Crown } from "lucide-react";
import { Room, Player } from "@/types";
import { useRouter } from "next/navigation";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useSound } from "@/hooks/useSound";
import { useEffect } from "react";
import { useHaptic } from "@/hooks/useHaptic";
import { cn } from "@/lib/utils";

interface ResultsViewProps {
  room: Room;
  currentPlayer?: Player;
}

const MAX_PER_STEP = 4;

export function ResultsView({ room, currentPlayer }: ResultsViewProps) {
  const router = useRouter();
  const { play } = useSound();
  const { triggerVictory } = useHaptic();
  const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);
  
  useEffect(() => {
    play('victory');
    triggerVictory();
  }, [play, triggerVictory]);

  // Ranking por pontuação: jogadores com a mesma pontuação dividem o mesmo degrau.
  const steps: { place: number; score: number; players: Player[] }[] = [];
  for (const p of sortedPlayers) {
    const last = steps[steps.length - 1];
    if (last && last.score === p.score) last.players.push(p);
    else steps.push({ place: steps.length + 1, score: p.score, players: [p] });
  }
  const podium = steps.slice(0, 3);
  const podiumIds = new Set(podium.flatMap((st) => st.players.map((p) => p.id)));
  const others = sortedPlayers.filter((p) => !podiumIds.has(p.id));
  // Posição "esportiva": 1º, 1º, 3º...
  const rankOf = (p: Player) => sortedPlayers.filter((o) => o.score > p.score).length + 1;

  const topStep = podium[0];
  const tiedForFirst = topStep && topStep.players.length > 1;

  const styles: Record<number, { bar: string; num: string; badge: string; height: number; glow: string }> = {
    1: {
      bar: "bg-gradient-to-b from-yellow-300 to-amber-500",
      num: "text-amber-900/60",
      badge: "bg-yellow-100 text-amber-800 border-amber-400",
      height: 140,
      glow: "shadow-[0_0_30px_rgba(251,191,36,0.35)]",
    },
    2: {
      bar: "bg-gradient-to-b from-slate-200 to-slate-400",
      num: "text-slate-700/60",
      badge: "bg-white text-slate-700 border-slate-300",
      height: 105,
      glow: "shadow-[0_0_24px_rgba(203,213,225,0.25)]",
    },
    3: {
      bar: "bg-gradient-to-b from-orange-300 to-orange-600",
      num: "text-orange-900/60",
      badge: "bg-orange-100 text-orange-800 border-orange-500",
      height: 80,
      glow: "shadow-[0_0_24px_rgba(234,120,40,0.25)]",
    },
  };

  // Ordem visual: 2º, 1º, 3º
  const visualOrder = [podium[1], podium[0], podium[2]].filter(Boolean);

  return (
    <motion.div
      key="results"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col w-full gap-6 items-center py-6 my-auto"
    >
      <div className="text-center space-y-2">
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <Trophy className="w-20 h-20 text-yellow-400 mx-auto drop-shadow-lg" />
        </motion.div>
        <h1 className="text-3xl font-bold text-zinc-800 dark:text-white">
          {tiedForFirst ? "Empate!" : "Fim de Jogo!"}
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400">
          {tiedForFirst
            ? `${topStep.players.length} jogadores empataram em 1º com ${topStep.score} pts`
            : "Confira o ranking final"}
        </p>
      </div>

      <div className="w-full max-w-md space-y-4">
        {currentPlayer && (
          <div className="flex items-center justify-between rounded-2xl px-4 py-3 bg-blue-600 text-white shadow-lg shadow-blue-600/25">
            <span className="text-sm font-semibold opacity-90">Sua posição</span>
            <span className="text-lg font-extrabold">
              {rankOf(currentPlayer)}º <span className="text-sm font-semibold opacity-80">de {sortedPlayers.length} · {currentPlayer.score} pts</span>
            </span>
          </div>
        )}
        {/* Pódio: cada degrau reúne todos os jogadores com a mesma pontuação */}
        <div className="flex justify-center items-end gap-3 min-h-[200px] mb-8 px-2">
          {visualOrder.map((step) => {
            const st = styles[step.place];
            const tied = step.players.length > 1;
            return (
              <div key={step.place} className="flex flex-col items-center gap-2 min-w-0" style={{ maxWidth: tied ? 200 : 110 }}>
                {step.place === 1 && <Crown className="w-6 h-6 text-yellow-400 animate-bounce" />}
                <div className="flex flex-wrap justify-center gap-x-2 gap-y-1">
                  {step.players.slice(0, MAX_PER_STEP).map((pl) => (
                    <div key={pl.id} className="flex flex-col items-center w-16">
                      <UserAvatar
                        playerName={pl.name}
                        className={cn("border-2 border-white dark:border-zinc-700 shadow-sm", step.place === 1 ? "h-12 w-12" : "h-10 w-10")}
                      />
                      <span className={cn(
                        "font-bold text-xs truncate max-w-full mt-1",
                        step.place === 1 ? "text-zinc-900 dark:text-white" : "text-zinc-700 dark:text-zinc-200",
                        pl.id === currentPlayer?.id && "underline underline-offset-2"
                      )}>
                        {pl.name}
                      </span>
                    </div>
                  ))}
                  {step.players.length > MAX_PER_STEP && (
                    <div className="flex flex-col items-center justify-center w-16">
                      <span className="h-10 w-10 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-extrabold flex items-center justify-center">
                        +{step.players.length - MAX_PER_STEP}
                      </span>
                    </div>
                  )}
                </div>
                {tied && (
                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-200">
                    Empate
                  </span>
                )}
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: st.height }}
                  transition={{ duration: 0.6, delay: step.place === 1 ? 0.3 : 0 }}
                  className={cn("w-full min-w-[88px] rounded-t-lg flex items-start justify-center pt-4 relative", st.bar, st.glow)}
                >
                  <span className={cn("text-4xl font-extrabold", st.num)}>{step.place}</span>
                  <div className={cn("absolute -top-4 px-2 h-8 min-w-8 rounded-full border-2 flex items-center justify-center shadow-md", st.badge)}>
                    <span className="text-xs font-extrabold">{step.score}</span>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>

        {/* List of others */}
        {others.length > 0 && (
            <div className="bg-white/50 dark:bg-zinc-900/50 rounded-xl p-3 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 px-1">Classificação</h3>
                {others.map((player) => (
                    <div key={player.id} className={cn("flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-zinc-800 shadow-sm", player.id === currentPlayer?.id && "ring-2 ring-blue-500")}>
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 shrink-0 text-center text-zinc-400 font-mono text-sm">{rankOf(player)}º</span>
                            <UserAvatar playerName={player.name} className="h-8 w-8" />
                            <span className="font-medium text-zinc-700 dark:text-zinc-200 truncate">{player.name}</span>
                        </div>
                        <span className="font-bold text-zinc-500 shrink-0">{player.score} pts</span>
                    </div>
                ))}
            </div>
        )}
      </div>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => {
          localStorage.removeItem("jw-game-room-code");
          localStorage.removeItem("jw-game-player-name");
          localStorage.removeItem("jw-game-player-id");
          router.push("/");
        }}
        className="mt-2 mb-4 px-8 py-3 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl font-bold shadow-lg flex items-center gap-2"
      >
        <Home className="w-4 h-4" /> Voltar ao Início
      </motion.button>
    </motion.div>
  );
}
