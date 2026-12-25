/**
 * Normalizes Arabic & English text for smart auto-grading:
 * - Strips Arabic diacritics (tashkeel) and tatweel
 * - Normalizes Alef variants (أ/إ/آ -> ا), Taa Marbuta (ة -> ه), Alef Maqsura (ى -> ي)
 * - Normalizes Arabic-Indic digits (٠-٩ -> 0-9)
 * - Strips punctuation, Arabic "ال" prefix variants when matching, and extra spaces
 */
export function normalizeAnswerText(raw: string): string {
  let s = raw.trim().toLowerCase();

  // Strip Arabic diacritics & tatweel
  s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, "");

  // Normalize Arabic letters
  s = s
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");

  // Arabic-Indic numerals -> Western digits
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  // Remove punctuation & symbols
  s = s.replace(/[^\p{L}\p{N}\s]/gu, " ");
  s = s.replace(/\s+/g, " ").trim();

  return s;
}

function stripLeadingArticle(s: string): string {
  return s
    .replace(/^(ال|the |a |an )/i, "")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function checkAnswerMatch(params: {
  submittedText?: string;
  submittedChoiceIndex?: number;
  answerText: string;
  acceptedAnswers: string[];
  correctChoiceIndex: number | null;
}): boolean {
  // 1. Multiple-choice index match
  if (
    typeof params.submittedChoiceIndex === "number" &&
    params.correctChoiceIndex !== null
  ) {
    return params.submittedChoiceIndex === params.correctChoiceIndex;
  }

  // 2. Free-text smart match (Arabic + English)
  if (!params.submittedText || !params.submittedText.trim()) return false;

  const normSubmitted = normalizeAnswerText(params.submittedText);
  if (!normSubmitted) return false;
  const strippedSubmitted = stripLeadingArticle(normSubmitted);

  const candidates = [params.answerText, ...params.acceptedAnswers]
    .map(normalizeAnswerText)
    .filter(Boolean);

  for (const cand of candidates) {
    if (normSubmitted === cand) return true;
    const strippedCand = stripLeadingArticle(cand);
    if (strippedSubmitted && strippedSubmitted === strippedCand) return true;

    // Allow 1-character typo tolerance for longer words (>= 5 chars)
    if (strippedCand.length >= 5 && strippedSubmitted.length >= 5) {
      const dist = levenshtein(strippedSubmitted, strippedCand);
      if (dist <= 1) return true;
    }
  }

  return false;
}
