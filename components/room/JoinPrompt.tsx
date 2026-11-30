"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/UserAvatar";

interface JoinPromptProps {
  code: string;
  onJoined: (playerId: string, name: string) => void;
}

/** Aparece quando alguém abre o link da sala (/room/CODIGO) sem ter entrado ainda. */
export function JoinPrompt({ code, onJoined }: JoinPromptProps) {
  const router = useRouter();
  const [name, setName] = useState(() =>
    typeof window === "undefined" ? "" : window.localStorage.getItem("jw-game-player-name") || ""
  );
  const [loading, setLoading] = useState(false);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/room/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, playerName: name.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          data.error === "Name already taken"
            ? "Já existe alguém com esse apelido na sala"
            : data.error === "Game already started"
            ? "O jogo já começou"
            : data.error || "Erro ao entrar na sala"
        );
        return;
      }
      localStorage.setItem("jw-game-player-id", data.playerId);
      localStorage.setItem("jw-game-player-name", name.trim());
      localStorage.setItem("jw-game-room-code", code);
      onJoined(data.playerId, name.trim());
    } catch {
      toast.error("Erro de conexão. Verifique sua internet.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-gradient-to-br from-indigo-50 via-white to-blue-50 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950">
      <form onSubmit={join} className="w-full max-w-sm bg-white dark:bg-zinc-900 rounded-3xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-6 space-y-5">
        <div className="text-center space-y-2">
          {name.trim() && (
            <div className="flex justify-center">
              <UserAvatar playerName={name} className="w-16 h-16 shadow-lg" />
            </div>
          )}
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">Entrar na sala</h1>
          <p className="text-sm text-zinc-500">
            Código <span className="font-mono font-bold text-blue-600">{code}</span>
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="joinNick" className="text-xs font-bold uppercase tracking-wider text-zinc-500 ml-1">Seu Apelido</label>
          <input
            id="joinNick"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
            placeholder="Ex: Matheus"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !name.trim()}
          className="w-full h-12 flex justify-center items-center gap-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60 shadow-lg shadow-blue-600/20"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Play className="w-4 h-4 fill-current" /> Entrar</>}
        </button>
        <button type="button" onClick={() => router.push("/")} className="w-full text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-white">
          Voltar ao início
        </button>
      </form>
    </div>
  );
}
