"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  FolderPlus,
  Plus,
  PlusCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

interface SubCatOption {
  id: string;
  nameAr: string;
  nameEn: string;
  isCommunity: boolean;
}

interface MainCat {
  id: string;
  nameAr: string;
  nameEn: string;
  subCategories: SubCatOption[];
}

interface MyCommunityCat {
  id: string;
  nameAr: string;
  nameEn: string;
  verificationStatus: string;
  rewardGranted: boolean;
  rewardCredits: number;
  mainCategory: { nameAr: string; nameEn: string };
  _count: { questions: number };
}

interface MySubmittedQuestion {
  id: string;
  pointsTier: number;
  questionText: string;
  answerText: string;
  status: string;
  subCategory: { id: string; nameAr: string; nameEn: string };
}

interface DraftQuestion {
  pointsTier: 100 | 200 | 400 | 600 | 800;
  questionText: string;
  answerText: string;
  hint: string;
  sourceUrl: string;
}

const DEFAULT_12_TIERS: Array<100 | 200 | 400 | 600 | 800> = [
  100, 100, 200, 200, 400, 400, 600, 600, 800, 800, 200, 400,
];

function createEmpty12(): DraftQuestion[] {
  return DEFAULT_12_TIERS.map((tier) => ({
    pointsTier: tier,
    questionText: "",
    answerText: "",
    hint: "",
    sourceUrl: "",
  }));
}

function createEmptyQuestion(
  tier: 100 | 200 | 400 | 600 | 800 = 200
): DraftQuestion {
  return {
    pointsTier: tier,
    questionText: "",
    answerText: "",
    hint: "",
    sourceUrl: "",
  };
}

export default function CommunityCreatorPage() {
  const { locale, user, authLoading, refreshUser } = useApp();
  const isAr = locale === "ar";

  const [modeTab, setModeTab] = useState<"NEW_CATEGORY" | "ADD_QUESTIONS">(
    "NEW_CATEGORY"
  );
  const [mainCats, setMainCats] = useState<MainCat[]>([]);
  const [myCats, setMyCats] = useState<MyCommunityCat[]>([]);
  const [myQuestions, setMyQuestions] = useState<MySubmittedQuestion[]>([]);

  // Mode 1: New Community Category (NO cover image picker — Admin assigns cover after review!)
  const [mainCategoryId, setMainCategoryId] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [language, setLanguage] = useState<"AR" | "EN">("AR");
  const [questions, setQuestions] = useState<DraftQuestion[]>(createEmpty12);

  // Mode 2: Add Questions to an EXISTING Category
  const [targetSubCatId, setTargetSubCatId] = useState("");
  const [extraLang, setExtraLang] = useState<"AR" | "EN">("AR");
  const [extraQuestions, setExtraQuestions] = useState<DraftQuestion[]>([
    createEmptyQuestion(200),
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const catRes = await apiFetch<{ categories: MainCat[] }>(
        "/api/catalog/categories"
      );
      setMainCats(catRes.categories);
      if (catRes.categories[0] && !mainCategoryId) {
        setMainCategoryId(catRes.categories[0].id);
      }
      const allSubs = catRes.categories.flatMap((m) => m.subCategories);
      if (allSubs[0] && !targetSubCatId) {
        setTargetSubCatId(allSubs[0].id);
      }
    } catch {}

    if (user) {
      const [catsRes, qsRes] = await Promise.allSettled([
        apiFetch<{ categories: MyCommunityCat[] }>("/api/community/my-categories"),
        apiFetch<{ questions: MySubmittedQuestion[] }>(
          "/api/community/my-questions"
        ),
      ]);
      if (catsRes.status === "fulfilled") setMyCats(catsRes.value.categories);
      if (qsRes.status === "fulfilled") setMyQuestions(qsRes.value.questions);
    }
  }, [user, mainCategoryId, targetSubCatId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const updateQuestion = (idx: number, patch: Partial<DraftQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const updateExtraQuestion = (idx: number, patch: Partial<DraftQuestion>) => {
    setExtraQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const handleSubmitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiFetch("/api/community/categories", {
        method: "POST",
        body: JSON.stringify({
          mainCategoryId,
          nameAr,
          nameEn: nameEn || nameAr,
          descriptionAr: descriptionAr || undefined,
          language,
          questions: questions.map((q) => ({
            pointsTier: q.pointsTier,
            questionText: q.questionText,
            answerText: q.answerText,
            hint: q.hint || undefined,
            sourceUrl: q.sourceUrl || undefined,
          })),
        }),
      });
      setNameAr("");
      setNameEn("");
      setDescriptionAr("");
      setQuestions(createEmpty12());
      setStatusMsg(
        isAr
          ? "تم إرسال فئتك (12 سؤالاً) للمراجعة بنجاح! سيقوم فريق الأدمن بمراجعة الأسئلة واختيار صورة الغلاف المناسبة واعتمادها، وعندها ستحصل تلقائياً على +1 لعبة مجانية."
          : "Category (12 questions) submitted for Admin review! Once verified and assigned a cover image, it goes live and awards you +1 free game credit."
      );
      await loadInitial();
      await refreshUser();
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setErrorMsg(
          isAr
            ? "يرجى تأكيد بريدك الإلكتروني أولاً لتتمكن من إرسال فئات جديدة للمجتمع."
            : "Please verify your email address first to submit community categories."
        );
      } else {
        setErrorMsg(
          err instanceof ApiError ? err.message : "Failed to submit category"
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitExtraQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        questions: unknown[];
        skippedDuplicates: number;
      }>("/api/community/questions", {
        method: "POST",
        body: JSON.stringify({
          subCategoryId: targetSubCatId,
          language: extraLang,
          questions: extraQuestions.map((q) => ({
            pointsTier: q.pointsTier,
            questionText: q.questionText,
            answerText: q.answerText,
            hint: q.hint || undefined,
            sourceUrl: q.sourceUrl || undefined,
          })),
        }),
      });
      setExtraQuestions([createEmptyQuestion(200)]);
      setStatusMsg(
        isAr
          ? `تم إرسال ${res.questions.length} سؤالاً لمراجعة الأدمن (تم تجاهل ${res.skippedDuplicates} مكرر). ستظهر في الفئة فور اعتماد الإدارة!`
          : `Submitted ${res.questions.length} questions for Admin review (${res.skippedDuplicates} duplicates skipped).`
      );
      await loadInitial();
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setErrorMsg(
          isAr
            ? "يرجى تأكيد بريدك الإلكتروني أولاً لتتمكن من إضافة أسئلة للمجتمع."
            : "Please verify your email address first to submit community questions."
        );
      } else {
        setErrorMsg(
          err instanceof ApiError ? err.message : "Failed to submit questions"
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const allSubCats = mainCats.flatMap((m) =>
    m.subCategories.map((s) => ({
      ...s,
      mainLabel: isAr ? m.nameAr : m.nameEn,
    }))
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Banner */}
      <div className="ml-card p-7 space-y-3">
        <span
          className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
            color: "var(--ml-accent)",
          }}
        >
          <Award className="w-4 h-4" />
          {isAr
            ? "ساهم بأسئلتك واكسب ألعاب مجانية!"
            : "Contribute Questions & Earn Free Games!"}
        </span>
        <h1 className="text-2xl sm:text-3xl font-black">
          {isAr ? "فئات المجتمع — اصنع فئة أو أضف أسئلة" : "Community Studio"}
        </h1>
        <p
          className="text-sm max-w-2xl"
          style={{ color: "var(--ml-text-muted)" }}
        >
          {isAr
            ? "يمكنك إنشاء فئة مجتمع جديدة بالكامل (12 سؤالاً) أو إضافة أسئلة جديدة إلى أي فئة موجودة مسبقاً. كل الأسئلة تخضع لمراجعة الأدمن قبل النشر لضمان الجودة والمحتوى اللائق، والأدمن يختار صورة الغلاف المناسبة للفئة."
            : "Create a brand-new 12-question category OR contribute new questions to any existing category. All submissions are reviewed by MindLoop Admins (who also set official cover art) before publishing."}
        </p>
      </div>

      {!authLoading && !user ? (
        <div className="ml-card p-8 text-center space-y-4">
          <p className="font-bold">
            {isAr
              ? "سجّل دخولك لإنشاء فئتك أو اقتراح أسئلة جديدة"
              : "Sign in to create categories or propose new questions"}
          </p>
          <Link
            href="/login"
            className="ml-btn-primary inline-block px-6 py-2.5 text-sm"
          >
            {isAr ? "تسجيل الدخول" : "Sign In"}
          </Link>
        </div>
      ) : (
        <>
          {/* My Submitted Categories & Questions */}
          {(myCats.length > 0 || myQuestions.length > 0) && (
            <div className="ml-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Sparkles
                  className="w-5 h-5"
                  style={{ color: "var(--ml-primary)" }}
                />
                {isAr ? "مساهماتي وحالة المراجعة" : "My Submissions & Review Status"}
              </h2>

              {myCats.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {myCats.map((cat) => (
                    <div
                      key={cat.id}
                      className="ml-card-elevated p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-bold text-sm">
                          {isAr ? cat.nameAr : cat.nameEn}
                        </div>
                        <div
                          className="text-xs mt-1"
                          style={{ color: "var(--ml-text-muted)" }}
                        >
                          {isAr
                            ? cat.mainCategory.nameAr
                            : cat.mainCategory.nameEn}{" "}
                          • {cat._count.questions}{" "}
                          {isAr ? "سؤال" : "questions"}
                        </div>
                      </div>
                      <div className="text-end space-y-1">
                        <span
                          className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{
                            backgroundColor:
                              cat.verificationStatus === "VERIFIED"
                                ? "color-mix(in srgb, var(--ml-success) 18%, transparent)"
                                : "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
                            color:
                              cat.verificationStatus === "VERIFIED"
                                ? "var(--ml-success)"
                                : "var(--ml-accent)",
                          }}
                        >
                          {cat.verificationStatus}
                        </span>
                        {cat.rewardGranted && (
                          <div
                            className="text-[11px] font-bold flex items-center justify-end gap-1"
                            style={{ color: "var(--ml-success)" }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />+
                            {cat.rewardCredits}{" "}
                            {isAr ? "لعبة مجانية" : "Free Game"}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {myQuestions.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                    {isAr
                      ? `أسئلتي المرسلة (${myQuestions.length})`
                      : `My Submitted Questions (${myQuestions.length})`}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                    {myQuestions.slice(0, 12).map((q) => (
                      <div
                        key={q.id}
                        className="ml-card-elevated px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-bold">
                          {q.questionText}
                        </span>
                        <span
                          className="text-[10px] font-black px-2 py-0.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: "var(--ml-surface)",
                            color:
                              q.status === "APPROVED"
                                ? "var(--ml-success)"
                                : q.status === "REJECTED"
                                  ? "var(--ml-danger)"
                                  : "var(--ml-accent)",
                          }}
                        >
                          {q.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mode Switcher */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setModeTab("NEW_CATEGORY");
                setStatusMsg(null);
                setErrorMsg(null);
              }}
              className="px-5 py-3 rounded-2xl text-sm font-black border-2 inline-flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor:
                  modeTab === "NEW_CATEGORY"
                    ? "var(--ml-primary)"
                    : "var(--ml-surface)",
                borderColor:
                  modeTab === "NEW_CATEGORY"
                    ? "var(--ml-primary)"
                    : "var(--ml-border)",
                color:
                  modeTab === "NEW_CATEGORY"
                    ? "var(--ml-primary-fg)"
                    : "var(--ml-text)",
              }}
            >
              <FolderPlus className="w-4 h-4" />
              {isAr
                ? "إنشاء فئة مجتمع جديدة (12 سؤالاً)"
                : "Create New Category (12 Qs)"}
            </button>

            <button
              type="button"
              onClick={() => {
                setModeTab("ADD_QUESTIONS");
                setStatusMsg(null);
                setErrorMsg(null);
              }}
              className="px-5 py-3 rounded-2xl text-sm font-black border-2 inline-flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor:
                  modeTab === "ADD_QUESTIONS"
                    ? "var(--ml-primary)"
                    : "var(--ml-surface)",
                borderColor:
                  modeTab === "ADD_QUESTIONS"
                    ? "var(--ml-primary)"
                    : "var(--ml-border)",
                color:
                  modeTab === "ADD_QUESTIONS"
                    ? "var(--ml-primary-fg)"
                    : "var(--ml-text)",
              }}
            >
              <PlusCircle className="w-4 h-4" />
              {isAr
                ? "إضافة أسئلة لفئة موجودة"
                : "Add Questions to Existing Category"}
            </button>
          </div>

          {/* Safety Moderation Notice */}
          <div
            className="p-4 rounded-2xl border text-xs flex items-start gap-2.5"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--ml-success) 10%, transparent)",
              borderColor:
                "color-mix(in srgb, var(--ml-success) 35%, transparent)",
              color: "var(--ml-success)",
            }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isAr
                ? "لضمان جودة الأسئلة وخلوّها من أي محتوى غير لائق، يقوم الأدمن بتدقيق جميع الأسئلة واختيار صورة الغلاف المناسبة قبل ظهورها للجميع."
                : "To keep MindLoop safe and accurate, Admins review every user question and assign official cover artwork before publishing."}
            </span>
          </div>

          {/* MODE 1: CREATE NEW COMMUNITY CATEGORY (NO COVER PICKER!) */}
          {modeTab === "NEW_CATEGORY" && (
            <form onSubmit={handleSubmitCategory} className="ml-card p-6 space-y-6">
              <h2 className="text-xl font-extrabold">
                {isAr
                  ? "إنشاء فئة مجتمع جديدة (12 سؤالاً: 10 للوحة + 2 احتياط)"
                  : "New Community Category (12 Questions)"}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "التصنيف الرئيسي" : "Main Category"}
                  </label>
                  <select
                    className="ml-input"
                    value={mainCategoryId}
                    onChange={(e) => setMainCategoryId(e.target.value)}
                    required
                  >
                    {mainCats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isAr ? c.nameAr : c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "اسم الفئة (عربي)" : "Category Name (Arabic)"}
                  </label>
                  <input
                    className="ml-input"
                    required
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder={
                      isAr ? "مثلاً: مسلسلات خليجية" : "e.g. Classic Anime"
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr
                      ? "اسم الفئة (إنجليزي - اختياري)"
                      : "Category Name (English)"}
                  </label>
                  <input
                    className="ml-input"
                    dir="ltr"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "لغة الأسئلة" : "Questions Language"}
                  </label>
                  <select
                    className="ml-input"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as "AR" | "EN")}
                  >
                    <option value="AR">العربية (AR)</option>
                    <option value="EN">English (EN)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "وصف مختصر للفئة (اختياري)" : "Short Description (Optional)"}
                  </label>
                  <input
                    className="ml-input"
                    value={descriptionAr}
                    onChange={(e) => setDescriptionAr(e.target.value)}
                    placeholder={
                      isAr
                        ? "نبذة سريعة عن مواضيع الأسئلة..."
                        : "Brief overview of this category..."
                    }
                  />
                </div>
              </div>

              {/* Questions List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm">
                    {isAr
                      ? `الأسئلة (${questions.length})`
                      : `Questions (${questions.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => [...prev, createEmptyQuestion(200)])
                    }
                    className="ml-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isAr ? "إضافة سؤال" : "Add Question"}
                  </button>
                </div>

                {questions.map((q, idx) => (
                  <div key={idx} className="ml-card-elevated p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-extrabold"
                        style={{ color: "var(--ml-primary)" }}
                      >
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          className="ml-input !w-28 !py-1 text-xs"
                          value={q.pointsTier}
                          onChange={(e) =>
                            updateQuestion(idx, {
                              pointsTier: Number(e.target.value) as
                                | 100
                                | 200
                                | 400
                                | 600
                                | 800,
                            })
                          }
                        >
                          {[100, 200, 400, 600, 800].map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                        {questions.length > 12 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="p-1.5 rounded-lg cursor-pointer"
                            style={{ color: "var(--ml-danger)" }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        required
                        className="ml-input text-sm"
                        placeholder={isAr ? "نص السؤال..." : "Question text..."}
                        value={q.questionText}
                        onChange={(e) =>
                          updateQuestion(idx, { questionText: e.target.value })
                        }
                      />
                      <input
                        required
                        className="ml-input text-sm"
                        placeholder={
                          isAr ? "الإجابة الصحيحة..." : "Correct answer..."
                        }
                        value={q.answerText}
                        onChange={(e) =>
                          updateQuestion(idx, { answerText: e.target.value })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        className="ml-input text-xs"
                        placeholder={
                          isAr ? "تلميح اختياري..." : "Optional hint..."
                        }
                        value={q.hint}
                        onChange={(e) =>
                          updateQuestion(idx, { hint: e.target.value })
                        }
                      />
                      <input
                        type="url"
                        dir="ltr"
                        className="ml-input text-xs"
                        placeholder={
                          isAr
                            ? "رابط مصدر اختياري (يسرّع التوثيق)"
                            : "Optional source URL"
                        }
                        value={q.sourceUrl}
                        onChange={(e) =>
                          updateQuestion(idx, { sourceUrl: e.target.value })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              {statusMsg && (
                <p className="text-sm font-bold" style={{ color: "var(--ml-success)" }}>
                  {statusMsg}
                </p>
              )}
              {errorMsg && (
                <p className="text-sm font-bold" style={{ color: "var(--ml-danger)" }}>
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="ml-btn-primary px-7 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? "..."
                  : isAr
                    ? "إرسال الفئة لمراجعة الأدمن"
                    : "Submit Category for Admin Review"}
              </button>
            </form>
          )}

          {/* MODE 2: ADD QUESTIONS TO AN EXISTING CATEGORY */}
          {modeTab === "ADD_QUESTIONS" && (
            <form
              onSubmit={handleSubmitExtraQuestions}
              className="ml-card p-6 space-y-6"
            >
              <h2 className="text-xl font-extrabold">
                {isAr
                  ? "إضافة أسئلة جديدة إلى فئة موجودة"
                  : "Contribute Questions to an Existing Category"}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "اختر الفئة" : "Choose Existing Category"}
                  </label>
                  <select
                    className="ml-input"
                    value={targetSubCatId}
                    onChange={(e) => setTargetSubCatId(e.target.value)}
                    required
                  >
                    {allSubCats.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.mainLabel} — {isAr ? s.nameAr : s.nameEn}{" "}
                        {s.isCommunity
                          ? isAr
                            ? "(مجتمع)"
                            : "(Community)"
                          : isAr
                            ? "(رسمية)"
                            : "(Official)"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    {isAr ? "لغة الأسئلة" : "Language"}
                  </label>
                  <select
                    className="ml-input"
                    value={extraLang}
                    onChange={(e) =>
                      setExtraLang(e.target.value as "AR" | "EN")
                    }
                  >
                    <option value="AR">العربية (AR)</option>
                    <option value="EN">English (EN)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm">
                    {isAr
                      ? `الأسئلة المقترحة (${extraQuestions.length}/12)`
                      : `Questions (${extraQuestions.length}/12)`}
                  </h3>
                  {extraQuestions.length < 12 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExtraQuestions((prev) => [
                          ...prev,
                          createEmptyQuestion(200),
                        ])
                      }
                      className="ml-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {isAr ? "سؤال إضافي" : "Add Another"}
                    </button>
                  )}
                </div>

                {extraQuestions.map((q, idx) => (
                  <div key={idx} className="ml-card-elevated p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className="text-xs font-extrabold"
                        style={{ color: "var(--ml-primary)" }}
                      >
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          className="ml-input !w-28 !py-1 text-xs"
                          value={q.pointsTier}
                          onChange={(e) =>
                            updateExtraQuestion(idx, {
                              pointsTier: Number(e.target.value) as
                                | 100
                                | 200
                                | 400
                                | 600
                                | 800,
                            })
                          }
                        >
                          {[100, 200, 400, 600, 800].map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                        {extraQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraQuestions((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="p-1.5 cursor-pointer"
                            style={{ color: "var(--ml-danger)" }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        required
                        className="ml-input text-sm"
                        placeholder={isAr ? "نص السؤال..." : "Question text..."}
                        value={q.questionText}
                        onChange={(e) =>
                          updateExtraQuestion(idx, {
                            questionText: e.target.value,
                          })
                        }
                      />
                      <input
                        required
                        className="ml-input text-sm"
                        placeholder={
                          isAr ? "الإجابة الصحيحة..." : "Correct answer..."
                        }
                        value={q.answerText}
                        onChange={(e) =>
                          updateExtraQuestion(idx, {
                            answerText: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              {statusMsg && (
                <p className="text-sm font-bold" style={{ color: "var(--ml-success)" }}>
                  {statusMsg}
                </p>
              )}
              {errorMsg && (
                <p className="text-sm font-bold" style={{ color: "var(--ml-danger)" }}>
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="ml-btn-primary px-7 py-3 text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? "..."
                  : isAr
                    ? "إرسال الأسئلة لمراجعة الأدمن"
                    : "Submit Questions for Admin Review"}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
