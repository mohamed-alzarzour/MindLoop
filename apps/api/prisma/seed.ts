import "dotenv/config";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  UserRole,
  Language,
  ThemeId,
  ColorMode,
  QuestionStatus,
  QuestionSource,
  MediaType,
  CreditTxType,
} from "@prisma/client";

import { EXTRA_STARTER_QUESTIONS } from "./starter-questions.js";

const prisma = new PrismaClient();

function hashQuestion(lang: string, subSlug: string, text: string): string {
  return crypto
    .createHash("sha256")
    .update(`${lang}:${subSlug}:${text.trim().toLowerCase()}`)
    .digest("hex");
}

async function main() {
  console.log("🌱 Seeding MindLoop v2 database...\n");

  const defaultPasswordHash = await bcrypt.hash("MindLoop@2026", 10);

  // ============================================================
  // 1. STAFF & DEMO ACCOUNTS
  // ============================================================
  const superAdmin = await prisma.user.upsert({
    where: { email: "superadmin@mindloop.app" },
    update: { avatarUrl: "/images/avatars/lion.svg", emailVerified: true },
    create: {
      email: "superadmin@mindloop.app",
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      firstName: "محمد",
      lastName: "المدير العام",
      phoneCountryCode: "+965",
      avatarUrl: "/images/avatars/lion.svg",
      role: UserRole.SUPER_ADMIN,
      preferredLang: Language.AR,
      preferredTheme: ThemeId.STUDIO_CRIMSON,
      preferredMode: ColorMode.DARK,
      wallet: { create: { gameCredits: 999 } },
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@mindloop.app" },
    update: { avatarUrl: "/images/avatars/owl.svg", emailVerified: true },
    create: {
      email: "admin@mindloop.app",
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      firstName: "سارة",
      lastName: "الأدمن",
      phoneCountryCode: "+965",
      avatarUrl: "/images/avatars/owl.svg",
      role: UserRole.ADMIN,
      preferredLang: Language.AR,
      preferredTheme: ThemeId.ROYAL_OASIS,
      preferredMode: ColorMode.DARK,
      createdById: superAdmin.id,
      wallet: { create: { gameCredits: 100 } },
    },
  });

  const demoPlayer = await prisma.user.upsert({
    where: { email: "player@mindloop.app" },
    update: { avatarUrl: "/images/avatars/falcon.svg", emailVerified: true },
    create: {
      email: "player@mindloop.app",
      emailVerified: true,
      passwordHash: defaultPasswordHash,
      firstName: "أحمد",
      lastName: "اللاعب",
      phoneCountryCode: "+965",
      phoneNumber: "55501234",
      phoneVerified: true,
      avatarUrl: "/images/avatars/falcon.svg",
      role: UserRole.PLAYER,
      preferredLang: Language.AR,
      preferredTheme: ThemeId.STUDIO_CRIMSON,
      preferredMode: ColorMode.DARK,
      wallet: { create: { gameCredits: 5 } },
    },
  });

  const existingGrant = await prisma.creditTransaction.findFirst({
    where: { userId: demoPlayer.id, type: CreditTxType.GRANT },
  });
  if (!existingGrant) {
    await prisma.creditTransaction.create({
      data: {
        userId: demoPlayer.id,
        type: CreditTxType.GRANT,
        delta: 5,
        balanceAfter: 5,
        reason: "Starter welcome game credits",
        performedById: superAdmin.id,
      },
    });
  }

  console.log("  ✓ Seeded accounts (superadmin, admin, support, player) — password: MindLoop@2026");

  // ============================================================
  // 2. STARTER PACKAGES (Commercial Ready)
  // ============================================================
  const packages = [
    {
      slug: "starter-pack",
      nameAr: "باقة السهرة الواحدة",
      nameEn: "Single Night Pack",
      descriptionAr: "رصيد لعبتين كاملتين مع جميع الفئات الأساسية",
      descriptionEn: "2 full game sessions across all standard categories",
      gameCredits: 2,
      priceCents: 1500,
      currency: "KWD",
      sortOrder: 1,
    },
    {
      slug: "friends-pack",
      nameAr: "باقة الشلة (6 ألعاب)",
      nameEn: "Friends Pack (6 Games)",
      descriptionAr: "الأكثر طلباً لسهرات الشباب والعائلة — توفير 30%",
      descriptionEn: "Most popular for gatherings and family nights — save 30%",
      gameCredits: 6,
      priceCents: 3500,
      currency: "KWD",
      sortOrder: 2,
    },
    {
      slug: "majlis-pro",
      nameAr: "باقة الديوانية (15 لعبة)",
      nameEn: "Diwaniya Pro (15 Games)",
      descriptionAr: "15 لعبة كاملة مع أولوية الفئات المميزة والتحديثات",
      descriptionEn: "15 full games with priority access to featured packs",
      gameCredits: 15,
      priceCents: 7000,
      currency: "KWD",
      sortOrder: 3,
    },
  ];

  for (const pkg of packages) {
    await prisma.package.upsert({
      where: { slug: pkg.slug },
      update: pkg,
      create: pkg,
    });
  }
  console.log(`  ✓ Seeded ${packages.length} credit packages`);

  // ============================================================
  // 3. MAIN & SUB CATEGORIES (Bilingual AR / EN)
  // ============================================================
  const taxonomy = [
    {
      slug: "sports",
      nameAr: "الرياضة",
      nameEn: "Sports",
      icon: "Trophy",
      sortOrder: 1,
      subs: [
        {
          slug: "world-football",
          nameAr: "كرة القدم العالمية",
          nameEn: "World Football",
          descriptionAr: "كأس العالم، دوري الأبطال، وأساطير الكرة",
          descriptionEn: "World Cup, Champions League, and football legends",
          imageUrl: "/images/categories/world-football.jpg",
        },
        {
          slug: "arab-sports",
          nameAr: "الرياضة العربية",
          nameEn: "Arab Sports",
          descriptionAr: "بطولات الخليج والعرب وإنجازات الأبطال العرب",
          descriptionEn: "Gulf Cup, Arab championships, and regional icons",
          imageUrl: "/images/categories/arab-sports.svg",
        },
      ],
    },
    {
      slug: "history-geo",
      nameAr: "التاريخ والجغرافيا",
      nameEn: "History & Geography",
      icon: "Globe",
      sortOrder: 2,
      subs: [
        {
          slug: "world-history",
          nameAr: "تاريخ العالم",
          nameEn: "World History",
          descriptionAr: "حضارات، معارك، وشخصيات غيّرت التاريخ",
          descriptionEn: "Civilizations, milestones, and historical figures",
          imageUrl: "/images/categories/world-history.jpg",
        },
        {
          slug: "capitals-flags",
          nameAr: "دول وعواصم",
          nameEn: "Countries & Capitals",
          descriptionAr: "عواصم، معالم، وحدود جغرافية حول العالم",
          descriptionEn: "Capitals, landmarks, and world geography",
          imageUrl: "/images/categories/capitals-flags.jpg",
        },
      ],
    },
    {
      slug: "islamic",
      nameAr: "الإسلامية",
      nameEn: "Islamic Culture",
      icon: "MoonStar",
      sortOrder: 3,
      subs: [
        {
          slug: "seerah-sahaba",
          nameAr: "السيرة والصحابة",
          nameEn: "Seerah & Companions",
          descriptionAr: "أحداث السيرة النبوية ومواقف الصحابة الكرام",
          descriptionEn: "Prophetic biography and stories of the Companions",
          imageUrl: "/images/categories/seerah-sahaba.svg",
        },
      ],
    },
    {
      slug: "science-nature",
      nameAr: "العلوم والطبيعة",
      nameEn: "Science & Nature",
      icon: "Atom",
      sortOrder: 4,
      subs: [
        {
          slug: "animals-wildlife",
          nameAr: "الحيوانات",
          nameEn: "Animals & Wildlife",
          descriptionAr: "عجائب عالم الحيوان والطبيعة البرية",
          descriptionEn: "Wonders of wildlife and the animal kingdom",
          imageUrl: "/images/categories/animals-wildlife.svg",
        },
        {
          slug: "space-science",
          nameAr: "الفضاء والعلوم",
          nameEn: "Space & Science",
          descriptionAr: "الكواكب، الفيزياء، وجسم الإنسان",
          descriptionEn: "Planets, physics, chemistry, and human biology",
          imageUrl: "/images/categories/space-science.jpg",
        },
      ],
    },
    {
      slug: "entertainment",
      nameAr: "ترفيه وترند",
      nameEn: "Entertainment & Trend",
      icon: "Clapperboard",
      sortOrder: 5,
      subs: [
        {
          slug: "trend-pop",
          nameAr: "ترند ومنوعات",
          nameEn: "Trend & Pop Culture",
          descriptionAr: "مسلسلات، أفلام، وأشهر الترندات",
          descriptionEn: "Series, movies, music, and viral trends",
          imageUrl: "/images/categories/trend-pop.svg",
        },
        {
          slug: "general-knowledge",
          nameAr: "معلومات عامة",
          nameEn: "General Knowledge",
          descriptionAr: "ثقافة عامة متنوعة تناسب كل الأعمار",
          descriptionEn: "Broad cultural trivia for everyone",
          imageUrl: "/images/categories/general-knowledge.jpg",
        },
      ],
    },
  ];

  const subCatMap = new Map<string, string>();
  for (const main of taxonomy) {
    const createdMain = await prisma.mainCategory.upsert({
      where: { slug: main.slug },
      update: { nameAr: main.nameAr, nameEn: main.nameEn, icon: main.icon, sortOrder: main.sortOrder },
      create: {
        slug: main.slug,
        nameAr: main.nameAr,
        nameEn: main.nameEn,
        icon: main.icon,
        sortOrder: main.sortOrder,
      },
    });

    for (let i = 0; i < main.subs.length; i++) {
      const sub = main.subs[i];
      const createdSub = await prisma.subCategory.upsert({
        where: { slug: sub.slug },
        update: {
          mainCategoryId: createdMain.id,
          nameAr: sub.nameAr,
          nameEn: sub.nameEn,
          descriptionAr: sub.descriptionAr,
          descriptionEn: sub.descriptionEn,
          imageUrl: sub.imageUrl,
          sortOrder: i + 1,
        },
        create: {
          mainCategoryId: createdMain.id,
          slug: sub.slug,
          nameAr: sub.nameAr,
          nameEn: sub.nameEn,
          descriptionAr: sub.descriptionAr,
          descriptionEn: sub.descriptionEn,
          imageUrl: sub.imageUrl,
          sortOrder: i + 1,
        },
      });
      subCatMap.set(sub.slug, createdSub.id);
    }
  }
  console.log(`  ✓ Seeded ${taxonomy.length} main categories and ${subCatMap.size} sub-categories`);

  // ============================================================
  // 4. VERIFIED BILINGUAL STARTER QUESTIONS (100/200/400/600)
  // ============================================================
  const starterQuestions: Array<{
    subSlug: string;
    language: Language;
    pointsTier: number;
    questionText: string;
    answerText: string;
    answerExplanation: string;
    choices: string[];
    correctChoiceIndex: number;
    acceptedAnswers: string[];
    hint: string;
    sourceUrl: string;
  }> = [
    // --- General Knowledge AR ---
    {
      subSlug: "general-knowledge",
      language: Language.AR,
      pointsTier: 100,
      questionText: "ما هي أكبر قارة في العالم من حيث المساحة؟",
      answerText: "قارة آسيا",
      answerExplanation: "تغطي آسيا نحو 30% من مساحة اليابسة على كوكب الأرض.",
      choices: ["إفريقيا", "آسيا", "أوروبا", "أمريكا الشمالية"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["آسيا", "اسيا", "قارة آسيا", "قارة اسيا"],
      hint: "تضم الصين والهند ومعظم دول الشرق الأوسط.",
      sourceUrl: "https://en.wikipedia.org/wiki/Asia",
    },
    {
      subSlug: "general-knowledge",
      language: Language.AR,
      pointsTier: 200,
      questionText: "ما هو الغاز الذي تمتصه النباتات أثناء عملية البناء الضوئي؟",
      answerText: "ثاني أكسيد الكربون",
      answerExplanation: "تستخدم النباتات ثاني أكسيد الكربون والماء وضوء الشمس لإنتاج الأكسجين والغذاء.",
      choices: ["الأكسجين", "النيتروجين", "ثاني أكسيد الكربون", "الهيدروجين"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["ثاني أكسيد الكربون", "ثاني اكسيد الكربون", "CO2"],
      hint: "رمزه الكيميائي يتكوّن من الكربون وذرتي أكسجين.",
      sourceUrl: "https://en.wikipedia.org/wiki/Photosynthesis",
    },
    {
      subSlug: "general-knowledge",
      language: Language.AR,
      pointsTier: 400,
      questionText: "ما هي اللغة الرسمية في البرازيل؟",
      answerText: "البرتغالية",
      answerExplanation: "البرازيل هي أكبر دولة ناطقة بالبرتغالية في العالم وأمريكا الجنوبية.",
      choices: ["الإسبانية", "البرتغالية", "الفرنسية", "الإيطالية"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["البرتغالية", "برتغالية", "اللغة البرتغالية"],
      hint: "ليست الإسبانية رغم وقوعها في أمريكا اللاتينية!",
      sourceUrl: "https://en.wikipedia.org/wiki/Brazil",
    },
    {
      subSlug: "general-knowledge",
      language: Language.AR,
      pointsTier: 600,
      questionText: "في أي عام تأسست منظمة الأمم المتحدة رسمياً؟",
      answerText: "1945",
      answerExplanation: "تأسست الأمم المتحدة في 24 أكتوبر 1945 بعد نهاية الحرب العالمية الثانية.",
      choices: ["1939", "1945", "1948", "1952"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["1945", "١٩٤٥"],
      hint: "مباشرة في السنة التي انتهت فيها الحرب العالمية الثانية.",
      sourceUrl: "https://en.wikipedia.org/wiki/United_Nations",
    },
    // --- World Football AR ---
    {
      subSlug: "world-football",
      language: Language.AR,
      pointsTier: 100,
      questionText: "ما هو المنتخب الأكثر فوزاً ببطولة كأس العالم لكرة القدم؟",
      answerText: "البرازيل (5 ألقاب)",
      answerExplanation: "فازت البرازيل بكأس العالم أعوام 1958، 1962، 1970، 1994، و2002.",
      choices: ["ألمانيا", "إيطاليا", "البرازيل", "الأرجنتين"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["البرازيل", "برازيل"],
      hint: "يُلقب منتخبها بـ السيليساو ويلعب بالقميص الأصفر.",
      sourceUrl: "https://en.wikipedia.org/wiki/FIFA_World_Cup",
    },
    {
      subSlug: "world-football",
      language: Language.AR,
      pointsTier: 200,
      questionText: "أين أقيمت أول بطولة لكأس العالم لكرة القدم عام 1930؟",
      answerText: "أوروغواي",
      answerExplanation: "استضافت أوروغواي النسخة الأولى وتوّجت بلقبها بعد الفوز على الأرجنتين.",
      choices: ["البرازيل", "إيطاليا", "أوروغواي", "فرنسا"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["أوروغواي", "اوروغواي", "الأوروغواي"],
      hint: "دولة في أمريكا الجنوبية عاصمتها مونتيفيديو.",
      sourceUrl: "https://en.wikipedia.org/wiki/1930_FIFA_World_Cup",
    },
    {
      subSlug: "world-football",
      language: Language.AR,
      pointsTier: 400,
      questionText: "من هو الهداف التاريخي لبطولة كأس العالم للرجال؟",
      answerText: "ميروسلاف كلوزه",
      answerExplanation: "سجل الألماني ميروسلاف كلوزه 16 هدفاً في 4 نسخ متتالية من كأس العالم.",
      choices: ["رونالدو الظاهرة", "ميروسلاف كلوزه", "ليونيل ميسي", "كيليان مبابي"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["ميروسلاف كلوزه", "كلوزه", "كلوزة"],
      hint: "مهاجم ألماني سجل 16 هدفاً في المونديال.",
      sourceUrl: "https://en.wikipedia.org/wiki/Miroslav_Klose",
    },
    {
      subSlug: "world-football",
      language: Language.AR,
      pointsTier: 600,
      questionText: "ما هو النادي الإنجليزي الوحيد الذي أنهى موسم الدوري الإنجليزي الممتاز دون أي خسارة؟",
      answerText: "أرسنال (موسم 2003-2004)",
      answerExplanation: "عُرف فريق أرسنال بقيادة أرسين فينغر بلقب The Invincibles بعد 38 مباراة دون هزيمة.",
      choices: ["مانشستر يونايتد", "ليفربول", "أرسنال", "تشيلسي"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["أرسنال", "ارسنال", "الأرسنال"],
      hint: "نادي لندني يُعرف بـ المدفعجية.",
      sourceUrl: "https://en.wikipedia.org/wiki/The_Invincibles_(football)",
    },
    // --- Animals AR ---
    {
      subSlug: "animals-wildlife",
      language: Language.AR,
      pointsTier: 100,
      questionText: "ما هو أسرع حيوان بري في العالم؟",
      answerText: "الفهد (الشيتا)",
      answerExplanation: "تصل سرعة الفهد الصياد إلى أكثر من 100 كم/ساعة لمسافات قصيرة.",
      choices: ["الأسد", "الفهد", "الغزال", "النمر"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["الفهد", "فهد", "الشيتا"],
      hint: "يمتاز بخطين سوداوين يشبهان الدموع تحت عينيه.",
      sourceUrl: "https://en.wikipedia.org/wiki/Cheetah",
    },
    {
      subSlug: "animals-wildlife",
      language: Language.AR,
      pointsTier: 200,
      questionText: "كم عدد قلوب الأخطبوط؟",
      answerText: "3 قلوب",
      answerExplanation: "يمتلك الأخطبوط قلبين لضخ الدم عبر الخياشيم وقلباً ثالثاً لبقية الجسم.",
      choices: ["قلب واحد", "قلبان", "3 قلوب", "4 قلوب"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["3", "ثلاثة", "3 قلوب", "ثلاث قلوب"],
      hint: "أكثر من قلبين وأقل من أربعة.",
      sourceUrl: "https://en.wikipedia.org/wiki/Octopus",
    },
    {
      subSlug: "animals-wildlife",
      language: Language.AR,
      pointsTier: 400,
      questionText: "ما هو الحيوان الثديي الوحيد القادر على الطيران الحقيقي المستمر؟",
      answerText: "الخفاش",
      answerExplanation: "بينما تنزلق السناجب الطائرة في الهواء، يعد الخفاش الثديي الوحيد الذي يطير فعلياً.",
      choices: ["السنجاب الطائر", "الخفاش", "الليمور", "البطريق"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["الخفاش", "خفاش", "الوطواط"],
      hint: "ينشط ليلاً ويعتمد على تحديد الموقع بالصدى.",
      sourceUrl: "https://en.wikipedia.org/wiki/Bat",
    },
    {
      subSlug: "animals-wildlife",
      language: Language.AR,
      pointsTier: 600,
      questionText: "ما هو الحيوان الذي يتميز بلون دم أزرق بسبب احتوائه على الهيموسيانين النحاسي؟",
      answerText: "سلطعون حدوة الحصان (أو الأخطبوط)",
      answerExplanation: "يستخدم سلطعون حدوة الحصان والأخطبوط النحاس بدلاً من الحديد لنقل الأكسجين مما يجعل الدم أزرق.",
      choices: ["التمساح", "سلطعون حدوة الحصان", "سمك القرش", "فرس النهر"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["سلطعون حدوة الحصان", "الأخطبوط", "الاخطبوط", "الحبار"],
      hint: "كائن بحري قديم جداً يُستخدم دمه في الأبحاث الطبية.",
      sourceUrl: "https://en.wikipedia.org/wiki/Horseshoe_crab",
    },
    // --- Space & Science EN ---
    {
      subSlug: "space-science",
      language: Language.EN,
      pointsTier: 100,
      questionText: "Which planet is known as the Red Planet?",
      answerText: "Mars",
      answerExplanation: "Iron oxide (rust) on Mars's surface gives it its distinctive reddish color.",
      choices: ["Venus", "Mars", "Jupiter", "Mercury"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["Mars"],
      hint: "It is the fourth planet from the Sun.",
      sourceUrl: "https://en.wikipedia.org/wiki/Mars",
    },
    {
      subSlug: "space-science",
      language: Language.EN,
      pointsTier: 200,
      questionText: "What is the chemical symbol for Gold?",
      answerText: "Au",
      answerExplanation: "The symbol Au comes from the Latin word for gold, 'aurum'.",
      choices: ["Ag", "Gd", "Au", "Go"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["Au"],
      hint: "It comes from the Latin word 'aurum'.",
      sourceUrl: "https://en.wikipedia.org/wiki/Gold",
    },
    {
      subSlug: "space-science",
      language: Language.EN,
      pointsTier: 400,
      questionText: "How many bones are in the adult human body?",
      answerText: "206",
      answerExplanation: "Babies are born with around 270 bones, many of which fuse together to form 206 in adulthood.",
      choices: ["186", "206", "226", "256"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["206", "206 bones"],
      hint: "Just slightly above two hundred.",
      sourceUrl: "https://en.wikipedia.org/wiki/Human_skeleton",
    },
    {
      subSlug: "space-science",
      language: Language.EN,
      pointsTier: 600,
      questionText: "What is the largest moon of Saturn?",
      answerText: "Titan",
      answerExplanation: "Titan is larger than the planet Mercury and is the only moon with a dense atmosphere.",
      choices: ["Europa", "Ganymede", "Titan", "Enceladus"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["Titan"],
      hint: "Its name refers to the mythological giants of ancient Greece.",
      sourceUrl: "https://en.wikipedia.org/wiki/Titan_(moon)",
    },
    // --- Countries & Capitals EN ---
    {
      subSlug: "capitals-flags",
      language: Language.EN,
      pointsTier: 100,
      questionText: "What is the capital city of Japan?",
      answerText: "Tokyo",
      answerExplanation: "Tokyo has been Japan's capital since 1868, formerly known as Edo.",
      choices: ["Kyoto", "Osaka", "Tokyo", "Yokohama"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["Tokyo"],
      hint: "Formerly known as Edo.",
      sourceUrl: "https://en.wikipedia.org/wiki/Tokyo",
    },
    {
      subSlug: "capitals-flags",
      language: Language.EN,
      pointsTier: 200,
      questionText: "Which country has Canberra as its capital city?",
      answerText: "Australia",
      answerExplanation: "Canberra was selected as a compromise between Sydney and Melbourne in 1908.",
      choices: ["New Zealand", "Australia", "Canada", "South Africa"],
      correctChoiceIndex: 1,
      acceptedAnswers: ["Australia"],
      hint: "Many people mistakenly guess Sydney or Melbourne.",
      sourceUrl: "https://en.wikipedia.org/wiki/Canberra",
    },
    {
      subSlug: "capitals-flags",
      language: Language.EN,
      pointsTier: 400,
      questionText: "Which river flows through Cairo?",
      answerText: "The Nile",
      answerExplanation: "The Nile flows northward through northeastern Africa into the Mediterranean Sea.",
      choices: ["Tigris", "Euphrates", "Nile", "Jordan"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["Nile", "The Nile", "Nile River"],
      hint: "One of the longest rivers on Earth.",
      sourceUrl: "https://en.wikipedia.org/wiki/Nile",
    },
    {
      subSlug: "capitals-flags",
      language: Language.EN,
      pointsTier: 600,
      questionText: "What is the smallest independent country in the world by area?",
      answerText: "Vatican City",
      answerExplanation: "Vatican City covers just 0.49 square kilometers inside Rome, Italy.",
      choices: ["Monaco", "San Marino", "Vatican City", "Liechtenstein"],
      correctChoiceIndex: 2,
      acceptedAnswers: ["Vatican City", "Vatican", "The Vatican"],
      hint: "It is completely surrounded by the city of Rome.",
      sourceUrl: "https://en.wikipedia.org/wiki/Vatican_City",
    },
  ];

  const allQuestions = [...starterQuestions, ...EXTRA_STARTER_QUESTIONS];
  let insertedCount = 0;
  for (const q of allQuestions) {
    const subCategoryId = subCatMap.get(q.subSlug);
    if (!subCategoryId) continue;

    const contentHash = hashQuestion(q.language, q.subSlug, q.questionText);
    const exists = await prisma.question.findFirst({ where: { contentHash } });
    if (exists) continue;

    await prisma.question.create({
      data: {
        subCategoryId,
        language: q.language,
        pointsTier: q.pointsTier,
        questionText: q.questionText,
        questionMediaType: MediaType.NONE,
        answerText: q.answerText,
        answerExplanation: q.answerExplanation,
        answerMediaType: MediaType.NONE,
        choices: q.choices,
        correctChoiceIndex: q.correctChoiceIndex,
        acceptedAnswers: q.acceptedAnswers,
        hint: q.hint,
        sourceUrl: q.sourceUrl,
        source: QuestionSource.MANUAL,
        status: QuestionStatus.APPROVED,
        factCheckScore: 1.0,
        contentHash,
        createdById: admin.id,
        verifiedById: superAdmin.id,
        verifiedAt: new Date(),
      },
    });
    insertedCount++;
  }

  console.log(`  ✓ Seeded ${insertedCount} verified starter questions (AR & EN)\n`);
  console.log("✅ MindLoop seed complete!");
}

main()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
