import type { SpyLoopCategoryId } from "@mindloop/shared";

export interface SpyWordCategoryPack {
  id: SpyLoopCategoryId;
  emoji: string;
  nameAr: string;
  nameEn: string;
  wordsAr: string[];
  wordsEn: string[];
}

export const SPY_WORD_PACKS: SpyWordCategoryPack[] = [
  {
    id: "food",
    emoji: "🍔",
    nameAr: "أكلات ومشروبات",
    nameEn: "Food & Drinks",
    wordsAr: [
      "شاورما",
      "كبسة",
      "بيتزا",
      "فلافل",
      "سوشي",
      "منسف",
      "كشري",
      "برغر",
      "كنافة",
      "بقلاوة",
      "مقلوبة",
      "ورق عنب",
      "ملوخية",
      "قهوة عربية",
      "آيس كريم",
      "بطاطس مقلية",
    ],
    wordsEn: [
      "Shawarma",
      "Pizza",
      "Sushi",
      "Burger",
      "Falafel",
      "Tacos",
      "Pasta",
      "Ramen",
      "Ice Cream",
      "Pancakes",
      "Croissant",
      "Steak",
      "Fried Chicken",
      "Donuts",
      "Espresso",
      "French Fries",
    ],
  },
  {
    id: "animals",
    emoji: "🦁",
    nameAr: "حيوانات",
    nameEn: "Animals",
    wordsAr: [
      "أسد",
      "دلفين",
      "بطريق",
      "زرافة",
      "كنغر",
      "أخطبوط",
      "جمل",
      "صقر",
      "باندا",
      "تمساح",
      "فيل",
      "ثعلب",
      "بومة",
      "طاووس",
      "سلحفاة",
      "فهد",
    ],
    wordsEn: [
      "Lion",
      "Dolphin",
      "Penguin",
      "Giraffe",
      "Kangaroo",
      "Octopus",
      "Camel",
      "Falcon",
      "Panda",
      "Crocodile",
      "Elephant",
      "Fox",
      "Owl",
      "Peacock",
      "Turtle",
      "Cheetah",
    ],
  },
  {
    id: "places",
    emoji: "🏖️",
    nameAr: "أماكن ومعالم",
    nameEn: "Places & Venues",
    wordsAr: [
      "المطار",
      "المستشفى",
      "السينما",
      "المكتبة",
      "الشاطئ",
      "الملاهي",
      "الملعب",
      "المطعم",
      "المتحف",
      "محطة القطار",
      "المدرسة",
      "الفندق",
      "النادي الرياضي",
      "السوبرماركت",
      "حديقة الحيوان",
      "المقهى",
    ],
    wordsEn: [
      "Airport",
      "Hospital",
      "Cinema",
      "Library",
      "Beach",
      "Theme Park",
      "Stadium",
      "Restaurant",
      "Museum",
      "Train Station",
      "School",
      "Hotel",
      "Gym",
      "Supermarket",
      "Zoo",
      "Coffee Shop",
    ],
  },
  {
    id: "objects",
    emoji: "📱",
    nameAr: "أشياء يومية",
    nameEn: "Everyday Objects",
    wordsAr: [
      "نظارة شمسية",
      "سماعة رأس",
      "مظلة",
      "ساعة يد",
      "مفتاح",
      "مرآة",
      "وسادة",
      "شاحن جوال",
      "حقيبة ظهر",
      "كاميرا",
      "مصباح",
      "دراجة هوائية",
      "عطر",
      "مقلاة",
      "جواز سفر",
      "مكيف هواء",
    ],
    wordsEn: [
      "Sunglasses",
      "Headphones",
      "Umbrella",
      "Wristwatch",
      "House Key",
      "Mirror",
      "Pillow",
      "Phone Charger",
      "Backpack",
      "Camera",
      "Flashlight",
      "Bicycle",
      "Perfume",
      "Frying Pan",
      "Passport",
      "Toothbrush",
    ],
  },
  {
    id: "sports",
    emoji: "⚽",
    nameAr: "رياضات وألعاب",
    nameEn: "Sports & Games",
    wordsAr: [
      "كرة القدم",
      "كرة السلة",
      "التنس",
      "السباحة",
      "الملاكمة",
      "الشطرنج",
      "البولينغ",
      "ركوب الخيل",
      "التزلج",
      "الكاراتيه",
      "الكرة الطائرة",
      "تنس الطاولة",
      "الغولف",
      "رفع الأثقال",
      "الرماية",
      "سباق السيارات",
    ],
    wordsEn: [
      "Football",
      "Basketball",
      "Tennis",
      "Swimming",
      "Boxing",
      "Chess",
      "Bowling",
      "Horse Riding",
      "Skiing",
      "Karate",
      "Volleyball",
      "Table Tennis",
      "Golf",
      "Weightlifting",
      "Archery",
      "Formula Racing",
    ],
  },
  {
    id: "countries",
    emoji: "🌍",
    nameAr: "دول ومدن",
    nameEn: "Countries & Cities",
    wordsAr: [
      "اليابان",
      "مصر",
      "السعودية",
      "إيطاليا",
      "البرازيل",
      "المغرب",
      "فرنسا",
      "تركيا",
      "الإمارات",
      "إسبانيا",
      "كندا",
      "سويسرا",
      "الأردن",
      "كوريا الجنوبية",
      "أستراليا",
      "اليونان",
    ],
    wordsEn: [
      "Japan",
      "Egypt",
      "Saudi Arabia",
      "Italy",
      "Brazil",
      "Morocco",
      "France",
      "Turkey",
      "UAE",
      "Spain",
      "Canada",
      "Switzerland",
      "Jordan",
      "South Korea",
      "Australia",
      "Greece",
    ],
  },
  {
    id: "jobs",
    emoji: "👨‍⚕️",
    nameAr: "مهن ووظائف",
    nameEn: "Jobs & Professions",
    wordsAr: [
      "طيار",
      "طبيب أسنان",
      "طاهٍ (شيف)",
      "رجل إطفاء",
      "رائد فضاء",
      "مبرمج",
      "محامٍ",
      "معلم",
      "مصور فوتوغرافي",
      "مهندس معماري",
      "شرطي",
      "مذيع أخبار",
      "ميكانيكي",
      "حلاق",
      "لاعب كرة محترف",
      "عالم آثار",
    ],
    wordsEn: [
      "Pilot",
      "Dentist",
      "Chef",
      "Firefighter",
      "Astronaut",
      "Software Engineer",
      "Lawyer",
      "Teacher",
      "Photographer",
      "Architect",
      "Police Officer",
      "News Anchor",
      "Mechanic",
      "Barber",
      "Pro Athlete",
      "Archaeologist",
    ],
  },
];

export interface PickedSpyRoundWord {
  categoryId: SpyLoopCategoryId;
  categoryEmoji: string;
  categoryName: string;
  secretWord: string;
  guessChoices: string[]; // 8 shuffled words from the same category, including secretWord!
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickSpyRoundWord(params: {
  language: "AR" | "EN";
  categoryId: "ALL" | SpyLoopCategoryId;
  usedWords: Set<string>;
}): PickedSpyRoundWord {
  const pack =
    params.categoryId === "ALL"
      ? SPY_WORD_PACKS[Math.floor(Math.random() * SPY_WORD_PACKS.length)]
      : SPY_WORD_PACKS.find((p) => p.id === params.categoryId) ||
        SPY_WORD_PACKS[0];

  const pool = params.language === "AR" ? pack.wordsAr : pack.wordsEn;
  let unused = pool.filter((w) => !params.usedWords.has(w));
  if (unused.length === 0) {
    for (const w of pool) params.usedWords.delete(w);
    unused = [...pool];
  }

  const secretWord = unused[Math.floor(Math.random() * unused.length)];
  params.usedWords.add(secretWord);

  const decoys = shuffle(pool.filter((w) => w !== secretWord)).slice(0, 7);
  const guessChoices = shuffle([secretWord, ...decoys]);

  return {
    categoryId: pack.id,
    categoryEmoji: pack.emoji,
    categoryName: params.language === "AR" ? pack.nameAr : pack.nameEn,
    secretWord,
    guessChoices,
  };
}
