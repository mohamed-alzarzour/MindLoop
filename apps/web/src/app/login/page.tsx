"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AuthUserDTO } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { ApiError, apiFetch } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { t, setUserDirect } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{ user: AuthUserDTO }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUserDirect(res.user);
      router.push("/profile");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="ml-card p-7">
        <div className="flex flex-col items-center text-center mb-6">
          <MindLoopLogo size="md" stacked />
          <h1 className="text-2xl font-extrabold mt-4">{t.auth.loginTitle}</h1>
          <p className="text-xs mt-1" style={{ color: "var(--ml-text-muted)" }}>
            {t.auth.loginSubtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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

          <div>
            <label className="block text-xs font-bold mb-1.5">
              {t.auth.password}
            </label>
            <input
              type="password"
              required
              dir="ltr"
              className="ml-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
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
            {submitting ? "..." : t.auth.loginBtn}
          </button>
        </form>

        <p
          className="text-center text-xs mt-5"
          style={{ color: "var(--ml-text-muted)" }}
        >
          {t.auth.noAccount}{" "}
          <Link
            href="/register"
            className="font-bold underline"
            style={{ color: "var(--ml-primary)" }}
          >
            {t.nav.register}
          </Link>
        </p>

        {/* Quick Dev Credentials Box */}
        <div
          className="mt-6 p-3.5 rounded-xl border text-[11px] space-y-1.5"
          style={{
            backgroundColor: "var(--ml-bg-elevated)",
            borderColor: "var(--ml-border)",
            color: "var(--ml-text-muted)",
          }}
        >
          <div className="font-bold" style={{ color: "var(--ml-accent)" }}>
            {t.auth.demoHintTitle}
          </div>
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {[
              "player@mindloop.app",
              "admin@mindloop.app",
              "superadmin@mindloop.app",
            ].map((demoEmail) => (
              <button
                key={demoEmail}
                type="button"
                onClick={() => {
                  setEmail(demoEmail);
                  setPassword("MindLoop@2026");
                }}
                className="px-2 py-1 rounded-md border hover:opacity-80 cursor-pointer"
                style={{
                  borderColor: "var(--ml-border)",
                  color: "var(--ml-text)",
                }}
              >
                {demoEmail}
              </button>
            ))}
          </div>
          <div>
            {t.auth.demoPassword}{" "}
            <code className="font-mono" style={{ color: "var(--ml-text)" }}>
              MindLoop@2026
            </code>
          </div>
        </div>
      </div>
    </div>
  );
}
