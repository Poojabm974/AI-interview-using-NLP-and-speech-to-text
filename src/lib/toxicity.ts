import * as toxicity from "@tensorflow-models/toxicity";
import "@tensorflow/tfjs";

let _modelPromise: Promise<toxicity.ToxicityClassifier> | null = null;

export type ToxicityResult = { label: string; match: boolean; prob: number };

export async function loadToxicity(threshold = 0.85) {
  if (!_modelPromise) {
    _modelPromise = toxicity.load(threshold);
  }
  return _modelPromise;
}

export async function predictToxicity(text: string, threshold = 0.85): Promise<ToxicityResult[]> {
  if (!text || !text.trim()) return [];
  const model = await loadToxicity(threshold);
  const predictions = await model.classify([text]);
  return predictions.map((p) => {
    const res = p.results[0];
    const probs = res.probabilities as Float32Array;
    const prob = Number(probs[1]);
    return { label: p.label, match: !!res.match, prob };
  });
}
