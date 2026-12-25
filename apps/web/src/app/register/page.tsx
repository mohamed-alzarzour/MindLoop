"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AuthUserDTO } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { ApiError, apiFetch } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const { t, locale, setUserDirect } = useApp();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+965");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError(t.auth.passwordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: AuthUserDTO }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          password,
          phoneCountryCode,
          phoneNumber: phoneNumber || undefined,
          birthDate: birthDate || undefined,
          preferredLang: locale === "en" ? "EN" : "AR",
        }),
      });
      setUserDirect(res.user);
      router.push("/profile");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="ml-card p-7">
        <div className="flex flex-col items-center text-center mb-6">
          <MindLoopLogo size="md" stacked />
          <h1 className="text-2xl font-extrabold mt-4">
            {t.auth.registerTitle}
          </h1>
          <p className="text-xs mt-1" style={{ color: "var(--ml-text-muted)" }}>
            {t.auth.registerSubtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.auth.firstName}
              </label>
              <input
                type="text"
                required
                className="ml-input"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.auth.lastName}
              </label>
              <input
                type="text"
                required
                className="ml-input"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">
              {t.auth.email}
            </label>
            <input
              type="email"
              required
              dir="ltr"
              className="ml-input"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <select
                  className="ml-input !w-28"
                  value={phoneCountryCode}
                  onChange={(e) => setPhoneCountryCode(e.target.value)}
                >
                  <option value="+965">KW +965</option>
                  <option value="+966">SA +966</option>
                  <option value="+971">AE +971</option>
                  <option value="+974">QA +974</option>
                  <option value="+973">BH +973</option>
                  <option value="+968">OM +968</option>
                  <option value="+962">JO +962</option>
                  <option value="+20">EG +20</option>
                  <option value="+1">US +1</option>
                </select>
                <input
                  type="tel"
                  className="ml-input flex-1"
                  placeholder="55501234"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.auth.password}
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                className="ml-input"
                placeholder="Min 8 chars"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t.auth.confirmPassword}
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                className="ml-input"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <p
              className="text-xs font-semibold p-3 rounded-xl border"
              style={{
                color: "var(--ml-danger)",
                borderColor: "color-mix(in srgb, var(--ml-danger) 40%, transparent)",
                backgroundColor: "color-mix(in srgb, var(--ml-danger) 10%, transparent)",
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ml-btn-primary w-full py-3 text-sm cursor-pointer"
          >
            {submitting ? "..." : t.auth.registerBtn}
          </button>
        </form>

        <p
          className="text-center text-xs mt-5"
          style={{ color: "var(--ml-text-muted)" }}
        >
          {t.auth.hasAccount}{" "}
          <Link
            href="/login"
            className="font-bold underline"
            style={{ color: "var(--ml-primary)" }}
          >
            {t.nav.login}
          </Link>
        </p>
      </div>
    </div>
  );
}
