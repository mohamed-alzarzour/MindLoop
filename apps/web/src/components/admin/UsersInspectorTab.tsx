"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  Coins,
  Eye,
  Mail,
  Phone,
  Search,
  Shield,
  UserCheck,
  X,
} from "lucide-react";
import { ApiError, apiFetch, resolveMediaUrl } from "@/lib/api";

interface AdminUserRow {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  phoneCountryCode: string | null;
  phoneNumber: string | null;
  phoneVerified: boolean;
  birthDate: string | null;
  avatarUrl: string | null;
  role: "PLAYER" | "ADMIN" | "SUPER_ADMIN";
  isActive: boolean;
  gameCredits: number;
  lastLoginAt: string | null;
  createdAt: string;
  stats: {
    hostedGames: number;
    participations: number;
    communityCategories: number;
    filedReports: number;
  };
}

interface DetailedUser extends AdminUserRow {
  creditTransactions: Array<{
    id: string;
    type: string;
    delta: number;
    balanceAfter: number;
    reason: string;
    createdAt: string;
  }>;
  hostedGames: Array<{
    id: string;
    name: string;
    mode: string;
    status: string;
    createdAt: string;
  }>;
  communityCategories: Array<{
    id: string;
    nameAr: string;
    nameEn: string;
    verificationStatus: string;
    rewardGranted: boolean;
    createdAt: string;
  }>;
}

export function UsersInspectorTab({
  isAr,
  isSuperAdmin,
  currentUserId,
  onGlobalRefresh,
}: {
  isAr: boolean;
  isSuperAdmin: boolean;
  currentUserId: string;
  onGlobalRefresh: () => Promise<void>;
}) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");

  const [selectedUser, setSelectedUser] = useState<DetailedUser | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  // Quick credit adjust inside modal
  const [creditDelta, setCreditDelta] = useState(5);
  const [creditReason, setCreditReason] = useState("");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (verifiedFilter) params.set("emailVerified", verifiedFilter);
      if (activeFilter) params.set("isActive", activeFilter);

      const res = await apiFetch<{ users: AdminUserRow[] }>(
        `/api/admin/users?${params.toString()}`
      );
      setUsers(res.users);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, verifiedFilter, activeFilter]);

  useEffect(() => {
    const id = setTimeout(() => void fetchUsers(), 180);
    return () => clearTimeout(id);
  }, [fetchUsers]);

  const openInspector = async (userId: string) => {
    setLoadingDetail(true);
    setActionMsg(null);
    setActionErr(null);
    try {
      const res = await apiFetch<{ user: DetailedUser }>(
        `/api/admin/users/${userId}`
      );
      setSelectedUser(res.user);
    } catch (err) {
      setActionErr(err instanceof ApiError ? err.message : "Failed to load user");
    } finally {
      setLoadingDetail(false);
    }
  };

  const patchUser = async (
    userId: string,
    patch: Record<string, unknown>,
    successMsg: string
  ) => {
    setActionMsg(null);
    setActionErr(null);
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setActionMsg(successMsg);
      await Promise.all([openInspector(userId), fetchUsers(), onGlobalRefresh()]);
    } catch (err) {
      setActionErr(err instanceof ApiError ? err.message : "Update failed");
    }
  };

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setActionMsg(null);
    setActionErr(null);
    try {
      const res = await apiFetch<{ balanceAfter: number }>(
        "/api/admin/credits/transfer",
        {
          method: "POST",
          body: JSON.stringify({
            targetUserId: selectedUser.id,
            delta: Number(creditDelta),
            reason:
              creditReason.trim() ||
              (isAr ? "تعديل رصيد من لوحة الإدارة" : "Admin wallet adjustment"),
          }),
        }
      );
      setCreditReason("");
      setActionMsg(
        isAr
          ? `تم تحديث الرصيد بنجاح إلى ${res.balanceAfter} لعبة`
          : `Credits updated to ${res.balanceAfter}`
      );
      await Promise.all([openInspector(selectedUser.id), fetchUsers()]);
    } catch (err) {
      setActionErr(err instanceof ApiError ? err.message : "Transfer failed");
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="ml-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
            style={{ color: "var(--ml-text-muted)" }}
          />
          <input
            className="ml-input !ps-9 text-xs"
            placeholder={
              isAr
                ? "ابحث بالاسم، الإيميل، أو رقم الهاتف..."
                : "Search by name, email, or phone..."
            }
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="ml-input text-xs"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">{isAr ? "كل الأدوار" : "All Roles"}</option>
          <option value="PLAYER">PLAYER</option>
          <option value="ADMIN">ADMIN</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
        </select>

        <select
          className="ml-input text-xs"
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value)}
        >
          <option value="">{isAr ? "حالة توثيق الإيميل" : "Email Verification"}</option>
          <option value="true">{isAr ? "إيميل موثّق ✓" : "Email Verified"}</option>
          <option value="false">{isAr ? "غير موثّق" : "Unverified"}</option>
        </select>

        <select
          className="ml-input text-xs"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
        >
          <option value="">{isAr ? "كل الحالات" : "All Status"}</option>
          <option value="true">{isAr ? "نشط" : "Active"}</option>
          <option value="false">{isAr ? "موقوف" : "Suspended"}</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="ml-card overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "جاري تحميل المستخدمين..." : "Loading users..."}
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "لا توجد نتائج مطابقة." : "No matching users."}
          </div>
        ) : (
          <table className="w-full text-xs text-start">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: "var(--ml-border)",
                  color: "var(--ml-text-muted)",
                }}
              >
                <th className="p-3.5 text-start">{isAr ? "المستخدم" : "User"}</th>
                <th className="p-3.5 text-start">{isAr ? "الإيميل والتوثيق" : "Email & Verified"}</th>
                <th className="p-3.5 text-start">{isAr ? "الهاتف" : "Phone"}</th>
                <th className="p-3.5 text-center">{isAr ? "الدور" : "Role"}</th>
                <th className="p-3.5 text-center">{isAr ? "الرصيد" : "Credits"}</th>
                <th className="p-3.5 text-center">{isAr ? "الألعاب" : "Games"}</th>
                <th className="p-3.5 text-center">{isAr ? "الحالة" : "Status"}</th>
                <th className="p-3.5 text-end">{isAr ? "فحص" : "Inspect"}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--ml-border)" }}>
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      {u.avatarUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={resolveMediaUrl(u.avatarUrl)}
                          alt={u.firstName}
                          className="w-8 h-8 rounded-full object-cover border"
                          style={{ borderColor: "var(--ml-border)" }}
                        />
                      ) : (
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center font-black text-xs"
                          style={{
                            backgroundColor: "var(--ml-bg-elevated)",
                            color: "var(--ml-primary)",
                          }}
                        >
                          {u.firstName.charAt(0)}
                        </span>
                      )}
                      <div>
                        <div className="font-bold">
                          {u.firstName} {u.lastName}
                        </div>
                        <div
                          className="text-[10px] font-mono"
                          style={{ color: "var(--ml-text-muted)" }}
                        >
                          {u.id.slice(0, 8)}…
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="p-3.5">
                    <div className="flex items-center gap-1.5" dir="ltr">
                      <span>{u.email}</span>
                      {u.emailVerified ? (
                        <span
                          title={isAr ? "إيميل موثّق" : "Verified Email"}
                          style={{ color: "var(--ml-success)" }}
                        >
                          <BadgeCheck className="w-4 h-4" />
                        </span>
                      ) : (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--ml-bg-elevated)",
                            color: "var(--ml-text-muted)",
                          }}
                        >
                          {isAr ? "غير موثّق" : "Unverified"}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="p-3.5" dir="ltr">
                    {u.phoneNumber ? (
                      <span className="inline-flex items-center gap-1">
                        {u.phoneCountryCode || ""} {u.phoneNumber}
                        {u.phoneVerified && (
                          <CheckCircle2
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--ml-success)" }}
                          />
                        )}
                      </span>
                    ) : (
                      <span style={{ color: "var(--ml-text-muted)" }}>—</span>
                    )}
                  </td>

                  <td className="p-3.5 text-center">
                    <span
                      className="px-2.5 py-0.5 rounded-full font-black text-[10px]"
                      style={{
                        backgroundColor:
                          u.role === "SUPER_ADMIN"
                            ? "color-mix(in srgb, var(--ml-accent) 20%, transparent)"
                            : u.role === "ADMIN"
                              ? "color-mix(in srgb, var(--ml-primary) 20%, transparent)"
                              : "var(--ml-bg-elevated)",
                        color:
                          u.role === "SUPER_ADMIN"
                            ? "var(--ml-accent)"
                            : u.role === "ADMIN"
                              ? "var(--ml-primary)"
                              : "var(--ml-text-muted)",
                      }}
                    >
                      {u.role}
                    </span>
                  </td>

                  <td className="p-3.5 text-center font-black" style={{ color: "var(--ml-accent)" }}>
                    {u.gameCredits}
                  </td>

                  <td className="p-3.5 text-center font-bold">
                    {u.stats.hostedGames}
                  </td>

                  <td className="p-3.5 text-center">
                    <span
                      className="px-2 py-0.5 rounded-full font-bold text-[10px]"
                      style={{
                        backgroundColor: u.isActive
                          ? "color-mix(in srgb, var(--ml-success) 16%, transparent)"
                          : "color-mix(in srgb, var(--ml-danger) 16%, transparent)",
                        color: u.isActive ? "var(--ml-success)" : "var(--ml-danger)",
                      }}
                    >
                      {u.isActive
                        ? isAr
                          ? "نشط"
                          : "Active"
                        : isAr
                          ? "موقوف"
                          : "Suspended"}
                    </span>
                  </td>

                  <td className="p-3.5 text-end">
                    <button
                      type="button"
                      onClick={() => void openInspector(u.id)}
                      className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isAr ? "البروفايل" : "Profile"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Full Profile Inspector Modal */}
      {(selectedUser || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="ml-card p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="absolute top-4 end-4 p-2 rounded-xl ml-btn-secondary cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {loadingDetail && !selectedUser ? (
              <div className="py-12 text-center text-sm">...</div>
            ) : (
              selectedUser && (
                <>
                  {/* Header */}
                  <div className="flex items-center gap-4">
                    {selectedUser.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={resolveMediaUrl(selectedUser.avatarUrl)}
                        alt={selectedUser.firstName}
                        className="w-16 h-16 rounded-2xl object-cover border-2"
                        style={{ borderColor: "var(--ml-primary)" }}
                      />
                    ) : (
                      <div
                        className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-2xl"
                        style={{
                          backgroundColor: "var(--ml-bg-elevated)",
                          color: "var(--ml-primary)",
                        }}
                      >
                        {selectedUser.firstName.charAt(0)}
                      </div>
                    )}
                    <div className="space-y-1">
                      <h3 className="text-xl font-black flex items-center gap-2">
                        {selectedUser.firstName} {selectedUser.lastName}
                        <span
                          className="text-xs px-2.5 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--ml-bg-elevated)",
                            color: "var(--ml-primary)",
                          }}
                        >
                          {selectedUser.role}
                        </span>
                      </h3>
                      <div
                        className="text-xs flex flex-wrap items-center gap-3"
                        style={{ color: "var(--ml-text-muted)" }}
                      >
                        <span className="inline-flex items-center gap-1" dir="ltr">
                          <Mail className="w-3.5 h-3.5" />
                          {selectedUser.email}
                        </span>
                        {selectedUser.phoneNumber && (
                          <span className="inline-flex items-center gap-1" dir="ltr">
                            <Phone className="w-3.5 h-3.5" />
                            {selectedUser.phoneCountryCode} {selectedUser.phoneNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                        {isAr ? "تاريخ الميلاد:" : "Birth Date:"}{" "}
                        {selectedUser.birthDate || "—"} •{" "}
                        {isAr ? "التسجيل:" : "Joined:"}{" "}
                        {selectedUser.createdAt.slice(0, 10)} •{" "}
                        {isAr ? "آخر دخول:" : "Last login:"}{" "}
                        {selectedUser.lastLoginAt
                          ? selectedUser.lastLoginAt.slice(0, 16).replace("T", " ")
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Quick Stats */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      {
                        label: isAr ? "رصيد الألعاب" : "Credits",
                        val: selectedUser.gameCredits,
                      },
                      {
                        label: isAr ? "ألعاب أنشأها" : "Hosted",
                        val: selectedUser.stats.hostedGames,
                      },
                      {
                        label: isAr ? "فئات مجتمع" : "Categories",
                        val: selectedUser.stats.communityCategories,
                      },
                      {
                        label: isAr ? "بلاغات" : "Reports",
                        val: selectedUser.stats.filedReports,
                      },
                    ].map((s) => (
                      <div key={s.label} className="ml-card-elevated p-3">
                        <div className="text-lg font-black" style={{ color: "var(--ml-accent)" }}>
                          {s.val}
                        </div>
                        <div className="text-[10px]" style={{ color: "var(--ml-text-muted)" }}>
                          {s.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Verification, Status & Role Controls */}
                  {(isSuperAdmin || selectedUser.role === "PLAYER") && (
                    <div className="ml-card-elevated p-4 space-y-3">
                      <div className="text-xs font-extrabold">
                        {isAr ? "التحكّم بالحساب والتوثيق" : "Account & Verification Controls"}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void patchUser(
                              selectedUser.id,
                              { emailVerified: !selectedUser.emailVerified },
                              isAr ? "تم تحديث توثيق الإيميل" : "Email verification updated"
                            )
                          }
                          className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BadgeCheck
                            className="w-3.5 h-3.5"
                            style={{
                              color: selectedUser.emailVerified
                                ? "var(--ml-success)"
                                : "var(--ml-text-muted)",
                            }}
                          />
                          {selectedUser.emailVerified
                            ? isAr
                              ? "إيميل موثّق ✓ (إلغاء)"
                              : "Email Verified ✓"
                            : isAr
                              ? "توثيق الإيميل"
                              : "Verify Email"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void patchUser(
                              selectedUser.id,
                              { phoneVerified: !selectedUser.phoneVerified },
                              isAr ? "تم تحديث توثيق الهاتف" : "Phone verification updated"
                            )
                          }
                          className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {selectedUser.phoneVerified
                            ? isAr
                              ? "هاتف موثّق ✓ (إلغاء)"
                              : "Phone Verified ✓"
                            : isAr
                              ? "توثيق الهاتف"
                              : "Verify Phone"}
                        </button>

                        {selectedUser.id !== currentUserId &&
                          selectedUser.role !== "SUPER_ADMIN" && (
                            <button
                              type="button"
                              onClick={() =>
                                void patchUser(
                                  selectedUser.id,
                                  { isActive: !selectedUser.isActive },
                                  selectedUser.isActive
                                    ? isAr
                                      ? "تم إيقاف الحساب وإنهاء جلساته"
                                      : "Account suspended"
                                    : isAr
                                      ? "تم إعادة تفعيل الحساب"
                                      : "Account reactivated"
                                )
                              }
                              className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              style={{
                                backgroundColor: selectedUser.isActive
                                  ? "var(--ml-danger)"
                                  : "var(--ml-success)",
                                color: "#fff",
                              }}
                            >
                              {selectedUser.isActive ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  {isAr ? "إيقاف الحساب" : "Suspend"}
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  {isAr ? "تفعيل الحساب" : "Reactivate"}
                                </>
                              )}
                            </button>
                          )}

                        {/* STRICTLY SUPER_ADMIN ONLY: Promote PLAYER <-> ADMIN */}
                        {isSuperAdmin &&
                          selectedUser.id !== currentUserId &&
                          selectedUser.role !== "SUPER_ADMIN" && (
                            <button
                              type="button"
                              onClick={() =>
                                void patchUser(
                                  selectedUser.id,
                                  {
                                    role:
                                      selectedUser.role === "ADMIN"
                                        ? "PLAYER"
                                        : "ADMIN",
                                  },
                                  selectedUser.role === "ADMIN"
                                    ? isAr
                                      ? "تم سحب صلاحية الأدمن"
                                      : "Demoted to PLAYER"
                                    : isAr
                                      ? "تمت الترقية إلى ADMIN"
                                      : "Promoted to ADMIN"
                                )
                              }
                              className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              style={{
                                backgroundColor: "var(--ml-primary)",
                                color: "var(--ml-primary-fg)",
                              }}
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {selectedUser.role === "ADMIN"
                                ? isAr
                                  ? "سحب صلاحية الأدمن"
                                  : "Demote to Player"
                                : isAr
                                  ? "ترقية إلى أدمن (ADMIN)"
                                  : "Promote to ADMIN"}
                            </button>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Quick Credit Adjust */}
                  <form
                    onSubmit={handleAdjustCredits}
                    className="ml-card-elevated p-4 space-y-2.5"
                  >
                    <div className="text-xs font-extrabold flex items-center gap-1.5">
                      <Coins className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                      {isAr ? "تعديل رصيد الألعاب لهذا المستخدم" : "Adjust User Credits"}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="number"
                        dir="ltr"
                        required
                        min={-500}
                        max={500}
                        className="ml-input !w-24 text-xs"
                        value={creditDelta}
                        onChange={(e) => setCreditDelta(Number(e.target.value))}
                      />
                      <input
                        className="ml-input flex-1 text-xs"
                        required
                        placeholder={
                          isAr
                            ? "سبب التعديل (يُسجّل في اللوج)..."
                            : "Reason (logged in audit log)..."
                        }
                        value={creditReason}
                        onChange={(e) => setCreditReason(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="ml-btn-primary px-4 py-2 text-xs cursor-pointer"
                      >
                        {isAr ? "تنفيذ" : "Apply"}
                      </button>
                    </div>
                  </form>

                  {actionMsg && (
                    <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>
                      ✓ {actionMsg}
                    </p>
                  )}
                  {actionErr && (
                    <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                      {actionErr}
                    </p>
                  )}

                  {/* Recent Credit Transactions */}
                  {selectedUser.creditTransactions.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold">
                        {isAr ? "آخر حركات الرصيد" : "Recent Credit History"}
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {selectedUser.creditTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="ml-card-elevated px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold">{tx.reason}</span>
                              <span
                                className="ms-2"
                                style={{ color: "var(--ml-text-muted)" }}
                              >
                                ({tx.createdAt.slice(0, 10)})
                              </span>
                            </div>
                            <span
                              className="font-black"
                              dir="ltr"
                              style={{
                                color:
                                  tx.delta >= 0
                                    ? "var(--ml-success)"
                                    : "var(--ml-danger)",
                              }}
                            >
                              {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} →{" "}
                              {tx.balanceAfter}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
