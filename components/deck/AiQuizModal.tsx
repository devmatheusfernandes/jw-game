"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, Loader2, Sparkles, X, Check } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Question } from "@/types";
import { cn, generateUUID } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (questions: Question[]) => void;
}

type GeneratedQuestion = Omit<Question, "id">;

export function AiQuizModal({ open, onClose, onAdd }: Props) {
  const { user } = useAuth();
  const [tab, setTab] = useState<"text" | "pdf">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(10);
  const [mix, setMix] = useState<"mixed" | "multiple_choice" | "true_false">("mixed");
  const [timeLimit, setTimeLimit] = useState(30);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GeneratedQuestion[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  function close() {
    if (loading) return;
    onClose();
    setResults(null);
  }

  async function generate() {
    if (!user) return;
    if (tab === "text" && !text.trim()) return toast.error("Cole um texto");
    if (tab === "pdf" && !file) return toast.error("Selecione um PDF");

    const form = new FormData();
    if (tab === "text") form.append("text", text);
    else if (file) form.append("file", file);
    form.append("count", String(count));
    form.append("mix", mix);

    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/deck/generate", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Erro ao gerar perguntas");
      setResults(data.questions);
      setSelected(new Set(data.questions.map((_: unknown, i: number) => i)));
    } catch (e: any) {
      toast.error(e.message || "Erro ao gerar perguntas");
    } finally {
      setLoading(false);
    }
  }

  function addSelected() {
    if (!results) return;
    const qs: Question[] = results
      .filter((_, i) => selected.has(i))
      .map((q) => ({ ...q, id: generateUUID(), timeLimit }));
    if (qs.length === 0) return toast.error("Selecione ao menos uma pergunta");
    onAdd(qs);
    toast.success(`${qs.length} perguntas adicionadas!`);
    setResults(null);
    setText("");
    setFile(null);
    onClose();
  }

  const input =
    "w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white dark:bg-zinc-900 w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="font-bold text-lg text-zinc-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-500" />
                Gerar quiz com IA
              </h3>
              <button onClick={close} className="p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg">
                <X className="w-4 h-4 text-zinc-500" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {!results ? (
                <>
                  <div className="flex gap-2">
                    {(["text", "pdf"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={cn(
                          "px-4 py-1.5 rounded-lg text-sm font-bold transition-colors",
                          tab === t
                            ? "bg-indigo-600 text-white"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                        )}
                      >
                        {t === "text" ? "Texto" : "PDF"}
                      </button>
                    ))}
                  </div>

                  {tab === "text" ? (
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      maxLength={60000}
                      className="w-full h-56 p-4 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl outline-none resize-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      placeholder="Cole aqui o texto que servirá de base para o quiz..."
                    />
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-2 h-56 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl cursor-pointer text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <FileText className="w-8 h-8" />
                      <span className="text-sm font-medium">
                        {file ? file.name : "Clique para escolher um PDF (máx. 4 MB)"}
                      </span>
                      <input
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-bold uppercase text-zinc-500">Qtde</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={count}
                        onChange={(e) => setCount(Number(e.target.value))}
                        className={input}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-zinc-500">Tipo</label>
                      <select value={mix} onChange={(e) => setMix(e.target.value as any)} className={input}>
                        <option value="mixed">Misto</option>
                        <option value="multiple_choice">Múltipla escolha</option>
                        <option value="true_false">V ou F</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-zinc-500">Tempo (s)</label>
                      <input
                        type="number"
                        min={5}
                        value={timeLimit}
                        onChange={(e) => setTimeLimit(Number(e.target.value))}
                        className={input}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-zinc-500">
                    Revise as perguntas geradas e desmarque as que não quiser.
                  </p>
                  {results.map((q, i) => {
                    const on = selected.has(i);
                    return (
                      <button
                        key={i}
                        onClick={() => {
                          const next = new Set(selected);
                          on ? next.delete(i) : next.add(i);
                          setSelected(next);
                        }}
                        className={cn(
                          "w-full text-left p-3 rounded-xl border flex gap-3 transition-colors",
                          on
                            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20"
                            : "border-zinc-200 dark:border-zinc-800 opacity-60"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 w-5 h-5 shrink-0 rounded border flex items-center justify-center",
                            on ? "bg-indigo-600 border-indigo-600 text-white" : "border-zinc-400"
                          )}
                        >
                          {on && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-sm text-zinc-900 dark:text-white">
                          <b>{q.text}</b>
                          <span className="block text-xs text-zinc-500 mt-1">
                            {q.type === "true_false"
                              ? `V/F · Resposta: ${q.correctAnswer ? "Verdadeiro" : "Falso"}`
                              : `Resposta: ${q.correctAnswer}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              {results ? (
                <>
                  <button onClick={() => setResults(null)} className="px-4 py-2 text-zinc-600 dark:text-zinc-300 font-medium rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    Voltar
                  </button>
                  <button onClick={addSelected} className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700">
                    Adicionar {selected.size} ao deck
                  </button>
                </>
              ) : (
                <button
                  onClick={generate}
                  disabled={loading}
                  className="px-4 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {loading ? "Gerando..." : "Gerar perguntas"}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
