import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  Hand,
  Heart,
  HelpCircle,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { COMMUNITY_ACE_THRESHOLD, CURATED_AVATARS } from '../constants/yeshivaData';
import type { StudentProfile, SwipeDirection } from '../types';
import { SwipeCard } from './SwipeCard';

interface InstructionsModalProps {
  onClose: () => void;
  isFirstTime?: boolean;
}

const DUMMY_ME: StudentProfile = {
  uid: 'tutorial_me',
  displayName: 'מתרגל',
  shiur: "שיעור ב'",
  sedarim: ['בוקר'],
  coffeeLevel: 3,
  tefilaPunctuality: 'שעון מעורר שוויצרי',
  learningStyle: 'עיון עמוק ורמב"ן',
  favoriteMasechet: 'בבא מציעא',
  bio: 'כרטיסיית תרגול מקומית',
  photoUrl: CURATED_AVATARS[0].url,
  isAdminAce: false,
  aceTitle: '',
  aceVoteCount: 0,
  likesReceivedCount: 0,
  superLikesReceivedCount: 0,
  lastSuperLikeDate: '',
  isDemo: true,
  isActive: true,
};

interface TutorialStepSpec {
  student: StudentProfile;
  requiredAction: 'pass' | 'like' | 'doubletap';
  stepTitle: string;
  stepInstruction: string;
  wrongHint: string;
  buttonLabel: string;
}

const TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    student: {
      uid: 'tutorial_card_1',
      displayName: 'ירמיהו הדוגמה',
      shiur: "שיעור ב'",
      sedarim: ['בוקר', 'ערב'],
      coffeeLevel: 4,
      tefilaPunctuality: 'שעון מעורר שוויצרי',
      learningStyle: 'עיון עמוק ורמב"ן',
      favoriteMasechet: 'בבא מציעא',
      bio: 'כרטיסיית ניסיון (1/3) — לא נשמר במסד הנתונים! החלק את הכרטיסייה שמאלה כדי לתרגל ״מיתותא״ (דילוג).',
      photoUrl: CURATED_AVATARS[1].url,
      isAdminAce: false,
      aceTitle: '',
      aceVoteCount: 3,
      likesReceivedCount: 12,
      superLikesReceivedCount: 1,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
    },
    requiredAction: 'pass',
    stepTitle: 'משימה 1 מתוך 3: החלקה שמאלה (מיתותא)',
    stepInstruction: 'גרור את הכרטיסייה שמאלה כדי לדלג על מועמד — בלי לשלוח שום התראה.',
    wrongHint: 'בתרגול הזה יש להחליק שמאלה (מיתותא)!',
    buttonLabel: 'תרגל החלקה שמאלה (מיתותא)',
  },
  {
    student: {
      uid: 'tutorial_card_2',
      displayName: 'נחמן הפיקטיבי',
      shiur: "שיעור ג'",
      sedarim: ['בוקר'],
      coffeeLevel: 3,
      tefilaPunctuality: 'מגיע בדיוק לקדושה',
      learningStyle: 'בקיאות בטיל (2 דפים בשעה)',
      favoriteMasechet: 'קידושין',
      bio: 'כרטיסיית ניסיון (2/3) — החלק ימינה כדי להציע חברותא (לייק)! ניסיון זה מקומי בלבד.',
      photoUrl: CURATED_AVATARS[0].url,
      isAdminAce: false,
      aceTitle: '',
      aceVoteCount: 8,
      likesReceivedCount: 19,
      superLikesReceivedCount: 2,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
    },
    requiredAction: 'like',
    stepTitle: 'משימה 2 מתוך 3: החלקה ימינה (חברותא!)',
    stepInstruction: 'גרור את הכרטיסייה ימינה כדי לשלוח הצעה לחברותא!',
    wrongHint: 'בתרגול הזה יש להחליק ימינה (חברותא!)!',
    buttonLabel: 'תרגל החלקה ימינה (חברותא!)',
  },
  {
    student: {
      uid: 'tutorial_card_3',
      displayName: 'שמעון הניסיון',
      shiur: "שיעור ד'",
      sedarim: ['בוקר', 'צהריים', 'ערב'],
      coffeeLevel: 5,
      tefilaPunctuality: 'קפה ביד עוד לפני ברוך שאמר',
      learningStyle: 'מפרק קושיות רעק"א',
      favoriteMasechet: 'בבא בתרא',
      bio: 'כרטיסיית ניסיון (3/3) — לחץ פעמיים במהירות (Double Tap) על הכרטיסייה כדי לתת הצבעת אס!',
      photoUrl: CURATED_AVATARS[2].url,
      isAdminAce: false,
      aceTitle: '',
      aceVoteCount: 24,
      likesReceivedCount: 31,
      superLikesReceivedCount: 4,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
    },
    requiredAction: 'doubletap',
    stepTitle: 'משימה 3 מתוך 3: לחיצה כפולה (הצבעת אס)',
    stepInstruction: 'הקש פעמיים במהירות על הכרטיסייה כדי להעניק לתלמיד סימון אס!',
    wrongHint: 'בתרגול הזה יש ללחוץ פעמיים על הכרטיסייה (Double Tap)!',
    buttonLabel: 'תרגל לחיצה כפולה (הצבעת אס)',
  },
];

export const InstructionsModal: React.FC<InstructionsModalProps> = ({
  onClose,
  isFirstTime = false,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(isFirstTime ? 0 : TUTORIAL_STEPS.length);
  const [forcedDirection, setForcedDirection] = useState<SwipeDirection | null>(null);
  const [tutorialAceVoted, setTutorialAceVoted] = useState(false);

  const isCompleted = stepIndex >= TUTORIAL_STEPS.length;
  const currentStep = !isCompleted ? TUTORIAL_STEPS[stepIndex] : null;
  const nextStep = stepIndex + 1 < TUTORIAL_STEPS.length ? TUTORIAL_STEPS[stepIndex + 1] : null;

  const advanceTutorial = () => {
    setForcedDirection(null);
    setStepIndex((prev) => prev + 1);
  };

  const handleRestartTutorial = () => {
    setForcedDirection(null);
    setTutorialAceVoted(false);
    setStepIndex(0);
  };

  const triggerStepButton = () => {
    if (!currentStep) return;
    if (currentStep.requiredAction === 'doubletap') {
      setTutorialAceVoted(true);
      window.setTimeout(() => {
        advanceTutorial();
      }, 650);
      return;
    }
    setForcedDirection(currentStep.requiredAction);
    window.setTimeout(() => {
      advanceTutorial();
    }, 260);
  };

  const canCloseNow = !isFirstTime || isCompleted;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#F8F7F4] border border-[#E7E5E0] shadow-2xl overflow-hidden my-auto flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-white border-b border-[#E7E5E0] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1E3A8A]/10 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="instructions-modal-title"
                className="font-display text-xl font-black text-[#1C1917] truncate"
              >
                {!isCompleted ? 'תרגול פתיחה — 3 כרטיסיות ניסיון' : 'איך עובד חברותינדר?'}
              </h2>
              <p className="text-xs text-[#78716C] truncate">
                {!isCompleted
                  ? 'תרגול מקומי בלבד (ללא שמירה במסד הנתונים)'
                  : 'מקרא הפעולות המלא של בית המדרש'}
              </p>
            </div>
          </div>

          {canCloseNow && (
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור הוראות"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#57534E] hover:bg-[#F1EFEA] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {!isCompleted && currentStep ? (
            <div className="space-y-3">
              {/* Step Progress Strip */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: '1. שמאלה', icon: ArrowLeft },
                  { label: '2. ימינה', icon: ArrowRight },
                  { label: '3. לחיצה כפולה', icon: Award },
                ].map((st, idx) => {
                  const done = stepIndex > idx;
                  const active = stepIndex === idx;
                  const Icon = st.icon;
                  return (
                    <div
                      key={st.label}
                      className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        done
                          ? 'bg-emerald-50 border-emerald-300 text-[#15803D]'
                          : active
                          ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-sm'
                          : 'bg-white border-[#E7E5E0] text-[#78716C]'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{st.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-white border border-[#1E3A8A]/20 px-4 py-3 shadow-sm">
                <p className="text-sm font-bold text-[#1E3A8A]">{currentStep.stepTitle}</p>
                <p className="text-xs text-[#57534E] mt-0.5">{currentStep.stepInstruction}</p>
              </div>

              {/* Practice Card Stage (Zero DB operations) */}
              <div className="relative w-full max-w-[360px] mx-auto h-[410px] touch-none select-none overscroll-none">
                {nextStep && (
                  <SwipeCard
                    key={nextStep.student.uid}
                    student={nextStep.student}
                    myProfile={DUMMY_ME}
                    isTop={false}
                    canSuperLike={true}
                    onSwipe={() => undefined}
                  />
                )}
                <SwipeCard
                  key={currentStep.student.uid}
                  student={
                    tutorialAceVoted && currentStep.requiredAction === 'doubletap'
                      ? {
                          ...currentStep.student,
                          aceVoteCount: currentStep.student.aceVoteCount + 1,
                        }
                      : currentStep.student
                  }
                  myProfile={DUMMY_ME}
                  isTop={true}
                  canSuperLike={true}
                  canAceVote={currentStep.requiredAction === 'doubletap'}
                  allowDoubleTapAce={currentStep.requiredAction === 'doubletap'}
                  allowedDirections={
                    currentStep.requiredAction === 'doubletap'
                      ? []
                      : [currentStep.requiredAction]
                  }
                  wrongActionHint={currentStep.wrongHint}
                  forcedDirection={forcedDirection}
                  hasVotedAce={tutorialAceVoted}
                  onSwipe={(dir) => {
                    if (dir === currentStep.requiredAction) {
                      advanceTutorial();
                    }
                  }}
                  onDoubleTapAce={() => {
                    if (currentStep.requiredAction === 'doubletap' && !tutorialAceVoted) {
                      setTutorialAceVoted(true);
                      window.setTimeout(() => {
                        advanceTutorial();
                      }, 650);
                    }
                  }}
                />
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={triggerStepButton}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl border border-[#D6D3CD] bg-white text-xs font-semibold text-[#1C1917] hover:bg-[#F1EFEA] transition-colors cursor-pointer"
                >
                  <Hand className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>{currentStep.buttonLabel}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {isFirstTime && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-black text-[#1C1917] truncate">
                        כל הכבוד! השלמת את 3 כרטיסיות התרגול
                      </h3>
                      <p className="text-[11px] text-[#57534E]">
                        שום פעולה מהתרגול לא נשמרה במסד הנתונים. הנה מקרא הפעולות לפני שמתחילים:
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Full Action Key / Instructions Screen */}
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-white border border-emerald-200 p-3.5 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                    <Heart className="w-4 h-4 fill-emerald-600" />
                  </div>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    <strong className="text-[#15803D]">סוויפ ימינה — חברותא:</strong> שולח הצעה
                    והתראה. אם גם הוא מאשר — נוצר Match ונפתח צ׳אט. אפשר גם לבטל לייק בכל רגע.
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-rose-200 p-3.5 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-100 text-[#BE123C] flex items-center justify-center shrink-0">
                    <ArrowLeft className="w-4 h-4" />
                  </div>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    <strong className="text-[#BE123C]">סוויפ שמאלה — מיתותא:</strong> דילוג שקט
                    ללא שליחת התראה. תמיד ניתן להחזיר או לחפש תלמיד.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-white border border-[#E7E5E0] p-3 flex items-start gap-2.5">
                    <ArrowUp className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#57534E]">
                      <strong className="text-[#1C1917] inline-flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                        למעלה:
                      </strong>{' '}
                      הזמנה לסדר בוקר (1 ביום).
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white border border-[#E7E5E0] p-3 flex items-start gap-2.5">
                    <ArrowDown className="w-4 h-4 text-[#57534E] shrink-0 mt-0.5" />
                    <p className="text-xs text-[#57534E]">
                      <strong className="text-[#1C1917]">למטה:</strong> משיכה למטה פותחת סינון.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-l from-[#FFFBEB] via-[#FEF3C7]/70 to-white border border-amber-300 p-3.5 flex items-start gap-3">
                  <Award className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#78350F] leading-relaxed">
                    <strong className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      סימון אס ({COMMUNITY_ACE_THRESHOLD} הצבעות):
                    </strong>{' '}
                    לחיצה כפולה נותנת הצבעת אס (עד 2 ביום). {COMMUNITY_ACE_THRESHOLD} הצבעות
                    מעניקות תג אס רשמי!
                  </p>
                </div>

                <div className="rounded-xl bg-white/80 border border-[#E7E5E0] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#57534E]">
                  <div className="flex items-center gap-2 min-w-0">
                    <HelpCircle className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                    <span>אפשר לחזור לכאן תמיד בלחיצה על סימן השאלה (?) בראש המסך.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRestartTutorial}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D6D3CD] bg-white text-[11px] font-bold text-[#1E3A8A] hover:bg-[#F1EFEA] shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>תרגל כרטיסיות</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="p-4 pt-2 bg-[#F8F7F4] border-t border-[#E7E5E0] shrink-0">
          <button
            type="button"
            disabled={!canCloseNow}
            onClick={onClose}
            className={`w-full min-h-[48px] rounded-2xl font-bold text-sm shadow-sm transition-colors ${
              canCloseNow
                ? 'bg-[#1E3A8A] hover:bg-[#172554] text-white cursor-pointer'
                : 'bg-[#E7E5E0] text-[#78716C] cursor-not-allowed'
            }`}
          >
            {canCloseNow
              ? isFirstTime
                ? 'יאללה, ממשיכים!'
                : 'סגור הוראות'
              : `השלם את תרגול הכרטיסיות (${Math.min(stepIndex + 1, 3)}/3)`}
          </button>
        </div>
      </div>
    </div>
  );
};
