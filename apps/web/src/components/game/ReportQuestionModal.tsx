"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";

interface ReportQuestionModalProps {
  questionId: string;
  gameSessionId: string;
  questionText: string;
  currentAnswer: string;
  isAr: boolean;
  onClose: () => void;
}

export function ReportQuestionModal({
  questionId,
  gameSessionId,
  questionText,
  currentAnswer,
  isAr,
  onClose,
}: ReportQuestionModalProps) {
  const [reason, setReason] = useState(
    isAr ? "الإجابة غير صحيحة" : "Incorrect answer"
  );
  const [suggestedAnswer, setSuggestedAnswer] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          questionId,
          gameSessionId,
          reason,
          suggestedAnswer: suggestedAnswer.trim() || undefined,
          details: details.trim() || undefined,
        }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl p-6 border shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--ml-surface)",
          borderColor: "var(--ml-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-base flex items-center gap-2">
            <Flag className="w-4 h-4" style={{ color: "var(--ml-danger)" }} />
            {isAr ? "الإبلاغ عن خطأ في السؤال" : "Report Question Issue"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer"
            style={{ color: "var(--ml-text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="p-3 rounded-xl text-xs space-y-1 border"
          style={{
            backgroundColor: "var(--ml-bg-elevated)",
            borderColor: "var(--ml-border)",
          }}
        >
          <div className="font-bold">{questionText}</div>
          <div style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "الإجابة المعروضة:" : "Shown answer:"} {currentAnswer}
          </div>
        </div>

        {done ? (
          <div className="space-y-4 text-center py-4">
            <p className="text-sm font-bold" style={{ color: "var(--ml-success)" }}>
              {isAr
                ? "شكراً لك! تم إرسال بلاغك وإجابتك المقترحة لفريق الدعم الفني للمراجعة."
                : "Thank you! Your report and suggested fix have been sent to Support."}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="ml-btn-primary px-6 py-2 text-xs cursor-pointer"
            >
              {isAr ? "إغلاق" : "Close"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {isAr ? "سبب البلاغ" : "Reason"}
              </label>
              <select
                className="ml-input text-xs"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                <option value={isAr ? "الإجابة غير صحيحة" : "Incorrect answer"}>
                  {isAr ? "الإجابة غير صحيحة" : "Incorrect answer"}
                </option>
                <option value={isAr ? "معلومة قديمة / تغيّرت" : "Outdated information"}>
                  {isAr ? "معلومة قديمة / تغيّرت" : "Outdated information"}
                </option>
                <option value={isAr ? "صياغة غامضة أو خطأ إملائي" : "Ambiguous / typo"}>
                  {isAr ? "صياغة غامضة أو خطأ إملائي" : "Ambiguous / typo"}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {isAr
                  ? "الإجابة الصحيحة المقترحة (تساعد الدعم بالتصحيح السريع)"
                  : "Suggested Correct Answer"}
              </label>
              <input
                className="ml-input text-xs"
                value={suggestedAnswer}
                onChange={(e) => setSuggestedAnswer(e.target.value)}
                placeholder={isAr ? "اكتب الإجابة الصح..." : "Enter the accurate answer..."}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                {isAr ? "ملاحظات أو مصدر إضافي (اختياري)" : "Notes / Source (Optional)"}
              </label>
              <textarea
                rows={2}
                className="ml-input text-xs"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>

            {error && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="ml-btn-primary w-full py-2.5 text-xs cursor-pointer"
            >
              {submitting
                ? "..."
                : isAr
                  ? "إرسال البلاغ للدعم الفني"
                  : "Submit Report to Support"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
