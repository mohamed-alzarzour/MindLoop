export interface HexQuestionItem {
  id: string;
  letter: string;
  language: "AR" | "EN";
  question: string;
  answer: string;
  accepted: string[];
  hint: string;
}

export const HEX_QUESTIONS_AR: HexQuestionItem[] = [
  // أ
  { id: "ar-a-1", letter: "أ", language: "AR", question: "ما هي أكبر قارة في العالم من حيث المساحة؟", answer: "آسيا", accepted: ["اسيا", "قارة اسيا", "قارة آسيا"], hint: "تضم الصين والهند ومعظم الدول العربية" },
  { id: "ar-a-2", letter: "أ", language: "AR", question: "ما هو الحيوان الذي يُلقب بملك الغابة؟", answer: "أسد", accepted: ["الاسد", "الأسد", "اسد"], hint: "ينتمي لفصيلة السنوريات" },
  { id: "ar-a-3", letter: "أ", language: "AR", question: "ما هو الكائن البحري الذي يملك ثلاثة قلوب؟", answer: "أخطبوط", accepted: ["الاخطبوط", "الأخطبوط", "اخطبوط"], hint: "له ثماني أذرع" },
  // ب
  { id: "ar-b-1", letter: "ب", language: "AR", question: "ما هو المنتخب الأكثر تتويجاً بكأس العالم لكرة القدم؟", answer: "البرازيل", accepted: ["برازيل"], hint: "دولة في أمريكا الجنوبية" },
  { id: "ar-b-2", letter: "ب", language: "AR", question: "ما هي عاصمة فرنسا؟", answer: "باريس", accepted: ["باريس"], hint: "يوجد فيها برج إيفل" },
  { id: "ar-b-3", letter: "ب", language: "AR", question: "ما هو الطائر الذي لا يطير ويعيش في القطب الجنوبي؟", answer: "بطريق", accepted: ["البطريق"], hint: "لونه أسود وأبيض" },
  // ت
  { id: "ar-t-1", letter: "ت", language: "AR", question: "ما هي الدولة العربية التي عاصمتها تحمل نفس اسمها وتقع في شمال إفريقيا؟", answer: "تونس", accepted: ["تونس"], hint: "عاصمتها تونس الخضراء" },
  { id: "ar-t-2", letter: "ت", language: "AR", question: "ما هو أكبر قمر يدور حول كوكب زحل؟", answer: "تيتان", accepted: ["تايتان"], hint: "اسمه مستوحى من عمالقة الأساطير" },
  { id: "ar-t-3", letter: "ت", language: "AR", question: "ما هو الزاحف البرمائي الضخم الذي يعيش في نهر النيل؟", answer: "تمساح", accepted: ["التمساح"], hint: "فكّه من أقوى الفكوك في الطبيعة" },
  // ث
  { id: "ar-th-1", letter: "ث", language: "AR", question: "ما هو الحيوان المشهور بالمكر والدهاء في القصص؟", answer: "ثعلب", accepted: ["الثعلب"], hint: "ذيله كثيف ولونه غالباً برتقالي محمر" },
  { id: "ar-th-2", letter: "ث", language: "AR", question: "ما هو الغاز الذي تمتصه النباتات في البناء الضوئي؟", answer: "ثاني أكسيد الكربون", accepted: ["ثاني اكسيد الكربون"], hint: "رمزه الكيميائي CO2" },
  { id: "ar-th-3", letter: "ث", language: "AR", question: "ما هو الاسم الآخر للأفعى أو الحية الضخمة؟", answer: "ثعبان", accepted: ["الثعبان"], hint: "يزحف على بطنه بلا أرجل" },
  // ج
  { id: "ar-j-1", letter: "ج", language: "AR", question: "ما هو الحيوان الذي يُلقب بسفينة الصحراء؟", answer: "جمل", accepted: ["الجمل"], hint: "يخزن الدهون في سنامه" },
  { id: "ar-j-2", letter: "ج", language: "AR", question: "ما هي أكبر دولة عربية وإفريقية من حيث المساحة؟", answer: "الجزائر", accepted: ["جزائر"], hint: "تقع في المغرب العربي" },
  { id: "ar-j-3", letter: "ج", language: "AR", question: "ما هي القوة التي تشد الأجسام نحو مركز الأرض؟", answer: "جاذبية", accepted: ["الجاذبية", "جاذبيه"], hint: "اكتشف قوانينها إسحاق نيوتن" },
  // ح
  { id: "ar-h-1", letter: "ح", language: "AR", question: "ما هو أكبر كائن حي يعيش على كوكب الأرض؟", answer: "حوت", accepted: ["الحوت", "الحوت الازرق", "حوت ازرق"], hint: "كائن بحري ثديي عملاق" },
  { id: "ar-h-2", letter: "ح", language: "AR", question: "ما هو الحيوان الذي يُستخدم في سباقات الفروسية؟", answer: "حصان", accepted: ["الحصان"], hint: "يُسمى صوته صهيلاً" },
  { id: "ar-h-3", letter: "ح", language: "AR", question: "ما هو المعدن الذي يُرمز له كيميائياً بالرمز Fe؟", answer: "حديد", accepted: ["الحديد"], hint: "يُصنع منه الفولاذ" },
  // خ
  { id: "ar-kh-1", letter: "خ", language: "AR", question: "ما هو الحيوان الثديي الوحيد القادر على الطيران المستمر؟", answer: "خفاش", accepted: ["الخفاش"], hint: "ينشط ليلاً بالصدى" },
  { id: "ar-kh-2", letter: "خ", language: "AR", question: "من هو الصحابي الذي لُقب بسيف الله المسلول؟", answer: "خالد بن الوليد", accepted: ["خالد"], hint: "قائد عسكري لم يُهزم في معركة" },
  { id: "ar-kh-3", letter: "خ", language: "AR", question: "ما هي عاصمة السودان؟", answer: "الخرطوم", accepted: ["خرطوم"], hint: "يلتقي فيها النيل الأزرق والأبيض" },
  // د
  { id: "ar-d-1", letter: "د", language: "AR", question: "ما هي أقدم عاصمة مأهولة باستمرار في التاريخ؟", answer: "دمشق", accepted: ["الشام"], hint: "عاصمة سوريا" },
  { id: "ar-d-2", letter: "د", language: "AR", question: "ما هو الكائن البحري الذكي الصديق للإنسان؟", answer: "دولفين", accepted: ["الدولفين", "دلفين", "الدلفين"], hint: "يقفز فوق الأمواج بمهارة" },
  { id: "ar-d-3", letter: "د", language: "AR", question: "ما هي عاصمة دولة قطر؟", answer: "الدوحة", accepted: ["دوحه", "دوحة", "الدوحه"], hint: "استضافت نهائي كأس العالم 2022" },
  // ذ
  { id: "ar-dh-1", letter: "ذ", language: "AR", question: "ما هو المعدن النفيس الذي رمزه الكيميائي Au؟", answer: "ذهب", accepted: ["الذهب"], hint: "لونه أصفر لامع" },
  { id: "ar-dh-2", letter: "ذ", language: "AR", question: "ما هو الحيوان المفترس الذي يعوي في الليل ويعيش في قطيع؟", answer: "ذئب", accepted: ["الذئب", "ذيب", "الذيب"], hint: "يشبه الكلب البري" },
  { id: "ar-dh-3", letter: "ذ", language: "AR", question: "ما هو المحصول الأصفر الذي يُصنع منه الفشار (البوب كورن)؟", answer: "ذرة", accepted: ["الذرة", "ذره", "الذره"], hint: "يُشوى على الفحم صيفاً" },
  // ر
  { id: "ar-r-1", letter: "ر", language: "AR", question: "ما هي عاصمة المملكة العربية السعودية؟", answer: "الرياض", accepted: ["رياض"], hint: "تقع في قلب نجد" },
  { id: "ar-r-2", letter: "ر", language: "AR", question: "ما هو الشهر التاسع في التقويم الهجري وشهر الصيام؟", answer: "رمضان", accepted: ["شهر رمضان"], hint: "يأتي بعد شعبان" },
  { id: "ar-r-3", letter: "ر", language: "AR", question: "ما هي أكبر دولة في العالم من حيث المساحة؟", answer: "روسيا", accepted: ["روسيا الاتحادية"], hint: "تمتد عبر أوروبا وآسيا" },
  // ز
  { id: "ar-z-1", letter: "ز", language: "AR", question: "ما هو أطول حيوان بري في العالم؟", answer: "زرافة", accepted: ["الزرافة", "زرافه", "الزرافه"], hint: "رقبتها طويلة جداً" },
  { id: "ar-z-2", letter: "ز", language: "AR", question: "ما هو الكوكب الشهير بحلقاته العملاقة في المجموعة الشمسية؟", answer: "زحل", accepted: ["كوكب زحل"], hint: "الكوكب السادس بعداً عن الشمس" },
  { id: "ar-z-3", letter: "ز", language: "AR", question: "ما هي الشجرة المباركة التي يُعصر منها أغلى زيت في المطبخ العربي؟", answer: "زيتون", accepted: ["الزيتون", "شجرة الزيتون"], hint: "غصنها رمز للسلام" },
  // س
  { id: "ar-s-1", letter: "س", language: "AR", question: "ما هو الحيوان البطيء الذي يحمل بيته على ظهره؟", answer: "سلحفاة", accepted: ["السلحفاة", "سلحفاه", "السلحفاه"], hint: "تعيش لعشرات السنين" },
  { id: "ar-s-2", letter: "س", language: "AR", question: "ما هي أكبر دولة في شبه الجزيرة العربية؟", answer: "السعودية", accepted: ["سعوديه", "سعودية", "السعوديه"], hint: "تضم مكة المكرمة والمدينة المنورة" },
  { id: "ar-s-3", letter: "س", language: "AR", question: "ما هو الكائن البحري الذي يُصاد من البحر والأنهر ويُؤكل مشوياً أو مقلياً؟", answer: "سمك", accepted: ["السمك", "سمكة", "سمكه"], hint: "يتنفس بالخياشيم" },
  // ش
  { id: "ar-sh-1", letter: "ش", language: "AR", question: "ما هو النجم الذي يضيء كوكب الأرض بالنهار؟", answer: "شمس", accepted: ["الشمس"], hint: "مركز المجموعة الشمسية" },
  { id: "ar-sh-2", letter: "ش", language: "AR", question: "ما هي لعبة اللوح الذهنية التي تضم الملك والوزير والرخ والحصان؟", answer: "شطرنج", accepted: ["الشطرنج"], hint: "تُلعب على 64 مربعاً" },
  { id: "ar-sh-3", letter: "ش", language: "AR", question: "ما هو أبرد فصل من فصول السنة الأربعة؟", answer: "شتاء", accepted: ["الشتاء"], hint: "تتساقط فيه الأمطار والثلوج" },
  // ص
  { id: "ar-sa-1", letter: "ص", language: "AR", question: "ما هو الطائر الجارح الشهير في تراث الخليج العربي؟", answer: "صقر", accepted: ["الصقر"], hint: "يشتهر بحدة بصره وسرعته" },
  { id: "ar-sa-2", letter: "ص", language: "AR", question: "ما هي الدولة التي يُوجد فيها السور العظيم؟", answer: "الصين", accepted: ["صين"], hint: "من أكثر دول العالم سكاناً" },
  { id: "ar-sa-3", letter: "ص", language: "AR", question: "ما هو أشد فصول السنة حرارة؟", answer: "صيف", accepted: ["الصيف"], hint: "تكون فيه الإجازة المدرسية الكبرى" },
  // ض
  { id: "ar-da-1", letter: "ض", language: "AR", question: "ما هو الكائن البرمائي الأخضر الذي يقفز ويُسمى صوته نقيقاً؟", answer: "ضفدع", accepted: ["الضفدع"], hint: "يعيش قرب البرك والمستنقعات" },
  { id: "ar-da-2", letter: "ض", language: "AR", question: "ما هو الحيوان المفترس المشهور بضحكته الغريبة في السافانا؟", answer: "ضبع", accepted: ["الضبع"], hint: "فكّه قوي جداً" },
  { id: "ar-da-3", letter: "ض", language: "AR", question: "ما هو الاسم الذي يُطلق على الغيوم المنخفضة التي تحجب الرؤية صباحاً؟", answer: "ضباب", accepted: ["الضباب"], hint: "يظهر بكثرة في الشتاء" },
  // ط
  { id: "ar-ta-1", letter: "ط", language: "AR", question: "ما هي عاصمة اليابان؟", answer: "طوكيو", accepted: ["طوكيو"], hint: "كانت تُسمى قديماً إيدو" },
  { id: "ar-ta-2", letter: "ط", language: "AR", question: "ما هو الطائر المشهور بذيله الملوّن الجميل الذي يفتحه كالمروحة؟", answer: "طاووس", accepted: ["الطاووس", "طاؤوس"], hint: "ريشه أزرق وأخضر لامع" },
  { id: "ar-ta-3", letter: "ط", language: "AR", question: "ما هي عاصمة ليبيا؟", answer: "طرابلس", accepted: ["طرابلس"], hint: "تطل على البحر الأبيض المتوسط" },
  // ع
  { id: "ar-aa-1", letter: "ع", language: "AR", question: "ما هي عاصمة المملكة الأردنية الهاشمية؟", answer: "عمان", accepted: ["عمّان"], hint: "تُعرف بمدينة التلال السبعة" },
  { id: "ar-aa-2", letter: "ع", language: "AR", question: "ما هو الكائن الذي يغزل بيتاً من الخيوط وله ثماني أرجل؟", answer: "عنكبوت", accepted: ["العنكبوت"], hint: "أوهن البيوت بيته" },
  { id: "ar-aa-3", letter: "ع", language: "AR", question: "ما هو الكوكب الأقرب إلى الشمس في المجموعة الشمسية؟", answer: "عطارد", accepted: ["كوكب عطارد"], hint: "أصغر كواكب المجموعة الشمسية" },
  // غ
  { id: "ar-gh-1", letter: "غ", language: "AR", question: "ما هو الطائر الأسود الذكي الذي علّم قابيل كيف يواري أخاه؟", answer: "غراب", accepted: ["الغراب"], hint: "يُسمى صوته نعيقاً" },
  { id: "ar-gh-2", letter: "غ", language: "AR", question: "ما هو الحيوان الرشيق سريع الجري المشهور بجمال عينيه؟", answer: "غزال", accepted: ["الغزال"], hint: "يعيش في الصحاري والسهول" },
  { id: "ar-gh-3", letter: "غ", language: "AR", question: "ما هو أكبر أنواع القردة العليا حجماً وقوة؟", answer: "غوريلا", accepted: ["الغوريلا"], hint: "تعيش في غابات إفريقيا" },
  // ف
  { id: "ar-f-1", letter: "ف", language: "AR", question: "ما هو أسرع حيوان بري في العالم؟", answer: "فهد", accepted: ["الفهد", "شيتا"], hint: "تصل سرعته لأكثر من 100 كم/ساعة" },
  { id: "ar-f-2", letter: "ف", language: "AR", question: "ما هو أكبر حيوان بري في العالم وله خرطوم طويل؟", answer: "فيل", accepted: ["الفيل"], hint: "أذناه كبيرتان وأنيابه من العاج" },
  { id: "ar-f-3", letter: "ف", language: "AR", question: "ما هي الدولة الأوروبية التي تضم برج إيفل ومتحف اللوفر؟", answer: "فرنسا", accepted: ["فرنسا"], hint: "عاصمتها باريس" },
  // ق
  { id: "ar-q-1", letter: "ق", language: "AR", question: "ما هي عاصمة جمهورية مصر العربية؟", answer: "القاهرة", accepted: ["قاهره", "قاهرة", "القاهره"], hint: "يمر بها نهر النيل" },
  { id: "ar-q-2", letter: "ق", language: "AR", question: "ما هو الجرم السماوي الذي يدور حول الأرض ويضيء ليلها؟", answer: "قمر", accepted: ["القمر"], hint: "يبدأ هلالاً ويكتمل بدراً" },
  { id: "ar-q-3", letter: "ق", language: "AR", question: "ما هي الدولة الخليجية التي استضافت كأس العالم 2022؟", answer: "قطر", accepted: ["دولة قطر"], hint: "عاصمتها الدوحة" },
  // ك
  { id: "ar-k-1", letter: "ك", language: "AR", question: "ما هي الدولة الخليجية التي تضم أبراجاً شهيرة على كورنيشها وعاصمتها بنفس اسمها؟", answer: "الكويت", accepted: ["كويت"], hint: "عملتها الدينار" },
  { id: "ar-k-2", letter: "ك", language: "AR", question: "ما هو الحيوان الأسترالي الذي يحمل صغاره في جراب ببطنه؟", answer: "كنغر", accepted: ["الكنغر", "كنجر", "الكنجر"], hint: "يتنقل بالقفز السريع" },
  { id: "ar-k-3", letter: "ك", language: "AR", question: "ما هي ثاني أكبر دولة في العالم مساحة وتقع في أمريكا الشمالية؟", answer: "كندا", accepted: ["كندا"], hint: "على علمها ورقة القيقب الحمراء" },
  // ل
  { id: "ar-l-1", letter: "ل", language: "AR", question: "ما هي الدولة العربية التي تشتهر بشجرة الأرز على علمها؟", answer: "لبنان", accepted: ["لبنان"], hint: "عاصمتها بيروت" },
  { id: "ar-l-2", letter: "ل", language: "AR", question: "ما هي عاصمة المملكة المتحدة (بريطانيا)؟", answer: "لندن", accepted: ["لندن"], hint: "تضم ساعة بيغ بن" },
  { id: "ar-l-3", letter: "ل", language: "AR", question: "ما هي الفاكهة الحمضية الصفراء الشهيرة بفيتامين سي؟", answer: "ليمون", accepted: ["الليمون"], hint: "طعمه حامض ومنعش" },
  // م
  { id: "ar-m-1", letter: "م", language: "AR", question: "ما هو الكوكب المعروف بالكوكب الأحمر؟", answer: "المريخ", accepted: ["مريخ", "كوكب المريخ"], hint: "رابع كوكب عن الشمس" },
  { id: "ar-m-2", letter: "م", language: "AR", question: "ما هي الدولة التي تقع فيها أهرامات الجيزة؟", answer: "مصر", accepted: ["جمهوريه مصر"], hint: "أم الدنيا" },
  { id: "ar-m-3", letter: "م", language: "AR", question: "ما هي عاصمة إسبانيا؟", answer: "مدريد", accepted: ["مدريد"], hint: "معقل نادي ريال مدريد" },
  // ن
  { id: "ar-n-1", letter: "ن", language: "AR", question: "ما هو أطول نهر في إفريقيا ويمر بمصر والسودان؟", answer: "النيل", accepted: ["نيل", "نهر النيل"], hint: "يصب في البحر المتوسط" },
  { id: "ar-n-2", letter: "ن", language: "AR", question: "ما هي الحشرة التي تصنع العسل؟", answer: "نحلة", accepted: ["النحلة", "نحل", "النحل", "نحله"], hint: "تعيش في خلايا منظمة" },
  { id: "ar-n-3", letter: "ن", language: "AR", question: "ما هو أكبر طائر في العالم لكنه لا يطير ويجري بسرعة كبيرة؟", answer: "نعامة", accepted: ["النعامة", "نعامه", "النعامه", "نعام"], hint: "بيضتها هي الأكبر بين الطيور" },
  // ه
  { id: "ar-ha-1", letter: "ه", language: "AR", question: "ما هي الدولة الآسيوية الشهيرة بتاج محل؟", answer: "الهند", accepted: ["هند"], hint: "عاصمتها نيودلهي" },
  { id: "ar-ha-2", letter: "ه", language: "AR", question: "ما هو الطائر الذي حمل رسالة النبي سليمان عليه السلام لملكة سبأ؟", answer: "هدهد", accepted: ["الهدهد"], hint: "على رأسه تاج من الريش" },
  { id: "ar-ha-3", letter: "ه", language: "AR", question: "ما هو أول عنصر في الجدول الدوري وأخف غاز في الكون؟", answer: "هيدروجين", accepted: ["الهيدروجين"], hint: "رمزه الكيميائي H" },
  // و
  { id: "ar-w-1", letter: "و", language: "AR", question: "ما هي عاصمة الولايات المتحدة الأمريكية؟", answer: "واشنطن", accepted: ["واشنطن دي سي"], hint: "يوجد فيها البيت الأبيض" },
  { id: "ar-w-2", letter: "و", language: "AR", question: "ما هو الحيوان الضخم ذو القرن الكبير فوق أنفه؟", answer: "وحيد القرن", accepted: ["وحيد قرن"], hint: "يُعرف أيضاً بالخرتيت" },
  { id: "ar-w-3", letter: "و", language: "AR", question: "ما هو الشيء الذي يُصنع منه الكتب والدفاتر؟", answer: "ورق", accepted: ["الورق"], hint: "يُصنع أصلاً من لب الأشجار" },
  // ي
  { id: "ar-y-1", letter: "ي", language: "AR", question: "ما هي الدولة الآسيوية التي تُلقب بكوكب التكنولوجيا وعاصمتها طوكيو؟", answer: "اليابان", accepted: ["يابان"], hint: "تشتهر بالأنمي والسوشي" },
  { id: "ar-y-2", letter: "ي", language: "AR", question: "ما هي الدولة العربية الواقعة في جنوب شبه الجزيرة العربية وعاصمتها صنعاء؟", answer: "اليمن", accepted: ["يمن"], hint: "تشتهر بالبن اليمني العريق" },
  { id: "ar-y-3", letter: "ي", language: "AR", question: "ما هي الدولة الأوروبية التي نشأت فيها الألعاب الأولمبية القديمة؟", answer: "اليونان", accepted: ["يونان"], hint: "عاصمتها أثينا" },
];

export const HEX_QUESTIONS_EN: HexQuestionItem[] = [
  { id: "en-a-1", letter: "A", language: "EN", question: "What is the largest continent on Earth?", answer: "Asia", accepted: ["Asia"], hint: "Home to China, India, and Japan" },
  { id: "en-a-2", letter: "A", language: "EN", question: "Which country has Canberra as its capital?", answer: "Australia", accepted: ["Australia"], hint: "Land of kangaroos" },
  { id: "en-b-1", letter: "B", language: "EN", question: "Which nation has won the most FIFA World Cups?", answer: "Brazil", accepted: ["Brazil"], hint: "Famous for yellow jerseys" },
  { id: "en-b-2", letter: "B", language: "EN", question: "What is the only mammal capable of sustained flight?", answer: "Bat", accepted: ["Bats"], hint: "Navigates at night using echolocation" },
  { id: "en-c-1", letter: "C", language: "EN", question: "What is the fastest land animal on Earth?", answer: "Cheetah", accepted: ["Cheetah"], hint: "Spotted big cat" },
  { id: "en-c-2", letter: "C", language: "EN", question: "What is the capital city of Egypt?", answer: "Cairo", accepted: ["Cairo"], hint: "Near the Great Pyramids" },
  { id: "en-d-1", letter: "D", language: "EN", question: "What intelligent marine mammal is famous for leaping over waves?", answer: "Dolphin", accepted: ["Dolphins"], hint: "Uses clicks and whistles" },
  { id: "en-d-2", letter: "D", language: "EN", question: "What is the capital of Qatar?", answer: "Doha", accepted: ["Doha"], hint: "Hosted the 2022 World Cup final" },
  { id: "en-e-1", letter: "E", language: "EN", question: "What is the largest living land animal?", answer: "Elephant", accepted: ["Elephants"], hint: "Has a long trunk" },
  { id: "en-e-2", letter: "E", language: "EN", question: "Which highest mountain in the world lies in the Himalayas?", answer: "Everest", accepted: ["Mount Everest"], hint: "8,848 meters tall" },
  { id: "en-f-1", letter: "F", language: "EN", question: "Which European country is home to the Eiffel Tower?", answer: "France", accepted: ["France"], hint: "Capital is Paris" },
  { id: "en-f-2", letter: "F", language: "EN", question: "What bird of prey is the fastest diving animal on Earth?", answer: "Falcon", accepted: ["Peregrine Falcon"], hint: "Iconic Arabian heritage bird" },
  { id: "en-g-1", letter: "G", language: "EN", question: "What is the tallest land animal in the world?", answer: "Giraffe", accepted: ["Giraffes"], hint: "Very long neck" },
  { id: "en-g-2", letter: "G", language: "EN", question: "Which precious metal has the chemical symbol Au?", answer: "Gold", accepted: ["Gold"], hint: "Olympic first-place medal" },
  { id: "en-h-1", letter: "H", language: "EN", question: "What is the lightest and most abundant element in the universe?", answer: "Hydrogen", accepted: ["Hydrogen"], hint: "Element #1 on the periodic table" },
  { id: "en-h-2", letter: "H", language: "EN", question: "Which organ pumps blood throughout the human body?", answer: "Heart", accepted: ["Heart"], hint: "Beats ~100,000 times a day" },
  { id: "en-i-1", letter: "I", language: "EN", question: "Which country is shaped like a boot and famous for pizza?", answer: "Italy", accepted: ["Italy"], hint: "Capital is Rome" },
  { id: "en-i-2", letter: "I", language: "EN", question: "Which country is home to the Taj Mahal?", answer: "India", accepted: ["India"], hint: "Capital is New Delhi" },
  { id: "en-j-1", letter: "J", language: "EN", question: "What is the largest planet in our solar system?", answer: "Jupiter", accepted: ["Jupiter"], hint: "Has the Great Red Spot" },
  { id: "en-j-2", letter: "J", language: "EN", question: "Which island nation has Tokyo as its capital?", answer: "Japan", accepted: ["Japan"], hint: "Land of the Rising Sun" },
  { id: "en-k-1", letter: "K", language: "EN", question: "Which Australian marsupial carries its joey in a pouch?", answer: "Kangaroo", accepted: ["Kangaroos"], hint: "Hops on powerful hind legs" },
  { id: "en-k-2", letter: "K", language: "EN", question: "Which Gulf nation is famous for its iconic skyline towers?", answer: "Kuwait", accepted: ["Kuwait"], hint: "Currency is the Dinar" },
  { id: "en-l-1", letter: "L", language: "EN", question: "What big cat is nicknamed the King of the Jungle?", answer: "Lion", accepted: ["Lions"], hint: "Males have a grand mane" },
  { id: "en-l-2", letter: "L", language: "EN", question: "What is the capital city of the United Kingdom?", answer: "London", accepted: ["London"], hint: "Home to Big Ben" },
  { id: "en-m-1", letter: "M", language: "EN", question: "Which planet is known as the Red Planet?", answer: "Mars", accepted: ["Mars"], hint: "Fourth planet from the Sun" },
  { id: "en-m-2", letter: "M", language: "EN", question: "What is the capital city of Spain?", answer: "Madrid", accepted: ["Madrid"], hint: "Home to Real Madrid" },
  { id: "en-n-1", letter: "N", language: "EN", question: "Which famous river flows northward through Egypt?", answer: "Nile", accepted: ["Nile River", "The Nile"], hint: "One of the longest rivers on Earth" },
  { id: "en-n-2", letter: "N", language: "EN", question: "Which gas makes up roughly 78% of Earth's atmosphere?", answer: "Nitrogen", accepted: ["Nitrogen"], hint: "Chemical symbol N" },
  { id: "en-o-1", letter: "O", language: "EN", question: "Which eight-armed sea creature has three hearts?", answer: "Octopus", accepted: ["Octopi"], hint: "Master of camouflage" },
  { id: "en-o-2", letter: "O", language: "EN", question: "What is the largest living bird in the world?", answer: "Ostrich", accepted: ["Ostriches"], hint: "Cannot fly but runs very fast" },
  { id: "en-p-1", letter: "P", language: "EN", question: "What is the capital city of France?", answer: "Paris", accepted: ["Paris"], hint: "City of Light" },
  { id: "en-p-2", letter: "P", language: "EN", question: "What flightless tuxedo-colored bird lives in Antarctica?", answer: "Penguin", accepted: ["Penguins"], hint: "Great swimmer" },
  { id: "en-q-1", letter: "Q", language: "EN", question: "Which Middle Eastern nation hosted the 2022 FIFA World Cup?", answer: "Qatar", accepted: ["Qatar"], hint: "Capital is Doha" },
  { id: "en-q-2", letter: "Q", language: "EN", question: "Which chess piece can move in any direction for any number of squares?", answer: "Queen", accepted: ["Queen"], hint: "Most powerful piece on the board" },
  { id: "en-r-1", letter: "R", language: "EN", question: "What is the capital city of Saudi Arabia?", answer: "Riyadh", accepted: ["Riyadh"], hint: "In the center of the Arabian Peninsula" },
  { id: "en-r-2", letter: "R", language: "EN", question: "What is the largest country in the world by land area?", answer: "Russia", accepted: ["Russia"], hint: "Spans 11 time zones" },
  { id: "en-s-1", letter: "S", language: "EN", question: "Which ringed planet is the sixth from the Sun?", answer: "Saturn", accepted: ["Saturn"], hint: "Has moon Titan" },
  { id: "en-s-2", letter: "S", language: "EN", question: "What giant star sits at the center of our solar system?", answer: "Sun", accepted: ["The Sun"], hint: "Gives Earth light and warmth" },
  { id: "en-t-1", letter: "T", language: "EN", question: "What is the capital city of Japan?", answer: "Tokyo", accepted: ["Tokyo"], hint: "Formerly known as Edo" },
  { id: "en-t-2", letter: "T", language: "EN", question: "What is Saturn's largest moon?", answer: "Titan", accepted: ["Titan"], hint: "Named after mythological giants" },
  { id: "en-u-1", letter: "U", language: "EN", question: "Which ice giant planet rotates sideways on its axis?", answer: "Uranus", accepted: ["Uranus"], hint: "Seventh planet from the Sun" },
  { id: "en-u-2", letter: "U", language: "EN", question: "Which South American country hosted and won the first World Cup in 1930?", answer: "Uruguay", accepted: ["Uruguay"], hint: "Capital is Montevideo" },
  { id: "en-v-1", letter: "V", language: "EN", question: "Which planet is the hottest in our solar system?", answer: "Venus", accepted: ["Venus"], hint: "Second planet from the Sun" },
  { id: "en-v-2", letter: "V", language: "EN", question: "What is the smallest independent country in the world?", answer: "Vatican", accepted: ["Vatican City"], hint: "Surrounded by Rome" },
  { id: "en-w-1", letter: "W", language: "EN", question: "What is the largest animal ever known to live on Earth?", answer: "Whale", accepted: ["Blue Whale"], hint: "Giant ocean mammal" },
  { id: "en-w-2", letter: "W", language: "EN", question: "What is the capital city of the United States?", answer: "Washington", accepted: ["Washington DC", "Washington D.C."], hint: "Home of the White House" },
  { id: "en-y-1", letter: "Y", language: "EN", question: "Which country sits at the southern tip of the Arabian Peninsula?", answer: "Yemen", accepted: ["Yemen"], hint: "Famous for historic Mocha coffee" },
  { id: "en-y-2", letter: "Y", language: "EN", question: "What color is produced by mixing red and green light?", answer: "Yellow", accepted: ["Yellow"], hint: "Color of a ripe banana" },
  { id: "en-z-1", letter: "Z", language: "EN", question: "Which African mammal is famous for its black-and-white stripes?", answer: "Zebra", accepted: ["Zebras"], hint: "Related to horses" },
  { id: "en-z-2", letter: "Z", language: "EN", question: "What number represents nothing and was popularized in Arab mathematics?", answer: "Zero", accepted: ["Zero"], hint: "0" },
];

export function pickHexQuestionForLetter(
  letter: string,
  language: "AR" | "EN",
  usedQuestionIds: Set<string>,
  excludeQuestionId?: string
): HexQuestionItem | null {
  const bank = language === "EN" ? HEX_QUESTIONS_EN : HEX_QUESTIONS_AR;
  const matching = bank.filter((q) => q.letter === letter);
  if (matching.length === 0) return null;

  const fresh = matching.filter(
    (q) => !usedQuestionIds.has(q.id) && q.id !== excludeQuestionId
  );
  const nonExcluded = matching.filter((q) => q.id !== excludeQuestionId);
  const source =
    fresh.length > 0 ? fresh : nonExcluded.length > 0 ? nonExcluded : matching;
  const chosen = source[Math.floor(Math.random() * source.length)];
  usedQuestionIds.add(chosen.id);
  return chosen;
}
