"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Check,
  CheckCircle2,
  Coins,
  KeyRound,
  MailWarning,
  Palette,
  RefreshCw,
  Sparkles,
  Upload,
  User,
} from "lucide-react";
import type { AuthUserDTO } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ThemeGridPicker } from "@/components/ThemeGridPicker";
import { ApiError, apiFetch, getApiUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

type Tab = "info" | "password" | "appearance" | "wallet";

export default function ProfilePage() {
  const { t, locale, user, authLoading, freeMode, setUserDirect } = useApp();
  const isAr = locale === "ar";
  const [tab, setTab] = useState<Tab>("info");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+965");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null);
  const [infoStatus, setInfoStatus] = useState<string | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwStatus, setPwStatus] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setPhoneCountryCode(user.phoneCountryCode || "+965");
    setPhoneNumber(user.phoneNumber || "");
    setBirthDate(user.birthDate || "");
    setAvatarUrl(user.avatarUrl || null);
  }, [user]);

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <p style={{ color: "var(--ml-text-muted)" }}>...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-16">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <p className="font-extrabold text-lg">{t.profile.loginRequired}</p>
          <div className="flex justify-center gap-3">
            <Link href="/login" className="ml-btn-primary px-6 py-2.5 text-sm">
              {t.nav.login}
            </Link>
            <Link href="/" className="ml-btn-secondary px-6 py-2.5 text-sm">
              {t.nav.home}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const saveAvatarSelection = async (nextUrl: string | null) => {
    setAvatarMsg(null);
    setInfoError(null);
    setAvatarUrl(nextUrl);
    try {
      const res = await apiFetch<{ user: AuthUserDTO }>("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ avatarUrl: nextUrl }),
      });
      setUserDirect(res.user);
      setAvatarMsg(
        isAr ? "✓ تم تحديث صورتك الشخصية!" : "✓ Profile avatar updated!"
      );
    } catch (err) {
      setInfoError(err instanceof ApiError ? err.message : "Failed to save avatar");
    }
  };

  const handleUploadAvatarFile = async (file: File) => {
    setUploadingAvatar(true);
    setAvatarMsg(null);
    setInfoError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${getApiUrl()}/api/media/upload-image`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Upload failed");
      await saveAvatarSelection(data.url);
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoStatus(null);
    setInfoError(null);
    try {
      const res = await apiFetch<{ user: AuthUserDTO }>("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({
          firstName,
          lastName,
          phoneCountryCode,
          phoneNumber: phoneNumber || null,
          birthDate: birthDate || null,
          avatarUrl,
        }),
      });
      setUserDirect(res.user);
      setInfoStatus(t.profile.savedOk);
    } catch (err) {
      setInfoError(err instanceof ApiError ? err.message : "Failed to save");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    setPwError(null);
    try {
      await apiFetch("/api/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setPwStatus(t.profile.passwordUpdated);
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    setVerifyFeedback(null);
    try {
      await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setVerifyFeedback(
        isAr
          ? "✓ تم إرسال رابط التفعيل إلى بريدك الإلكتروني!"
          : "✓ Verification email sent!"
      );
    } catch (err) {
      setVerifyFeedback(
        err instanceof ApiError ? err.message : "Failed to resend"
      );
    } finally {
      setResendingEmail(false);
    }
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: "info", label: t.profile.tabInfo, icon: <User className="w-4 h-4" /> },
    { id: "appearance", label: t.profile.tabAppearance, icon: <Palette className="w-4 h-4" /> },
    { id: "wallet", label: t.profile.tabWallet, icon: <Coins className="w-4 h-4" /> },
    { id: "password", label: t.profile.tabPassword, icon: <KeyRound className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Header Banner */}
      <div className="ml-card p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resolveMediaUrl(user.avatarUrl)}
              alt={user.firstName}
              className="w-20 h-20 rounded-2xl object-cover border-2 shadow-lg"
              style={{ borderColor: "var(--ml-primary)" }}
            />
          ) : (
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-black"
              style={{
                background: "linear-gradient(135deg, var(--ml-primary), var(--ml-accent))",
                color: "var(--ml-primary-fg)",
              }}
            >
              {user.firstName.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-xl font-extrabold">
              {user.firstName} {user.lastName}
            </h1>
            <p className="text-xs mt-0.5" dir="ltr" style={{ color: "var(--ml-text-muted)" }}>
              {user.email}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span
                className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                  color: "var(--ml-primary)",
                }}
              >
                {t.profile.roleLabel}: {user.role}
              </span>
              {user.emailVerified ? (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ml-success) 18%, transparent)",
                    color: "var(--ml-success)",
                  }}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {isAr ? "البريد موثّق" : "Email Verified"}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={() => void handleResendVerification()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ml-accent) 16%, transparent)",
                    borderColor: "var(--ml-accent)",
                    color: "var(--ml-accent)",
                  }}
                >
                  {resendingEmail ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <MailWarning className="w-3 h-3" />
                  )}
                  {isAr ? "غير مؤكد — أرسل رابط التفعيل" : "Unverified — Resend Link"}
                </button>
              )}
            </div>
            {verifyFeedback && (
              <p className="text-[11px] font-bold mt-1.5" style={{ color: "var(--ml-accent)" }}>
                {verifyFeedback}
              </p>
            )}
          </div>
        </div>

        <div className="text-center sm:text-end">
          <div className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {t.profile.creditsBalance}
          </div>
          <div className="text-3xl font-black" style={{ color: "var(--ml-accent)" }}>
            {user.gameCredits}{" "}
            <span className="text-sm font-bold">{t.profile.creditsUnit}</span>
          </div>
        </div>
      </div>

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

      {/* Tab Content */}
      <div className="ml-card p-6">
        {tab === "info" && (
          <div className="space-y-8">
            {/* Preset Avatars Gallery + Custom Upload */}
            <div className="space-y-4 pb-6 border-b" style={{ borderColor: "var(--ml-border)" }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black flex items-center gap-2">
                    <Camera className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
                    {isAr ? "صورتك الشخصية (أفاتار)" : "Your Profile Avatar"}
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: "var(--ml-text-muted)" }}>
                    {isAr
                      ? "اختر شخصية جاهزة من التطبيق بنقرة واحدة أو ارفع صورتك الخاصة من جهازك"
                      : "Pick a built-in MindLoop character with one tap or upload your own photo"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="ml-btn-secondary px-4 py-2 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" style={{ color: "var(--ml-primary)" }} />
                    {uploadingAvatar
                      ? isAr
                        ? "جاري الرفع..."
                        : "Uploading..."
                      : isAr
                        ? "رفع صورة من جهازي"
                        : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadAvatarFile(f);
                      }}
                    />
                  </label>

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => void saveAvatarSelection(null)}
                      className="text-xs font-bold underline cursor-pointer"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      {isAr ? "إزالة" : "Remove"}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                {PRESET_AVATARS.map((av) => {
                  const active = avatarUrl === av.url;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => void saveAvatarSelection(av.url)}
                      className="group relative flex flex-col items-center gap-1.5 p-1.5 rounded-2xl border-2 transition cursor-pointer hover:scale-105"
                      style={{
                        borderColor: active ? "var(--ml-primary)" : "var(--ml-border)",
                        backgroundColor: active
                          ? "color-mix(in srgb, var(--ml-primary) 16%, transparent)"
                          : "var(--ml-bg-elevated)",
                      }}
                      title={isAr ? av.labelAr : av.labelEn}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={av.url}
                        alt={isAr ? av.labelAr : av.labelEn}
                        className="w-full aspect-square rounded-xl object-cover"
                      />
                      <span className="text-[10px] font-bold truncate w-full text-center">
                        {isAr ? av.labelAr : av.labelEn}
                      </span>
                      {active && (
                        <span
                          className="absolute -top-1.5 -end-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow"
                          style={{
                            backgroundColor: "var(--ml-primary)",
                            color: "var(--ml-primary-fg)",
                          }}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {avatarMsg && (
                <p
                  className="text-xs font-bold inline-flex items-center gap-1"
                  style={{ color: "var(--ml-success)" }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {avatarMsg}
                </p>
              )}
            </div>

            <form onSubmit={handleSaveInfo} className="space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {t.auth.firstName}
                </label>
                <input
                  className="ml-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {t.auth.lastName}
                </label>
                <input
                  className="ml-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {t.auth.birthDate}
                </label>
                <input
                  type="date"
                  className="ml-input"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {t.auth.phone}
                </label>
                <div className="flex gap-2" dir="ltr">
                  <input
                    className="ml-input !w-24"
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                  />
                  <input
                    className="ml-input flex-1"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {infoStatus && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>
                {infoStatus}
              </p>
            )}
            {infoError && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {infoError}
              </p>
            )}

            <button type="submit" className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer">
              {t.profile.saveChanges}
            </button>
          </form>
          </div>
        )}

        {tab === "appearance" && <ThemeGridPicker showLogoPreview />}

        {tab === "wallet" && (
          <div className="space-y-4">
            <div className="ml-card-elevated p-5 flex items-center justify-between">
              <div>
                <div className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                  {t.profile.creditsBalance}
                </div>
                <div className="text-3xl font-black mt-1" style={{ color: "var(--ml-accent)" }}>
                  {user.gameCredits} {t.profile.creditsUnit}
                </div>
              </div>
              <Link href="/packages" className="ml-btn-primary px-5 py-2.5 text-sm">
                {t.nav.packages}
              </Link>
            </div>
            {freeMode && (
              <p className="text-sm" style={{ color: "var(--ml-success)" }}>
                {t.profile.freeModeBanner}
              </p>
            )}
          </div>
        )}

        {tab === "password" && (
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.profile.currentPassword}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                className="ml-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.profile.newPassword}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={8}
                className="ml-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            {pwStatus && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-success)" }}>
                {pwStatus}
              </p>
            )}
            {pwError && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {pwError}
              </p>
            )}
            <button type="submit" className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer">
              {t.profile.updatePasswordBtn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
