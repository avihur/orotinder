import type { Seder, Shiur, StudentProfile } from '../types';

export const HERO_BEIT_MIDRASH_IMAGE = '/src/assets/images/beit_midrash_hero_1795627367072.jpg';

export const CURATED_AVATARS = [
  {
    id: 'iyun',
    label: 'איש העיון',
    url: '/src/assets/images/avatar_iyun_scholar_1795627367293.jpg',
  },
  {
    id: 'coffee',
    label: 'חברותא וקפה',
    url: '/src/assets/images/avatar_coffee_chavruta_1795627369224.jpg',
  },
  {
    id: 'morning',
    label: 'אס סדר בוקר',
    url: '/src/assets/images/avatar_morning_ace_1795627370303.jpg',
  },
  {
    id: 'night',
    label: 'משמר סדר ערב',
    url: '/src/assets/images/avatar_night_seder_1795627369652.jpg',
  },
] as const;

export const SHIUR_OPTIONS: Shiur[] = [
  "שיעור א'",
  "שיעור ב'",
  "שיעור ג'",
  "שיעור ד'",
  "שיעור ה'",
  "שיעור ו'",
  'שונות',
];

export const SEDER_OPTIONS: Seder[] = ['בוקר', 'צהריים', 'ערב'];

export const TEFILA_OPTIONS = [
  'שעון מעורר שוויצרי',
  'מניין ותיקין (כמעט)',
  'מגיע בדיוק לקדושה',
  'מספיק לאשרי של הסוף',
  'קפה ביד עוד לפני ברוך שאמר',
  'נכנס בשמע ישראל של חזרת הש"ץ',
  'מתעורר כשהחזן אומר מודים',
  'ראשון במניין... כשהוא לא ישן',
  'שם תפילין במהירות של פורמולה 1',
];

export const LEARNING_STYLE_OPTIONS = [
  'עיון עמוק ורמב"ן',
  'בקיאות בטיל (2 דפים בשעה)',
  'חברותא + שיחת נפש + קפה',
  'מפרק קושיות רעק"א',
  'תוספות אחד ומספיק להיום',
  'מתווכח עם רש"י עד השקיעה',
  'תירוץ אחד ב-20 דקות ודי',
  'עיון עמוק עד ההפסקה לבורקס',
  'משולש ברמודה: גמרא-קפה-שיחה',
];

export const MASECHET_OPTIONS = [
  'בבא מציעא',
  'בבא בתרא',
  'קידושין',
  'כתובות',
  'שבת',
  'סנהדרין',
  'ברכות',
  'מכות',
];

export const ACE_TITLE_PRESETS = [
  'עילוי של בית המדרש',
  'אס סדר בוקר רשמי',
  'מלך התוספות של אורות שאול',
  'שומר מכונת הקפה',
  'כוכב משמר ליל שישי',
  'החברותא הכי מבוקש בשיעור',
];

export const QUICK_CHAT_PROMPTS = [
  'קובעים לסדר בוקר ב-09:00?',
  'נפגשים בסדר צהריים ליד הארון?',
  'סדר ערב + קפה שחור עליי',
  'פותחים בבא מציעא דף ב?',
];

export const COMMUNITY_ACE_THRESHOLD = 25;

export const UNSET_DETAIL_TEXT = 'עדיין לא עודכנו פרטים...';

export function isAnyAce(student: Pick<StudentProfile, 'isAdminAce' | 'aceVoteCount'>): boolean {
  return Boolean(student.isAdminAce || isCommunityAce(student));
}

export function isCommunityAce(student: Pick<StudentProfile, 'aceVoteCount'>): boolean {
  return (student.aceVoteCount || 0) >= COMMUNITY_ACE_THRESHOLD;
}

export interface LastActiveStatus {
  label: string;
  isOnlineNow: boolean;
  isRecent: boolean;
  hasActivity: boolean;
}

export function getStudentLastActiveMs(
  student: Pick<
    StudentProfile,
    'lastActiveAt' | 'updatedAt' | 'createdAt' | 'isDemo' | 'claimedByUid' | 'claimedFromUid'
  >
): number {
  const direct = student.lastActiveAt?.toMillis?.();
  if (typeof direct === 'number' && direct > 0) {
    return direct;
  }
  if (student.isDemo && !student.claimedByUid && !student.claimedFromUid) {
    return 0;
  }
  return student.updatedAt?.toMillis?.() ?? student.createdAt?.toMillis?.() ?? 0;
}

export function formatLastActiveHebrew(
  student: Pick<
    StudentProfile,
    'lastActiveAt' | 'updatedAt' | 'createdAt' | 'isDemo' | 'claimedByUid' | 'claimedFromUid'
  >,
  nowMs: number = Date.now()
): LastActiveStatus {
  const ts = getStudentLastActiveMs(student);
  if (ts <= 0) {
    return {
      label: 'טרם התחבר לאפליקציה',
      isOnlineNow: false,
      isRecent: false,
      hasActivity: false,
    };
  }

  const diffMs = Math.max(0, nowMs - ts);
  const diffMins = Math.floor(diffMs / 60_000);

  if (diffMins < 3) {
    return {
      label: 'פעיל עכשיו',
      isOnlineNow: true,
      isRecent: true,
      hasActivity: true,
    };
  }

  if (diffMins < 60) {
    return {
      label: diffMins === 1 ? 'נראה לאחרונה לפני דקה' : `נראה לאחרונה לפני ${diffMins} דקות`,
      isOnlineNow: false,
      isRecent: diffMins <= 20,
      hasActivity: true,
    };
  }

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    const label =
      diffHours === 1
        ? 'נראה לאחרונה לפני שעה'
        : diffHours === 2
        ? 'נראה לאחרונה לפני שעתיים'
        : `נראה לאחרונה לפני ${diffHours} שעות`;
    return {
      label,
      isOnlineNow: false,
      isRecent: false,
      hasActivity: true,
    };
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return {
      label: 'נראה לאחרונה אתמול',
      isOnlineNow: false,
      isRecent: false,
      hasActivity: true,
    };
  }
  if (diffDays === 2) {
    return {
      label: 'נראה לאחרונה לפני יומיים',
      isOnlineNow: false,
      isRecent: false,
      hasActivity: true,
    };
  }
  if (diffDays < 7) {
    return {
      label: `נראה לאחרונה לפני ${diffDays} ימים`,
      isOnlineNow: false,
      isRecent: false,
      hasActivity: true,
    };
  }

  return {
    label: 'נראה לאחרונה לפני מעל שבוע',
    isOnlineNow: false,
    isRecent: false,
    hasActivity: true,
  };
}

const SHIUR_RANK_WEIGHT: Record<string, number> = {
  "שיעור א'": 1,
  "שיעור ב'": 2,
  "שיעור ג'": 3,
  "שיעור ד'": 4,
  "שיעור ה'": 5,
  "שיעור ה'+": 5.5,
  "שיעור ו'": 6,
  'שונות': 0,
};

export function getShiurRankWeight(shiur: Shiur | string): number {
  return SHIUR_RANK_WEIGHT[shiur] ?? 0;
}

export function matchesShiursFilter(studentShiur: Shiur, selectedShiurs: Shiur[]): boolean {
  if (selectedShiurs.length === 0) return true;
  if (selectedShiurs.includes(studentShiur)) return true;
  if (
    studentShiur === "שיעור ה'+" &&
    (selectedShiurs.includes("שיעור ה'") || selectedShiurs.includes("שיעור ו'"))
  ) {
    return true;
  }
  return false;
}

export interface ChavrutaCompatibility {
  score: number;
  reasons: string[];
}

export function calculateChavrutaCompatibility(
  me: StudentProfile | null | undefined,
  target: StudentProfile
): ChavrutaCompatibility | null {
  if (!me || isUnclaimedRosterDetails(me) || isUnclaimedRosterDetails(target)) return null;
  let score = 20;
  const reasons: string[] = [];

  if (me.favoriteMasechet && me.favoriteMasechet === target.favoriteMasechet) {
    score += 26;
    reasons.push(`מסכת ${target.favoriteMasechet}`);
  }

  if (me.learningStyle && me.learningStyle === target.learningStyle) {
    score += 24;
    reasons.push('אותו סגנון לימוד');
  }

  const sharedSedarim = target.sedarim.filter((s) => me.sedarim.includes(s));
  if (sharedSedarim.length > 0) {
    score += Math.min(18, sharedSedarim.length * 9);
    reasons.push(
      sharedSedarim.length === 1
        ? `סדר ${sharedSedarim[0]}`
        : `${sharedSedarim.length} סדרים משותפים`
    );
  }

  const coffeeDiff = Math.abs((me.coffeeLevel || 3) - (target.coffeeLevel || 3));
  if (coffeeDiff === 0) {
    score += 7;
    reasons.push('התאמת קפה');
  } else if (coffeeDiff === 1) {
    score += 4;
  }

  if (me.tefilaPunctuality && me.tefilaPunctuality === target.tefilaPunctuality) {
    score += 5;
    reasons.push('תפילה דומה');
  }

  return {
    score: Math.min(100, Math.max(20, score)),
    reasons,
  };
}

export const COFFEE_LEVEL_LABELS: Record<number, string> = {
  1: 'תה צמחים רגוע',
  2: 'כוס אחת בסדר בוקר',
  3: 'שחור חזק לפני עיון',
  4: 'שלוש כוסות עד מנחה',
  5: 'וריד ישיר למכונת הקפה',
};

export interface DemoStudentSeed {
  uid: string;
  displayName: string;
  shiur: Shiur;
  sedarim: Seder[];
  coffeeLevel: number;
  tefilaPunctuality: string;
  learningStyle: string;
  favoriteMasechet: string;
  bio: string;
  photoUrl: string;
  isAdminAce: boolean;
  aceTitle: string;
  aceVoteCount: number;
  likesReceivedCount: number;
  superLikesReceivedCount: number;
}

const LEGACY_BIOS_POOL = [
  'מחפש חברותא שיודע לריב על רש"י בכבוד ואז לצחוק על זה במטבחון. מבטיח לא להיעלם להפסקת קפה ארוכה.',
  'מביא תרמוס שחור עם הל מהבית. אם לא סיימנו סוגיה עד 12:30 לפחות פתרנו את בעיות העולם.',
  'פותח גמרא בזמן על הדקה. אם תביא מחברת מסודרת ותסביר לי מה התוספות באמת רצה — יש פה חברותא לכל הזמן.',
  'חזק בסדר ערב ובמשמר של ליל שישי. מכין תה נענע איכותי ומריץ בקיאות בלי להיתקע.',
  'מכיר איפה כל סטנדר שלא מתנדנד מסתתר בבית המדרש. פתוח לחברותא זורמת עם ראש טוב.',
  'דוגל באיכות על פני כמות, ובאווירה טובה מעל הכל. יודע להכין נס קפה בלי לשפוך על הגמרא.',
  'יודע איפה מסתתרים הביסקוויטים של חדר האוכל. מחפש חברותא רצינית עם חיוך.',
  'לא מתחיל קצוה"ח לפני כוס קפה טובה. אוהב לצייר תרשימי זרימה של מחלוקות על דפי טיוטה.',
  'מתעורר לחיים במלוא המרץ בסדר ערב. שילוב מדויק של עיון רציני והווי ישיבתי.',
  'מבטיח לקרוא את הגמרא בקול נעים ולא לצעוק "פשיטא!" על כל שורה שנייה. אוהב לשלב מחשבה וחסידות.',
  'מנגן בהפסקות ומפרק אגדות חז"ל בסדר צהריים. מחפש שותף שיודע להבחין בין אביי לרבא.',
  'אוהב להגיע מוקדם לבית המדרש ולפתוח את הסדר ברגל ימין. אצלי אין דבר כזה סדר בלי חיוך.',
  'מכיר בעל פה את כל הסיפורים של בית המדרש. מחפש חברותא קלילה ורצינית בלי לחץ מיותר.',
  'אם הבאת עט פיילוט 0.4 ורצון להבין את התוספות עד הסוף — כבר קנית אותי.',
  'אוהב לברר כל סברא עד הסוף ולעלות לבדוק מפרשים באוצר הספרים.',
  'מאמין שסוגיה טובה נפתרת רק עם סברא ישרה וכוס שחור חזק. מבטיח לא להסתכל בשעון באמצע השטייגען.',
  'רץ בבקיאות ובסוף הסדר עושים חזרה מהירה בעמידה ליד הסטנדר.',
  'יש לי פינה קבועה ליד החלון עם אור מצוין. אוהב לחשוב על נפקא מינות מפתיעות.',
  'באתי ללמוד בכיף ובעומק. אם יש לך סבלנות לעבור מילה במילה על הראשונים — תן סוויפ ימינה.',
  'מומחה בלהחזיר ספרים לארון למקום הנכון (כמעט תמיד). מחפש חברותא שכיף להתווכח איתה על ראשונים.',
  'תמיד זוכר להביא עוגיות לשולחן. לא לומד הכי מהר, אבל לומד הכי שמח.',
  'אוהב לפתוח פסקאות של הרב קוק רבע שעה לפני סוף הסדר. מחפש שותף עם לב פתוח.',
  'סטנדר עומד, קול ברור, וראש פתוח לכל מהלך חדש בסוגיה. מוכן לעיון אמיתי.',
  'שילוב מדויק של רצינות בבית המדרש וצחוקים בארוחת ערב. בוא נסגור חברותא!',
];

export function isLegacySeededBio(bio: string): boolean {
  return LEGACY_BIOS_POOL.some((sample) => bio.startsWith(sample));
}

export function isUnclaimedRosterDetails(
  student: Pick<
    StudentProfile,
    'uid' | 'isDemo' | 'claimedByUid' | 'bio' | 'learningStyle' | 'favoriteMasechet' | 'tefilaPunctuality'
  >
): boolean {
  if (
    student.bio.startsWith(UNSET_DETAIL_TEXT) ||
    student.learningStyle === UNSET_DETAIL_TEXT ||
    student.favoriteMasechet === UNSET_DETAIL_TEXT ||
    student.tefilaPunctuality === UNSET_DETAIL_TEXT
  ) {
    return true;
  }
  return Boolean(
    student.isDemo &&
      !student.claimedByUid &&
      !student.uid.startsWith('custom_') &&
      isLegacySeededBio(student.bio)
  );
}

type RosterTuple = readonly [name: string, shiur: Shiur, note?: string];

export const YESHIVA_ROSTER: readonly RosterTuple[] = [
  ['ניצן גלסנר', "שיעור א'"],
  ['אורי הר זהב', "שיעור ב'"],
  ['אהד טלר', "שיעור ג'"],
  ['אביעד פיינטוך', "שיעור ד'"],
  ['אברהם קסירר', "שיעור ד'"],
  ['אבינעם הורביץ', "שיעור ו'"],
  ['נתן כהן', 'שונות'],
  ['יוחאי זילברמן', "שיעור א'"],
  ['אחיה ברטוב', "שיעור ב'"],
  ['אורי סיגל', "שיעור ג'"],
  ['אוריאל חזן', "שיעור ד'"],
  ['אורי וידר', "שיעור ד'"],
  ['אליאב ריי', "שיעור ו'"],
  ['אור זלאיט', 'שונות'],
  ['דביר שפייזמן', "שיעור א'"],
  ['איתן אור צימרמן', "שיעור ב'"],
  ['אחיה ברוקנטל', "שיעור ג'"],
  ['אוריה פלד', "שיעור ד'"],
  ['אוריה גלסנר', "שיעור ד'"],
  ['איתם כץ', "שיעור ו'"],
  ['דן זלאיט', 'שונות'],
  ['אמיר טננולד', "שיעור א'"],
  ['איתן בר-חי', "שיעור ב'"],
  ['איתי זדה', "שיעור ג'"],
  ['אחיה אסייג', "שיעור ד'"],
  ['אייל אסף', "שיעור ד'"],
  ['אמיתי צדוק', "שיעור ו'"],
  ['יהל הכהן', 'שונות'],
  ['מאיר יהודה חובב', "שיעור א'"],
  ['איתן סימפסון', "שיעור ב'"],
  ['אליאב ברינסון', "שיעור ג'"],
  ['איל הירש', "שיעור ד'"],
  ['איתמר בלום', "שיעור ד'"],
  ['ניר צוקר', "שיעור ו'"],
  ['עלי לאופרסווילר', 'שונות'],
  ['אלישע ארדפרב', "שיעור א'"],
  ['אמיתי פלדהיים', "שיעור ב'"],
  ['אלישיב בן מיכאל', "שיעור ג'"],
  ['איתן גאל-דור', "שיעור ד'"],
  ['דוד רעי', "שיעור ד'"],
  ['דביר ויס', "שיעור ו'"],
  ['אלנתן הוכמן', 'שונות'],
  ['שראל היימליך', "שיעור א'"],
  ['גלעד ברנד', "שיעור ב'"],
  ['אלעד קמינסקי', "שיעור ג'"],
  ['יונתן ברופסקי', "שיעור ד'"],
  ['עידו שילוני', "שיעור א'"],
  ['הראל ימיני', "שיעור ב'"],
  ['אלעזר סעדיה', "שיעור ג'"],
  ['איתן פואה', "שיעור ד'"],
  ['צור איתי', "שיעור ד'"],
  ['דוד רגב', "שיעור ו'"],
  ['רועי לדרר', "שיעור א'"],
  ['יאיר מזרחי', "שיעור ב'", 'אלול'],
  ['אמיתי פאס', "שיעור ג'"],
  ['גילעד מילס', "שיעור ד'"],
  ['מעין קנול', "שיעור ד'"],
  ['דוד שהינו', "שיעור ו'", 'חייל'],
  ['איתמר שור', "שיעור א'"],
  ['יונתן גוטגולד', "שיעור ב'"],
  ['אריה בקריצקי', "שיעור ג'"],
  ['דור פריד', "שיעור ד'"],
  ['אלעד קלר', "שיעור ד'"],
  ['מיכאל הראל', "שיעור ו'"],
  ['אסף גזבר', "שיעור א'"],
  ['יותם בייטנר', "שיעור ב'"],
  ['גלעד בלזר', "שיעור ג'"],
  ['דניאל ליסקר', "שיעור ד'"],
  ['שחר ינון', "שיעור ו'"],
  ['דביר אבני-מיה', "שיעור א'"],
  ["מאור ג'רסי", "שיעור ב'", 'נובמבר'],
  ['גלעד גנס', "שיעור ג'"],
  ['דרור כהן', "שיעור ד'"],
  ['בניהו לשם', "שיעור ד'"],
  ['שהם כהן', "שיעור ו'"],
  ['אלישע גולדברג', "שיעור א'"],
  ['מיכאל שמילה', "שיעור ב'"],
  ['דביר מלמד', "שיעור ג'"],
  ['חגי דה לה פואנטה', "שיעור ד'"],
  ['דביר בן אילוז', "שיעור ד'"],
  ['רועי גליק', "שיעור ו'"],
  ['דוד גנטק', "שיעור א'"],
  ['מיכאל דלטורה', "שיעור ב'", 'אלול'],
  ['חגי קלרמן', "שיעור ג'"],
  ['ידידיה ברט', "שיעור ד'"],
  ['יואב אטדגי', "שיעור ד'"],
  ['בארי אנקרי', "שיעור ו'"],
  ['יונתן שוורץ', "שיעור א'"],
  ['נעם שכטר', "שיעור ב'"],
  ['יאיר ברטוב', "שיעור ג'"],
  ['יהודה בלנק', "שיעור ד'"],
  ['יהונתן מילסטון', "שיעור ד'"],
  ['בעז לבנון', "שיעור ו'"],
  ['הוד פופוביץ', "שיעור א'"],
  ['עמנואל מרגליות', "שיעור ב'"],
  ['יאיר קאודרס', "שיעור ג'"],
  ['מלאכי לבבי', "שיעור ד'"],
  ['ישי ויסנשטרן', "שיעור ד'"],
  ['מתן רייס', "שיעור ו'"],
  ['כרמל יוסקוביץ', "שיעור א'"],
  ['רועי קלפר', "שיעור ב'"],
  ['יאיר קיסלוביץ', "שיעור ג'"],
  ['נעם פפר', "שיעור ד'"],
  ['בעז מנדלסון', "שיעור ו'"],
  ['ידידיה הראל', "שיעור א'"],
  ['אביה אלדר', "שיעור ב'"],
  ['יהב הוכנברג', "שיעור ג'"],
  ['נעם שנהב', "שיעור ד'"],
  ['נדב דדון', "שיעור ה'"],
  ['מתניה אפשטיין', "שיעור ו'"],
  ['אושר משה ויינשטיין', "שיעור א'"],
  ['אביחי קוליץ', "שיעור ב'"],
  ['יהודה פאר', "שיעור ג'"],
  ['עידו בייטנר', "שיעור ד'"],
  ['צור עמישב', "שיעור ה'"],
  ['משה דישי', "שיעור ו'"],
  ['אורי וינוגרד', "שיעור א'"],
  ['אביעד ליבמן', "שיעור ב'"],
  ['יהודה קורצוייל', "שיעור ג'"],
  ['עמיחי רייס', "שיעור ד'"],
  ['רועי שיין', "שיעור ה'"],
  ['הלל ברנובסקי', "שיעור ו'"],
  ["גלעד וילצ'יק", "שיעור א'"],
  ['אחיה פופלינגר', "שיעור ב'"],
  ['יהלי הוכוולד', "שיעור ג'"],
  ['פתחיה ספוטלר', "שיעור ד'"],
  ['רועי שקלים', "שיעור ה'"],
  ['מתן הופמן', "שיעור א'"],
  ['איל שבות', "שיעור ב'"],
  ['יונדב שולמן', "שיעור ג'"],
  ['רועי חמודות', "שיעור ד'"],
  ['רמי פליישמן', "שיעור ה'"],
  ['מאור וולף', "שיעור א'"],
  ['איתי אלימי', "שיעור ב'"],
  ['יעקב אדלר', "שיעור ג'"],
  ['רועי קנוהל', "שיעור ד'"],
  ['שי טסלר', "שיעור ה'"],
  ['יהונתן טסלר', "שיעור א'"],
  ['איתן ישראל דיפני', "שיעור ב'"],
  ['מקס קימל', "שיעור ג'"],
  ['רז ליפשיץ', "שיעור ד'"],
  ['שמואל בנאי', "שיעור ה'"],
  ['איתן לויפר', "שיעור א'"],
  ['איתן מגן', "שיעור ב'"],
  ['נועם לוי', "שיעור ג'"],
  ['שי יפהר', "שיעור ד'"],
  ['יובל כהנא', "שיעור ה'"],
  ['קדם נוימן', "שיעור א'"],
  ['איתן סגל', "שיעור ב'"],
  ['נעם יעקבסון', "שיעור ג'"],
  ['נתן מזרחי', "שיעור ד'"],
  ['יאיר בן סימון', "שיעור ה'"],
  ['עמי רוט', "שיעור א'"],
  ['איתן פלאח', "שיעור ב'"],
  ['נריה תרומי', "שיעור ג'"],
  ['יחיאל אילני', "שיעור ד'"],
  ['יעל פלג', "שיעור ה'"],
  ['אריאל גונן', "שיעור א'"],
  ['מעיין בן-יוסף', "שיעור א'"],
  ['אליאב סלוטניק', "שיעור ב'"],
  ['קובי דיוויס', "שיעור ג'"],
  ['נריה נוסבוים', "שיעור ד'"],
  ['איתן אוליבסטון', "שיעור ה'"],
  ['אחיה ברוך יעקבס', "שיעור א'"],
  ['אליה קליין', "שיעור ב'"],
  ['רביד יוחנן', "שיעור ג'"],
  ['נוה פדור', "שיעור ד'"],
  ['יוחאי קינן', "שיעור ה'"],
  ['אוהד פילבר', "שיעור א'"],
  ['אליצור מלכיאל', "שיעור ב'"],
  ['רועי קלר', "שיעור ג'"],
  ['ניתאי ליב', "שיעור ד'"],
  ['פארי הירש', "שיעור ה'"],
  ['יריב בש', "שיעור א'"],
  ['אלישיב שלו', "שיעור ב'"],
  ['שגיא רמתי', "שיעור ג'"],
  ['נדב אביצור', "שיעור ה'"],
  ['פורת מילר', "שיעור א'"],
  ['אמיתי גלעדי', "שיעור ב'"],
  ['שחר וסטרייך', "שיעור ג'"],
  ['דובי ראק', "שיעור ה'"],
  ['מאיר ויצמן', "שיעור א'"],
  ['אמיתי ניקריטין', "שיעור ב'"],
  ['שי חיימובסקי', "שיעור ג'"],
  ['ישראל אלבוים', "שיעור ה'"],
  ['איל דוד שוהם', "שיעור א'"],
  ['בארי כפיר', "שיעור ב'"],
  ['שלומי לזר', "שיעור ג'"],
  ['מעין סרור', "שיעור ה'"],
  ['עזריה גינזברג', "שיעור א'"],
  ['יהודה מכבי הליקמן', "שיעור ב'"],
  ['תבור לזר', "שיעור ג'"],
  ['גלעד סעדון', "שיעור ד'"],
  ['אלעד טרופר', "שיעור ה'"],
  ['יאיר כהן', "שיעור ו'"],
  ['אופק שופר', "שיעור א'"],
  ['גלעד ליברמן', "שיעור ב'"],
  ['אחיה דרורי', "שיעור ה'"],
  ['אריאל וינגרטן', "שיעור א'"],
  ['דוד קנוהל', "שיעור ב'"],
  ['אבישי דוידי', "שיעור א'"],
  ['דניאל כהן', "שיעור ב'"],
  ['בארי יובל', "שיעור א'"],
  ['הראל בן פזי', "שיעור ב'"],
  ['דרור גלייזר', "שיעור א'"],
  ['הראל עם שלם', "שיעור ב'"],
  ['שלמה טור', "שיעור א'"],
  ['ידידיה הומינר', "שיעור ב'"],
  ['בנימין יצחקי', "שיעור א'"],
  ['יואב זר כבוד', "שיעור ב'"],
  ['עילם אברמוביץ', "שיעור א'"],
  ['יובל טורנהיים', "שיעור ב'"],
  ['נווה גרדוול', "שיעור א'"],
  ['יוגב ערמון', "שיעור ב'"],
  ['ידידיה פרידמאן', "שיעור א'"],
  ['יותם קינן', "שיעור ב'"],
  ['גלעד צמיר', "שיעור א'"],
  ['יחזקאל זגגי', "שיעור ב'"],
  ['ליעם שיפרן', "שיעור א'"],
  ['יקיר אפשטיין', "שיעור ב'"],
  ['איתן דיטש', "שיעור א'"],
  ['משה הרמן', "שיעור ב'"],
  ['נעם פרנקנבורג', "שיעור א'"],
  ['נבו בן שחר', "שיעור ב'"],
  ['גד אונונה', "שיעור א'"],
  ['נבו שטרק', "שיעור ב'"],
  ['לביא רוט', "שיעור א'"],
  ['נועם יוקו', "שיעור ב'"],
  ['אמיתי הורביץ', "שיעור א'"],
  ['נחום טרובוף', "שיעור ב'"],
  ['נתנאל רובין', "שיעור א'"],
  ['נטע מיץ', "שיעור ב'"],
  ['ישי מאוזר', "שיעור א'"],
  ['נטע פורת', "שיעור ב'"],
  ['הלל שפיץ', "שיעור א'"],
  ['נעם אשל', "שיעור ב'"],
  ['גלעד דוויק', "שיעור א'"],
  ['נעם הרבנד', "שיעור ב'"],
  ['ראם סעדיה דרורי', "שיעור א'"],
  ['נעם שחק', "שיעור ב'"],
  ['דב רובינשטיין', "שיעור א'"],
  ['פנחס יודלמן', "שיעור ב'"],
  ['רז דורלכר', "שיעור א'"],
  ['ראובן רוזנר', "שיעור ב'"],
  ['נוה ברט', "שיעור א'"],
  ['רואי מלמד', "שיעור ב'"],
  ['יוסף גטנו', "שיעור א'"],
  ['רועי דויטש', "שיעור ב'"],
  ['בנימין נחום לוטקין', "שיעור א'"],
  ['שחר מאיר', "שיעור ב'"],
  ['יניב וולף', "שיעור א'"],
  ['שלו גרינוולד', "שיעור ב'"],
  ['אסף בן-ארזה', "שיעור א'"],
  ['שקד עמית', "שיעור ב'"],
  ['גלעד ון-לואן', "שיעור א'"],
  ['תומר הרסט', "שיעור ב'"],
  ['דביר קנדרו', "שיעור א'"],
  ['אוריה כוכב', "שיעור ב'"],
  ['זיו אברהם צלקו', "שיעור א'"],
  ['אורי ריס', "שיעור ב'"],
  ['הלל חזן', "שיעור א'"],
  ['אורי שוורץ', "שיעור א'"],
  ['דניאל האבשר', "שיעור א'"],
  ['אורי מונסונגו', "שיעור א'"],
  ['נעם פינגרהוט', "שיעור א'"],
  ['אראל שרייבר', "שיעור א'"],
  ['נוה הרטוב', "שיעור א'"],
  ['איתן אבן-דנאן', "שיעור א'"],
  ['עמית גרוס', "שיעור א'"],
  ['דוד לזר הלפרין', "שיעור א'"],
  ['שי בן-דור', "שיעור א'"],
  ['עמיחי שרלו', "שיעור א'"],
];

function formatUnsetBio(note?: string): string {
  if (!note) return UNSET_DETAIL_TEXT;
  if (note === 'אלול') return `${UNSET_DETAIL_TEXT} (זמן אלול)`;
  if (note === 'נובמבר') return `${UNSET_DETAIL_TEXT} (מחזור נובמבר)`;
  if (note === 'חייל') return `${UNSET_DETAIL_TEXT} (חייל)`;
  return UNSET_DETAIL_TEXT;
}

export const DEMO_STUDENTS: DemoStudentSeed[] = YESHIVA_ROSTER.map(([name, shiur, note], idx) => ({
  uid: `yeshiva_${String(idx + 1).padStart(3, '0')}`,
  displayName: name,
  shiur,
  sedarim: ['בוקר'],
  coffeeLevel: 3,
  tefilaPunctuality: UNSET_DETAIL_TEXT,
  learningStyle: UNSET_DETAIL_TEXT,
  favoriteMasechet: UNSET_DETAIL_TEXT,
  bio: formatUnsetBio(note),
  photoUrl: CURATED_AVATARS[idx % CURATED_AVATARS.length].url,
  isAdminAce: false,
  aceTitle: '',
  aceVoteCount: 0,
  likesReceivedCount: 0,
  superLikesReceivedCount: 0,
}));

export const DEMO_STUDENT_UIDS = new Set(DEMO_STUDENTS.map((s) => s.uid));
