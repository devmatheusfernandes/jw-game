function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  a.forEach((w) => b.has(w) && inter++);
  return inter / (a.size + b.size - inter);
}

/** True se `text` é igual ou muito parecida com alguma pergunta de `others`. */
export function isDuplicate(text: string, others: string[], threshold = 0.75): boolean {
  const t = tokens(text);
  return others.some((o) => similarity(t, tokens(o)) >= threshold);
}
