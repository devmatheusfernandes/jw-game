"use client";

import React, { createContext, useContext, useState, useRef, useEffect, ReactNode } from "react";

interface SoundContextType {
  isMuted: boolean;
  toggleMute: () => void;
  volume: number; // 0.0 a 1.0
  setVolume: (volume: number) => void;
  play: (soundPath: string) => void;
}

const SoundContext = createContext<SoundContextType | undefined>(undefined);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const savedMute = window.localStorage.getItem("jw-game-muted");
    return savedMute === "true";
  });
  const [volume, setVolume] = useState<number>(() => {
    if (typeof window === "undefined") return 0.5;
    const savedVolume = window.localStorage.getItem("jw-game-volume");
    return savedVolume ? parseFloat(savedVolume) : 0.5;
  });

  const toggleMute = () => {
    setIsMuted((prev) => {
      const newValue = !prev;
      localStorage.setItem("jw-game-muted", String(newValue));
      return newValue;
    });
  };

  const updateVolume = (newVolume: number) => {
    const v = Math.max(0, Math.min(1, newVolume));
    setVolume(v);
    localStorage.setItem("jw-game-volume", String(v));
  };

  // Áudios pré-carregados: tocar não precisa baixar o arquivo de novo a cada clique
  const cache = useRef<Map<string, HTMLAudioElement>>(new Map());

  useEffect(() => {
    const paths = ["click", "pop", "correct", "wrong", "countdown", "start", "victory"].map(
      (n) => `/sounds/${n}.mp3`
    );
    paths.forEach((p) => {
      const a = new Audio(p);
      a.preload = "auto";
      cache.current.set(p, a);
    });
  }, []);

  const play = (soundPath: string) => {
    if (isMuted) return;

    try {
      let base = cache.current.get(soundPath);
      if (!base) {
        base = new Audio(soundPath);
        cache.current.set(soundPath, base);
      }
      // cloneNode permite sons sobrepostos sem novo download
      const audio = base.cloneNode(true) as HTMLAudioElement;
      audio.volume = volume;
      audio.play().catch((e) => {
        // Autoplay bloqueado (sem interação do usuário ainda) é esperado: ignora em silêncio
        if (e?.name === "NotAllowedError") return;
        console.warn("Erro ao reproduzir som:", soundPath, e);
      });
    } catch (e) {
      console.error("Erro ao inicializar áudio:", e);
    }
  };

  return (
    <SoundContext.Provider value={{ isMuted, toggleMute, volume, setVolume: updateVolume, play }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSoundContext() {
  const context = useContext(SoundContext);
  if (context === undefined) {
    throw new Error("useSoundContext must be used within a SoundProvider");
  }
  return context;
}
