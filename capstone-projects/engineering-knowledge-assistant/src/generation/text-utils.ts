import { terms } from "../embeddings/text.js";

const QUESTION_WORDS = new Set(["how", "what", "when", "where", "which", "who", "why", "does", "do", "did", "can", "could", "should", "would", "will", "there", "any", "about", "please", "tell"]);

/** Very light suffix stemmer (good enough for overlap heuristics; use a real stemmer/lemmatiser in production). */
export function stem(word: string): string {
  return word.replace(/(ing|edly|ed|ies|es|s|ly)$/, (m) => (m === "ies" ? "y" : "")).slice(0, 8);
}

/** Content terms: tokenised, stop/question words removed, stemmed. */
export function contentTerms(text: string): string[] {
  return terms(text).filter((t) => !QUESTION_WORDS.has(t)).map(stem);
}
