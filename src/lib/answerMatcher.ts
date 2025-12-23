export type AnswerVariant = string | string[];
export type AnswerVariants = AnswerVariant[];

function normalize(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsAllTokens(text: string, tokens: string[]): boolean {
  const normText = ` ${normalize(text)} `;
  return tokens.every(tok => normText.includes(` ${normalize(tok)} `));
}

function containsPhrase(text: string, phrase: string): boolean {
  return normalize(text).includes(normalize(phrase));
}

// Returns true if any variant matches. Variant rules:
// - string: phrase containment
// - string[]: AND of tokens/phrases; all must be present
export function isAnswerCorrect(answerText: string, variants?: AnswerVariants): boolean {
  if (!answerText || !variants || variants.length === 0) return false;
  const answer = answerText || "";
  for (const v of variants) {
    if (typeof v === "string") {
      if (containsPhrase(answer, v)) return true;
    } else if (Array.isArray(v)) {
      if (containsAllTokens(answer, v)) return true;
    }
  }
  return false;
}
