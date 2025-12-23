import type { AnswerVariants } from "./answerMatcher";
import { questionBank } from "./questionBank";

// Map question text -> acceptable answer variants
// Keep lightweight sample coverage; extend as needed per role.
const explicitAnswerKey: Record<string, AnswerVariants> = {
  // Software Development Engineer
  "Time and space complexity: what is Big O?": [
    "big o",
    ["O("],
    "time complexity",
  ],
  "How do hash tables work?": [
    ["hash", "key"],
    ["hash function"],
    ["collision"],
  ],
  "Describe common sorting algorithms at a high level.": [
    ["quick", "sort"],
    ["merge", "sort"],
    ["bubble", "sort"],
  ],

  // Python Developer
  "What are Python's built-in data types?": [
    ["list"],
    ["tuple"],
    ["set"],
    ["dict"],
    ["int"],
    ["str"],
    ["float"],
  ],
  "What is the difference between '==' and 'is'?": [
    ["equality"],
    ["identity"],
    ["same object"],
  ],
  "How do generators differ from regular functions?": [
    ["yield"],
    ["lazy"],
    ["iterator"],
  ],

  // Frontend
  "What is the DOM and how do you manipulate it?": [
    ["document", "object", "model"],
    ["queryselector"],
    ["createelement"],
  ],
  "How does the CSS box model work?": [
    ["content", "padding", "border", "margin"],
  ],
  "Explain flexbox basics and common use cases.": [
    ["display", "flex"],
    ["justify-content"],
    ["align-items"],
  ],

  // AI Engineer
  "Explain overfitting and how to prevent it.": [
    ["overfit"],
    ["regularization"],
    ["dropout"],
    ["cross", "validation"],
  ],
  "What is cross-validation and why use it?": [
    ["k-fold"],
    ["validation"],
  ],
};

// Local heuristic keyword generator to cover every question without manually listing all
function normalize(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set<string>([
  "what","is","are","the","and","or","to","of","in","on","a","an","for","how","do","does","you","your","it","at","with","vs","vs.","why","when","from","about","basic","basics","explain","describe","give","an","example","briefly","difference","between","use","used","its","their","this","that","high","level","high-level","concept","concepts","provide","simple","terms"
]);

function heuristicVariants(question: string): AnswerVariants {
  const normQ = normalize(question);
  if (!normQ) return [];
  const tokens = Array.from(new Set(normQ.split(" ").filter(t => t && !STOPWORDS.has(t) && t.length > 2)));
  const variants: AnswerVariants = [];
  // Single tokens (lenient)
  tokens.slice(0, 6).forEach(t => variants.push(t));
  // Pairwise requirements (stricter)
  if (tokens.length >= 2) variants.push([tokens[0], tokens[1]]);
  if (tokens.length >= 3) variants.push([tokens[0], tokens[2]]);
  if (tokens.length >= 4) variants.push([tokens[1], tokens[3]]);
  return variants;
}

// Build full key: explicit entries + heuristic defaults for every question in questionBank
const merged: Record<string, AnswerVariants> = { ...explicitAnswerKey };
Object.values(questionBank).flat().forEach((q) => {
  if (!merged[q] || merged[q].length === 0) {
    merged[q] = heuristicVariants(q);
  }
});

export const answerKey: Record<string, AnswerVariants> = merged;
