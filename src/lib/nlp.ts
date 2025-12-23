// Simple client-side NLP utilities for real-time analysis without extra deps
// Note: Lightweight heuristics (no external ML packages) to keep bundle small.

export type NlpMetrics = {
  sentiment: number; // -1..1
  fillerCount: number;
  fillerRatio: number; // 0..1
  wpm: number; // words per minute
  keywordCoverage: number; // 0..1
  topKeywords: string[];
};

const POSITIVE = new Set([
  "good","great","excellent","positive","beneficial","success","optimize","improve","efficient","robust","scalable","reliable","confident","clear","happy","love","like"
]);
const NEGATIVE = new Set([
  "bad","poor","negative","problem","bug","issue","fail","failed","failure","slow","inefficient","unclear","hard","difficult","hate","dislike"
]);

const FILLERS = new Set([
  "um","uh","like","you know","i mean","sort of","kind of","basically","actually","literally","so","well"
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function unique<T>(arr: T[]): T[] { return Array.from(new Set(arr)); }

function keywordify(text: string): string[] {
  const stop = new Set([
    "the","is","a","an","of","and","or","to","in","on","for","with","by","at","from","as","that","this","it","be","are","was","were","i","you","we","they"
  ]);
  return unique(tokenize(text).filter(w => !stop.has(w) && w.length > 2));
}

export function analyzeText(text: string, question: string, elapsedSeconds: number): NlpMetrics {
  const tokens = tokenize(text);
  const totalWords = tokens.length;
  let pos = 0, neg = 0, filler = 0;

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (POSITIVE.has(w)) pos++;
    if (NEGATIVE.has(w)) neg++;
    // count single-word fillers
    if (FILLERS.has(w)) filler++;
  }
  // multi-word filler phrases
  const lower = text.toLowerCase();
  for (const phrase of ["you know","i mean","sort of","kind of"]) {
    const occurrences = lower.split(phrase).length - 1;
    if (occurrences > 0) filler += occurrences;
  }

  const sentiment = totalWords ? Math.max(-1, Math.min(1, (pos - neg) / Math.max(3, pos + neg))) : 0;
  const fillerRatio = totalWords ? Math.min(1, filler / Math.max(10, totalWords)) : 0;
  const wpm = elapsedSeconds > 0 ? Math.round((totalWords / elapsedSeconds) * 60) : 0;

  const qKeywords = keywordify(question);
  const aKeywords = keywordify(text);
  const aSet = new Set(aKeywords);
  let covered = 0;
  for (const k of qKeywords) if (aSet.has(k)) covered++;
  const keywordCoverage = qKeywords.length ? covered / qKeywords.length : 0;

  // simple top keywords from answer (most frequent)
  const freq: Record<string, number> = {};
  for (const k of aKeywords) freq[k] = (freq[k] || 0) + 1;
  const topKeywords = Object.entries(freq)
    .sort((a,b) => b[1]-a[1])
    .slice(0, 5)
    .map(([k]) => k);

  return { sentiment, fillerCount: filler, fillerRatio, wpm, keywordCoverage, topKeywords };
}
