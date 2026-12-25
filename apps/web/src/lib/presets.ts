export interface PresetAsset {
  id: string;
  url: string;
  labelAr: string;
  labelEn: string;
}

export const PRESET_AVATARS: PresetAsset[] = [
  { id: "falcon", url: "/images/avatars/falcon.svg", labelAr: "صقر السهرة", labelEn: "Golden Falcon" },
  { id: "astronaut", url: "/images/avatars/astronaut.svg", labelAr: "رائد الفضاء", labelEn: "Space Explorer" },
  { id: "owl", url: "/images/avatars/owl.svg", labelAr: "البومة العبقرية", labelEn: "Genius Owl" },
  { id: "lion", url: "/images/avatars/lion.svg", labelAr: "الأسد الملكي", labelEn: "Royal Lion" },
  { id: "fox", url: "/images/avatars/fox.svg", labelAr: "الثعلب الجيمر", labelEn: "Arcade Fox" },
  { id: "panda", url: "/images/avatars/panda.svg", labelAr: "الباندا الرايق", labelEn: "Cool Panda" },
  { id: "cat", url: "/images/avatars/cat.svg", labelAr: "القط الذكي", labelEn: "Mystic Cat" },
  { id: "robot", url: "/images/avatars/robot.svg", labelAr: "روبوت التحدي", labelEn: "Trivia Bot" },
];

export const PRESET_CATEGORY_COVERS: PresetAsset[] = [
  { id: "world-football", url: "/images/categories/world-football.jpg", labelAr: "كرة القدم", labelEn: "World Football" },
  { id: "arab-sports", url: "/images/categories/arab-sports.svg", labelAr: "الرياضة العربية", labelEn: "Arab Sports" },
  { id: "world-history", url: "/images/categories/world-history.jpg", labelAr: "تاريخ العالم", labelEn: "World History" },
  { id: "capitals-flags", url: "/images/categories/capitals-flags.jpg", labelAr: "دول وعواصم", labelEn: "Countries & Capitals" },
  { id: "seerah-sahaba", url: "/images/categories/seerah-sahaba.svg", labelAr: "السيرة والإسلامية", labelEn: "Islamic Culture" },
  { id: "animals-wildlife", url: "/images/categories/animals-wildlife.svg", labelAr: "الحيوانات", labelEn: "Animals & Wildlife" },
  { id: "space-science", url: "/images/categories/space-science.jpg", labelAr: "الفضاء والعلوم", labelEn: "Space & Science" },
  { id: "trend-pop", url: "/images/categories/trend-pop.svg", labelAr: "ترند ومنوعات", labelEn: "Trend & Pop" },
  { id: "general-knowledge", url: "/images/categories/general-knowledge.jpg", labelAr: "معلومات عامة", labelEn: "General Knowledge" },
];

export const CATEGORY_COVER_BY_SLUG: Record<string, string> = {
  "world-football": "/images/categories/world-football.jpg",
  "arab-sports": "/images/categories/arab-sports.svg",
  "world-history": "/images/categories/world-history.jpg",
  "capitals-flags": "/images/categories/capitals-flags.jpg",
  "seerah-sahaba": "/images/categories/seerah-sahaba.svg",
  "animals-wildlife": "/images/categories/animals-wildlife.svg",
  "space-science": "/images/categories/space-science.jpg",
  "trend-pop": "/images/categories/trend-pop.svg",
  "general-knowledge": "/images/categories/general-knowledge.jpg",
};
