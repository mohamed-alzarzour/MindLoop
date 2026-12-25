import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";

export const SETTING_GEMINI_API_KEY = "GEMINI_API_KEY";
export const SETTING_GEMINI_MODEL = "GEMINI_MODEL";

export interface GeneratedQuestionDraft {
  questionText: string;
  answerText: string;
  answerExplanation: string;
  choices: [string, string, string, string];
  correctChoiceIndex: number;
  acceptedAnswers: string[];
  hint: string;
  sourceUrl: string | null;
  sourceNote: string | null;
}

export interface FactCheckResult {
  verdict: "ACCURATE" | "NEEDS_CORRECTION" | "OUTDATED" | "AMBIGUOUS";
  confidence: number;
  notes: string;
  suggestedAnswer: string | null;
  sourceUrls: string[];
}

export async function getGeminiRuntimeConfig(): Promise<{
  apiKey: string;
  model: string;
  source: "database" | "env" | "none";
}> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [SETTING_GEMINI_API_KEY, SETTING_GEMINI_MODEL] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const dbKey = map.get(SETTING_GEMINI_API_KEY)?.trim() || "";
  const dbModel = map.get(SETTING_GEMINI_MODEL)?.trim() || "";

  const apiKey = dbKey || config.geminiApiKey.trim();
  const model = dbModel || config.geminiModel || "gemini-2.5-flash";
  const source = dbKey ? "database" : config.geminiApiKey.trim() ? "env" : "none";

  return { apiKey, model, source };
}

export async function isGeminiConfigured(): Promise<boolean> {
  const cfg = await getGeminiRuntimeConfig();
  return cfg.apiKey.length > 10;
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
}

interface GeminiRawResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    groundingMetadata?: {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    };
  }>;
  error?: { message?: string };
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBracket = Math.min(
    ...["{", "["].map((c) => {
      const idx = raw.indexOf(c);
      return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
    })
  );
  if (firstBracket !== Number.MAX_SAFE_INTEGER) {
    return raw.slice(firstBracket).trim();
  }
  return raw.trim();
}

async function callGemini(prompt: string, useWebSearch: boolean): Promise<{
  text: string;
  groundingUrls: string[];
}> {
  const runtime = await getGeminiRuntimeConfig();
  if (runtime.apiKey.length <= 10) {
    throw new Error(
      "Gemini API key is not configured. Add it inside Admin Settings."
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    runtime.model
  )}:generateContent?key=${encodeURIComponent(runtime.apiKey)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
    },
  };

  if (useWebSearch) {
    body.tools = [{ google_search: {} }];
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = (await res.json()) as GeminiRawResponse;
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Gemini API error (${res.status})`);
  }

  const candidate = data.candidates?.[0];
  const text =
    candidate?.content?.parts?.map((p) => p.text || "").join("\n") || "";
  const groundingUrls =
    candidate?.groundingMetadata?.groundingChunks
      ?.map((c) => c.web?.uri)
      .filter((u): u is string => Boolean(u)) || [];

  return { text, groundingUrls };
}

const TIER_DIFFICULTY: Record<number, string> = {
  100: "Very Easy / fun warm-up cultural knowledge",
  200: "Easy-Medium / solid trivia that sparks discussion among friends",
  400: "Medium-Hard / deeper cultural or historical knowledge",
  600: "Hard / challenging championship question",
  800: "Expert / legendary high-stakes trivia with an unambiguous factual answer",
};

export async function generateTriviaQuestionsWithGemini(params: {
  categoryNameAr: string;
  categoryNameEn: string;
  language: "AR" | "EN";
  pointsTier: number;
  count: number;
  topicFocus?: string;
  existingQuestionSamples?: string[];
  useWebSearch?: boolean;
}): Promise<GeneratedQuestionDraft[]> {
  const langInstruction =
    params.language === "AR"
      ? "Write everything in natural, crisp Modern Standard Arabic suitable for Arab & Gulf cultural party trivia."
      : "Write everything in crisp, engaging English suitable for international party trivia.";

  const avoidBlock =
    params.existingQuestionSamples && params.existingQuestionSamples.length > 0
      ? `Avoid duplicating or rephrasing these existing questions:\n- ${params.existingQuestionSamples
          .slice(0, 15)
          .join("\n- ")}`
      : "";

  const prompt = `You are a strict fact-checked trivia author for MindLoop.
Category: ${params.categoryNameEn} (${params.categoryNameAr})
Points Tier: ${params.pointsTier} — ${TIER_DIFFICULTY[params.pointsTier] || "Medium"}
Count: ${params.count}
${params.topicFocus ? `Topic focus: ${params.topicFocus}` : ""}
${langInstruction}
${avoidBlock}

Rules:
1. Every question MUST have a single, verifiable, timeless factual answer (avoid facts that change every week unless a specific year is stated).
2. Provide 4 plausible choices (one exact correct answer + 3 believable distractors) and correctChoiceIndex (0-3).
3. Provide acceptedAnswers (common valid spelling variants).
4. Provide a concise hint that does NOT give away the answer directly.
5. Provide a real verifiable sourceUrl (e.g. Wikipedia or official reference) and a 1-sentence answerExplanation.

Respond ONLY with a valid JSON array (no extra text) matching this exact schema:
[
  {
    "questionText": "...",
    "answerText": "...",
    "answerExplanation": "...",
    "choices": ["...", "...", "...", "..."],
    "correctChoiceIndex": 0,
    "acceptedAnswers": ["..."],
    "hint": "...",
    "sourceUrl": "https://...",
    "sourceNote": "..."
  }
]`;

  const { text, groundingUrls } = await callGemini(
    prompt,
    params.useWebSearch ?? true
  );
  const parsed = JSON.parse(extractJsonBlock(text)) as unknown[];
  if (!Array.isArray(parsed)) {
    throw new Error("Gemini returned non-array JSON for question generation");
  }

  return parsed.map((item, idx) => {
    const obj = item as Record<string, unknown>;
    const rawChoices = Array.isArray(obj.choices)
      ? obj.choices.map((c) => String(c)).slice(0, 4)
      : [];
    while (rawChoices.length < 4) rawChoices.push("—");

    const rawIndex = Number(obj.correctChoiceIndex ?? 0);
    const correctChoiceIndex =
      Number.isInteger(rawIndex) && rawIndex >= 0 && rawIndex <= 3
        ? rawIndex
        : 0;

    return {
      questionText: String(obj.questionText || "").trim(),
      answerText: String(obj.answerText || "").trim(),
      answerExplanation: String(obj.answerExplanation || "").trim(),
      choices: rawChoices as [string, string, string, string],
      correctChoiceIndex,
      acceptedAnswers: Array.isArray(obj.acceptedAnswers)
        ? obj.acceptedAnswers.map((a) => String(a).trim()).filter(Boolean)
        : [String(obj.answerText || "").trim()],
      hint: String(obj.hint || "").trim(),
      sourceUrl:
        typeof obj.sourceUrl === "string" && obj.sourceUrl.startsWith("http")
          ? obj.sourceUrl
          : groundingUrls[idx] || groundingUrls[0] || null,
      sourceNote: obj.sourceNote ? String(obj.sourceNote).trim() : null,
    };
  });
}

export async function factCheckQuestionWithGemini(params: {
  questionText: string;
  answerText: string;
  choices?: string[];
  language: "AR" | "EN";
}): Promise<FactCheckResult> {
  const langReply =
    params.language === "AR"
      ? "Write the 'notes' and 'suggestedAnswer' in clear Arabic."
      : "Write the 'notes' and 'suggestedAnswer' in clear English.";

  const prompt = `You are a strict fact-checker verifying a trivia question using web search.
Question: ${params.questionText}
Proposed Answer: ${params.answerText}
${params.choices?.length ? `Choices: ${params.choices.join(" | ")}` : ""}

Check whether the proposed answer is factually 100% accurate, up-to-date, and unambiguous.
${langReply}

Respond ONLY with valid JSON:
{
  "verdict": "ACCURATE" | "NEEDS_CORRECTION" | "OUTDATED" | "AMBIGUOUS",
  "confidence": 0.0,
  "notes": "Short factual verification explanation",
  "suggestedAnswer": null,
  "sourceUrls": ["https://..."]
}`;

  const { text, groundingUrls } = await callGemini(prompt, true);
  const obj = JSON.parse(extractJsonBlock(text)) as Record<string, unknown>;

  const validVerdicts = [
    "ACCURATE",
    "NEEDS_CORRECTION",
    "OUTDATED",
    "AMBIGUOUS",
  ] as const;
  const rawVerdict = String(obj.verdict || "AMBIGUOUS").toUpperCase();
  const verdict = (validVerdicts as readonly string[]).includes(rawVerdict)
    ? (rawVerdict as FactCheckResult["verdict"])
    : "AMBIGUOUS";

  const confidence = Math.max(0, Math.min(1, Number(obj.confidence ?? 0.5)));
  const modelUrls = Array.isArray(obj.sourceUrls)
    ? obj.sourceUrls.map((u) => String(u)).filter((u) => u.startsWith("http"))
    : [];

  return {
    verdict,
    confidence,
    notes: String(obj.notes || "").trim(),
    suggestedAnswer: obj.suggestedAnswer ? String(obj.suggestedAnswer).trim() : null,
    sourceUrls: Array.from(new Set([...groundingUrls, ...modelUrls])).slice(0, 5),
  };
}

export interface LetterRushAiVerdict {
  key: string; // "playerId:categoryId"
  valid: boolean;
  reason: string;
}

export async function judgeLetterRushRoundWithGemini(params: {
  letter: string;
  language: "AR" | "EN";
  categories: Array<{ id: string; nameAr: string; nameEn: string }>;
  entries: Array<{ key: string; categoryId: string; word: string }>;
}): Promise<LetterRushAiVerdict[]> {
  if (params.entries.length === 0) return [];
  const catMap = new Map(
    params.categories.map((c) => [
      c.id,
      params.language === "AR" ? c.nameAr : c.nameEn,
    ])
  );

  const itemsText = params.entries
    .map(
      (e) =>
        `- key="${e.key}" | category="${catMap.get(e.categoryId) || e.categoryId}" | word="${e.word}"`
    )
    .join("\n");

  const prompt = `You are a fair, fun referee for the classic party word game "Scattergories / إنسان حيوان نبات جماد بلاد".
Target starting letter: "${params.letter}" (Language: ${params.language}).
For each submitted entry below, decide if the word is a REAL, valid fit for the given category AND starts with the target letter (in Arabic ignore leading "ال" and hamza variants like أ/إ/آ/ا).
Be fair and fun (accept real names, real animals, real places, common dishes, well-known objects/brands; reject gibberish, made-up words, or completely wrong categories).
Write each "reason" briefly (max 6 words) in ${params.language === "AR" ? "Arabic" : "English"}.

Entries:
${itemsText}

Respond ONLY with valid JSON array:
[
  { "key": "playerId:categoryId", "valid": true, "reason": "إجابة صحيحة" }
]`;

  const { text } = await callGemini(prompt, false);
  const parsed = JSON.parse(extractJsonBlock(text));
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item: Record<string, unknown>) => ({
    key: String(item.key || ""),
    valid: Boolean(item.valid),
    reason: String(item.reason || "").trim(),
  }));
}
