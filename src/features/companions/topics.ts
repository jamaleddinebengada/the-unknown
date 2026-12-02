/** Suggested conversation starters, built from the character's interests in the user's language. */
const BY_INTEREST: Record<string, [string, string, string, string]> = {
  // en, fr, ar, darija
  coffee: ['What’s your perfect coffee order?', 'C’est quoi ton café parfait ?', 'ما هي قهوتك المثالية؟', 'Chno l9ahwa li katbghi bzaf?'],
  food: ['Best dish you ate this month?', 'Le meilleur plat que tu as mangé ce mois-ci ?', 'ما أفضل طبق أكلته هذا الشهر؟', 'Chno ahsan makla klitiha had chher?'],
  football: ['Who wins the next big match?', 'Qui gagne le prochain grand match ?', 'من سيفوز في المباراة الكبيرة القادمة؟', 'Chkoun ghadi yrb7 lmatch jay?'],
  basketball: ['Favorite basketball player ever?', 'Ton joueur de basket préféré ?', 'من لاعب السلة المفضل لديك؟', 'Chkoun l3ab basket li kat7mal?'],
  tennis: ['Clay, grass or hard court?', 'Terre battue, gazon ou dur ?', 'ملعب ترابي أم عشبي أم صلب؟', 'Terre battue wla gazon?'],
  padel: ['How did you get into padel?', 'Comment tu as commencé le padel ?', 'كيف بدأت لعب البادل؟', 'Kifach bditi padel?'],
  gym: ['Morning or evening workouts?', 'Sport le matin ou le soir ?', 'تمارين صباحية أم مسائية؟', 'Katdir sport sba7 wla 3chiya?'],
  walking: ['Best place for a long walk?', 'Le meilleur endroit pour une longue balade ?', 'أفضل مكان للمشي الطويل؟', 'Fin ahsan blasa ttmcha fiha?'],
  running: ['Any running goal this year?', 'Un objectif de course cette année ?', 'هل لديك هدف في الجري هذه السنة؟', '3ndek chi objectif f jri had l3am?'],
  cinema: ['A movie you could watch again tonight?', 'Un film que tu reverrais ce soir ?', 'فيلم يمكنك مشاهدته مجدداً الليلة؟', 'Chi film t3awd tchoufo lyouma?'],
  gaming: ['What are you playing lately?', 'Tu joues à quoi en ce moment ?', 'ماذا تلعب مؤخراً؟', 'Chno katl3eb had liyamat?'],
  shopping: ['Best market find ever?', 'Ta meilleure trouvaille au marché ?', 'أفضل شيء وجدته في سوق؟', 'Ahsan haja chritiha f souk?'],
  photography: ['What do you love to photograph?', 'Qu’est-ce que tu aimes photographier ?', 'ماذا تحب أن تصوّر؟', 'Chno katbghi tsawer?'],
  beach: ['Sunrise or sunset at the beach?', 'Lever ou coucher de soleil à la plage ?', 'الشروق أم الغروب على الشاطئ؟', 'Chorouk wla ghroub f lb7ar?'],
  travel: ['Next place on your travel list?', 'La prochaine destination sur ta liste ?', 'ما الوجهة التالية في قائمة سفرك؟', 'Fin bghiti tsafer mn b3d?'],
  roadtrip: ['Your dream road trip?', 'Ton road trip de rêve ?', 'ما رحلة الطريق التي تحلم بها؟', 'Chno road trip li kat7lam bih?'],
  hiking: ['Hardest hike you’ve done?', 'La rando la plus dure que tu as faite ?', 'أصعب مسار جبلي قمت به؟', 'Ach men jbel tla3ti?'],
  networking: ['What project are you excited about?', 'Quel projet te motive en ce moment ?', 'ما المشروع الذي يحمّسك الآن؟', 'Chno projet li m7ammes lih daba?'],
  language: ['Teach me a word I should know', 'Apprends-moi un mot à connaître', 'علّمني كلمة يجب أن أعرفها', '3allemni chi kelma zwina'],
  cooking: ['Share your easiest recipe', 'Partage ta recette la plus simple', 'شاركني أسهل وصفة لديك', 'Gouli chi wasfa sahla'],
  music: ['Song stuck in your head today?', 'La chanson dans ta tête aujourd’hui ?', 'ما الأغنية العالقة في رأسك اليوم؟', 'Chno lghnya li f rassek lyoum?'],
  creative: ['What are you creating lately?', 'Tu crées quoi en ce moment ?', 'ماذا تصنع أو تبدع مؤخراً؟', 'Chno katsawb had liyamat?'],
  study: ['Something new you learned this week?', 'Un truc appris cette semaine ?', 'شيء جديد تعلمته هذا الأسبوع؟', 'Chno t3allmti jdid had simana?'],
  talk: ['What made you smile today?', 'Qu’est-ce qui t’a fait sourire aujourd’hui ?', 'ما الذي جعلك تبتسم اليوم؟', 'Chno fer7ek lyoum?'],
  surprise: ['Surprise me with a fun fact', 'Surprends-moi avec une anecdote', 'فاجئني بمعلومة طريفة', 'Fej2ni b chi ma3louma'],
};
const GENERIC: [string, string, string, string][] = [
  ['How was your day?', 'Ta journée s’est passée comment ?', 'كيف كان يومك؟', 'Kidayr nharek?'],
  ['Tell me about your job', 'Parle-moi de ton métier', 'حدثني عن عملك', 'Hder m3aya 3la khdemtek'],
];
export function topicsFor(interests: string[], lang: string): string[] {
  const i = lang === 'fr' ? 1 : lang === 'ar' ? 2 : 0;
  const out = interests.slice(0, 3).map((k) => BY_INTEREST[k]?.[i]).filter(Boolean) as string[];
  out.push(...GENERIC.map((g) => g[i]));
  out.push(BY_INTEREST[interests[0]]?.[3] ?? GENERIC[0][3]); // one Darija starter
  return out.slice(0, 6);
}
