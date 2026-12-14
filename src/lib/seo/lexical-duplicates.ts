import type { DuplicateType } from "@/types/seo";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "of",
  "in",
  "on",
  "for",
  "with",
  "by",
  "and",
  "or",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "your",
  "my",
  "our",
  "how",
  "what",
  "when",
  "where",
  "why",
  "which",
  "who",
  "can",
  "i",
  "you",
  "do",
  "does",
  "from",
  "into",
  "about",
]);

export interface HeadingInputRef {
  id: string;
  originalText: string;
  normalizedText: string;
  competitorName: string;
}

export interface LexicalDuplicateCandidate {
  headingAId: string;
  headingBId: string;
  headingAText: string;
  headingBText: string;
  duplicateType: Extract<DuplicateType, "exact" | "near" | "partial_overlap">;
  similarityScore: number;
  note: string;
}

function tokenizeContentWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .map((w) => {
      // Light morphological normalization (checking->check, payments->payment, calculating->calculat)
      if (w.endsWith("ing") && w.length > 5) return w.slice(0, -3);
      if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
      if (w.endsWith("es") && w.length > 4) return w.slice(0, -2);
      if (w.endsWith("s") && w.length > 3) return w.slice(0, -1);
      return w;
    });
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const dp = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return 1 - dp[a.length][b.length] / maxLen;
}

/**
 * Finds deterministic exact, near-duplicate, and lexical overlap candidates.
 * Used both as deterministic hints for the AI semantic engine and for
 * verifying exact/near duplicates without false deletions.
 */
export function detectLexicalDuplicates(
  items: HeadingInputRef[]
): LexicalDuplicateCandidate[] {
  const results: LexicalDuplicateCandidate[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!a.normalizedText || !b.normalizedText) continue;

      if (a.normalizedText === b.normalizedText) {
        results.push({
          headingAId: a.id,
          headingBId: b.id,
          headingAText: a.originalText,
          headingBText: b.originalText,
          duplicateType: "exact",
          similarityScore: 100,
          note: "Identical normalized heading wording.",
        });
        continue;
      }

      const tokensA = tokenizeContentWords(a.originalText);
      const tokensB = tokenizeContentWords(b.originalText);
      const setA = new Set(tokensA);
      const setB = new Set(tokensB);
      let sharedCount = 0;
      for (const t of setA) {
        if (setB.has(t)) sharedCount += 1;
      }
      const jaccard = jaccardSimilarity(tokensA, tokensB);
      const lev = levenshteinSimilarity(a.normalizedText, b.normalizedText);
      const combined = Math.round((jaccard * 0.65 + lev * 0.35) * 100);

      if (jaccard >= 0.85 || lev >= 0.88 || combined >= 82) {
        results.push({
          headingAId: a.id,
          headingBId: b.id,
          headingAText: a.originalText,
          headingBText: b.originalText,
          duplicateType: "near",
          similarityScore: Math.min(99, Math.max(78, combined)),
          note: "Very high wording similarity; evaluate whether search intent is identical.",
        });
      } else if (
        (sharedCount >= 2 && jaccard >= 0.35) ||
        jaccard >= 0.48 ||
        combined >= 58
      ) {
        results.push({
          headingAId: a.id,
          headingBId: b.id,
          headingAText: a.originalText,
          headingBText: b.originalText,
          duplicateType: "partial_overlap",
          similarityScore: combined,
          note: "Shared topic terms; may cover distinct aspects or partial overlap.",
        });
      }
    }
  }

  return results;
}
