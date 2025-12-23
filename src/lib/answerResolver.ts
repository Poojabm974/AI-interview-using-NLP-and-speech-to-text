import { answerKey } from "./answerKey";
import type { AnswerVariants } from "./answerMatcher";

function normalize(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set<string>([
  "what","is","are","the","and","or","to","of","in","on","a","an","for","how","do","does","you","your","it","at","with","vs","vs.","why","when","from","about","basic","basics","explain","describe","give","an","example","briefly","difference","between","use","used","its","their","this","that","high","level","high-level"
]);

function heuristicVariants(question: string): AnswerVariants {
  const normQ = normalize(question);
  if (!normQ) return [];
  const tokens = Array.from(new Set(normQ.split(" ").filter(t => t && !STOPWORDS.has(t) && t.length > 2)));
  const variants: AnswerVariants = [];
  // Single-keyword containment variants (lenient)
  tokens.slice(0, 6).forEach(t => variants.push(t));
  // Require presence of multiple important tokens (stricter)
  if (tokens.length >= 2) variants.push([tokens[0], tokens[1]]);
  if (tokens.length >= 3) variants.push([tokens[0], tokens[2]]);
  if (tokens.length >= 4) variants.push([tokens[1], tokens[3]]);
  return variants;
}

export function hasExplicitAnswerKey(question: string): boolean {
  const v = (answerKey as any)[question];
  return Array.isArray(v) && v.length > 0;
}

export function getAnswerVariants(question: string): AnswerVariants {
  const explicit = (answerKey as any)[question] as AnswerVariants | undefined;
  if (explicit && explicit.length) return explicit;
  return heuristicVariants(question);
}
