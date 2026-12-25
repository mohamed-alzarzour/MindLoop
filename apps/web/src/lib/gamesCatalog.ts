export interface MindLoopGameMeta {
  id:
    | "trivia-board"
    | "letter-rush"
    | "hex-letters"
    | "codenames"
    | "bluff-loop"
    | "millionaire"
    | "spy-loop"
    | "top-ten-auction";
  href: string;
  image: string;
  accentColor: string;
  badgeAr: string;
  badgeEn: string;
  playersAr: string;
  playersEn: string;
  titleAr: string;
  titleEn: string;
  taglineAr: string;
  taglineEn: string;
  descriptionAr: string;
  descriptionEn: string;
  highlightsAr: string[];
  highlightsEn: string[];
  ctaAr: string;
  ctaEn: string;
}

export const MINDLOOP_GAMES: MindLoopGameMeta[] = [
  {
    id: "trivia-board",
    href: "/play",
    image: "/images/games/trivia-board.jpg",
    accentColor: "#F59E0B",
    badgeAr: "اللعبة الرئيسية",
    badgeEn: "FLAGSHIP",
    playersAr: "2–6 فرق • شاشة أو QR أو أونلاين",
    playersEn: "2–6 Teams • TV, QR or Online",
    titleAr: "تحدي الفئات (100–800)",
    titleEn: "Trivia Board (100–800)",
    taglineAr: "لوحة الأسئلة الثقافية الاحترافية بـ 10 وسائل مساعدة",
    taglineEn: "Strategic team trivia with 10 tactical lifelines",
    descriptionAr:
      "كل فريق يختار فئاته المفضلة من 100 حتى 800 نقطة مع 10 وسائل مساعدة مثل الحفرة ودرع الحماية ودبل النقاط قبل فتح السؤال، بوضع الشاشة الواحدة أو جوال لكل فريق عبر QR أو أونلاين.",
    descriptionEn:
      "Draft categories across 100 to 800 point tiers with 10 strategic lifelines including The Pit, Shield, and Pre-Question 2x — playable on one screen, Team QR phones, or remote online.",
    highlightsAr: ["100–800 نقطة", "10 وسائل مساعدة", "صور وصوت وفيديو"],
    highlightsEn: ["100–800 PTS", "10 Lifelines", "Image, Audio & Video"],
    ctaAr: "ابدأ لعبة الفئات",
    ctaEn: "Play Trivia Board",
  },
  {
    id: "letter-rush",
    href: "/arcade/letter-rush",
    image: "/images/games/letter-rush.jpg",
    accentColor: "#F97316",
    badgeAr: "الأكثر حماساً",
    badgeEn: "FAN FAVORITE",
    playersAr: "2–12 لاعب • QR واحد",
    playersEn: "2–12 Players • Single QR",
    titleAr: "سباق الحروف (إنسان حيوان)",
    titleEn: "Letter Rush Live",
    taglineAr: "عجلة الحروف + زر ستوب + محكمة الشلة والتحكيم الذكي",
    taglineEn: "Letter wheel, STOP button, Crowd Court & AI Referee",
    descriptionAr:
      "يمسح الجميع نفس الـ QR وتدور عجلة الحروف على الشاشة الكبيرة لملء خانات إنسان، حيوان، نبات، جماد، وبلاد من جوالك — 20 نقطة للفريدة، 10 للمكررة، مع محكمة الشلة وتدقيق AI.",
    descriptionEn:
      "Everyone scans one QR as the wheel spins a letter! Fill categories from your phone for 20 unique pts or 10 duplicate pts, slam STOP, and settle disputes with Crowd Court or AI.",
    highlightsAr: ["عجلة حروف حية", "زر ستوب للسرعة", "محكمة الشلة + AI"],
    highlightsEn: ["Live Letter Wheel", "STOP Blitz Button", "Crowd Court + AI"],
    ctaAr: "ابدأ سباق الحروف",
    ctaEn: "Play Letter Rush",
  },
  {
    id: "hex-letters",
    href: "/arcade/hex-letters",
    image: "/images/games/hex-letters.jpg",
    accentColor: "#10B981",
    badgeAr: "تحدي الفرق",
    badgeEn: "TEAM DUEL",
    playersAr: "فريقان • شبكة 5×5",
    playersEn: "2 Teams • 5×5 Honeycomb",
    titleAr: "خلية الحروف (5×5)",
    titleEn: "Hex Letters (5×5)",
    taglineAr: "احتل الخلايا السداسية ووصّل مسارك قبل الخصم",
    taglineEn: "Capture honeycomb cells and connect your edge first",
    descriptionAr:
      "الأحمر يوصّل من الأعلى للأسفل والأخضر من اليمين لليسار عبر 25 خلية سداسية! اضغط الجرس من جوالك وجاوب بسرعة لتحتل الخلية وتقطع الطريق على خصمك.",
    descriptionEn:
      "Red connects Top-to-Bottom while Green connects Left-to-Right across 25 honeycomb cells! Buzz in from your phone, answer first, and block your rivals' path.",
    highlightsAr: ["شبكة 5×5 سداسية", "جرس + خطف الإجابة", "اكتشاف تلقائي للفوز"],
    highlightsEn: ["5×5 Honeycomb", "Buzzer + Steal", "Auto Win Path"],
    ctaAr: "ابدأ خلية الحروف",
    ctaEn: "Play Hex Letters",
  },
  {
    id: "codenames",
    href: "/arcade/codenames",
    image: "/images/games/codenames.jpg",
    accentColor: "#3B82F6",
    badgeAr: "ذكاء وترابط",
    badgeEn: "STRATEGY",
    playersAr: "4–12 لاعب • خريطة القائد",
    playersEn: "4–12 Players • Spymaster View",
    titleAr: "كود نيمز (الأسماء السرية)",
    titleEn: "Codenames Live",
    taglineAr: "25 كلمة على التلفزيون وخريطة سرية على جوال القائد فقط",
    taglineEn: "25 public words on TV, secret keycard only on Spymasters' phones",
    descriptionAr:
      "يرى قائد كل فريق فقط خريطة الألوان السرية على جواله ويعطي تلميحاً من كلمة واحدة ليكشف فريقه جميع بطاقاته على التلفزيون دون لمس بطاقة القاتل السوداء.",
    descriptionEn:
      "Only each team's Spymaster sees the secret keycard on their phone! Craft clever one-word clues so your field operatives uncover all agents without hitting the Assassin.",
    highlightsAr: ["خريطة سرية للقائد", "تصويت لحظي للعملاء", "بطاقة القاتل الأسود"],
    highlightsEn: ["Secret Keycard", "Live Operative Votes", "Black Assassin"],
    ctaAr: "ابدأ كود نيمز",
    ctaEn: "Play Codenames",
  },
  {
    id: "bluff-loop",
    href: "/arcade/bluff-loop",
    image: "/images/games/bluff-loop.jpg",
    accentColor: "#EC4899",
    badgeAr: "ضحك وخداع",
    badgeEn: "PARTY LAUGHS",
    playersAr: "2–10 لاعبين • QR واحد",
    playersEn: "2–10 Players • Single QR",
    titleAr: "الفخ / الكذّاب",
    titleEn: "Bluff Loop",
    taglineAr: "اخترع كذبة مقنعة لخداع أصحابك واكشف الحقيقة",
    taglineEn: "Write believable lies to trap friends and spot the real truth",
    descriptionAr:
      "تظهر حقيقة غريبة ينقصها فراغ على الشاشة، ويكتب كل لاعب كذبة مقنعة من جواله! اكسب +500 نقطة إذا كشفت الحقيقة، و+250 عن كل صديق يقع في فخك، مع جولة أخيرة مضاعفة.",
    descriptionEn:
      "A bizarre real fact appears with a blank — type a convincing lie from your phone! Score +500 for finding the truth and +250 for every friend fooled, plus a 2x finale.",
    highlightsAr: ["50 حقيقة غريبة", "اقتراح كذبة سريعة", "جولة أخيرة 2×"],
    highlightsEn: ["50 Weird Facts", "Quick Decoy Helper", "2x Final Round"],
    ctaAr: "ابدأ الفخ / الكذّاب",
    ctaEn: "Play Bluff Loop",
  },
  {
    id: "millionaire",
    href: "/arcade/millionaire",
    image: "/images/games/millionaire.jpg",
    accentColor: "#D97706",
    badgeAr: "سلّم المليون",
    badgeEn: "QUIZ ARENA",
    playersAr: "1–12 متسابق • QR واحد",
    playersEn: "1–12 Players • Single QR",
    titleAr: "من سيربح المليون الجماعي",
    titleEn: "Millionaire Arena",
    taglineAr: "تسلّق سلّم المليون مع وسائل مساعدة سرّية لكل لاعب",
    taglineEn: "Climb the $1,000,000 ladder together with private lifelines",
    descriptionAr:
      "كل الشلة تتنافس في نفس اللحظة على سلّم الجوائز بوسائل مساعدة خاصة على جوال كل متسابق (حذف إجابتين، رأي الجمهور، اتصال بصديق) مع محطات آمنة وخيار الانسحاب أو وضع النقاط.",
    descriptionEn:
      "Everyone climbs the $1,000,000 ladder live with private phone lifelines (50:50, Ask Audience, Phone a Friend), Safe Havens, and Survival Walk-Away or Party Points modes.",
    highlightsAr: ["سلّم حتى المليون", "3 وسائل مساعدة سرّية", "وضع بقاء أو نقاط"],
    highlightsEn: ["$1M Prize Ladder", "3 Private Lifelines", "Survival or Points"],
    ctaAr: "ابدأ من سيربح المليون",
    ctaEn: "Play Millionaire",
  },
  {
    id: "spy-loop",
    href: "/arcade/spy-loop",
    image: "/images/games/spy-loop.jpg",
    accentColor: "#EF4444",
    badgeAr: "غموض وتحقيق",
    badgeEn: "SOCIAL DEDUCTION",
    playersAr: "3–12 لاعب • QR واحد",
    playersEn: "3–12 Players • Single QR",
    titleAr: "برا السالفة / الجاسوس",
    titleEn: "Spy / Imposter Loop",
    taglineAr: "كلمة سرية للجميع إلا الجاسوس — هل تقدرون تكشفونه؟",
    taglineEn: "Everyone gets the secret word except the Spy — find them fast!",
    descriptionAr:
      "تصل كلمة سرية لجوالات الجميع ما عدا الجاسوس! اسألوا بعضكم أسئلة ذكية دون فضح الكلمة، صوّتوا لكشف الجاسوس (+100)، واحذروا من فرصته الأخيرة لتخمين الكلمة (+150).",
    descriptionEn:
      "Every player receives the secret word except the Spy! Question each other carefully, vote out the imposter (+100), and watch if they can clutch the final word guess (+150).",
    highlightsAr: ["7 تصنيفات • 224 كلمة", "بطاقة سرّية بالجوال", "تخمين أخير للجاسوس"],
    highlightsEn: ["7 Packs • 224 Words", "Secret Phone Card", "Spy Final Guess"],
    ctaAr: "ابدأ برا السالفة",
    ctaEn: "Play Spy Loop",
  },
  {
    id: "top-ten-auction",
    href: "/arcade/auction",
    image: "/images/games/top-ten-auction.jpg",
    accentColor: "#14B8A6",
    badgeAr: "جديد الآن",
    badgeEn: "NEW GAME",
    playersAr: "2–4 فرق • QR واحد",
    playersEn: "2–4 Teams • Single QR",
    titleAr: "تحدي المزايدة (عدّد لي)",
    titleEn: "Top 10 Auction",
    taglineAr: "زايد على الخصم كم عنصر تقدر تعدّد في 30 ثانية!",
    taglineEn: "Outbid rival teams on how many items you can name in 30s!",
    descriptionAr:
      "يبدأ المزاد بين الفرق على موضوع سريع: كم عنصر تقدر تعدّد قبل انتهاء 30 ثانية؟ أوفِ بالوعد واربح +100 لكل عنصر، أو اخسر وتنتقل كل النقاط لخصومك مع ورقة تحكيم للخصم.",
    descriptionEn:
      "Teams bid live on how many items they can name in 30 seconds! Deliver your bid to claim +100 per item, or bust and hand the entire pot to challengers holding the live cheat-sheet.",
    highlightsAr: ["مزاد حي بين الفرق", "تحدي 30 ثانية ناري", "ورقة تحكيم للخصم"],
    highlightsEn: ["Live Team Bidding", "30s Naming Blitz", "Rival Cheat-Sheet"],
    ctaAr: "ابدأ تحدي المزايدة",
    ctaEn: "Play Top 10 Auction",
  },
];

export interface PlayModeMeta {
  id: "SHARED_SCREEN" | "TV_CONTROLLER" | "ONLINE";
  image: string;
  accentColor: string;
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  tagsAr: string[];
  tagsEn: string[];
}

export const MINDLOOP_PLAY_MODES: PlayModeMeta[] = [
  {
    id: "TV_CONTROLLER",
    image: "/images/modes/mode-tv-qr.jpg",
    accentColor: "var(--ml-pop)",
    badgeAr: "الأكثر طلباً للسهرات",
    badgeEn: "PARTY FAVORITE",
    titleAr: "شاشة عرض (تلفزيون) + تحكم من الجوال عبر QR",
    titleEn: "Big TV Display + Phone QR Controllers",
    descAr:
      "افتح اللعبة على التلفزيون أو الكمبيوتر بوضع ملء الشاشة، وكل لاعب أو فريق يمسح كود QR بجواله ليتحكم بالأسئلة، الإجابات، ووسائل المساعدة مباشرة بدون لمس الكمبيوتر.",
    descEn:
      "Put MindLoop full-screen on your TV or laptop. Every player or team scans a QR code on their phone to pick tiles, answer, buzz in, and trigger private lifelines seamlessly.",
    tagsAr: ["مسح QR فوري", "دخول بحسابك أو كضيف", "مثالي لكل الألعاب الـ 8"],
    tagsEn: ["Instant QR Scan", "Account or Guest", "Works Across All 8 Games"],
  },
  {
    id: "SHARED_SCREEN",
    image: "/images/modes/mode-shared-screen.jpg",
    accentColor: "var(--ml-primary)",
    badgeAr: "تحكم مباشر",
    badgeEn: "CLASSIC COUCH",
    titleAr: "وضع الشاشة الواحدة (ديوانية وعائلة)",
    titleEn: "Shared-Screen Party Mode",
    descAr:
      "اجتمعوا حول شاشة واحدة على اللابتوب أو الآيباد أو التلفزيون — اختاروا الفئات، جاوبوا بصوتكم، اكشفوا الإجابة مع الصور والصوت والفيديو، وامنحوا النقاط بضغطة واحدة.",
    descEn:
      "Gather around one laptop, tablet, or TV — pick categories together, answer out loud, reveal rich image/audio/video answers, and award points with one click.",
    tagsAr: ["بدون جوالات إضافية", "تحكم كامل للهوست", "إعدادات مرنة 100%"],
    tagsEn: ["Zero Extra Devices", "Full Host Control", "100% Custom Rules"],
  },
  {
    id: "ONLINE",
    image: "/images/modes/mode-online.jpg",
    accentColor: "var(--ml-accent)",
    badgeAr: "لعب عن بُعد",
    badgeEn: "REMOTE LIVE",
    titleAr: "غرف أونلاين لحظية (مع الأصدقاء عن بُعد)",
    titleEn: "Real-Time Online Rooms",
    descAr:
      "أنشئ غرفة وشارك الكود أو الرابط عبر ديسكورد أو واتساب؛ يدخل أصحابك فورًا من أجهزتهم مع مزامنة لحظية للوقت، الجرس الصوتي، أو التصحيح التلقائي الذكي.",
    descEn:
      "Share a 6-character code or link over Discord or WhatsApp. Friends join instantly from anywhere with real-time timer sync, live buzzers, or smart auto-grading.",
    tagsAr: ["كود ورابط مباشر", "تصحيح ذكي أو جرس", "يدعم الضيوف والحسابات"],
    tagsEn: ["Instant Invite Link", "Buzzer or Auto-Judge", "Guests & Accounts"],
  },
];
