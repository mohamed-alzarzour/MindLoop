"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CopyPlus,
  Flame,
  Gamepad2,
  HandMetal,
  Layers,
  Lightbulb,
  ListChecks,
  PhoneCall,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { LIFELINE_LIST, type LifelineId } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, resolveMediaUrl } from "@/lib/api";
import { CATEGORY_COVER_BY_SLUG } from "@/lib/presets";
import { MINDLOOP_GAMES, MINDLOOP_PLAY_MODES } from "@/lib/gamesCatalog";

interface CategoryItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  subCategories: Array<{
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string;
    imageUrl?: string | null;
    isCommunity: boolean;
    questionCount: number;
  }>;
}

interface DemoTile {
  pts: number;
  catAr: string;
  catEn: string;
  qAr: string;
  qEn: string;
  aAr: string;
  aEn: string;
}

const DEMO_TILES: DemoTile[] = [
  {
    pts: 100,
    catAr: "معلومات عامة",
    catEn: "General",
    qAr: "ما هي أكبر قارة في العالم من حيث المساحة؟",
    qEn: "What is the largest continent on Earth?",
    aAr: "قارة آسيا",
    aEn: "Asia",
  },
  {
    pts: 200,
    catAr: "الحيوانات",
    catEn: "Wildlife",
    qAr: "كم عدد قلوب الأخطبوط؟",
    qEn: "How many hearts does an octopus have?",
    aAr: "3 قلوب!",
    aEn: "3 hearts!",
  },
  {
    pts: 400,
    catAr: "كرة القدم",
    catEn: "Football",
    qAr: "من هو الهداف التاريخي لبطولة كأس العالم؟",
    qEn: "Who is the all-time top scorer in FIFA World Cup history?",
    aAr: "ميروسلاف كلوزه (16 هدفاً)",
    aEn: "Miroslav Klose (16 goals)",
  },
  {
    pts: 600,
    catAr: "الفضاء",
    catEn: "Space",
    qAr: "ما هو أكبر قمر يدور حول كوكب زحل؟",
    qEn: "What is the largest moon of Saturn?",
    aAr: "تيتان (Titan)",
    aEn: "Titan",
  },
  {
    pts: 800,
    catAr: "تحدي الـ 800",
    catEn: "800 Boss",
    qAr: "من هو حارس المرمى الوحيد الذي فاز بالكرة الذهبية؟",
    qEn: "Who is the only goalkeeper to win the Ballon d'Or?",
    aAr: "ليف ياشين (1963)",
    aEn: "Lev Yashin (1963)",
  },
];

const LIFELINE_ICONS: Record<LifelineId, React.ReactNode> = {
  DOUBLE_ANSWER: <CopyPlus className="w-5 h-5" />,
  THE_PIT: <Flame className="w-5 h-5" />,
  MULTIPLE_CHOICE: <ListChecks className="w-5 h-5" />,
  SWAP_QUESTION: <RefreshCw className="w-5 h-5" />,
  DOUBLE_POINTS: <Zap className="w-5 h-5" />,
  BLOCK_OPPONENT: <Snowflake className="w-5 h-5" />,
  EXTRA_TIME: <PhoneCall className="w-5 h-5" />,
  HINT: <Lightbulb className="w-5 h-5" />,
  SHIELD: <ShieldCheck className="w-5 h-5" />,
  STEAL: <HandMetal className="w-5 h-5" />,
};

interface TrailerSlide {
  id: string;
  image: string;
  kickerAr: string;
  kickerEn: string;
  titleAr: string;
  titleEn: string;
  captionAr: string;
  captionEn: string;
  href: string;
}

const TRAILER_SLIDES: TrailerSlide[] = [
  {
    id: "party-night",
    image: "/images/modes/hero-trailer.jpg",
    kickerAr: "سهرة واحدة • 8 ألعاب متكاملة",
    kickerEn: "ONE NIGHT • 8 FULL GAMES",
    titleAr: "التلفزيون شاشة العرض، وجوالاتكم أداة التحكم",
    titleEn: "Your TV Is the Stage. Your Phones Are the Controllers.",
    captionAr:
      "امسحوا كود الـ QR وانضموا خلال ثوانٍ للعب تحدي الفئات، سباق الحروف، كود نيمز، برا السالفة، الفخ، المليون، وخلية الحروف.",
    captionEn:
      "Scan one QR code and jump straight into Trivia Board, Letter Rush, Codenames, Spy Loop, Bluff Loop, Millionaire, Hex Letters, and Top 10 Auction.",
    href: "/arcade",
  },
  ...MINDLOOP_GAMES.slice(0, 5).map((g) => ({
    id: g.id,
    image: g.image,
    kickerAr: g.playersAr,
    kickerEn: g.playersEn,
    titleAr: g.titleAr,
    titleEn: g.titleEn,
    captionAr: g.taglineAr,
    captionEn: g.taglineEn,
    href: g.href,
  })),
];

export default function HomePage() {
  const { t, locale } = useApp();
  const isAr = locale === "ar";
  const Arrow = isAr ? ArrowLeft : ArrowRight;

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [trailerIdx, setTrailerIdx] = useState(0);
  const [trailerPaused, setTrailerPaused] = useState(false);

  // Interactive Live Mini-Board state
  const [activeDemo, setActiveDemo] = useState<DemoTile>(DEMO_TILES[2]);
  const [demoRevealed, setDemoRevealed] = useState(false);
  const [demoScore, setDemoScore] = useState(1200);
  const [solvedPts, setSolvedPts] = useState<number[]>([]);

  useEffect(() => {
    const langParam = locale === "en" ? "EN" : "AR";
    apiFetch<{ categories: CategoryItem[] }>(
      `/api/catalog/categories?lang=${langParam}`
    )
      .then((res) => setCategories(res.categories))
      .catch(() => setCategories([]));
  }, [locale]);

  // Smooth auto-advancing trailer reel (pauses on hover/click)
  useEffect(() => {
    if (trailerPaused) return;
    const timer = window.setInterval(() => {
      setTrailerIdx((prev) => (prev + 1) % TRAILER_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [trailerPaused]);

  const activeSlide = TRAILER_SLIDES[trailerIdx];

  const handleSelectDemo = (tile: DemoTile) => {
    setActiveDemo(tile);
    setDemoRevealed(false);
  };

  const handleClaimDemo = () => {
    setDemoRevealed(true);
    if (!solvedPts.includes(activeDemo.pts)) {
      setSolvedPts((prev) => [...prev, activeDemo.pts]);
      setDemoScore((s) => s + activeDemo.pts);
    }
  };

  return (
    <div className="ml-arena-bg overflow-hidden">
      {/* ================= 1. CINEMATIC PLATFORM HERO & INTERACTIVE TRAILER ================= */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Start Column: Brand Identity + Value Proposition + Actions */}
          <div className="lg:col-span-5 space-y-6 text-center lg:text-start ml-pop-in">
            <div className="flex justify-center lg:justify-start">
              <MindLoopLogo size="lg" animated />
            </div>

            <div
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold border"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--ml-primary) 14%, transparent)",
                borderColor:
                  "color-mix(in srgb, var(--ml-primary) 40%, transparent)",
                color: "var(--ml-primary)",
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isAr
                ? "8 ألعاب جماعية متكاملة • تلفزيون + جوالات QR • أونلاين"
                : "8 Live Party Games • TV + Phone QR • Remote Online"}
            </div>

            <h1 className="text-4xl sm:text-5xl font-black leading-[1.16] tracking-tight">
              {isAr ? "حوّل أي سهرة إلى" : "Turn Every Night Into a"}{" "}
              <span className="ml-text-gradient">
                {isAr ? "عرض ألعاب حقيقي" : "Live Game Show"}
              </span>
            </h1>

            <p
              className="text-base leading-relaxed max-w-xl mx-auto lg:mx-0"
              style={{ color: "var(--ml-text-muted)" }}
            >
              {isAr
                ? "منصة ألعاب جماعية عربية وإنجليزية تجمع تحدي الفئات الثقافية (100–800)، سباق الحروف، خلية الحروف، كود نيمز، الفخ، من سيربح المليون، برا السالفة، وتحدي المزايدة — شغّل الشاشة وامسح الـ QR وابدأ فوراً."
                : "One bilingual party hub uniting Trivia Board (100–800), Letter Rush, Hex Letters, Codenames, Bluff Loop, Millionaire Arena, Spy Loop, and Top 10 Auction — launch on the big screen, scan the QR, and play instantly."}
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                href="/arcade"
                className="ml-btn-primary px-7 py-4 text-base inline-flex items-center gap-2.5"
              >
                <Gamepad2 className="w-5 h-5" />
                {isAr ? "استكشف الألعاب الـ 8" : "Explore All 8 Games"}
                <Arrow className="w-4 h-4" />
              </Link>
              <Link
                href="/join"
                className="ml-btn-secondary px-5 py-4 text-sm sm:text-base inline-flex items-center gap-2"
              >
                <QrCode className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                {isAr ? "دخول بكود غرفة" : "Join with Code"}
              </Link>
            </div>

            {/* Platform Trust & Numbers Strip */}
            <div className="grid grid-cols-3 gap-3 pt-2">
              {[
                {
                  val: "8",
                  label: isAr ? "ألعاب جماعية حية" : "Live Party Games",
                },
                {
                  val: "2–12",
                  label: isAr ? "لاعب أو فرق" : "Players / Teams",
                },
                {
                  val: "AR / EN",
                  label: isAr ? "دعم كامل للغتين" : "Full Bilingual",
                },
              ].map((stat) => (
                <div
                  key={stat.val}
                  className="ml-card-elevated px-3 py-2.5 text-center"
                >
                  <div
                    className="text-lg sm:text-xl font-black"
                    style={{ color: "var(--ml-accent)" }}
                  >
                    {stat.val}
                  </div>
                  <div
                    className="text-[11px] font-bold"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* End Column: CINEMATIC INTERACTIVE PLATFORM TRAILER REEL */}
          <div
            className="lg:col-span-7 ml-pop-in"
            onMouseEnter={() => setTrailerPaused(true)}
            onMouseLeave={() => setTrailerPaused(false)}
          >
            <div
              className="relative rounded-3xl overflow-hidden border-2 shadow-2xl"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--ml-primary) 50%, var(--ml-border))",
                boxShadow:
                  "0 28px 70px -24px color-mix(in srgb, var(--ml-primary) 45%, transparent)",
              }}
            >
              {/* Main 16:9 Editorial Photograph Stage */}
              <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={activeSlide.id}
                  src={activeSlide.image}
                  alt={isAr ? activeSlide.titleAr : activeSlide.titleEn}
                  className="w-full h-full object-cover ml-pop-in"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/15" />

                {/* Top Live Showcase Tag + Prev/Next Controls */}
                <div className="absolute top-4 start-4 end-4 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-black backdrop-blur-md text-white border border-white/20"
                    style={{ backgroundColor: "rgba(10, 12, 22, 0.72)" }}
                  >
                    <span
                      className="w-2 h-2 rounded-full ml-spark-pulse"
                      style={{ backgroundColor: "var(--ml-success)" }}
                    />
                    {isAr ? activeSlide.kickerAr : activeSlide.kickerEn}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous"
                      onClick={() =>
                        setTrailerIdx(
                          (prev) =>
                            (prev - 1 + TRAILER_SLIDES.length) %
                            TRAILER_SLIDES.length
                        )
                      }
                      className="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md text-white border border-white/20 hover:bg-white/20 transition cursor-pointer"
                      style={{ backgroundColor: "rgba(10, 12, 22, 0.65)" }}
                    >
                      {isAr ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronLeft className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Next"
                      onClick={() =>
                        setTrailerIdx((prev) => (prev + 1) % TRAILER_SLIDES.length)
                      }
                      className="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md text-white border border-white/20 hover:bg-white/20 transition cursor-pointer"
                      style={{ backgroundColor: "rgba(10, 12, 22, 0.65)" }}
                    >
                      {isAr ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Bottom Caption Overlay + Direct Launch Button */}
                <div className="absolute bottom-4 start-4 end-4 sm:bottom-5 sm:start-6 sm:end-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <h2 className="text-xl sm:text-2xl font-black text-white drop-shadow">
                      {isAr ? activeSlide.titleAr : activeSlide.titleEn}
                    </h2>
                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed line-clamp-2">
                      {isAr ? activeSlide.captionAr : activeSlide.captionEn}
                    </p>
                  </div>
                  <Link
                    href={activeSlide.href}
                    className="ml-btn-primary px-4 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isAr ? "ابدأ الآن" : "Play Now"}
                  </Link>
                </div>
              </div>

              {/* Thumbnail Reel Switcher Bar */}
              <div
                className="p-2.5 grid grid-cols-6 gap-2 border-t"
                style={{
                  backgroundColor: "var(--ml-surface)",
                  borderColor: "var(--ml-border)",
                }}
              >
                {TRAILER_SLIDES.map((slide, idx) => {
                  const active = idx === trailerIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setTrailerIdx(idx)}
                      className="relative aspect-[16/10] rounded-xl overflow-hidden border-2 transition cursor-pointer"
                      style={{
                        borderColor: active
                          ? "var(--ml-primary)"
                          : "transparent",
                        opacity: active ? 1 : 0.6,
                      }}
                      title={isAr ? slide.titleAr : slide.titleEn}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slide.image}
                        alt={isAr ? slide.titleAr : slide.titleEn}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. ALL 8 GAMES EDITORIAL SHOWCASE ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span
              className="text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5"
              style={{ color: "var(--ml-primary)" }}
            >
              <Layers className="w-3.5 h-3.5" />
              {isAr ? "مكتبة ألعاب MindLoop" : "THE MINDLOOP GAME LIBRARY"}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black">
              {isAr
                ? "8 ألعاب جماعية متنوعة في مكان واحد"
                : "8 Distinct Party Games Under One Roof"}
            </h2>
            <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "من الأسئلة الثقافية العميقة إلى سرعة البديهة، الغموض، الخداع، والمزايدة — كل لعبة مصممة بالكامل للشاشة الكبيرة والجوال."
                : "From deep cultural trivia to fast word blitzes, espionage, social deduction, bluffing, and live auctions — built for big screens and phones."}
            </p>
          </div>

          <Link
            href="/arcade"
            className="ml-btn-secondary px-5 py-2.5 text-sm inline-flex items-center gap-2"
          >
            {isAr ? "دخول صالة الألعاب الكاملة" : "Open Full Game Hub"}
            <Arrow className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {MINDLOOP_GAMES.map((game) => (
            <Link
              key={game.id}
              href={game.href}
              className="ml-card-game overflow-hidden flex flex-col justify-between group border"
              style={{ borderColor: "var(--ml-border)" }}
            >
              <div>
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={game.image}
                    alt={isAr ? game.titleAr : game.titleEn}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                  <span
                    className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[10px] font-black text-white shadow"
                    style={{ backgroundColor: game.accentColor }}
                  >
                    {isAr ? game.badgeAr : game.badgeEn}
                  </span>
                  <span
                    className="absolute bottom-2.5 start-3 text-[11px] font-bold text-white/90"
                  >
                    {isAr ? game.playersAr : game.playersEn}
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  <h3 className="font-black text-base leading-snug group-hover:text-[var(--ml-primary)] transition-colors">
                    {isAr ? game.titleAr : game.titleEn}
                  </h3>
                  <p
                    className="text-xs leading-relaxed line-clamp-2"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    {isAr ? game.taglineAr : game.taglineEn}
                  </p>
                </div>
              </div>

              <div
                className="px-4 py-3 border-t flex items-center justify-between text-xs font-extrabold"
                style={{
                  borderColor: "var(--ml-border)",
                  color: "var(--ml-primary)",
                }}
              >
                <span>{isAr ? game.ctaAr : game.ctaEn}</span>
                <Arrow className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ================= 3. THREE WAYS TO PLAY (REALISTIC LIFESTYLE PHOTOGRAPHY) ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-4xl font-black">
            {isAr ? "ثلاث طرق للعب حسب جلستكم" : "Three Seamless Ways to Play"}
          </h2>
          <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "سواء مجتمعين في الصالة أمام التلفزيون أو متفرقين في مدن مختلفة — MindLoop يتكيّف مع سهرتكم."
              : "Whether gathered around the living room TV or hanging out online from different cities — MindLoop adapts to your night."}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {MINDLOOP_PLAY_MODES.map((mode) => (
            <div
              key={mode.id}
              className="ml-card-game overflow-hidden flex flex-col justify-between group"
            >
              <div>
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mode.image}
                    alt={isAr ? mode.titleAr : mode.titleEn}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <span
                    className="absolute top-3 start-3 px-3 py-1 rounded-full text-[11px] font-black backdrop-blur-md text-white border border-white/20"
                    style={{ backgroundColor: "rgba(10, 12, 22, 0.72)" }}
                  >
                    {isAr ? mode.badgeAr : mode.badgeEn}
                  </span>
                </div>

                <div className="p-6 space-y-3">
                  <h3 className="text-lg font-black leading-snug">
                    {isAr ? mode.titleAr : mode.titleEn}
                  </h3>
                  <p
                    className="text-xs sm:text-sm leading-relaxed"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    {isAr ? mode.descAr : mode.descEn}
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6 flex flex-wrap gap-1.5">
                {(isAr ? mode.tagsAr : mode.tagsEn).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold border"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: "var(--ml-text)",
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ================= 4. HOW IT WORKS + INTERACTIVE MINI-BOARD DEMO ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left/Start: How to Play in 30 Seconds */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2">
              <span
                className="text-xs font-black uppercase tracking-wider"
                style={{ color: "var(--ml-accent)" }}
              >
                {isAr ? "كيف تبدأ في 30 ثانية؟" : "HOW IT WORKS IN 30 SECONDS"}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "بدون تحميل تطبيقات — افتح المتصفح وابدأ اللعب"
                  : "Zero App Downloads — Open Browser & Play"}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "المنشئ فقط يفتح الغرفة بحسابه، أما باقي اللاعبين فيكفيهم مسح الـ QR أو كتابة الكود ليدخلوا من أي جوال سواء بحسابهم أو كضيوف."
                  : "Only the host signs in to create the room — everyone else simply scans the QR code or enters the room code from any phone as an account or guest."}
              </p>
            </div>

            <div className="space-y-3.5">
              {[
                {
                  num: "01",
                  title: isAr
                    ? "اختر اللعبة وخصّص القوانين"
                    : "Pick a Game & Customize Rules",
                  desc: isAr
                    ? "حدّد عدد الفرق، الوقت، وسائل المساعدة، نظام الخصم، أو اللغة (عربي / إنجليزي) بمرونة كاملة."
                    : "Configure teams, round timers, lifelines, penalty rules, and Arabic or English language.",
                },
                {
                  num: "02",
                  title: isAr
                    ? "اعرض الـ QR أو شارك كود الغرفة"
                    : "Display the TV QR or Share the Code",
                  desc: isAr
                    ? "يدخل اللاعبون من جوالاتهم في ثوانٍ بأسمائهم وشخصياتهم، وتتحول الشاشة الرئيسية لعرض حي."
                    : "Players join from their phones in seconds with avatars, turning the big screen into a live studio.",
                },
                {
                  num: "03",
                  title: isAr
                    ? "تنافسوا لحظياً وتابعوا سجل ألعابكم"
                    : "Compete Live & Track Every Match",
                  desc: isAr
                    ? "تزامن فوري للنقاط والمؤقت، حفظ تلقائي لمبارياتك، ومنع تكرار الأسئلة التي لعبتها سابقاً."
                    : "Instant score & timer sync, saved match history, and automatic prevention of repeat trivia questions.",
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="ml-card p-4 flex items-start gap-4"
                >
                  <span
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-sm font-black shrink-0"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                      color: "var(--ml-primary)",
                    }}
                  >
                    {step.num}
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-black text-sm sm:text-base">
                      {step.title}
                    </h3>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right/End: Interactive Live Board Mini-Demo */}
          <div className="lg:col-span-6">
            <div
              className="relative rounded-3xl p-5 sm:p-6 border-2 shadow-2xl space-y-5"
              style={{
                background:
                  "linear-gradient(155deg, color-mix(in srgb, var(--ml-surface) 92%, var(--ml-primary) 8%), var(--ml-bg-elevated))",
                borderColor:
                  "color-mix(in srgb, var(--ml-primary) 50%, var(--ml-border))",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-extrabold">
                  <span
                    className="w-2.5 h-2.5 rounded-full ml-spark-pulse"
                    style={{ backgroundColor: "var(--ml-success)" }}
                  />
                  {isAr ? "جرّب لوحة الأسئلة (100–800) مباشرة!" : "Try the Live 100–800 Board!"}
                </span>
                <div
                  className="px-3.5 py-1 rounded-full text-xs font-black flex items-center gap-1.5"
                  style={{
                    backgroundColor: "var(--ml-surface)",
                    border: "1px solid var(--ml-border)",
                    color: "var(--ml-accent)",
                  }}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {isAr ? "نقاطك:" : "Score:"} {demoScore}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {DEMO_TILES.map((tile) => {
                  const isActive = activeDemo.pts === tile.pts;
                  const isSolved = solvedPts.includes(tile.pts);
                  return (
                    <button
                      key={tile.pts}
                      type="button"
                      onClick={() => handleSelectDemo(tile)}
                      className="py-3 rounded-xl font-black text-sm sm:text-base border-2 transition-all cursor-pointer hover:scale-105 active:scale-95"
                      style={{
                        backgroundColor: isActive
                          ? "var(--ml-primary)"
                          : isSolved
                            ? "color-mix(in srgb, var(--ml-success) 18%, transparent)"
                            : "var(--ml-surface)",
                        borderColor: isActive
                          ? "var(--ml-primary)"
                          : isSolved
                            ? "var(--ml-success)"
                            : "var(--ml-border)",
                        color: isActive
                          ? "var(--ml-primary-fg)"
                          : isSolved
                            ? "var(--ml-success)"
                            : "var(--ml-text)",
                      }}
                    >
                      {tile.pts}
                    </button>
                  );
                })}
              </div>

              <div
                key={activeDemo.pts}
                className="ml-pop-in rounded-2xl p-5 border space-y-4 min-h-[190px] flex flex-col justify-between"
                style={{
                  backgroundColor: "var(--ml-surface)",
                  borderColor: "var(--ml-border)",
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span
                    className="px-2.5 py-1 rounded-lg font-extrabold"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                      color: "var(--ml-primary)",
                    }}
                  >
                    {isAr ? activeDemo.catAr : activeDemo.catEn}
                  </span>
                  <span className="font-black" style={{ color: "var(--ml-accent)" }}>
                    {activeDemo.pts} {isAr ? "نقطة" : "PTS"}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-black text-center leading-snug">
                  {isAr ? activeDemo.qAr : activeDemo.qEn}
                </h3>

                {demoRevealed ? (
                  <div
                    className="ml-pop-in p-3 rounded-xl text-center font-black text-base border flex items-center justify-center gap-2"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-success) 15%, transparent)",
                      borderColor: "var(--ml-success)",
                      color: "var(--ml-success)",
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isAr ? activeDemo.aAr : activeDemo.aEn}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleClaimDemo}
                    className="ml-btn-primary w-full py-2.5 text-sm cursor-pointer"
                  >
                    {isAr ? "اكشف الإجابة واكسب النقاط" : "Reveal Answer & Claim Points"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 5. 10 STRATEGIC LIFELINES ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-black mb-2">
            {t.home.lifelinesTitle}
          </h2>
          <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
            {t.home.lifelinesSub}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {LIFELINE_LIST.map((lf) => (
            <div key={lf.id} className="ml-card-game p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                    color: "var(--ml-primary)",
                  }}
                >
                  {LIFELINE_ICONS[lf.id]}
                </span>
                <span
                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    color: "var(--ml-text-muted)",
                  }}
                >
                  {lf.timing === "BEFORE_QUESTION"
                    ? t.home.timingBefore
                    : lf.timing === "BOTH"
                      ? t.home.timingBoth
                      : t.home.timingDuring}
                </span>
              </div>

              <h3 className="font-extrabold text-sm">
                {isAr ? lf.nameAr : lf.nameEn}
              </h3>
              <p
                className="text-xs leading-relaxed flex-1"
                style={{ color: "var(--ml-text-muted)" }}
              >
                {isAr ? lf.descriptionAr : lf.descriptionEn}
              </p>

              {lf.requiresTimer && (
                <div
                  className="text-[10px] font-bold flex items-center gap-1 pt-1"
                  style={{ color: "var(--ml-accent)" }}
                >
                  <Clock className="w-3 h-3" />
                  {t.home.requiresTimer}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ================= 6. VERIFIED CATEGORIES WITH ARTWORK + COMMUNITY CTA ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-20 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black">
              {t.home.categoriesTitle}
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--ml-text-muted)" }}>
              {t.home.categoriesSub}
            </p>
          </div>
          <Link
            href="/categories"
            className="ml-btn-secondary px-5 py-2.5 text-sm inline-flex items-center gap-2"
          >
            {isAr ? "تصفح كل الفئات" : "Browse All Categories"}
            <Arrow className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories
            .flatMap((m) => m.subCategories)
            .slice(0, 8)
            .map((sub) => {
              const cover = resolveMediaUrl(
                sub.imageUrl || CATEGORY_COVER_BY_SLUG[sub.slug]
              );
              return (
                <Link
                  key={sub.id}
                  href="/categories"
                  className="ml-card-game overflow-hidden group flex flex-col"
                >
                  {cover && (() => {
                    const isLogoPng = cover.toLowerCase().endsWith(".png");
                    return (
                      <div
                        className={`relative aspect-[16/9] w-full overflow-hidden ${
                          isLogoPng
                            ? "bg-gradient-to-br from-slate-100 via-white to-slate-200"
                            : "bg-black/30"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cover}
                          alt={isAr ? sub.nameAr : sub.nameEn}
                          className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                            isLogoPng ? "object-contain p-4" : "object-cover"
                          }`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <span
                          className="absolute top-2.5 end-2.5 text-[11px] font-black px-2.5 py-0.5 rounded-lg backdrop-blur-md"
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
                      </div>
                    );
                  })()}
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm">
                      {isAr ? sub.nameAr : sub.nameEn}
                    </span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: "var(--ml-bg-elevated)",
                        color: sub.isCommunity
                          ? "var(--ml-accent)"
                          : "var(--ml-success)",
                      }}
                    >
                      {sub.isCommunity
                        ? isAr
                          ? "مجتمع موثّق"
                          : "Community"
                        : isAr
                          ? "رسمية"
                          : "Official"}
                    </span>
                  </div>
                </Link>
              );
            })}
        </div>

        {/* Community Creator Banner */}
        <div
          className="ml-card p-7 flex flex-col md:flex-row items-center justify-between gap-5 border-2"
          style={{
            borderColor:
              "color-mix(in srgb, var(--ml-accent) 50%, var(--ml-border))",
          }}
        >
          <div className="space-y-1.5 text-center md:text-start">
            <h3 className="text-xl font-black flex items-center justify-center md:justify-start gap-2">
              <Award className="w-6 h-6" style={{ color: "var(--ml-accent)" }} />
              {isAr
                ? "شارك بأسئلتك واصنع فئة جديدة واكسب رصيد ألعاب مجانية!"
                : "Author New Categories or Questions & Earn Free Game Credits!"}
            </h3>
            <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "اكتب فئة كاملة من 12 سؤالاً أو أضف أسئلة للفئات الحالية — بعد تدقيق واعتماد الإدارة وتعيين الغلاف المناسب تُضاف للبنك وتكسب مكافأتك."
                : "Submit a 12-question category or contribute to existing ones — once reviewed and approved by our Admins, it goes live and unlocks your reward."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/community"
              className="ml-btn-primary px-6 py-3 text-sm"
            >
              {isAr ? "ساهم بالأسئلة الآن" : "Contribute Now"}
            </Link>
            <Link
              href="/join"
              className="ml-btn-secondary px-5 py-3 text-sm inline-flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" />
              {isAr ? "انضم لغرفة" : "Join a Room"}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
