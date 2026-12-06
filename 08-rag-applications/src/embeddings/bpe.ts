/**
 * Byte-Pair Encoding (BPE) tokenizer, written for clarity.
 * Character-level with an end-of-word marker "</w>" (as in the original Sennrich et al. paper).
 * Production tokenizers work on UTF-8 bytes so that any input is representable; the merge logic is the same.
 */
export const EOW = "</w>";

export interface BpeModel {
  merges: [string, string][];
  vocab: string[];
}

type WordCounts = Map<string, { symbols: string[]; count: number }>;

export function preTokenize(text: string): string[] {
  // Split into words and punctuation; lower-case for a smaller vocabulary in this teaching version.
  return text.toLowerCase().match(/[a-z0-9]+|[^\sa-z0-9]/g) ?? [];
}

function initialWords(corpus: string): WordCounts {
  const words: WordCounts = new Map();
  for (const w of preTokenize(corpus)) {
    const entry = words.get(w);
    if (entry) entry.count++;
    else words.set(w, { symbols: [...w, EOW], count: 1 });
  }
  return words;
}

export function countPairs(words: WordCounts): Map<string, number> {
  const pairs = new Map<string, number>();
  for (const { symbols, count } of words.values()) {
    for (let i = 0; i < symbols.length - 1; i++) {
      const key = `${symbols[i]}\u0000${symbols[i + 1]}`;
      pairs.set(key, (pairs.get(key) ?? 0) + count);
    }
  }
  return pairs;
}

function mergeSymbols(symbols: string[], a: string, b: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < symbols.length; i++) {
    if (i < symbols.length - 1 && symbols[i] === a && symbols[i + 1] === b) {
      out.push(a + b);
      i++;
    } else out.push(symbols[i]!);
  }
  return out;
}

/** Learn up to `numMerges` merge rules from a corpus. Ties are broken lexicographically for determinism. */
export function trainBpe(corpus: string, numMerges: number, minFrequency = 2): BpeModel {
  const words = initialWords(corpus);
  const vocab = new Set<string>([EOW]);
  for (const { symbols } of words.values()) symbols.forEach((s) => vocab.add(s));
  const merges: [string, string][] = [];
  for (let m = 0; m < numMerges; m++) {
    const pairs = countPairs(words);
    let best: string | undefined;
    let bestCount = 0;
    for (const [key, count] of pairs) {
      if (count > bestCount || (count === bestCount && best !== undefined && key < best)) {
        best = key;
        bestCount = count;
      }
    }
    if (!best || bestCount < minFrequency) break;
    const [a, b] = best.split("\u0000") as [string, string];
    merges.push([a, b]);
    vocab.add(a + b);
    for (const entry of words.values()) entry.symbols = mergeSymbols(entry.symbols, a, b);
  }
  return { merges, vocab: [...vocab] };
}

/** Encode text by applying merges in the order they were learned. */
export function encode(model: BpeModel, text: string): string[] {
  const rank = new Map(model.merges.map(([a, b], i) => [`${a}\u0000${b}`, i]));
  const tokens: string[] = [];
  for (const word of preTokenize(text)) {
    let symbols = [...word, EOW];
    while (symbols.length > 1) {
      let bestIdx = -1;
      let bestRank = Infinity;
      for (let i = 0; i < symbols.length - 1; i++) {
        const r = rank.get(`${symbols[i]}\u0000${symbols[i + 1]}`);
        if (r !== undefined && r < bestRank) {
          bestRank = r;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      symbols = mergeSymbols(symbols, symbols[bestIdx]!, symbols[bestIdx + 1]!);
    }
    tokens.push(...symbols);
  }
  return tokens;
}

export function decode(tokens: string[]): string {
  return tokens.join("").split(EOW).filter(Boolean).join(" ").trim();
}

/** Map tokens to integer IDs (unknown single characters get their own id lazily). */
export class Vocabulary {
  private readonly toId = new Map<string, number>();
  private readonly toToken: string[] = [];
  constructor(tokens: Iterable<string>) {
    for (const t of tokens) this.add(t);
  }
  add(token: string): number {
    let id = this.toId.get(token);
    if (id === undefined) {
      id = this.toToken.length;
      this.toId.set(token, id);
      this.toToken.push(token);
    }
    return id;
  }
  ids(tokens: string[]): number[] {
    return tokens.map((t) => this.add(t));
  }
  tokens(ids: number[]): string[] {
    return ids.map((i) => this.toToken[i] ?? "<unk>");
  }
  get size(): number {
    return this.toToken.length;
  }
}
