"use client";

import { useState } from "react";
import { FileSpreadsheet, PlusCircle, Upload } from "lucide-react";
import { ApiError, apiFetch, getApiUrl } from "@/lib/api";
import { MediaDisplay } from "@/components/game/MediaDisplay";

interface ContentStudioTabProps {
  subCats: Array<{ id: string; label: string }>;
  isAr: boolean;
  onRefresh: () => Promise<void>;
}

export function ContentStudioTab({
  subCats,
  isAr,
  onRefresh,
}: ContentStudioTabProps) {
  const [subCategoryId, setSubCategoryId] = useState(subCats[0]?.id || "");
  const [language, setLanguage] = useState<"AR" | "EN">("AR");
  const [pointsTier, setPointsTier] = useState<100 | 200 | 400 | 600 | 800>(200);
  const [questionText, setQuestionText] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [answerExplanation, setAnswerExplanation] = useState("");
  const [hint, setHint] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [choices, setChoices] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [correctChoiceIndex, setCorrectChoiceIndex] = useState(0);

  const [qMediaType, setQMediaType] = useState<"NONE" | "IMAGE" | "AUDIO" | "VIDEO">("NONE");
  const [qMediaUrl, setQMediaUrl] = useState("");
  const [aMediaType, setAMediaType] = useState<"NONE" | "IMAGE" | "AUDIO" | "VIDEO">("NONE");
  const [aMediaUrl, setAMediaUrl] = useState("");
  const [uploading, setUploading] = useState<"Q" | "A" | null>(null);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Bulk JSON/CSV Import
  const [bulkText, setBulkText] = useState("");
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [bulkErr, setBulkErr] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const uploadMediaFile = async (
    file: File,
    target: "Q" | "A"
  ) => {
    setUploading(target);
    setErr(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${getApiUrl()}/api/admin/media/upload`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Upload failed");

      if (target === "Q") {
        setQMediaType(data.mediaType);
        setQMediaUrl(data.url);
      } else {
        setAMediaType(data.mediaType);
        setAMediaUrl(data.url);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      const cleanedChoices = choices.map((c) => c.trim()).filter(Boolean);
      await apiFetch("/api/admin/questions", {
        method: "POST",
        body: JSON.stringify({
          subCategoryId: subCategoryId || subCats[0]?.id,
          language,
          pointsTier,
          questionText,
          questionMediaType: qMediaType,
          questionMediaUrl: qMediaUrl || null,
          answerText,
          answerExplanation: answerExplanation || null,
          answerMediaType: aMediaType,
          answerMediaUrl: aMediaUrl || null,
          choices: cleanedChoices.length === 4 ? cleanedChoices : [],
          correctChoiceIndex: cleanedChoices.length === 4 ? correctChoiceIndex : null,
          hint: hint || null,
          sourceUrl: sourceUrl || null,
          autoApprove: true,
        }),
      });
      setQuestionText("");
      setAnswerText("");
      setAnswerExplanation("");
      setHint("");
      setSourceUrl("");
      setChoices(["", "", "", ""]);
      setQMediaType("NONE");
      setQMediaUrl("");
      setAMediaType("NONE");
      setAMediaUrl("");
      setMsg(isAr ? "تمت إضافة السؤال واعتماده في بنك الأسئلة!" : "Question added and approved!");
      await onRefresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to save question");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkMsg(null);
    setBulkErr(null);
    setImporting(true);
    try {
      const trimmed = bulkText.trim();
      let rows: Array<{
        pointsTier: 100 | 200 | 400 | 600 | 800;
        questionText: string;
        answerText: string;
        hint?: string;
      }> = [];

      if (trimmed.startsWith("[")) {
        rows = JSON.parse(trimmed);
      } else {
        // Parse CSV / pipe-separated lines: pointsTier | questionText | answerText | hint(optional)
        rows = trimmed
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const parts = line.includes("|") ? line.split("|") : line.split(",");
            const rawTier = Number(parts[0]?.trim());
            const validTier = [100, 200, 400, 600, 800].includes(rawTier)
              ? (rawTier as 100 | 200 | 400 | 600 | 800)
              : 200;
            return {
              pointsTier: validTier,
              questionText: (parts[1] || "").trim(),
              answerText: (parts[2] || "").trim(),
              hint: parts[3]?.trim() || undefined,
            };
          });
      }

      const res = await apiFetch<{ importedCount: number; skippedDuplicates: number }>(
        "/api/admin/questions/import",
        {
          method: "POST",
          body: JSON.stringify({
            subCategoryId: subCategoryId || subCats[0]?.id,
            language,
            autoApprove: true,
            questions: rows,
          }),
        }
      );

      setBulkText("");
      setBulkMsg(
        isAr
          ? `تم استيراد ${res.importedCount} سؤالاً بنجاح (تجاهل ${res.skippedDuplicates} مكرر).`
          : `Imported ${res.importedCount} questions (${res.skippedDuplicates} duplicates skipped).`
      );
      await onRefresh();
    } catch (e) {
      setBulkErr(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Manual Rich Media Question Creator */}
      <form onSubmit={handleSaveManual} className="ml-card p-6 space-y-5">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <PlusCircle className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
          {isAr
            ? "إضافة سؤال يدوياً (مع رفع صور / صوتيات / فيديو)"
            : "Manual Rich-Media Question Creator (Image / Audio / Video)"}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            className="ml-input"
            value={subCategoryId || subCats[0]?.id || ""}
            onChange={(e) => setSubCategoryId(e.target.value)}
            required
          >
            {subCats.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            className="ml-input"
            value={language}
            onChange={(e) => setLanguage(e.target.value as "AR" | "EN")}
          >
            <option value="AR">العربية (AR)</option>
            <option value="EN">English (EN)</option>
          </select>
          <select
            className="ml-input"
            value={pointsTier}
            onChange={(e) =>
              setPointsTier(Number(e.target.value) as 100 | 200 | 400 | 600 | 800)
            }
          >
            {[100, 200, 400, 600, 800].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold">
              {isAr ? "نص السؤال" : "Question Text"}
            </label>
            <textarea
              rows={2}
              required
              className="ml-input text-sm"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
            />
            <label className="ml-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" style={{ color: "var(--ml-primary)" }} />
              {uploading === "Q"
                ? "..."
                : isAr
                  ? "رفع صورة / صوت / فيديو للسؤال"
                  : "Upload Question Image / Audio / Video"}
              <input
                type="file"
                accept="image/*,audio/*,video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadMediaFile(f, "Q");
                }}
              />
            </label>
            <MediaDisplay mediaType={qMediaType} mediaUrl={qMediaUrl} alt="Question preview" />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold">
              {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
            </label>
            <textarea
              rows={2}
              required
              className="ml-input text-sm"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
            />
            <label className="ml-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" style={{ color: "var(--ml-accent)" }} />
              {uploading === "A"
                ? "..."
                : isAr
                  ? "رفع صورة / صوت / فيديو للإجابة"
                  : "Upload Answer Media (Optional)"}
              <input
                type="file"
                accept="image/*,audio/*,video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadMediaFile(f, "A");
                }}
              />
            </label>
            <MediaDisplay mediaType={aMediaType} mediaUrl={aMediaUrl} alt="Answer preview" />
          </div>
        </div>

        {/* 4 Choices (for MULTIPLE_CHOICE lifeline & AUTO_JUDGED online mode) */}
        <div className="space-y-2">
          <label className="block text-xs font-bold">
            {isAr
              ? "4 خيارات (لوسيلة «خيارات» والوضع الأونلاين التلقائي — اختياري)"
              : "4 Choices (for 4-Choices lifeline & Auto-Judged online mode)"}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {choices.map((ch, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="correctIdx"
                  checked={correctChoiceIndex === idx}
                  onChange={() => setCorrectChoiceIndex(idx)}
                  title="Mark as correct choice"
                />
                <input
                  className="ml-input !py-1.5 text-xs"
                  placeholder={`${isAr ? "خيار" : "Choice"} ${idx + 1}`}
                  value={ch}
                  onChange={(e) => {
                    const next = [...choices] as [string, string, string, string];
                    next[idx] = e.target.value;
                    setChoices(next);
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            className="ml-input text-xs"
            placeholder={isAr ? "تلميح (لوسيلة تلميح)..." : "Hint..."}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
          />
          <input
            className="ml-input text-xs"
            placeholder={isAr ? "شرح قصير للإجابة..." : "Short explanation..."}
            value={answerExplanation}
            onChange={(e) => setAnswerExplanation(e.target.value)}
          />
          <input
            type="url"
            dir="ltr"
            className="ml-input text-xs"
            placeholder="https://source-url..."
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
        </div>

        {msg && <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>{msg}</p>}
        {err && <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>{err}</p>}

        <button
          type="submit"
          disabled={saving}
          className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer"
        >
          {saving ? "..." : isAr ? "حفظ واعتماد السؤال" : "Save & Approve Question"}
        </button>
      </form>

      {/* Bulk CSV / JSON Importer */}
      <form onSubmit={handleBulkImport} className="ml-card p-6 space-y-4">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
          {isAr ? "استيراد جماعي (CSV أو JSON)" : "Bulk Import (CSV / Pipe / JSON)"}
        </h2>
        <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
          {isAr
            ? "الصق سطراً لكل سؤال بصيغة: النقاط | السؤال | الإجابة | تلميح (اختياري) — أو مصفوفة JSON."
            : "Paste one line per question: points | question | answer | hint (optional) — or a JSON array."}
        </p>
        <textarea
          rows={5}
          className="ml-input font-mono text-xs"
          placeholder={`200 | ما هي عاصمة الكويت؟ | مدينة الكويت | تقع على الخليج العربي\n800 | ما هو أعمق خندق بحري؟ | خندق ماريانا | في المحيط الهادئ`}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
        />
        {bulkMsg && <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>{bulkMsg}</p>}
        {bulkErr && <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>{bulkErr}</p>}
        <button
          type="submit"
          disabled={importing || !bulkText.trim()}
          className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer"
        >
          {importing ? "..." : isAr ? "استيراد الأسئلة الآن" : "Import Questions"}
        </button>
      </form>
    </div>
  );
}
