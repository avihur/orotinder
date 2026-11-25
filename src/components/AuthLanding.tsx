import React from 'react';
import { Award, Bell, BookOpen, HelpCircle, LogIn, MessageSquare, Moon, Sun } from 'lucide-react';
import { HERO_BEIT_MIDRASH_IMAGE } from '../constants/yeshivaData';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthLandingProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  onOpenInstructions?: () => void;
  isDark?: boolean;
  onToggleDark?: () => void;
}

export const AuthLanding: React.FC<AuthLandingProps> = ({
  onSignIn,
  signingIn,
  authError,
  onOpenInstructions,
  isDark = false,
  onToggleDark,
}) => {
  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-[#E7E5E0] bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/IMG_4842_ca7503fe.jpeg"
              alt="לוגו ישיבת אורות שאול"
              className="w-9 h-9 rounded-full object-cover border border-[#E7E5E0] bg-white shadow-sm shrink-0"
            />
            <span className="font-display text-2xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap">
              חברותינדר
            </span>
          </div>

          <div className="hidden md:flex items-center gap-6 text-sm text-[#57534E]">
            <span className="whitespace-nowrap">ישיבת אורות שאול</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">סוויפ לחברותא</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">דירוגים</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            {onToggleDark && (
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={isDark ? 'מצב יום' : 'מצב לילה'}
                title={isDark ? 'מצב יום' : 'מצב לילה'}
                className="w-9 h-9 rounded-full flex items-center justify-center border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F1EFEA] hover:text-[#1E3A8A] transition-colors cursor-pointer shrink-0"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            {onOpenInstructions && (
              <button
                type="button"
                onClick={onOpenInstructions}
                aria-label="הוראות שימוש"
                title="הוראות שימוש"
                className="w-9 h-9 rounded-full flex items-center justify-center border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F1EFEA] hover:text-[#1E3A8A] transition-colors cursor-pointer shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main 2-column balanced desktop split */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-16 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch w-full">
          {/* Copy + CTA Column */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#B45309]">
              ישיבת אורות שאול · בית המדרש
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-black text-[#1C1917] leading-[1.12] text-balance">
              מוצאים חברותא לסדר בוקר בהחלקה אחת.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#57534E] leading-relaxed max-w-xl">
              טינדר הסתלבט של הישיבה: כרטיסיות של כל החבר׳ה עם מדדי קפה, דיוק לתפילה וסגנון
              לימוד, תגי אסים נבחרים, התראה מיידית בטלפון כשמישהו מתעניין וצ׳אט לסגירת מסכת.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-3 min-h-[52px] px-7 py-3.5 rounded-xl bg-[#1E3A8A] text-white text-base font-semibold hover:bg-[#172554] active:scale-[0.99] transition-all disabled:opacity-60 shadow-sm cursor-pointer"
              >
                <LogIn className="w-5 h-5 shrink-0" />
                <span>{signingIn ? 'מתחבר עם Google...' : 'כניסה עם חשבון Google'}</span>
              </button>
            </div>

            {authError && (
              <p className="mt-3 text-sm text-[#BE123C] font-medium" role="alert">
                {authError}
              </p>
            )}

            {/* Clean unboxed feature highlights separated by hairline dividers */}
            <div className="mt-10 pt-8 border-t border-[#E7E5E0] grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <div className="flex items-center gap-2 text-[#1C1917] font-semibold text-sm">
                  <Bell className="w-4 h-4 text-[#1E3A8A]" />
                  <span>התראה מיידית</span>
                </div>
                <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                  עשית סוויפ ימינה? החבר מקבל התראה ומאשר או מדלג בלחיצה.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-[#1C1917] font-semibold text-sm">
                  <Award className="w-4 h-4 text-[#B45309]" />
                  <span>אסים ומובילים</span>
                </div>
                <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                  תג אס רשמי ממנהל + הצבעת תלמידים ללוח המבוקשים של הישיבה.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-[#1C1917] font-semibold text-sm">
                  <MessageSquare className="w-4 h-4 text-[#15803D]" />
                  <span>מאץ׳ וצ׳אט סדר</span>
                </div>
                <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                  הזמנה יומית לסדר בוקר וצ׳אט מהיר לקביעת מסכת ושעה.
                </p>
              </div>
            </div>
          </div>

          {/* Editorial Hero Photography Column */}
          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[300px] lg:min-h-[480px] rounded-2xl overflow-hidden border border-[#E7E5E0] bg-[#E7E5E0]">
              <img
                src={HERO_BEIT_MIDRASH_IMAGE}
                alt="בית המדרש של ישיבת אורות שאול באור בוקר"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                <div className="flex items-center gap-2 text-xs text-white/85">
                  <BookOpen className="w-4 h-4 text-amber-300" />
                  <span>סדר בוקר</span>
                  <span aria-hidden="true">·</span>
                  <span>סדר צהריים</span>
                  <span aria-hidden="true">·</span>
                  <span>סדר ערב</span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold leading-snug">
                  ״או חברותא או מיתותא — או לפחות כוס קפה שחור ליד הסטנדר״
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 text-center text-xs text-[#78716C] border-t border-[#E7E5E0]/70">
        כל הזכויות שמורות לאבינעם הורביץ 2026
      </footer>
    </div>
  );
};
