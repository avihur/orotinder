import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  HelpCircle,
  Heart,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { COMMUNITY_ACE_THRESHOLD } from '../constants/yeshivaData';

interface InstructionsModalProps {
  onClose: () => void;
}

export const InstructionsModal: React.FC<InstructionsModalProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/75 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#F8F7F4] border border-[#E7E5E0] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-white border-b border-[#E7E5E0] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#1E3A8A]/10 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 id="instructions-modal-title" className="font-display text-xl font-black text-[#1C1917]">
                איך עובד חברותינדר?
              </h2>
              <p className="text-xs text-[#78716C]">הוראות קצרות לסוויפ, חברותות וסימוני אס</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור הוראות"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#57534E] hover:bg-[#F1EFEA] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
          {/* Swipe Right */}
          <div className="rounded-2xl bg-white border border-emerald-200 p-4 flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
              <ArrowRight className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#15803D]">
                <Heart className="w-4 h-4 fill-emerald-600 shrink-0" />
                <span>סוויפ ימינה — לייק / חברותא</span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#57534E] leading-relaxed">
                החלקה ימינה מסמנת שאתה מעוניין ללמוד יחד! התלמיד יקבל התראה, ואם גם הוא יאשר
                או יעשה עליך סוויפ ימינה — נוצר <strong>Match</strong> ותיפתח שיחה לקביעת סדר.
              </p>
            </div>
          </div>

          {/* Swipe Left */}
          <div className="rounded-2xl bg-white border border-rose-200 p-4 flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-100 text-[#BE123C] flex items-center justify-center shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#BE123C]">
                <X className="w-4 h-4 shrink-0" />
                <span>סוויפ שמאלה — מיתותא (דילוג)</span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#57534E] leading-relaxed">
                החלקה שמאלה מדלגת על הכרטיסייה לעת עתה בלי לשלוח התראה. תמיד אפשר להחזיר את
                המיתותות או לחפש תלמיד ספציפי בחיפוש שבתחתית הדף.
              </p>
            </div>
          </div>

          {/* Up & Down gestures */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white border border-[#E7E5E0] p-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1E3A8A] flex items-center justify-center shrink-0">
                <ArrowUp className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-xs sm:text-sm text-[#1C1917] flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span>למעלה — סדר בוקר</span>
                </p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  הזמנה בולטת פעם אחת ביום לסדר בוקר.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E7E5E0] p-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#F1EFEA] text-[#57534E] flex items-center justify-center shrink-0">
                <ArrowDown className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-xs sm:text-sm text-[#1C1917]">למטה — פתיחת סינון</p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  משיכה למטה פותחת סינון לפי שיעורים, סדר ואסים.
                </p>
              </div>
            </div>
          </div>

          {/* 25 Ace Marks Rule */}
          <div className="rounded-2xl bg-gradient-to-l from-[#FFFBEB] via-[#FEF3C7]/70 to-white border border-amber-300 p-4 flex items-start gap-3.5 shadow-sm">
            <div className="w-11 h-11 rounded-xl bg-amber-400/25 text-[#B45309] flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#92400E]">
                <Sparkles className="w-4 h-4 text-[#B45309] shrink-0" />
                <span>סימון אס — לחיצה כפולה & כלל ה-{COMMUNITY_ACE_THRESHOLD}</span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#78350F] leading-relaxed">
                לחיצה כפולה על כרטיסייה של תלמיד מעניקה לו <strong>סימון אס</strong> (עד 2
                סימונים ביום).{' '}
                <strong className="underline decoration-amber-500">
                  מי שמקבל {COMMUNITY_ACE_THRESHOLD} סימוני אס מהחברים מקבל סימון אס רשמי
                </strong>{' '}
                ומופיע עם תג מוזהב במסך הדירוגים!
              </p>
            </div>
          </div>

          {/* Always accessible hint */}
          <div className="rounded-xl bg-white/80 border border-[#E7E5E0] px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#57534E]">
            <HelpCircle className="w-4 h-4 text-[#1E3A8A] shrink-0" />
            <span>
              אפשר לפתוח את ההוראות האלה בכל רגע בלחיצה על כפתור סימן השאלה (<strong>?</strong>)
              בראש המסך.
            </span>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-5 pt-2 bg-[#F8F7F4]">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-2xl bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
          >
            הבנתי, בוא נתחיל!
          </button>
        </div>
      </div>
    </div>
  );
};
