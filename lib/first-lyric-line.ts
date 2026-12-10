/** Primeira linha de letra de um bloco (sem acordes nem diretivas), para reconhecer o bloco numa lista. */
export function firstLyricLine(content: string): string {
  for (const raw of content.split("\n")) {
    const line = raw
      .replace(/\{[^}]*\}/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line) return line;
  }
  return "";
}
