"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, Loader2, Sparkles, X, Check } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Question } from "@/types";
import { cn, generateUUID } from "@/lib/utils";
import { isDuplicate } from "@/lib/dedupe";

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (questions: Question[]) => void;
  /** Enunciados já presentes no deck, para evitar duplicatas. */
  existing?: string[];
}

type GeneratedQuestion = Omit<Question, "id">;

export function AiQuizModal({ open, onClose, onAdd, existing = [] }: Props) {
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
  const [progress, setProgress] = useState<{ stage: string; done: number; total: number }>({
    stage: "sending",
    done: 0,
    total: 0,
  });
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!loading) return;
    const start = Date.now();
    setElapsed(0);
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(t);
  }, [loading]);

  function updateQuestion(i: number, patch: Partial<GeneratedQuestion>) {
    setResults((prev) => prev && prev.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));
  }

  function updateOption(i: number, oi: number, value: string) {
    setResults(
      (prev) =>
        prev &&
        prev.map((q, idx) => {
          if (idx !== i || !q.options) return q;
          const options = q.options.map((o, k) => (k === oi ? value : o));
          // mantém a resposta correta apontando para a opção editada
          const correctAnswer = q.correctAnswer === q.options[oi] ? value : q.correctAnswer;
          return { ...q, options, correctAnswer };
        })
    );
  }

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
    form.append("existing", JSON.stringify(existing));

    setLoading(true);
    setProgress({ stage: "sending", done: 0, total: count });
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/deck/generate", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Erro ao gerar perguntas");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "status") {
            setProgress({ stage: ev.stage, done: ev.done, total: ev.total });
          } else if (ev.type === "error") {
            throw new Error(ev.error);
          } else if (ev.type === "done") {
            finished = true;
            setResults(ev.questions);
            setSelected(new Set(ev.questions.map((_: unknown, i: number) => i)));
            if (ev.skipped > 0) {
              toast.info(`${ev.skipped} pergunta(s) repetida(s) descartada(s).`);
            }
            if (ev.questions.length < count) {
              toast.warning(`Foram geradas ${ev.questions.length} de ${count} perguntas (as demais eram inválidas ou repetidas).`);
            }
          }
        }
      }
      if (!finished) throw new Error("A conexão foi interrompida. Tente novamente.");
    } catch (e: any) {
      toast.error(e.message || "Erro ao gerar perguntas");
    } finally {
      setLoading(false);
    }
  }

  function addSelected() {
    if (!results) return;
    const chosen = results.filter((_, i) => selected.has(i));
    const taken = [...existing];
    const unique = chosen.filter((q) => {
      if (isDuplicate(q.text, taken)) return false;
      taken.push(q.text);
      return true;
    });
    if (unique.length < chosen.length) {
      toast.info(`${chosen.length - unique.length} repetida(s) ignorada(s) ao adicionar.`);
    }
    const qs: Question[] = unique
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
              {loading ? (
                <div className="py-10 space-y-5 text-center">
                  <Loader2 className="w-10 h-10 animate-spin text-indigo-500 mx-auto" />
                  <p className="font-bold text-zinc-900 dark:text-white">
                    {progress.stage === "sending"
                      ? "Enviando conteúdo..."
                      : progress.stage === "reading"
                      ? "A IA está lendo o conteúdo..."
                      : `Gerando perguntas: ${progress.done} de ${progress.total}`}
                  </p>
                  <div className="h-3 w-full max-w-md mx-auto rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={cn(
                        "h-full bg-indigo-600 transition-all duration-500",
                        progress.stage !== "generating" && "animate-pulse"
                      )}
                      style={{
                        width: `${
                          progress.stage === "generating" && progress.total
                            ? Math.max(5, (progress.done / progress.total) * 100)
                            : 5
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-zinc-500">
                    {elapsed}s decorridos · não feche esta janela
                  </p>
                </div>
              ) : !results ? (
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
                        max={60}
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
                    Edite enunciados e opções, marque a resposta correta (círculo) e desmarque as que não quiser.
                  </p>
                  {results.map((q, i) => {
                    const on = selected.has(i);
                    return (
                      <div
                        key={i}
                        className={cn(
                          "p-3 rounded-xl border space-y-2 transition-colors",
                          on
                            ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-900/10"
                            : "border-zinc-200 dark:border-zinc-800 opacity-60"
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            onClick={() => {
                              const next = new Set(selected);
                              on ? next.delete(i) : next.add(i);
                              setSelected(next);
                            }}
                            title={on ? "Remover" : "Incluir"}
                            className={cn(
                              "mt-2 w-5 h-5 shrink-0 rounded border flex items-center justify-center",
                              on ? "bg-indigo-600 border-indigo-600 text-white" : "border-zinc-400"
                            )}
                          >
                            {on && <Check className="w-3 h-3" />}
                          </button>
                          <textarea
                            value={q.text}
                            onChange={(e) => updateQuestion(i, { text: e.target.value })}
                            rows={2}
                            className="w-full p-2 text-sm font-bold rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white outline-none focus:border-indigo-500 resize-y"
                          />
                        </div>

                        {q.type === "multiple_choice" ? (
                          <div className="pl-8 space-y-1.5">
                            {q.options?.map((opt, oi) => (
                              <div key={oi} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`correct-${i}`}
                                  checked={q.correctAnswer === opt}
                                  onChange={() => updateQuestion(i, { correctAnswer: opt })}
                                  className="accent-green-600"
                                  title="Marcar como correta"
                                />
                                <input
                                  value={opt}
                                  onChange={(e) => updateOption(i, oi, e.target.value)}
                                  className={cn(
                                    "w-full h-9 px-2 text-sm rounded-lg border bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white outline-none focus:border-indigo-500",
                                    q.correctAnswer === opt
                                      ? "border-green-500"
                                      : "border-zinc-300 dark:border-zinc-700"
                                  )}
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="pl-8 flex gap-2">
                            {[true, false].map((v) => (
                              <button
                                key={String(v)}
                                onClick={() => updateQuestion(i, { correctAnswer: v })}
                                className={cn(
                                  "px-3 py-1 rounded-lg text-sm font-bold border",
                                  q.correctAnswer === v
                                    ? "bg-green-600 border-green-600 text-white"
                                    : "border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                                )}
                              >
                                {v ? "Verdadeiro" : "Falso"}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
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
              ) : loading ? null : (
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
