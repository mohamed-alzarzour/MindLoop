"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Atom,
  Brain,
  Briefcase,
  CheckCircle2,
  Clapperboard,
  Cpu,
  Film,
  Gamepad2,
  Globe,
  MoonStar,
  Music,
  Search,
  Sparkles,
  Trophy,
  Tv,
  Users,
  Utensils,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { apiFetch, resolveMediaUrl } from "@/lib/api";
import { CATEGORY_COVER_BY_SLUG } from "@/lib/presets";

interface SubCat {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  isCommunity: boolean;
  verificationStatus: string;
  creatorName: string | null;
  questionCount: number;
}

interface MainCat {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  subCategories: SubCat[];
}

const CAT_ICON: Record<string, React.ReactNode> = {
  Trophy: <Trophy className="w-6 h-6" />,
  trophy: <Trophy className="w-6 h-6" />,
  Globe: <Globe className="w-6 h-6" />,
  globe: <Globe className="w-6 h-6" />,
  MoonStar: <MoonStar className="w-6 h-6" />,
  moon: <MoonStar className="w-6 h-6" />,
  Atom: <Atom className="w-6 h-6" />,
  atom: <Atom className="w-6 h-6" />,
  Clapperboard: <Clapperboard className="w-6 h-6" />,
  film: <Film className="w-6 h-6" />,
  tv: <Tv className="w-6 h-6" />,
  cpu: <Cpu className="w-6 h-6" />,
  sparkles: <Sparkles className="w-6 h-6" />,
  gamepad: <Gamepad2 className="w-6 h-6" />,
  brain: <Brain className="w-6 h-6" />,
  utensils: <Utensils className="w-6 h-6" />,
  briefcase: <Briefcase className="w-6 h-6" />,
  music: <Music className="w-6 h-6" />,
};

export default function CategoriesCatalogPage() {
  const { locale } = useApp();
  const isAr = locale === "ar";
  const [categories, setCategories] = useState<MainCat[]>([]);
  const [selectedMain, setSelectedMain] = useState<string>("ALL");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "OFFICIAL" | "COMMUNITY">("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const langParam = locale === "en" ? "EN" : "AR";
    apiFetch<{ categories: MainCat[] }>(
      `/api/catalog/categories?lang=${langParam}`
    )
      .then((res) => setCategories(res.categories))
      .catch(() => setCategories([]));
  }, [locale]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((m) => selectedMain === "ALL" || m.id === selectedMain)
      .map((m) => ({
        ...m,
        subCategories: m.subCategories.filter((s) => {
          if (sourceFilter === "OFFICIAL" && s.isCommunity) return false;
          if (sourceFilter === "COMMUNITY" && !s.isCommunity) return false;
          if (!q) return true;
          return (
            s.nameAr.toLowerCase().includes(q) ||
            s.nameEn.toLowerCase().includes(q) ||
            (s.descriptionAr || "").toLowerCase().includes(q) ||
            (s.descriptionEn || "").toLowerCase().includes(q)
          );
        }),
      }))
      .filter((m) => m.subCategories.length > 0);
  }, [categories, selectedMain, sourceFilter, search]);

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Hero Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full border"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--ml-primary) 14%, transparent)",
                borderColor:
                  "color-mix(in srgb, var(--ml-primary) 40%, transparent)",
                color: "var(--ml-primary)",
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isAr ? "مكتبة الفئات والتحديات" : "MindLoop Categories Vault"}
            </span>
            <h1 className="text-3xl sm:text-4xl font-black">
              {isAr ? "تصفّح كل الفئات" : "Explore All Categories"}
            </h1>
            <p className="text-sm max-w-xl" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "أسئلة متدرجة من 100 حتى 800 نقطة مع أسئلة احتياط للتبديل — ويمكنك إضافة فئتك الخاصة من فئات المجتمع!"
                : "Questions graded from 100 to 800 points with swap backups — or craft your own pack in Community!"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5"
                style={{ color: "var(--ml-text-muted)" }}
              />
              <input
                className="ml-input !ps-10 !py-2.5 text-sm !w-60"
                placeholder={isAr ? "ابحث عن فئة..." : "Search categories..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Link
              href="/play"
              className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2"
            >
              <Gamepad2 className="w-4 h-4" />
              {isAr ? "العب الآن" : "Play Now"}
            </Link>
          </div>
        </div>

        {/* Official vs Community Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "ALL" as const, label: isAr ? "✨ كل الفئات المعتمدة" : "✨ All Verified" },
            { id: "OFFICIAL" as const, label: isAr ? "🏆 فئات MindLoop الرسمية" : "🏆 MindLoop Official" },
            { id: "COMMUNITY" as const, label: isAr ? "👥 فئات المجتمع المعتمدة" : "👥 Verified Community" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className="px-4 py-2 rounded-xl text-xs font-black border-2 transition cursor-pointer"
              style={{
                backgroundColor:
                  sourceFilter === tab.id ? "var(--ml-accent)" : "var(--ml-surface)",
                borderColor:
                  sourceFilter === tab.id ? "var(--ml-accent)" : "var(--ml-border)",
                color: sourceFilter === tab.id ? "#0E111D" : "var(--ml-text)",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Filter Chips */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedMain("ALL")}
            className="px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer"
            style={{
              backgroundColor:
                selectedMain === "ALL" ? "var(--ml-primary)" : "var(--ml-surface)",
              borderColor:
                selectedMain === "ALL" ? "var(--ml-primary)" : "var(--ml-border)",
              color:
                selectedMain === "ALL" ? "var(--ml-primary-fg)" : "var(--ml-text)",
            }}
          >
            {isAr ? "الكل" : "All"}
          </button>
          {categories.map((main) => (
            <button
              key={main.id}
              type="button"
              onClick={() => setSelectedMain(main.id)}
              className="px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5"
              style={{
                backgroundColor:
                  selectedMain === main.id
                    ? "var(--ml-primary)"
                    : "var(--ml-surface)",
                borderColor:
                  selectedMain === main.id
                    ? "var(--ml-primary)"
                    : "var(--ml-border)",
                color:
                  selectedMain === main.id
                    ? "var(--ml-primary-fg)"
                    : "var(--ml-text)",
              }}
            >
              {isAr ? main.nameAr : main.nameEn}
            </button>
          ))}
        </div>

        {/* Category Groups */}
        <div className="space-y-8">
          {filtered.map((main) => (
            <section key={main.id} className="space-y-4 ml-pop-in">
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                    color: "var(--ml-primary)",
                  }}
                >
                  {CAT_ICON[main.icon] || <Sparkles className="w-6 h-6" />}
                </span>
                <h2 className="text-xl font-black">
                  {isAr ? main.nameAr : main.nameEn}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {main.subCategories.map((sub) => {
                  const coverSrc = resolveMediaUrl(
                    sub.imageUrl || CATEGORY_COVER_BY_SLUG[sub.slug]
                  );
                  return (
                    <div
                      key={sub.id}
                      className="ml-card-game overflow-hidden flex flex-col justify-between group"
                    >
                      {/* Category Cover Illustration / Official Logo */}
                      {(() => {
                        const isLogoPng = Boolean(coverSrc && coverSrc.toLowerCase().endsWith(".png"));
                        return (
                          <div
                            className={`relative aspect-[16/9] w-full overflow-hidden ${
                              isLogoPng
                                ? "bg-gradient-to-br from-slate-100 via-white to-slate-200"
                                : "bg-black/30"
                            }`}
                          >
                            {coverSrc ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={coverSrc}
                                alt={isAr ? sub.nameAr : sub.nameEn}
                                className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                                  isLogoPng ? "object-contain p-5 pb-11" : "object-cover"
                                }`}
                              />
                            ) : (
                              <div
                                className="w-full h-full flex items-center justify-center"
                                style={{
                                  background:
                                    "linear-gradient(135deg, var(--ml-bg-elevated), var(--ml-surface))",
                                  color: "var(--ml-primary)",
                                }}
                              >
                                {CAT_ICON[main.icon] || <Sparkles className="w-10 h-10" />}
                              </div>
                            )}
                            <div
                              className={`absolute inset-0 ${
                                isLogoPng
                                  ? "bg-gradient-to-t from-black/80 via-transparent to-transparent"
                                  : "bg-gradient-to-t from-black/75 via-black/20 to-transparent"
                              }`}
                            />

                        <span
                          className="absolute top-3 end-3 text-xs font-black px-2.5 py-1 rounded-xl backdrop-blur-md"
                          style={{
                            backgroundColor: "rgba(10, 12, 22, 0.78)",
                            color: "var(--ml-accent)",
                          }}
                        >
                          {(() => {
                            const g = Math.floor(sub.questionCount / 12);
                            if (isAr) {
                              if (g === 1) return "لعبة واحدة";
                              if (g === 2) return "لعبتان";
                              if (g >= 3 && g <= 10) return `${g} ألعاب`;
                              return `${g} لعبة`;
                            }
                            return `${g} ${g === 1 ? "Game" : "Games"}`;
                          })()}
                        </span>

                        <h3 className="absolute bottom-3 start-4 end-4 text-lg font-black text-white drop-shadow-md">
                          {isAr ? sub.nameAr : sub.nameEn}
                        </h3>
                      </div>
                        );
                      })()}

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: "var(--ml-text-muted)" }}
                        >
                          {isAr ? sub.descriptionAr : sub.descriptionEn}
                        </p>

                        <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: "var(--ml-border)" }}>
                          {sub.isCommunity ? (
                            <span
                              className="text-[11px] font-bold inline-flex items-center gap-1"
                              style={{ color: "var(--ml-accent)" }}
                            >
                              <Users className="w-3.5 h-3.5" />
                              {isAr ? "فئة مجتمع معتمدة" : "Verified Community"}
                            </span>
                          ) : (
                            <span
                              className="text-[11px] font-bold inline-flex items-center gap-1"
                              style={{ color: "var(--ml-success)" }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {isAr ? "رسمية من MindLoop" : "Official MindLoop"}
                            </span>
                          )}

                          <div className="flex gap-1 text-[10px] font-black" style={{ color: "var(--ml-text-muted)" }}>
                            <span>100</span>
                            <span>•</span>
                            <span>400</span>
                            <span>•</span>
                            <span style={{ color: "var(--ml-primary)" }}>800</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
