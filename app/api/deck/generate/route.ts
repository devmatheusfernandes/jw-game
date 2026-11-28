import { NextResponse } from "next/server";
import { isDuplicate } from "@/lib/dedupe";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_TEXT_CHARS = 60_000;
const MAX_PDF_BYTES = 4 * 1024 * 1024; // limite seguro p/ body de funções serverless
const MAX_QUESTIONS = 60;
const RATE_LIMIT = 10; // gerações por usuário por hora
const RATE_WINDOW_MS = 60 * 60 * 1000;

// Rate limit em memória (por instância). Suficiente como freio básico.
const usage = new Map<string, number[]>();

function checkRate(uid: string): boolean {
  const now = Date.now();
  const recent = (usage.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    usage.set(uid, recent);
    return false;
  }
  recent.push(now);
  usage.set(uid, recent);
  return true;
}

/** Valida o ID token do Firebase via REST (sem firebase-admin). Retorna o uid. */
async function verifyToken(idToken: string): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.users?.[0]?.localId ?? null;
  } catch {
    return null;
  }
}

const responseSchema = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      text: { type: "STRING" },
      type: { type: "STRING", enum: ["multiple_choice", "true_false"] },
      options: { type: "ARRAY", items: { type: "STRING" } },
      correctAnswer: { type: "STRING" },
      source: { type: "STRING" },
    },
    required: ["text", "type", "correctAnswer"],
  },
};

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY não configurada no servidor." },
      { status: 500 }
    );
  }

  const idToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const uid = idToken ? await verifyToken(idToken) : null;
  if (!uid) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!checkRate(uid)) {
    return NextResponse.json(
      { error: "Limite de gerações atingido. Tente novamente mais tarde." },
      { status: 429 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const text = String(form.get("text") || "").trim();
  const file = form.get("file");
  const count = Math.min(
    Math.max(parseInt(String(form.get("count") || "10"), 10) || 10, 1),
    MAX_QUESTIONS
  );
  const mix = String(form.get("mix") || "mixed"); // mixed | multiple_choice | true_false

  let existing: string[] = [];
  try {
    const parsed = JSON.parse(String(form.get("existing") || "[]"));
    if (Array.isArray(parsed))
      existing = parsed.slice(0, 300).map((t) => String(t).slice(0, 300));
  } catch {
    /* ignora */
  }

  const parts: any[] = [];

  if (file instanceof File && file.size > 0) {
    if (file.type !== "application/pdf") {
      return NextResponse.json({ error: "Envie um arquivo PDF." }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "PDF muito grande (máx. 4 MB)." },
        { status: 413 }
      );
    }
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    parts.push({ inline_data: { mime_type: "application/pdf", data: base64 } });
  } else if (text) {
    if (text.length > MAX_TEXT_CHARS) {
      return NextResponse.json(
        { error: `Texto muito longo (máx. ${MAX_TEXT_CHARS} caracteres).` },
        { status: 413 }
      );
    }
    parts.push({ text: `CONTEÚDO:\n"""\n${text}\n"""` });
  } else {
    return NextResponse.json(
      { error: "Envie um texto ou um PDF." },
      { status: 400 }
    );
  }

  const typeRule =
    mix === "multiple_choice"
      ? 'Use apenas perguntas do tipo "multiple_choice".'
      : mix === "true_false"
      ? 'Use apenas perguntas do tipo "true_false".'
      : 'Misture "multiple_choice" (maioria) e "true_false".';

  parts.push({
    text: `Crie um quiz em português do Brasil com exatamente ${count} perguntas baseadas SOMENTE no conteúdo fornecido acima. Não use conhecimento externo.
Regras:
- ${typeRule}
- "multiple_choice": exatamente 4 opções em "options", plausíveis e distintas; "correctAnswer" deve ser idêntico a uma das opções.
- "true_false": não inclua "options"; "correctAnswer" deve ser "true" ou "false".
- Varie a posição da resposta correta e a dificuldade; evite perguntas ambíguas ou repetidas.
${
    existing.length
      ? `- NÃO repita nem reformule perguntas já existentes no deck, listadas abaixo. Crie perguntas sobre outros pontos do conteúdo:\n${existing
          .map((t) => `  * ${t}`)
          .join("\n")}\n`
      : ""
  }- "source": cite brevemente o trecho ou seção do conteúdo que comprova a resposta.`,
  });

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const generationConfig: any = {
    responseMimeType: "application/json",
    responseSchema,
    temperature: 0.6,
    maxOutputTokens: 60000,
  };
  // Desliga o "thinking" nos modelos flash: bem mais rápido para esta tarefa.
  if (model.includes("flash")) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      const fail = (error: string) => {
        send({ type: "error", error });
        controller.close();
      };

      try {
        send({ type: "status", stage: "reading", done: 0, total: count });

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
          }
        );

        if (!geminiRes.ok || !geminiRes.body) {
          console.error("Gemini error", geminiRes.status, await geminiRes.text());
          return fail("O serviço de IA retornou um erro. Tente novamente.");
        }

        const reader = geminiRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let acc = "";
        let lastDone = -1;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            try {
              const chunk = JSON.parse(line.slice(5).trim());
              acc += chunk.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
            } catch {
              /* chunk parcial: ignora */
            }
          }
          const generated = Math.min((acc.match(/"correctAnswer"/g) || []).length, count);
          if (generated !== lastDone) {
            lastDone = generated;
            send({ type: "status", stage: "generating", done: generated, total: count });
          }
        }

        let raw: any[];
        try {
          raw = JSON.parse(acc || "[]");
        } catch {
          return fail("Resposta da IA incompleta. Tente com menos perguntas.");
        }

        const accepted: NonNullable<ReturnType<typeof normalize>>[] = [];
        let skipped = 0;
        for (const q of (Array.isArray(raw) ? raw : []).map(normalize)) {
          if (!q) continue;
          if (isDuplicate(q.text, [...existing, ...accepted.map((a) => a.text)])) {
            skipped++;
            continue;
          }
          accepted.push(q);
        }
        const questions = accepted.slice(0, count);

        if (questions.length === 0) {
          return fail("A IA não conseguiu gerar perguntas válidas. Tente outro conteúdo.");
        }

        send({ type: "done", questions, skipped });
        controller.close();
      } catch (e) {
        console.error("Gemini stream error", e);
        fail("Falha ao contatar o serviço de IA.");
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function normalize(q: any) {
  if (!q?.text) return null;
  if (q.type === "true_false") {
    const v = String(q.correctAnswer).toLowerCase();
    if (v !== "true" && v !== "false") return null;
    return {
      text: String(q.text),
      type: "true_false" as const,
      correctAnswer: v === "true",
      source: q.source ? String(q.source) : undefined,
    };
  }
  if (q.type === "multiple_choice") {
    const options = Array.isArray(q.options) ? q.options.map(String) : [];
    if (options.length !== 4 || !options.includes(String(q.correctAnswer))) return null;
    return {
      text: String(q.text),
      type: "multiple_choice" as const,
      options,
      correctAnswer: String(q.correctAnswer),
      source: q.source ? String(q.source) : undefined,
    };
  }
  return null;
}
