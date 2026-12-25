"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  Coins,
  Database,
  Edit3,
  ExternalLink,
  Flag,
  Image as ImageIcon,
  KeyRound,
  PlusCircle,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { hasPermission, isStaffRole } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";
import { PRESET_CATEGORY_COVERS } from "@/lib/presets";
import { ContentStudioTab } from "@/components/admin/ContentStudioTab";
import { QuestionManagerTab } from "@/components/admin/QuestionManagerTab";
import { UsersInspectorTab } from "@/components/admin/UsersInspectorTab";
import { AuditLogsTab } from "@/components/admin/AuditLogsTab";

type AdminTab =
  | "overview"
  | "users"
  | "questions"
  | "ai"
  | "content"
  | "community"
  | "reports"
  | "audit"
  | "settings";

interface OverviewStats {
  totalUsers: number;
  approvedQuestions: number;
  pendingQuestions: number;
  openReports: number;
  totalGames: number;
  activePackages: number;
}

interface StaffItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "ADMIN" | "SUPER_ADMIN";
  isActive: boolean;
}

interface CatalogMain {
  id: string;
  nameAr: string;
  nameEn: string;
  subCategories: Array<{ id: string; nameAr: string; nameEn: string }>;
}

interface AdminQuestion {
  id: string;
  pointsTier: number;
  language: "AR" | "EN";
  questionText: string;
  answerText: string;
  status: string;
  sourceUrl: string | null;
  factCheckScore: number | null;
  factCheckNotes: string | null;
  subCategory: { id: string; nameAr: string; nameEn: string; isCommunity: boolean };
}

interface CommunityQuestionItem {
  id: string;
  pointsTier: number;
  questionText: string;
  answerText: string;
  status: string;
  factCheckScore: number | null;
  factCheckNotes: string | null;
}

interface CommunityCategoryItem {
  id: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string | null;
  verificationStatus: string;
  rewardGranted: boolean;
  rewardCredits: number;
  errorReportCount: number;
  mainCategory: { nameAr: string; nameEn: string };
  creator: { id: string; firstName: string; lastName: string; email: string } | null;
  questions: CommunityQuestionItem[];
}

interface PendingUserQuestion {
  id: string;
  pointsTier: number;
  language: "AR" | "EN";
  questionText: string;
  answerText: string;
  status: string;
  subCategory: { id: string; nameAr: string; nameEn: string; isCommunity: boolean };
  createdBy: { id: string; firstName: string; lastName: string; email: string } | null;
}

interface ReportItem {
  id: string;
  reason: string;
  details: string | null;
  suggestedAnswer: string | null;
  status: string;
  refundIssued: boolean;
  question: {
    id: string;
    questionText: string;
    answerText: string;
    subCategory: {
      nameAr: string;
      nameEn: string;
      isCommunity: boolean;
      errorReportCount: number;
    };
  };
  reportedBy: { id: string; firstName: string; lastName: string; email: string } | null;
}

export default function AdminPortalPage() {
  const { t, locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [tab, setTab] = useState<AdminTab>("overview");
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [staffList, setStaffList] = useState<StaffItem[]>([]);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; model: string } | null>(null);
  const [subCats, setSubCats] = useState<Array<{ id: string; label: string }>>([]);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [communityCats, setCommunityCats] = useState<CommunityCategoryItem[]>([]);
  const [pendingUserQs, setPendingUserQs] = useState<PendingUserQuestion[]>([]);
  const [catCoverSelections, setCatCoverSelections] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<ReportItem[]>([]);

  // Admin System Settings (Gemini API Key stored in DB!)
  const [geminiMasked, setGeminiMasked] = useState("");
  const [geminiSource, setGeminiSource] = useState("none");
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [geminiModelInput, setGeminiModelInput] = useState("gemini-2.5-flash");
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  // Staff form (STRICTLY SUPER_ADMIN ONLY — creates ADMIN accounts only!)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [staffMsg, setStaffMsg] = useState<string | null>(null);
  const [staffErr, setStaffErr] = useState<string | null>(null);

  // Credit transfer form
  const [targetUserId, setTargetUserId] = useState("");
  const [delta, setDelta] = useState(5);
  const [reason, setReason] = useState("");
  const [txMsg, setTxMsg] = useState<string | null>(null);
  const [txErr, setTxErr] = useState<string | null>(null);

  // AI Generate form
  const [genSubCatId, setGenSubCatId] = useState("");
  const [genLang, setGenLang] = useState<"AR" | "EN">("AR");
  const [genTier, setGenTier] = useState<100 | 200 | 400 | 600 | 800>(200);
  const [genCount, setGenCount] = useState(4);
  const [genTopic, setGenTopic] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [genMsg, setGenMsg] = useState<string | null>(null);
  const [genErr, setGenErr] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // Inline Community Question Editor
  const [editingCommQId, setEditingCommQId] = useState<string | null>(null);
  const [editCommQText, setEditCommQText] = useState("");
  const [editCommAText, setEditCommAText] = useState("");

  // Inline Report Review & Editor
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [repEditQText, setRepEditQText] = useState("");
  const [repEditAText, setRepEditAText] = useState("");
  const [repNote, setRepNote] = useState("");
  const [repRefund, setRepRefund] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !isStaffRole(user.role)) return;

    const [ovRes, aiRes, catRes, qRes, commRes, repRes] = await Promise.allSettled([
      apiFetch<{ stats: OverviewStats }>("/api/admin/overview"),
      apiFetch<{ configured: boolean; model: string }>("/api/admin/ai/status"),
      apiFetch<{ categories: CatalogMain[] }>("/api/catalog/categories"),
      apiFetch<{ questions: AdminQuestion[] }>("/api/admin/questions"),
      apiFetch<{
        categories: CommunityCategoryItem[];
        pendingCommunityQuestions?: PendingUserQuestion[];
      }>("/api/admin/community/categories"),
      apiFetch<{ reports: ReportItem[] }>("/api/admin/reports"),
    ]);

    if (ovRes.status === "fulfilled") setStats(ovRes.value.stats);
    if (aiRes.status === "fulfilled") setAiStatus(aiRes.value);
    if (catRes.status === "fulfilled") {
      const flat = catRes.value.categories.flatMap((m) =>
        m.subCategories.map((s) => ({
          id: s.id,
          label: `${isAr ? m.nameAr : m.nameEn} — ${isAr ? s.nameAr : s.nameEn}`,
        }))
      );
      setSubCats(flat);
      if (flat[0] && !genSubCatId) setGenSubCatId(flat[0].id);
    }
    if (qRes.status === "fulfilled") setQuestions(qRes.value.questions);
    if (commRes.status === "fulfilled") {
      setCommunityCats(commRes.value.categories);
      setPendingUserQs(commRes.value.pendingCommunityQuestions || []);
    }
    if (repRes.status === "fulfilled") setReports(repRes.value.reports);

    if (hasPermission(user.role, "staff:list")) {
      try {
        const st = await apiFetch<{ staff: StaffItem[] }>("/api/admin/staff");
        setStaffList(st.staff);
      } catch {}
    }

    if (hasPermission(user.role, "settings:manage")) {
      try {
        const setRes = await apiFetch<{
          settings: {
            geminiConfigured: boolean;
            geminiApiKeyMasked: string;
            geminiModel: string;
            source: string;
          };
        }>("/api/admin/settings");
        setGeminiMasked(setRes.settings.geminiApiKeyMasked);
        setGeminiModelInput(setRes.settings.geminiModel);
        setGeminiSource(setRes.settings.source);
      } catch {}
    }
  }, [user, isAr, genSubCatId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (authLoading) return null;

  if (!user || !isStaffRole(user.role)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="ml-card p-8 space-y-3">
          <Shield className="w-10 h-10 mx-auto" style={{ color: "var(--ml-danger)" }} />
          <p className="font-bold">{t.admin.forbidden}</p>
        </div>
      </div>
    );
  }

  // STRICT: Only SUPER_ADMIN can manage/create staff accounts!
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const canGenerateAI = hasPermission(user.role, "question:ai_generate");
  const canApprove = hasPermission(user.role, "question:approve");
  const canManageCategories = hasPermission(user.role, "category:manage");
  const canManageSettings = hasPermission(user.role, "settings:manage");

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffMsg(null);
    setStaffErr(null);
    try {
      await apiFetch("/api/admin/staff", {
        method: "POST",
        body: JSON.stringify({ firstName, lastName, email, password, role: "ADMIN" }),
      });
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setStaffMsg(t.admin.staffCreated);
      await loadData();
    } catch (err) {
      setStaffErr(err instanceof ApiError ? err.message : "Failed");
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxMsg(null);
    setTxErr(null);
    try {
      const res = await apiFetch<{ balanceAfter: number }>(
        "/api/admin/credits/transfer",
        {
          method: "POST",
          body: JSON.stringify({
            targetUserId: targetUserId.trim(),
            delta: Number(delta),
            reason,
          }),
        }
      );
      setTxMsg(`${t.admin.transferDone} ${res.balanceAfter}`);
      setReason("");
    } catch (err) {
      setTxErr(err instanceof ApiError ? err.message : "Failed");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSettingsErr(null);
    try {
      await apiFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          ...(geminiKeyInput.trim() ? { geminiApiKey: geminiKeyInput.trim() } : {}),
          geminiModel: geminiModelInput,
        }),
      });
      setGeminiKeyInput("");
      setSettingsMsg(
        isAr
          ? "تم حفظ إعدادات Gemini API في قاعدة البيانات بنجاح!"
          : "Gemini API settings saved to database!"
      );
      await loadData();
    } catch (err) {
      setSettingsErr(err instanceof ApiError ? err.message : "Failed to save settings");
    }
  };

  const handleClearGeminiKey = async () => {
    setSettingsMsg(null);
    await apiFetch("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ clearApiKey: true }),
    });
    setSettingsMsg(isAr ? "تم حذف المفتاح من قاعدة البيانات." : "API Key cleared.");
    await loadData();
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenMsg(null);
    setGenErr(null);
    setGenLoading(true);
    try {
      const res = await apiFetch<{ questions: AdminQuestion[]; skippedDuplicates: number }>(
        "/api/admin/ai/generate",
        {
          method: "POST",
          body: JSON.stringify({
            subCategoryId: genSubCatId,
            language: genLang,
            pointsTier: genTier,
            count: genCount,
            topicFocus: genTopic || undefined,
            useWebSearch: true,
          }),
        }
      );
      setGenMsg(
        isAr
          ? `تم توليد ${res.questions.length} سؤالاً وإضافتها لطابور المراجعة (تم تجاهل ${res.skippedDuplicates} مكرر).`
          : `Generated ${res.questions.length} drafts (${res.skippedDuplicates} duplicates skipped).`
      );
      await loadData();
    } catch (err) {
      setGenErr(err instanceof ApiError ? err.message : "AI generation failed");
    } finally {
      setGenLoading(false);
    }
  };

  const handleVerifyQuestionAI = async (questionId: string) => {
    setVerifyingId(questionId);
    try {
      await apiFetch(`/api/admin/ai/verify-question/${questionId}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await loadData();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "AI verify failed");
    } finally {
      setVerifyingId(null);
    }
  };

  const handleReviewQuestion = async (
    questionId: string,
    payload: {
      status?: "APPROVED" | "REJECTED" | "PENDING_REVIEW";
      questionText?: string;
      answerText?: string;
    }
  ) => {
    await apiFetch(`/api/admin/questions/${questionId}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setEditingCommQId(null);
    await loadData();
  };

  const handleVerifyCommunityCat = async (
    catId: string,
    decision: "VERIFIED" | "REJECTED" | "SUSPENDED"
  ) => {
    const selectedCover = catCoverSelections[catId];
    await apiFetch(`/api/admin/community/categories/${catId}/verify`, {
      method: "POST",
      body: JSON.stringify({
        decision,
        grantReward: decision === "VERIFIED",
        ...(selectedCover ? { imageUrl: selectedCover } : {}),
      }),
    });
    await loadData();
  };

  const openReportEditor = (rep: ReportItem) => {
    setEditingReportId(rep.id);
    setRepEditQText(rep.question.questionText);
    setRepEditAText(rep.suggestedAnswer || rep.question.answerText);
    setRepNote(isAr ? "تمت المراجعة وتصحيح السؤال" : "Reviewed and updated question");
    setRepRefund(false);
  };

  const handleSubmitReportResolution = async (
    rep: ReportItem,
    decision: "RESOLVED" | "DISMISSED"
  ) => {
    await apiFetch(`/api/admin/reports/${rep.id}/resolve`, {
      method: "POST",
      body: JSON.stringify({
        decision,
        resolutionNote:
          repNote.trim() ||
          (decision === "RESOLVED" ? "Resolved by staff" : "Dismissed by staff"),
        ...(decision === "RESOLVED"
          ? {
              updatedQuestionText: repEditQText.trim() || undefined,
              updatedAnswerText: repEditAText.trim() || undefined,
              issueRefund: repRefund,
              refundCredits: 1,
            }
          : { issueRefund: false }),
      }),
    });
    setEditingReportId(null);
    await loadData();
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    {
      id: "overview",
      label: isAr ? "نظرة عامة والفريق" : "Overview & Admins",
      icon: <Shield className="w-4 h-4" />,
    },
    {
      id: "users",
      label: isAr ? "المستخدمون والبروفايلات" : "Users & Profiles",
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: "questions",
      label: isAr ? "إدارة الأسئلة والفئات" : "Questions & Categories",
      icon: <Database className="w-4 h-4" />,
    },
    {
      id: "ai",
      label: isAr ? "مصنع الأسئلة (Gemini AI)" : "Gemini AI Studio",
      icon: <Bot className="w-4 h-4" />,
    },
    {
      id: "content",
      label: isAr ? "إضافة يدوية وميديا / CSV" : "Media & Manual / CSV",
      icon: <PlusCircle className="w-4 h-4" />,
    },
    {
      id: "community",
      label: isAr
        ? `مراجعة المجتمع (${communityCats.length + pendingUserQs.length})`
        : `Community Review (${communityCats.length + pendingUserQs.length})`,
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: "reports",
      label: isAr
        ? `البلاغات والاسترداد (${reports.length})`
        : `Reports & Refunds (${reports.length})`,
      icon: <Flag className="w-4 h-4" />,
    },
    ...(isSuperAdmin
      ? [
          {
            id: "audit" as AdminTab,
            label: isAr ? "سجل نشاط الأدمن (Logs)" : "Admin Audit Logs",
            icon: <ScrollText className="w-4 h-4" />,
          },
        ]
      : []),
    ...(canManageSettings
      ? [
          {
            id: "settings" as AdminTab,
            label: isAr ? "إعدادات الأدمن (Gemini Key)" : "Admin Settings",
            icon: <Settings className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-black flex items-center gap-2.5">
          <Shield className="w-7 h-7" style={{ color: "var(--ml-accent)" }} />
          {t.admin.title}
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--ml-text-muted)" }}>
          {t.admin.subtitle} ({user.role})
        </p>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: t.admin.statsUsers, val: stats.totalUsers },
            { label: t.admin.statsApproved, val: stats.approvedQuestions },
            { label: t.admin.statsPending, val: stats.pendingQuestions },
            { label: t.admin.statsReports, val: stats.openReports },
            { label: t.admin.statsGames, val: stats.totalGames },
            { label: t.admin.statsPackages, val: stats.activePackages },
          ].map((item) => (
            <div key={item.label} className="ml-card p-4 text-center">
              <div className="text-2xl font-black" style={{ color: "var(--ml-primary)" }}>
                {item.val}
              </div>
              <div className="text-xs mt-1" style={{ color: "var(--ml-text-muted)" }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 border transition cursor-pointer"
            style={{
              backgroundColor:
                tab === item.id ? "var(--ml-primary)" : "var(--ml-surface)",
              borderColor:
                tab === item.id ? "var(--ml-primary)" : "var(--ml-border)",
              color:
                tab === item.id ? "var(--ml-primary-fg)" : "var(--ml-text-muted)",
            }}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW, CREDIT TRANSFERS & SUPER_ADMIN-ONLY STAFF MANAGEMENT */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="ml-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Coins className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
                {t.admin.creditTransferTitle}
              </h2>
              <form onSubmit={handleTransfer} className="space-y-3">
                <input
                  required
                  dir="ltr"
                  className="ml-input"
                  placeholder={t.admin.targetUserId}
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                />
                <input
                  type="number"
                  required
                  dir="ltr"
                  className="ml-input"
                  value={delta}
                  onChange={(e) => setDelta(Number(e.target.value))}
                />
                <input
                  required
                  className="ml-input"
                  placeholder={t.admin.creditReason}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                {txMsg && <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>{txMsg}</p>}
                {txErr && <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>{txErr}</p>}
                <button type="submit" className="ml-btn-primary px-5 py-2.5 text-sm cursor-pointer">
                  {t.admin.transferBtn}
                </button>
              </form>
            </div>

            {/* STRICT: ONLY SUPER_ADMIN sees and can create Admin / Support accounts! */}
            {isSuperAdmin ? (
              <div className="ml-card p-6 space-y-4">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <UserPlus className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
                  {t.admin.createStaffTitle} (SUPER_ADMIN)
                </h2>
                <form onSubmit={handleCreateStaff} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      required
                      className="ml-input"
                      placeholder={t.auth.firstName}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                    <input
                      required
                      className="ml-input"
                      placeholder={t.auth.lastName}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </div>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    className="ml-input"
                    placeholder={t.auth.email}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    minLength={8}
                    className="ml-input"
                    placeholder={t.auth.password}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <div
                    className="text-[11px] font-bold px-3 py-2 rounded-xl"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      color: "var(--ml-primary)",
                    }}
                  >
                    {isAr
                      ? "الصلاحية: ADMIN (كل صلاحيات الدعم والإدارة — بدون إنشاء أدمن أو رؤية اللوجز)"
                      : "Role: ADMIN (full operational & support access — cannot create admins or read audit logs)"}
                  </div>
                  {staffMsg && <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>{staffMsg}</p>}
                  {staffErr && <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>{staffErr}</p>}
                  <button type="submit" className="ml-btn-primary px-5 py-2.5 text-sm cursor-pointer">
                    {t.admin.createStaffBtn}
                  </button>
                </form>
              </div>
            ) : (
              <div className="ml-card p-6 flex flex-col items-center justify-center text-center space-y-2">
                <Shield className="w-8 h-8" style={{ color: "var(--ml-text-muted)" }} />
                <div className="font-bold text-sm">
                  {isAr
                    ? "إدارة حسابات الأدمن والدعم محصورة بالمدير العام فقط"
                    : "Staff creation is strictly restricted to SUPER_ADMIN"}
                </div>
                <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr
                    ? "يمكنك مراجعة الأسئلة والبلاغات وفئات المجتمع حسب صلاحيتك."
                    : "Use the tabs above to manage questions, community packs, and reports."}
                </p>
              </div>
            )}
          </div>

          {isSuperAdmin && staffList.length > 0 && (
            <div className="ml-card p-6 space-y-3">
              <h2 className="text-lg font-extrabold">{t.admin.staffTitle}</h2>
              <div className="divide-y" style={{ borderColor: "var(--ml-border)" }}>
                {staffList.map((member) => (
                  <div key={member.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">
                        {member.firstName} {member.lastName}
                      </div>
                      <div className="text-xs" dir="ltr" style={{ color: "var(--ml-text-muted)" }}>
                        {member.email} • <span className="font-mono">{member.id}</span>
                      </div>
                    </div>
                    <span
                      className="text-xs font-bold px-3 py-1 rounded-full"
                      style={{
                        backgroundColor: "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                        color: "var(--ml-primary)",
                      }}
                    >
                      {member.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: USERS & PROFILES INSPECTOR */}
      {tab === "users" && (
        <UsersInspectorTab
          isAr={isAr}
          isSuperAdmin={isSuperAdmin}
          currentUserId={user.id}
          onGlobalRefresh={loadData}
        />
      )}

      {/* TAB: SUPER_ADMIN ONLY AUDIT LOGS */}
      {tab === "audit" && isSuperAdmin && <AuditLogsTab isAr={isAr} />}

      {/* TAB: FULL QUESTION BANK & CATEGORIES MANAGER */}
      {tab === "questions" && (
        <QuestionManagerTab
          isAr={isAr}
          canApprove={canApprove}
          canManageCategories={canManageCategories}
          onGlobalRefresh={loadData}
        />
      )}

      {/* TAB 2: GEMINI AI STUDIO */}
      {tab === "ai" && (
        <div className="space-y-6">
          <div className="ml-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Bot className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
                {isAr ? "توليد أسئلة مدعومة ببحث Google عبر Gemini API" : "Grounded Trivia Generator (Gemini API + Google Search)"}
              </h2>
              <button
                type="button"
                onClick={() => canManageSettings && setTab("settings")}
                className="text-xs font-bold px-3 py-1 rounded-full cursor-pointer"
                style={{
                  backgroundColor: aiStatus?.configured
                    ? "color-mix(in srgb, var(--ml-success) 16%, transparent)"
                    : "color-mix(in srgb, var(--ml-accent) 16%, transparent)",
                  color: aiStatus?.configured ? "var(--ml-success)" : "var(--ml-accent)",
                }}
              >
                {aiStatus?.configured
                  ? `✓ Gemini Connected (${aiStatus.model})`
                  : isAr
                    ? "⚙️ أضف مفتاح Gemini من تبويب إعدادات الأدمن"
                    : "⚙️ Add Gemini Key in Admin Settings"}
              </button>
            </div>

            {canGenerateAI && (
              <form onSubmit={handleAiGenerate} className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <select
                  className="ml-input md:col-span-2"
                  value={genSubCatId}
                  onChange={(e) => setGenSubCatId(e.target.value)}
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
                  value={genLang}
                  onChange={(e) => setGenLang(e.target.value as "AR" | "EN")}
                >
                  <option value="AR">العربية (AR)</option>
                  <option value="EN">English (EN)</option>
                </select>
                <select
                  className="ml-input"
                  value={genTier}
                  onChange={(e) => setGenTier(Number(e.target.value) as 100 | 200 | 400 | 600 | 800)}
                >
                  {[100, 200, 400, 600, 800].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={12}
                  className="ml-input"
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                />
                <input
                  className="ml-input md:col-span-3"
                  placeholder={isAr ? "توجيه اختياري (مثلاً: بطولات الخليج أو التسعينات)..." : "Optional topic focus..."}
                  value={genTopic}
                  onChange={(e) => setGenTopic(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={genLoading}
                  className="ml-btn-primary md:col-span-2 py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {genLoading
                    ? isAr
                      ? "جاري التوليد بالبحث..."
                      : "Generating..."
                    : isAr
                      ? "توليد أسئلة بـ Gemini"
                      : "Generate with Gemini"}
                </button>
              </form>
            )}

            {genMsg && <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>{genMsg}</p>}
            {genErr && <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>{genErr}</p>}
          </div>

          <div className="ml-card p-6 space-y-4">
            <h2 className="text-lg font-extrabold">
              {isAr ? `بنك الأسئلة وطابور التدقيق (${questions.length})` : `Questions & Fact-Check Queue (${questions.length})`}
            </h2>
            <div className="space-y-3">
              {questions.slice(0, 25).map((q) => (
                <div key={q.id} className="ml-card-elevated p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold px-2 py-0.5 rounded-md" style={{ backgroundColor: "var(--ml-surface)", color: "var(--ml-primary)" }}>
                        {q.pointsTier}
                      </span>
                      <span className="font-bold">{isAr ? q.subCategory.nameAr : q.subCategory.nameEn}</span>
                      <span className="px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: "var(--ml-surface)", color: "var(--ml-accent)" }}>
                        {q.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={verifyingId === q.id}
                        onClick={() => void handleVerifyQuestionAI(q.id)}
                        className="ml-btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5" style={{ color: "var(--ml-accent)" }} />
                        {verifyingId === q.id ? "..." : isAr ? "تدقيق Gemini" : "AI Check"}
                      </button>
                      {canApprove && q.status !== "APPROVED" && (
                        <button
                          type="button"
                          onClick={() => void handleReviewQuestion(q.id, { status: "APPROVED" })}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {isAr ? "اعتماد" : "Approve"}
                        </button>
                      )}
                      {canApprove && q.status !== "REJECTED" && (
                        <button
                          type="button"
                          onClick={() => void handleReviewQuestion(q.id, { status: "REJECTED" })}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-bold">{q.questionText}</div>
                  <div className="text-xs flex flex-wrap items-center gap-3" style={{ color: "var(--ml-text-muted)" }}>
                    <span>
                      <strong style={{ color: "var(--ml-success)" }}>{isAr ? "الإجابة:" : "Answer:"}</strong>{" "}
                      {q.answerText}
                    </span>
                    {q.sourceUrl && (
                      <a href={q.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline" style={{ color: "var(--ml-accent)" }}>
                        {isAr ? "المصدر" : "Source"}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {q.factCheckNotes && (
                    <div className="text-[11px] p-2 rounded-lg" style={{ backgroundColor: "var(--ml-surface)", color: "var(--ml-accent)" }}>
                      {q.factCheckNotes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MANUAL RICH-MEDIA & BULK IMPORT */}
      {tab === "content" && (
        <ContentStudioTab subCats={subCats} isAr={isAr} onRefresh={loadData} />
      )}

      {/* TAB 4: COMMUNITY CATEGORIES & USER-SUBMITTED QUESTIONS REVIEW */}
      {tab === "community" && (
        <div className="space-y-6">
          {/* Pending User Questions submitted to Existing Categories */}
          {pendingUserQs.length > 0 && (
            <div className="ml-card p-6 space-y-4">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Sparkles className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
                {isAr
                  ? `أسئلة مقترحة من اللاعبين على الفئات الحالية (${pendingUserQs.length})`
                  : `User-Submitted Questions for Existing Categories (${pendingUserQs.length})`}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingUserQs.map((q) => (
                  <div key={q.id} className="ml-card-elevated p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-black" style={{ color: "var(--ml-primary)" }}>
                          {q.pointsTier}
                        </span>
                        <span className="font-bold">
                          {isAr ? q.subCategory.nameAr : q.subCategory.nameEn}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleReviewQuestion(q.id, { status: "APPROVED" })}
                          className="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                          style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                        >
                          ✓ {isAr ? "قبول" : "Approve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewQuestion(q.id, { status: "REJECTED" })}
                          className="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                          style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <div className="font-bold text-sm">{q.questionText}</div>
                    <div style={{ color: "var(--ml-success)" }}>
                      {isAr ? "الإجابة:" : "Answer:"} {q.answerText}
                    </div>
                    {q.createdBy && (
                      <div className="text-[10px]" style={{ color: "var(--ml-text-muted)" }}>
                        {isAr ? "مرسل من:" : "By:"} {q.createdBy.firstName}{" "}
                        {q.createdBy.lastName} ({q.createdBy.email})
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {communityCats.length === 0 ? (
            <div className="ml-card p-8 text-center text-sm" style={{ color: "var(--ml-text-muted)" }}>
              {isAr ? "لا توجد فئات مجتمع مرسلة بعد." : "No user-created community categories yet."}
            </div>
          ) : (
            communityCats.map((cat) => (
              <div key={cat.id} className="ml-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-extrabold">
                      {isAr ? cat.nameAr : cat.nameEn}
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: "var(--ml-text-muted)" }}>
                      {cat.creator ? `${cat.creator.firstName} ${cat.creator.lastName} (${cat.creator.email})` : "—"} •{" "}
                      {cat.questions.length} {isAr ? "سؤال" : "questions"} •{" "}
                      {cat.errorReportCount} {isAr ? "بلاغ" : "reports"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}>
                      {cat.verificationStatus}
                    </span>
                    {canApprove && cat.verificationStatus !== "VERIFIED" && (
                      <button
                        type="button"
                        onClick={() => void handleVerifyCommunityCat(cat.id, "VERIFIED")}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                        style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                      >
                        {isAr ? `اعتماد الفئة + منح ${cat.rewardCredits} لعبة` : `Verify + Grant +${cat.rewardCredits} Credit`}
                      </button>
                    )}
                    {canApprove && cat.verificationStatus !== "SUSPENDED" && (
                      <button
                        type="button"
                        onClick={() => void handleVerifyCommunityCat(cat.id, "SUSPENDED")}
                        className="px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
                        style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                      >
                        {isAr ? "رفض / تعليق الفئة" : "Reject / Suspend"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin-Only Cover Image Assignment for Community Category */}
                {canApprove && (
                  <div className="ml-card-elevated p-3 space-y-2">
                    <div className="text-[11px] font-extrabold flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5" style={{ color: "var(--ml-primary)" }} />
                      {isAr
                        ? "اختيار صورة الغلاف الرسمية للفئة (بواسطة الأدمن فقط):"
                        : "Assign Official Cover Artwork (Admin Only):"}
                    </div>
                    <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                      {PRESET_CATEGORY_COVERS.map((cov) => {
                        const chosen =
                          (catCoverSelections[cat.id] ?? cat.imageUrl) === cov.url;
                        return (
                          <button
                            key={cov.id}
                            type="button"
                            onClick={() =>
                              setCatCoverSelections((prev) => ({
                                ...prev,
                                [cat.id]: cov.url,
                              }))
                            }
                            className="rounded-lg overflow-hidden border-2 aspect-[16/10] cursor-pointer"
                            style={{
                              borderColor: chosen
                                ? "var(--ml-primary)"
                                : "var(--ml-border)",
                            }}
                            title={isAr ? cov.labelAr : cov.labelEn}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cov.url}
                              alt={cov.labelEn}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Per-Question Manual Admin Review + Edit + Optional Gemini */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {cat.questions.map((q) => {
                    const isEditing = editingCommQId === q.id;
                    return (
                      <div key={q.id} className="ml-card-elevated p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black" style={{ color: "var(--ml-primary)" }}>
                              {q.pointsTier}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold"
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

                          <div className="flex items-center gap-1">
                            {canApprove && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommQId(q.id);
                                    setEditCommQText(q.questionText);
                                    setEditCommAText(q.answerText);
                                  }}
                                  className="p-1 rounded-md border cursor-pointer"
                                  style={{ borderColor: "var(--ml-border)" }}
                                  title={isAr ? "تعديل السؤال" : "Edit"}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleReviewQuestion(q.id, { status: "APPROVED" })
                                  }
                                  className="px-2 py-1 rounded-md font-bold cursor-pointer"
                                  style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                                  title={isAr ? "قبول السؤال يدوياً" : "Approve Question"}
                                >
                                  ✓
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleReviewQuestion(q.id, { status: "REJECTED" })
                                  }
                                  className="px-2 py-1 rounded-md font-bold cursor-pointer"
                                  style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                                  title={isAr ? "رفض السؤال يدوياً" : "Reject Question"}
                                >
                                  ✕
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleVerifyQuestionAI(q.id)}
                              className="px-2 py-1 rounded-md border cursor-pointer"
                              style={{ borderColor: "var(--ml-border)", color: "var(--ml-accent)" }}
                            >
                              {verifyingId === q.id ? "..." : "AI"}
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2 pt-1">
                            <input
                              className="ml-input !py-1.5 text-xs"
                              value={editCommQText}
                              onChange={(e) => setEditCommQText(e.target.value)}
                            />
                            <input
                              className="ml-input !py-1.5 text-xs"
                              value={editCommAText}
                              onChange={(e) => setEditCommAText(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReviewQuestion(q.id, {
                                    questionText: editCommQText,
                                    answerText: editCommAText,
                                    status: "APPROVED",
                                  })
                                }
                                className="px-3 py-1 rounded-lg font-bold cursor-pointer"
                                style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                              >
                                {isAr ? "حفظ واعتماد" : "Save & Approve"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCommQId(null)}
                                className="ml-btn-secondary px-3 py-1 cursor-pointer"
                              >
                                {isAr ? "إلغاء" : "Cancel"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="font-bold text-sm">{q.questionText}</div>
                            <div style={{ color: "var(--ml-success)" }}>
                              {isAr ? "الإجابة:" : "Answer:"} {q.answerText}
                            </div>
                          </>
                        )}

                        {q.factCheckNotes && (
                          <div style={{ color: "var(--ml-accent)" }}>{q.factCheckNotes}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: REPORTS — FULL INLINE REVIEW, EDIT QUESTION/ANSWER, APPROVE, REJECT, REFUND */}
      {tab === "reports" && (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <div className="ml-card p-8 text-center text-sm" style={{ color: "var(--ml-text-muted)" }}>
              {isAr ? "لا توجد بلاغات حالياً." : "No question reports right now."}
            </div>
          ) : (
            reports.map((rep) => {
              const isOpenEdit = editingReportId === rep.id;
              return (
                <div key={rep.id} className="ml-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <AlertTriangle className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                      <span>{isAr ? rep.question.subCategory.nameAr : rep.question.subCategory.nameEn}</span>
                      {rep.question.subCategory.isCommunity && (
                        <span className="px-2 py-0.5 rounded-full" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-primary)" }}>
                          Community
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full" style={{ backgroundColor: "var(--ml-bg-elevated)" }}>
                        {rep.status}
                      </span>
                    </div>

                    {rep.status === "OPEN" && !isOpenEdit && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openReportEditor(rep)}
                          className="ml-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {isAr ? "مراجعة وتعديل السؤال" : "Review & Edit Question"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSubmitReportResolution(rep, "DISMISSED")}
                          className="ml-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                        >
                          {isAr ? "رفض البلاغ" : "Dismiss"}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="text-sm font-bold">{rep.question.questionText}</div>
                  <div className="text-xs space-y-1" style={{ color: "var(--ml-text-muted)" }}>
                    <div>
                      <strong>{isAr ? "الإجابة الحالية:" : "Current Answer:"}</strong> {rep.question.answerText}
                    </div>
                    <div>
                      <strong>{isAr ? "سبب البلاغ:" : "Reason:"}</strong> {rep.reason}{" "}
                      {rep.details ? `— ${rep.details}` : ""}
                    </div>
                    {rep.suggestedAnswer && (
                      <div style={{ color: "var(--ml-success)" }}>
                        <strong>{isAr ? "الإجابة المقترحة من اللاعب:" : "Suggested Answer:"}</strong>{" "}
                        {rep.suggestedAnswer}
                      </div>
                    )}
                  </div>

                  {/* Full Inline Report Review & Question Editor */}
                  {isOpenEdit && (
                    <div
                      className="ml-card-elevated p-4 space-y-3 border-2"
                      style={{ borderColor: "var(--ml-primary)" }}
                    >
                      <div className="text-xs font-extrabold" style={{ color: "var(--ml-primary)" }}>
                        {isAr ? "تعديل السؤال والإجابة والبت في البلاغ:" : "Edit Question/Answer & Resolve Report:"}
                      </div>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold">
                          {isAr ? "نص السؤال (قابل للتعديل)" : "Question Text"}
                        </label>
                        <input
                          className="ml-input text-xs"
                          value={repEditQText}
                          onChange={(e) => setRepEditQText(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold">
                          {isAr ? "الإجابة المعتمدة الجديدة" : "Updated Answer Text"}
                        </label>
                        <input
                          className="ml-input text-xs"
                          value={repEditAText}
                          onChange={(e) => setRepEditAText(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold">
                          {isAr ? "ملاحظة المراجعة" : "Resolution Note"}
                        </label>
                        <input
                          className="ml-input text-xs"
                          value={repNote}
                          onChange={(e) => setRepNote(e.target.value)}
                        />
                      </div>

                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={repRefund}
                          onChange={(e) => setRepRefund(e.target.checked)}
                          className="w-4 h-4 accent-[var(--ml-primary)]"
                        />
                        <span>
                          {isAr
                            ? "استرداد رصيد لعبة (+1) للاعب المبلّغ (في حال وجود أخطاء في فئة مجتمع)"
                            : "Refund +1 game credit to the reporting player"}
                        </span>
                      </label>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleSubmitReportResolution(rep, "RESOLVED")}
                          className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                          style={{ backgroundColor: "var(--ml-success)", color: "#fff" }}
                        >
                          {isAr ? "حفظ التعديل وقبول البلاغ" : "Save Fix & Accept Report"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSubmitReportResolution(rep, "DISMISSED")}
                          className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                          style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                        >
                          {isAr ? "رفض البلاغ" : "Reject Report"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingReportId(null)}
                          className="ml-btn-secondary px-4 py-2 text-xs cursor-pointer"
                        >
                          {isAr ? "إلغاء" : "Cancel"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 6: ADMIN SYSTEM SETTINGS — GEMINI API KEY STORED IN DB! */}
      {tab === "settings" && canManageSettings && (
        <div className="ml-card p-6 max-w-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor: "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
                color: "var(--ml-accent)",
              }}
            >
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">
                {isAr ? "إعدادات مفتاح Gemini API" : "Gemini API Key Configuration"}
              </h2>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "يُحفظ المفتاح مباشرة في قاعدة البيانات بدون الحاجة لتعديل ملف .env"
                  : "Stored securely in PostgreSQL SystemSettings — no .env editing needed"}
              </p>
            </div>
          </div>

          <div className="ml-card-elevated p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "الحالة الحالية:" : "Current Status:"}
              </span>{" "}
              <strong style={{ color: geminiMasked ? "var(--ml-success)" : "var(--ml-accent)" }}>
                {geminiMasked
                  ? `${isAr ? "مفعّل" : "Configured"} (${geminiMasked} — ${geminiSource})`
                  : isAr
                    ? "غير مضبوط بعد"
                    : "Not Configured"}
              </strong>
            </div>
            {geminiMasked && (
              <button
                type="button"
                onClick={() => void handleClearGeminiKey()}
                className="text-xs font-bold underline cursor-pointer"
                style={{ color: "var(--ml-danger)" }}
              >
                {isAr ? "مسح المفتاح" : "Clear Key"}
              </button>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {isAr ? "مفتاح Gemini API الجديد (من Google AI Studio)" : "New Gemini API Key"}
              </label>
              <input
                type="password"
                dir="ltr"
                className="ml-input"
                placeholder="AIzaSy..."
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">
                {isAr ? "نموذج Gemini المستخدم" : "Gemini Model"}
              </label>
              <select
                className="ml-input"
                dir="ltr"
                value={geminiModelInput}
                onChange={(e) => setGeminiModelInput(e.target.value)}
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended — Fast + Search)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Highest Accuracy)</option>
                <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              </select>
            </div>

            {settingsMsg && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>
                {settingsMsg}
              </p>
            )}
            {settingsErr && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {settingsErr}
              </p>
            )}

            <button type="submit" className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer">
              {isAr ? "حفظ الإعدادات" : "Save Settings"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
