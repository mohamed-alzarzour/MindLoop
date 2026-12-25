"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { ApiError, apiFetch, getApiUrl } from "@/lib/api";
import { MediaDisplay } from "@/components/game/MediaDisplay";

type MediaType = "NONE" | "IMAGE" | "AUDIO" | "VIDEO";
type QuestionStatusType =
  | "DRAFT"
  | "AI_VERIFIED"
  | "PENDING_REVIEW"
  | "APPROVED"
  | "FLAGGED"
  | "REJECTED";

export interface ManagedQuestion {
  id: string;
  subCategoryId: string;
  pointsTier: 100 | 200 | 400 | 600 | 800;
  language: "AR" | "EN";
  questionText: string;
  questionMediaType: MediaType;
  questionMediaUrl: string | null;
  answerText: string;
  answerExplanation: string | null;
  answerMediaType: MediaType;
  answerMediaUrl: string | null;
  choices: string[];
  correctChoiceIndex: number | null;
  acceptedAnswers: string[];
  hint: string | null;
  sourceUrl: string | null;
  status: QuestionStatusType;
  factCheckScore: number | null;
  factCheckNotes: string | null;
  subCategory: {
    id: string;
    nameAr: string;
    nameEn: string;
    isCommunity: boolean;
  };
}

interface AdminSubCategory {
  id: string;
  mainCategoryId: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  isActive: boolean;
  isCommunity: boolean;
  verificationStatus: string;
  _count: { questions: number };
}

interface AdminMainCategory {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string | null;
  isActive: boolean;
  subCategories: AdminSubCategory[];
}

interface QuestionManagerTabProps {
  isAr: boolean;
  canApprove: boolean;
  canManageCategories: boolean;
  onGlobalRefresh: () => Promise<void>;
}

const TIERS = [100, 200, 400, 600, 800] as const;
const STATUSES: QuestionStatusType[] = [
  "APPROVED",
  "PENDING_REVIEW",
  "AI_VERIFIED",
  "FLAGGED",
  "REJECTED",
  "DRAFT",
];

export function QuestionManagerTab({
  isAr,
  canApprove,
  canManageCategories,
  onGlobalRefresh,
}: QuestionManagerTabProps) {
  const [subView, setSubView] = useState<"questions" | "categories">("questions");

  // Categories data
  const [mainCats, setMainCats] = useState<AdminMainCategory[]>([]);

  // Question list & filters
  const [questions, setQuestions] = useState<ManagedQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [filterSubCat, setFilterSubCat] = useState("");
  const [filterLang, setFilterLang] = useState<"" | "AR" | "EN">("");
  const [filterTier, setFilterTier] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Full Question Edit Modal state
  const [editingQ, setEditingQ] = useState<ManagedQuestion | null>(null);
  const [editSubCatId, setEditSubCatId] = useState("");
  const [editLang, setEditLang] = useState<"AR" | "EN">("AR");
  const [editTier, setEditTier] = useState<100 | 200 | 400 | 600 | 800>(200);
  const [editStatus, setEditStatus] = useState<QuestionStatusType>("APPROVED");
  const [editQText, setEditQText] = useState("");
  const [editQMediaType, setEditQMediaType] = useState<MediaType>("NONE");
  const [editQMediaUrl, setEditQMediaUrl] = useState("");
  const [editAText, setEditAText] = useState("");
  const [editAExpl, setEditAExpl] = useState("");
  const [editAMediaType, setEditAMediaType] = useState<MediaType>("NONE");
  const [editAMediaUrl, setEditAMediaUrl] = useState("");
  const [editChoices, setEditChoices] = useState<[string, string, string, string]>([
    "",
    "",
    "",
    "",
  ]);
  const [editCorrectIdx, setEditCorrectIdx] = useState<number>(0);
  const [editAccepted, setEditAccepted] = useState("");
  const [editHint, setEditHint] = useState("");
  const [editSourceUrl, setEditSourceUrl] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState<"Q" | "A" | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editErr, setEditErr] = useState<string | null>(null);

  // Category creation & editing states
  const [newMainAr, setNewMainAr] = useState("");
  const [newMainEn, setNewMainEn] = useState("");
  const [newSubMainId, setNewSubMainId] = useState("");
  const [newSubAr, setNewSubAr] = useState("");
  const [newSubEn, setNewSubEn] = useState("");
  const [newSubDescAr, setNewSubDescAr] = useState("");
  const [newSubDescEn, setNewSubDescEn] = useState("");

  const [editingSub, setEditingSub] = useState<AdminSubCategory | null>(null);
  const [editSubAr, setEditSubAr] = useState("");
  const [editSubEn, setEditSubEn] = useState("");
  const [editSubDescAr, setEditSubDescAr] = useState("");
  const [editSubDescEn, setEditSubDescEn] = useState("");
  const [editSubImg, setEditSubImg] = useState("");
  const [editSubActive, setEditSubActive] = useState(true);

  const flatSubCats = mainCats.flatMap((m) =>
    m.subCategories.map((s) => ({
      id: s.id,
      label: `${isAr ? m.nameAr : m.nameEn} — ${isAr ? s.nameAr : s.nameEn}`,
      isActive: s.isActive,
    }))
  );

  const loadCategories = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories: AdminMainCategory[] }>(
        "/api/admin/categories"
      );
      setMainCats(res.categories);
      if (res.categories[0] && !newSubMainId) {
        setNewSubMainId(res.categories[0].id);
      }
    } catch {}
  }, [newSubMainId]);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setBannerErr(null);
    try {
      const params = new URLSearchParams();
      if (searchText.trim()) params.set("q", searchText.trim());
      if (filterSubCat) params.set("subCategoryId", filterSubCat);
      if (filterLang) params.set("language", filterLang);
      if (filterTier) params.set("pointsTier", filterTier);
      if (filterStatus) params.set("status", filterStatus);

      const qs = params.toString();
      const res = await apiFetch<{ questions: ManagedQuestion[] }>(
        `/api/admin/questions${qs ? `?${qs}` : ""}`
      );
      setQuestions(res.questions);
    } catch (e) {
      setBannerErr(e instanceof ApiError ? e.message : "Failed to load questions");
    } finally {
      setLoading(false);
    }
  }, [searchText, filterSubCat, filterLang, filterTier, filterStatus]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const openEditModal = (q: ManagedQuestion) => {
    setEditingQ(q);
    setEditErr(null);
    setEditSubCatId(q.subCategoryId);
    setEditLang(q.language);
    setEditTier(q.pointsTier);
    setEditStatus(q.status);
    setEditQText(q.questionText);
    setEditQMediaType(q.questionMediaType || "NONE");
    setEditQMediaUrl(q.questionMediaUrl || "");
    setEditAText(q.answerText);
    setEditAExpl(q.answerExplanation || "");
    setEditAMediaType(q.answerMediaType || "NONE");
    setEditAMediaUrl(q.answerMediaUrl || "");
    const c = q.choices || [];
    setEditChoices([c[0] || "", c[1] || "", c[2] || "", c[3] || ""]);
    setEditCorrectIdx(q.correctChoiceIndex ?? 0);
    setEditAccepted((q.acceptedAnswers || []).join(", "));
    setEditHint(q.hint || "");
    setEditSourceUrl(q.sourceUrl || "");
  };

  const handleUploadEditMedia = async (file: File, target: "Q" | "A") => {
    setUploadingMedia(target);
    setEditErr(null);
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
        setEditQMediaType(data.mediaType);
        setEditQMediaUrl(data.url);
      } else {
        setEditAMediaType(data.mediaType);
        setEditAMediaUrl(data.url);
      }
    } catch (e) {
      setEditErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleSaveQuestionEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQ) return;
    setSavingEdit(true);
    setEditErr(null);
    try {
      const cleanedChoices = editChoices.map((c) => c.trim()).filter(Boolean);
      const cleanedAccepted = editAccepted
        .split(/[,،\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await apiFetch(`/api/admin/questions/${editingQ.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          subCategoryId: editSubCatId,
          language: editLang,
          pointsTier: editTier,
          status: editStatus,
          questionText: editQText.trim(),
          questionMediaType: editQMediaUrl.trim() ? editQMediaType : "NONE",
          questionMediaUrl: editQMediaUrl.trim() || null,
          answerText: editAText.trim(),
          answerExplanation: editAExpl.trim() || null,
          answerMediaType: editAMediaUrl.trim() ? editAMediaType : "NONE",
          answerMediaUrl: editAMediaUrl.trim() || null,
          choices: cleanedChoices.length === 4 ? cleanedChoices : [],
          correctChoiceIndex:
            cleanedChoices.length === 4 ? editCorrectIdx : null,
          acceptedAnswers:
            cleanedAccepted.length > 0 ? cleanedAccepted : [editAText.trim()],
          hint: editHint.trim() || null,
          sourceUrl: editSourceUrl.trim() || null,
        }),
      });

      setEditingQ(null);
      setBannerMsg(
        isAr ? "✓ تم حفظ تعديلات السؤال بنجاح!" : "✓ Question updated successfully!"
      );
      await Promise.all([loadQuestions(), onGlobalRefresh()]);
    } catch (err) {
      setEditErr(err instanceof ApiError ? err.message : "Failed to save changes");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickStatus = async (
    id: string,
    status: "APPROVED" | "REJECTED"
  ) => {
    setBannerErr(null);
    try {
      await apiFetch(`/api/admin/questions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await Promise.all([loadQuestions(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Status update failed");
    }
  };

  const handleDeleteQuestion = async (q: ManagedQuestion) => {
    const ok = window.confirm(
      isAr
        ? `هل أنت متأكد من حذف هذا السؤال نهائياً؟\n"${q.questionText}"`
        : `Permanently delete this question?\n"${q.questionText}"`
    );
    if (!ok) return;
    setBannerErr(null);
    try {
      await apiFetch(`/api/admin/questions/${q.id}`, { method: "DELETE" });
      setBannerMsg(isAr ? "تم حذف السؤال." : "Question deleted.");
      await Promise.all([loadQuestions(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Delete failed");
    }
  };

  const handleVerifyAI = async (id: string) => {
    setVerifyingId(id);
    setBannerErr(null);
    try {
      await apiFetch(`/api/admin/ai/verify-question/${id}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await loadQuestions();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "AI check failed");
    } finally {
      setVerifyingId(null);
    }
  };

  // ================= CATEGORY ACTIONS =================
  const handleCreateMainCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    try {
      await apiFetch("/api/admin/categories/main", {
        method: "POST",
        body: JSON.stringify({ nameAr: newMainAr, nameEn: newMainEn }),
      });
      setNewMainAr("");
      setNewMainEn("");
      setBannerMsg(
        isAr ? "✓ تم إنشاء الفئة الرئيسية!" : "✓ Main category created!"
      );
      await Promise.all([loadCategories(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed");
    }
  };

  const handleCreateSubCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    try {
      await apiFetch("/api/admin/categories/sub", {
        method: "POST",
        body: JSON.stringify({
          mainCategoryId: newSubMainId || mainCats[0]?.id,
          nameAr: newSubAr,
          nameEn: newSubEn,
          descriptionAr: newSubDescAr || undefined,
          descriptionEn: newSubDescEn || undefined,
        }),
      });
      setNewSubAr("");
      setNewSubEn("");
      setNewSubDescAr("");
      setNewSubDescEn("");
      setBannerMsg(
        isAr ? "✓ تم إنشاء الفئة الفرعية!" : "✓ Sub-category created!"
      );
      await Promise.all([loadCategories(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed");
    }
  };

  const openSubEdit = (sub: AdminSubCategory) => {
    setEditingSub(sub);
    setEditSubAr(sub.nameAr);
    setEditSubEn(sub.nameEn);
    setEditSubDescAr(sub.descriptionAr || "");
    setEditSubDescEn(sub.descriptionEn || "");
    setEditSubImg(sub.imageUrl || "");
    setEditSubActive(sub.isActive);
  };

  const handleSaveSubEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSub) return;
    setBannerErr(null);
    try {
      await apiFetch(`/api/admin/categories/sub/${editingSub.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          nameAr: editSubAr,
          nameEn: editSubEn,
          descriptionAr: editSubDescAr.trim() || null,
          descriptionEn: editSubDescEn.trim() || null,
          imageUrl: editSubImg.trim() || null,
          isActive: editSubActive,
        }),
      });
      setEditingSub(null);
      setBannerMsg(isAr ? "✓ تم تحديث الفئة الفرعية!" : "✓ Sub-category updated!");
      await Promise.all([loadCategories(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Update failed");
    }
  };

  const handleToggleSubActive = async (sub: AdminSubCategory) => {
    try {
      await apiFetch(`/api/admin/categories/sub/${sub.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !sub.isActive }),
      });
      await Promise.all([loadCategories(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Toggle failed");
    }
  };

  const handleDeleteSubCategory = async (sub: AdminSubCategory) => {
    const ok = window.confirm(
      isAr
        ? `هل أنت متأكد من حذف فئة «${sub.nameAr}» مع جميع أسئلتها (${sub._count.questions})؟`
        : `Delete sub-category "${sub.nameEn}" and all ${sub._count.questions} questions inside it?`
    );
    if (!ok) return;
    try {
      await apiFetch(`/api/admin/categories/sub/${sub.id}`, {
        method: "DELETE",
      });
      setBannerMsg(isAr ? "تم حذف الفئة الفرعية." : "Sub-category deleted.");
      await Promise.all([loadCategories(), loadQuestions(), onGlobalRefresh()]);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-view switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubView("questions")}
            className="px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 border cursor-pointer"
            style={{
              backgroundColor:
                subView === "questions" ? "var(--ml-accent)" : "var(--ml-surface)",
              borderColor:
                subView === "questions" ? "var(--ml-accent)" : "var(--ml-border)",
              color:
                subView === "questions" ? "#0E111D" : "var(--ml-text-muted)",
            }}
          >
            <Search className="w-4 h-4" />
            {isAr
              ? `بنك الأسئلة الكامل (${questions.length})`
              : `Full Question Bank (${questions.length})`}
          </button>

          {canManageCategories && (
            <button
              type="button"
              onClick={() => setSubView("categories")}
              className="px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 border cursor-pointer"
              style={{
                backgroundColor:
                  subView === "categories" ? "var(--ml-accent)" : "var(--ml-surface)",
                borderColor:
                  subView === "categories" ? "var(--ml-accent)" : "var(--ml-border)",
                color:
                  subView === "categories" ? "#0E111D" : "var(--ml-text-muted)",
              }}
            >
              <Layers className="w-4 h-4" />
              {isAr
                ? `إدارة الفئات (${flatSubCats.length})`
                : `Categories Manager (${flatSubCats.length})`}
            </button>
          )}
        </div>
      </div>

      {bannerMsg && (
        <div
          className="p-3 rounded-xl text-xs font-bold border"
          style={{
            borderColor: "var(--ml-success)",
            color: "var(--ml-success)",
            backgroundColor: "color-mix(in srgb, var(--ml-success) 10%, transparent)",
          }}
        >
          {bannerMsg}
        </div>
      )}
      {bannerErr && (
        <div
          className="p-3 rounded-xl text-xs font-bold border"
          style={{
            borderColor: "var(--ml-danger)",
            color: "var(--ml-danger)",
            backgroundColor: "color-mix(in srgb, var(--ml-danger) 10%, transparent)",
          }}
        >
          {bannerErr}
        </div>
      )}

      {/* ==================== SUB-VIEW 1: FULL QUESTION BANK ==================== */}
      {subView === "questions" && (
        <div className="space-y-4">
          {/* Multi-Filter Bar */}
          <div className="ml-card p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
              <div className="md:col-span-2 relative">
                <Search
                  className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
                  style={{ color: "var(--ml-text-muted)" }}
                />
                <input
                  className="ml-input !ps-9 text-xs"
                  placeholder={
                    isAr
                      ? "ابحث في نص السؤال أو الإجابة..."
                      : "Search question or answer text..."
                  }
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </div>

              <select
                className="ml-input text-xs"
                value={filterSubCat}
                onChange={(e) => setFilterSubCat(e.target.value)}
              >
                <option value="">
                  {isAr ? "كل الفئات" : "All Categories"}
                </option>
                {flatSubCats.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <select
                className="ml-input text-xs"
                value={filterLang}
                onChange={(e) =>
                  setFilterLang(e.target.value as "" | "AR" | "EN")
                }
              >
                <option value="">{isAr ? "كل اللغات" : "All Languages"}</option>
                <option value="AR">العربية (AR)</option>
                <option value="EN">English (EN)</option>
              </select>

              <select
                className="ml-input text-xs"
                value={filterTier}
                onChange={(e) => setFilterTier(e.target.value)}
              >
                <option value="">{isAr ? "كل النقاط" : "All Tiers"}</option>
                {TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>

              <select
                className="ml-input text-xs"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">{isAr ? "كل الحالات" : "All Statuses"}</option>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {loading
                  ? isAr
                    ? "جاري التحميل..."
                    : "Loading..."
                  : isAr
                    ? `عرض ${questions.length} سؤال (الحد الأقصى 250 لكل فلتر)`
                    : `Showing ${questions.length} questions (up to 250 per filter)`}
              </span>
              <div className="flex gap-2">
                {(searchText ||
                  filterSubCat ||
                  filterLang ||
                  filterTier ||
                  filterStatus) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText("");
                      setFilterSubCat("");
                      setFilterLang("");
                      setFilterTier("");
                      setFilterStatus("");
                    }}
                    className="ml-btn-secondary px-3 py-1 text-xs cursor-pointer"
                  >
                    {isAr ? "مسح الفلاتر" : "Reset Filters"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadQuestions()}
                  className="ml-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {isAr ? "تحديث" : "Refresh"}
                </button>
              </div>
            </div>
          </div>

          {/* Question List */}
          <div className="space-y-3">
            {questions.length === 0 && !loading ? (
              <div
                className="ml-card p-10 text-center text-sm"
                style={{ color: "var(--ml-text-muted)" }}
              >
                {isAr
                  ? "لا توجد أسئلة مطابقة للفلتر الحالي."
                  : "No questions match the current filters."}
              </div>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="ml-card p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className="font-black px-2.5 py-0.5 rounded-lg"
                        style={{
                          backgroundColor: "var(--ml-bg-elevated)",
                          color: "var(--ml-primary)",
                        }}
                      >
                        {q.pointsTier}
                      </span>
                      <span
                        className="font-bold px-2 py-0.5 rounded-lg"
                        style={{ backgroundColor: "var(--ml-bg-elevated)" }}
                      >
                        {q.language}
                      </span>
                      <span className="font-bold">
                        {isAr ? q.subCategory.nameAr : q.subCategory.nameEn}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full font-bold text-[11px]"
                        style={{
                          backgroundColor: "var(--ml-bg-elevated)",
                          color:
                            q.status === "APPROVED"
                              ? "var(--ml-success)"
                              : q.status === "REJECTED" || q.status === "FLAGGED"
                                ? "var(--ml-danger)"
                                : "var(--ml-accent)",
                        }}
                      >
                        {q.status}
                      </span>
                      {q.questionMediaType !== "NONE" && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1"
                          style={{
                            backgroundColor:
                              "color-mix(in srgb, var(--ml-accent) 16%, transparent)",
                            color: "var(--ml-accent)",
                          }}
                        >
                          {q.questionMediaType === "IMAGE" && (
                            <ImageIcon className="w-3 h-3" />
                          )}
                          {q.questionMediaType === "AUDIO" && (
                            <Music className="w-3 h-3" />
                          )}
                          {q.questionMediaType === "VIDEO" && (
                            <Video className="w-3 h-3" />
                          )}
                          {q.questionMediaType}
                        </span>
                      )}
                      {q.choices.length === 4 && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                          style={{
                            backgroundColor: "var(--ml-bg-elevated)",
                            color: "var(--ml-text-muted)",
                          }}
                        >
                          4 {isAr ? "خيارات" : "Choices"}
                        </span>
                      )}
                    </div>

                    {/* Full Admin Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(q)}
                        className="ml-btn-primary px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {isAr ? "تعديل كامل" : "Full Edit"}
                      </button>

                      <button
                        type="button"
                        disabled={verifyingId === q.id}
                        onClick={() => void handleVerifyAI(q.id)}
                        className="ml-btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                        title={isAr ? "تدقيق بـ Gemini" : "Fact-check with Gemini"}
                      >
                        <Bot
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--ml-accent)" }}
                        />
                        {verifyingId === q.id ? "..." : "AI"}
                      </button>

                      {canApprove && q.status !== "APPROVED" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(q.id, "APPROVED")}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--ml-success)",
                            color: "#fff",
                          }}
                          title={isAr ? "اعتماد" : "Approve"}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {canApprove && q.status !== "REJECTED" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatus(q.id, "REJECTED")}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--ml-accent)",
                            color: "#0E111D",
                          }}
                          title={isAr ? "رفض" : "Reject"}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {canApprove && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteQuestion(q)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--ml-danger)",
                            color: "#fff",
                          }}
                          title={isAr ? "حذف نهائي" : "Delete"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="font-extrabold text-sm">{q.questionText}</div>

                  <div
                    className="text-xs flex flex-wrap items-center gap-3"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    <span>
                      <strong style={{ color: "var(--ml-success)" }}>
                        {isAr ? "الإجابة:" : "Answer:"}
                      </strong>{" "}
                      {q.answerText}
                    </span>
                    {q.hint && (
                      <span>
                        <strong>{isAr ? "تلميح:" : "Hint:"}</strong> {q.hint}
                      </span>
                    )}
                    {q.sourceUrl && (
                      <a
                        href={q.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline"
                        style={{ color: "var(--ml-accent)" }}
                      >
                        {isAr ? "المصدر" : "Source"}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {q.factCheckNotes && (
                    <div
                      className="text-[11px] p-2 rounded-lg"
                      style={{
                        backgroundColor: "var(--ml-bg-elevated)",
                        color: "var(--ml-accent)",
                      }}
                    >
                      {q.factCheckNotes}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-VIEW 2: CATEGORIES MANAGER ==================== */}
      {subView === "categories" && canManageCategories && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Create Main Category */}
            <form
              onSubmit={handleCreateMainCategory}
              className="ml-card p-5 space-y-3"
            >
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <FolderPlus
                  className="w-4 h-4"
                  style={{ color: "var(--ml-primary)" }}
                />
                {isAr ? "إضافة فئة رئيسية جديدة" : "Create Main Category"}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  className="ml-input text-xs"
                  placeholder={isAr ? "الاسم بالعربية (مثلاً: علوم)" : "Arabic Name"}
                  value={newMainAr}
                  onChange={(e) => setNewMainAr(e.target.value)}
                />
                <input
                  required
                  dir="ltr"
                  className="ml-input text-xs"
                  placeholder="English Name (e.g. Science)"
                  value={newMainEn}
                  onChange={(e) => setNewMainEn(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="ml-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? "إنشاء الفئة الرئيسية" : "Add Main Category"}
              </button>
            </form>

            {/* Create SubCategory */}
            <form
              onSubmit={handleCreateSubCategory}
              className="ml-card p-5 space-y-3"
            >
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Layers
                  className="w-4 h-4"
                  style={{ color: "var(--ml-accent)" }}
                />
                {isAr ? "إضافة فئة فرعية رسمية" : "Create Official Sub-Category"}
              </h3>
              <select
                className="ml-input text-xs"
                value={newSubMainId || mainCats[0]?.id || ""}
                onChange={(e) => setNewSubMainId(e.target.value)}
                required
              >
                {mainCats.map((m) => (
                  <option key={m.id} value={m.id}>
                    {isAr ? m.nameAr : m.nameEn}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  className="ml-input text-xs"
                  placeholder={isAr ? "اسم الفئة بالعربية" : "Sub-category (AR)"}
                  value={newSubAr}
                  onChange={(e) => setNewSubAr(e.target.value)}
                />
                <input
                  required
                  dir="ltr"
                  className="ml-input text-xs"
                  placeholder="Sub-category (EN)"
                  value={newSubEn}
                  onChange={(e) => setNewSubEn(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  className="ml-input text-xs"
                  placeholder={isAr ? "وصف مختصر (عربي)" : "Description (AR)"}
                  value={newSubDescAr}
                  onChange={(e) => setNewSubDescAr(e.target.value)}
                />
                <input
                  dir="ltr"
                  className="ml-input text-xs"
                  placeholder="Description (EN)"
                  value={newSubDescEn}
                  onChange={(e) => setNewSubDescEn(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="ml-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? "إنشاء الفئة الفرعية" : "Add Sub-Category"}
              </button>
            </form>
          </div>

          {/* All Main & Sub Categories */}
          <div className="space-y-4">
            {mainCats.map((main) => (
              <div key={main.id} className="ml-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-black text-base">
                    {main.nameAr}{" "}
                    <span
                      className="text-xs font-bold"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      / {main.nameEn}
                    </span>
                  </h3>
                  <span
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: "var(--ml-bg-elevated)" }}
                  >
                    {main.subCategories.length}{" "}
                    {isAr ? "فئة فرعية" : "sub-categories"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {main.subCategories.map((sub) => (
                    <div
                      key={sub.id}
                      className="ml-card-elevated p-4 flex flex-col justify-between gap-3"
                      style={{ opacity: sub.isActive ? 1 : 0.6 }}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-extrabold text-sm">
                            {sub.nameAr} / {sub.nameEn}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-bold">
                            <span
                              className="px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: "var(--ml-surface)",
                                color: "var(--ml-primary)",
                              }}
                            >
                              {sub._count.questions}{" "}
                              {isAr ? "سؤال" : "Q"}
                            </span>
                            {sub.isCommunity && (
                              <span
                                className="px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: "var(--ml-surface)",
                                  color: "var(--ml-accent)",
                                }}
                              >
                                Community
                              </span>
                            )}
                            {!sub.isActive && (
                              <span
                                className="px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: "var(--ml-danger)",
                                  color: "#fff",
                                }}
                              >
                                {isAr ? "مخفية" : "Hidden"}
                              </span>
                            )}
                          </div>
                        </div>
                        {(sub.descriptionAr || sub.descriptionEn) && (
                          <p
                            className="text-xs"
                            style={{ color: "var(--ml-text-muted)" }}
                          >
                            {isAr
                              ? sub.descriptionAr || sub.descriptionEn
                              : sub.descriptionEn || sub.descriptionAr}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterSubCat(sub.id);
                            setSubView("questions");
                          }}
                          className="ml-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                        >
                          {isAr ? "عرض الأسئلة" : "View Questions"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openSubEdit(sub)}
                          className="ml-btn-primary px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          {isAr ? "تعديل" : "Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleSubActive(sub)}
                          className="ml-btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                          title={sub.isActive ? "Hide" : "Show"}
                        >
                          {sub.isActive ? (
                            <EyeOff className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          {sub.isActive
                            ? isAr
                              ? "إخفاء"
                              : "Hide"
                            : isAr
                              ? "إظهار"
                              : "Show"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSubCategory(sub)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--ml-danger)",
                            color: "#fff",
                          }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== FULL QUESTION EDIT MODAL ==================== */}
      {editingQ && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto"
          onClick={() => setEditingQ(null)}
        >
          <form
            onSubmit={handleSaveQuestionEdit}
            onClick={(e) => e.stopPropagation()}
            className="ml-card p-6 max-w-4xl w-full max-h-[92vh] overflow-y-auto space-y-5 border-2"
            style={{ borderColor: "var(--ml-primary)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black flex items-center gap-2">
                <Edit3 className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
                {isAr ? "تعديل كامل للسؤال" : "Full Question Editor"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: "var(--ml-bg-elevated)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category, Language, Tier, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "الفئة" : "Category"}
                </label>
                <select
                  className="ml-input text-xs"
                  value={editSubCatId}
                  onChange={(e) => setEditSubCatId(e.target.value)}
                  required
                >
                  {flatSubCats.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "اللغة" : "Language"}
                </label>
                <select
                  className="ml-input text-xs"
                  value={editLang}
                  onChange={(e) => setEditLang(e.target.value as "AR" | "EN")}
                >
                  <option value="AR">العربية (AR)</option>
                  <option value="EN">English (EN)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "مستوى النقاط" : "Points Tier"}
                </label>
                <select
                  className="ml-input text-xs"
                  value={editTier}
                  onChange={(e) =>
                    setEditTier(
                      Number(e.target.value) as 100 | 200 | 400 | 600 | 800
                    )
                  }
                >
                  {TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "الحالة" : "Status"}
                </label>
                <select
                  className="ml-input text-xs"
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as QuestionStatusType)
                  }
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Question & Answer Text + Media */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <label className="block text-xs font-bold">
                  {isAr ? "نص السؤال" : "Question Text"}
                </label>
                <textarea
                  rows={3}
                  required
                  className="ml-input text-sm"
                  value={editQText}
                  onChange={(e) => setEditQText(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="ml-input !w-28 !py-1.5 text-xs"
                    value={editQMediaType}
                    onChange={(e) =>
                      setEditQMediaType(e.target.value as MediaType)
                    }
                  >
                    <option value="NONE">NONE</option>
                    <option value="IMAGE">IMAGE</option>
                    <option value="AUDIO">AUDIO</option>
                    <option value="VIDEO">VIDEO</option>
                  </select>
                  <label className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingMedia === "Q"
                      ? "..."
                      : isAr
                        ? "رفع ميديا السؤال"
                        : "Upload Q Media"}
                    <input
                      type="file"
                      accept="image/*,audio/*,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadEditMedia(f, "Q");
                      }}
                    />
                  </label>
                  {editQMediaUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditQMediaType("NONE");
                        setEditQMediaUrl("");
                      }}
                      className="text-xs font-bold underline cursor-pointer"
                      style={{ color: "var(--ml-danger)" }}
                    >
                      {isAr ? "إزالة" : "Remove"}
                    </button>
                  )}
                </div>
                <input
                  dir="ltr"
                  className="ml-input !py-1.5 text-xs"
                  placeholder="Question media URL (optional)"
                  value={editQMediaUrl}
                  onChange={(e) => setEditQMediaUrl(e.target.value)}
                />
                <MediaDisplay
                  mediaType={editQMediaType}
                  mediaUrl={editQMediaUrl}
                  alt="Question media"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-bold">
                  {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
                </label>
                <textarea
                  rows={3}
                  required
                  className="ml-input text-sm"
                  value={editAText}
                  onChange={(e) => setEditAText(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="ml-input !w-28 !py-1.5 text-xs"
                    value={editAMediaType}
                    onChange={(e) =>
                      setEditAMediaType(e.target.value as MediaType)
                    }
                  >
                    <option value="NONE">NONE</option>
                    <option value="IMAGE">IMAGE</option>
                    <option value="AUDIO">AUDIO</option>
                    <option value="VIDEO">VIDEO</option>
                  </select>
                  <label className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingMedia === "A"
                      ? "..."
                      : isAr
                        ? "رفع ميديا الإجابة"
                        : "Upload A Media"}
                    <input
                      type="file"
                      accept="image/*,audio/*,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadEditMedia(f, "A");
                      }}
                    />
                  </label>
                  {editAMediaUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAMediaType("NONE");
                        setEditAMediaUrl("");
                      }}
                      className="text-xs font-bold underline cursor-pointer"
                      style={{ color: "var(--ml-danger)" }}
                    >
                      {isAr ? "إزالة" : "Remove"}
                    </button>
                  )}
                </div>
                <input
                  dir="ltr"
                  className="ml-input !py-1.5 text-xs"
                  placeholder="Answer media URL (optional)"
                  value={editAMediaUrl}
                  onChange={(e) => setEditAMediaUrl(e.target.value)}
                />
                <MediaDisplay
                  mediaType={editAMediaType}
                  mediaUrl={editAMediaUrl}
                  alt="Answer media"
                />
              </div>
            </div>

            {/* 4 Choices */}
            <div className="space-y-2">
              <label className="block text-xs font-bold">
                {isAr
                  ? "الخيارات الأربعة (حدد الدائرة بجانب الإجابة الصحيحة)"
                  : "4 Choices (select the radio button next to the correct choice)"}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {editChoices.map((ch, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="editCorrectChoice"
                      checked={editCorrectIdx === idx}
                      onChange={() => setEditCorrectIdx(idx)}
                    />
                    <input
                      className="ml-input !py-1.5 text-xs"
                      placeholder={`${isAr ? "خيار" : "Choice"} ${idx + 1}`}
                      value={ch}
                      onChange={(e) => {
                        const next = [...editChoices] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setEditChoices(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Accepted Answers, Hint, Explanation, Source */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr
                    ? "إجابات بديلة مقبولة (افصلها بفاصلة للتصحيح التلقائي)"
                    : "Accepted Answers (comma-separated for auto-grading)"}
                </label>
                <input
                  className="ml-input text-xs"
                  value={editAccepted}
                  onChange={(e) => setEditAccepted(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "تلميح السؤال (Hint)" : "Hint"}
                </label>
                <input
                  className="ml-input text-xs"
                  value={editHint}
                  onChange={(e) => setEditHint(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "شرح الإجابة" : "Answer Explanation"}
                </label>
                <input
                  className="ml-input text-xs"
                  value={editAExpl}
                  onChange={(e) => setEditAExpl(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "رابط المصدر" : "Source URL"}
                </label>
                <input
                  dir="ltr"
                  className="ml-input text-xs"
                  value={editSourceUrl}
                  onChange={(e) => setEditSourceUrl(e.target.value)}
                />
              </div>
            </div>

            {editErr && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {editErr}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                className="ml-btn-secondary px-5 py-2.5 text-xs cursor-pointer"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="ml-btn-primary px-6 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingEdit
                  ? "..."
                  : isAr
                    ? "حفظ جميع التعديلات"
                    : "Save All Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== EDIT SUB-CATEGORY MODAL ==================== */}
      {editingSub && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          onClick={() => setEditingSub(null)}
        >
          <form
            onSubmit={handleSaveSubEdit}
            onClick={(e) => e.stopPropagation()}
            className="ml-card p-6 max-w-lg w-full space-y-4 border-2"
            style={{ borderColor: "var(--ml-accent)" }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">
                {isAr ? "تعديل الفئة الفرعية" : "Edit Sub-Category"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {isAr ? "الاسم بالعربية" : "Arabic Name"}
                </label>
                <input
                  required
                  className="ml-input text-xs"
                  value={editSubAr}
                  onChange={(e) => setEditSubAr(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  English Name
                </label>
                <input
                  required
                  dir="ltr"
                  className="ml-input text-xs"
                  value={editSubEn}
                  onChange={(e) => setEditSubEn(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                className="ml-input text-xs"
                placeholder={isAr ? "وصف (عربي)" : "Description (AR)"}
                value={editSubDescAr}
                onChange={(e) => setEditSubDescAr(e.target.value)}
              />
              <input
                dir="ltr"
                className="ml-input text-xs"
                placeholder="Description (EN)"
                value={editSubDescEn}
                onChange={(e) => setEditSubDescEn(e.target.value)}
              />
            </div>

            <input
              dir="ltr"
              className="ml-input text-xs"
              placeholder="Cover Image URL (optional)"
              value={editSubImg}
              onChange={(e) => setEditSubImg(e.target.value)}
            />

            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={editSubActive}
                onChange={(e) => setEditSubActive(e.target.checked)}
                className="w-4 h-4 accent-[var(--ml-primary)]"
              />
              <span>
                {isAr
                  ? "مفعّلة وظاهرة للاعبين في إنشاء الغرفة"
                  : "Active & visible to players in Game Setup"}
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="ml-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                className="ml-btn-primary px-5 py-2 text-xs cursor-pointer"
              >
                {isAr ? "حفظ الفئة" : "Save Category"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
