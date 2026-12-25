"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Globe, LogOut, Shield, User as UserIcon } from "lucide-react";
import { isStaffRole } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { resolveMediaUrl } from "@/lib/api";
import { MindLoopLogo } from "./MindLoopLogo";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale, user, setLocale, logout } = useApp();

  // Full-screen dedicated surfaces (Big TV Display & Mobile Controllers) render without site chrome
  if (
    pathname?.startsWith("/tv/") ||
    pathname?.startsWith("/controller/") ||
    pathname?.startsWith("/arcade/letter-rush/tv/") ||
    pathname?.startsWith("/arcade/letter-rush/play/") ||
    pathname?.startsWith("/arcade/hex-letters/tv/") ||
    pathname?.startsWith("/arcade/hex-letters/play/") ||
    pathname?.startsWith("/arcade/codenames/tv/") ||
    pathname?.startsWith("/arcade/codenames/play/") ||
    pathname?.startsWith("/arcade/bluff-loop/tv/") ||
    pathname?.startsWith("/arcade/bluff-loop/play/") ||
    pathname?.startsWith("/arcade/millionaire/tv/") ||
    pathname?.startsWith("/arcade/millionaire/play/") ||
    pathname?.startsWith("/arcade/spy-loop/tv/") ||
    pathname?.startsWith("/arcade/spy-loop/play/") ||
    pathname?.startsWith("/arcade/auction/tv/") ||
    pathname?.startsWith("/arcade/auction/play/")
  ) {
    return null;
  }

  // Categories in Header; My Games ONLY shown after login; Packages hidden from header for now;
  // Theme & Appearance Settings moved exclusively to Profile (/profile)!
  const navLinks = [
    { href: "/", label: t.nav.home },
    {
      href: "/arcade",
      label: locale === "ar" ? "صالة الألعاب" : "Party Hub",
    },
    {
      href: "/categories",
      label: locale === "ar" ? "الفئات" : "Categories",
    },
    { href: "/play", label: t.nav.play },
    { href: "/join", label: t.nav.joinOnline },
    {
      href: "/community",
      label: locale === "ar" ? "فئات المجتمع" : "Community",
    },
    ...(user ? [{ href: "/my-games", label: t.nav.myGames }] : []),
  ];

  const isStaff = user ? isStaffRole(user.role) : false;

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--ml-bg) 88%, transparent)",
        borderColor: "var(--ml-border)",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Pixel-Exact Brain Infinity Loop Logo */}
        <Link href="/" className="shrink-0">
          <MindLoopLogo size="sm" />
        </Link>

        {/* Center Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="px-3.5 py-2 rounded-xl text-sm font-bold transition"
                style={{
                  backgroundColor: active
                    ? "color-mix(in srgb, var(--ml-primary) 18%, transparent)"
                    : "transparent",
                  color: active ? "var(--ml-primary)" : "var(--ml-text-muted)",
                }}
              >
                {link.label}
              </Link>
            );
          })}
          {isStaff && (
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-xl text-sm font-bold transition flex items-center gap-1.5"
              style={{
                backgroundColor:
                  pathname === "/admin"
                    ? "color-mix(in srgb, var(--ml-accent) 18%, transparent)"
                    : "transparent",
                color:
                  pathname === "/admin" ? "var(--ml-accent)" : "var(--ml-text-muted)",
              }}
            >
              <Shield className="w-4 h-4" />
              {t.nav.admin}
            </Link>
          )}
        </nav>

        {/* Right Actions: Language Toggle + Auth */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
            className="ml-btn-secondary px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" style={{ color: "var(--ml-accent)" }} />
            {locale === "ar" ? "EN" : "عربي"}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5">
              <Link
                href="/profile"
                className="ml-btn-secondary px-3 py-1.5 text-sm flex items-center gap-2"
              >
                {user.avatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={resolveMediaUrl(user.avatarUrl)}
                    alt={user.firstName}
                    className="w-7 h-7 rounded-full object-cover border"
                    style={{ borderColor: "var(--ml-primary)" }}
                  />
                ) : (
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
                      color: "var(--ml-primary-fg)",
                    }}
                  >
                    {user.firstName.charAt(0)}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.firstName}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="ml-btn-secondary p-2 cursor-pointer"
                title={t.nav.logout}
              >
                <LogOut className="w-4 h-4" style={{ color: "var(--ml-danger)" }} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                href="/login"
                className="ml-btn-secondary px-3 py-2 text-xs sm:text-sm flex items-center gap-1"
              >
                <UserIcon className="w-3.5 h-3.5" />
                {t.nav.login}
              </Link>
              <Link
                href="/register"
                className="ml-btn-primary px-4 py-2 text-xs sm:text-sm hidden sm:inline-flex"
              >
                {t.nav.register}
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
