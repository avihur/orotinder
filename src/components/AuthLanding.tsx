import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  HelpCircle,
  LogIn,
  Moon,
  Search,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { DEMO_STUDENTS } from '../constants/yeshivaData';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthLandingProps {
  onSignIn: (preselectedClaimUid?: string) => void;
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
  const [rosterQuery, setRosterQuery] = useState('');
  const [selectedClaimUid, setSelectedClaimUid] = useState<string>('');
  const [pickerHint, setPickerHint] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedStudent = useMemo(
    () => DEMO_STUDENTS.find((s) => s.uid === selectedClaimUid) || null,
    [selectedClaimUid]
  );

  const filteredRoster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    const list = !q
      ? [...DEMO_STUDENTS]
      : DEMO_STUDENTS.filter(
          (s) => s.displayName.toLowerCase().includes(q) || s.shiur.toLowerCase().includes(q)
        );
    list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'he'));
    return list;
  }, [rosterQuery]);

  const handleClaimSignIn = () => {
    if (!selectedClaimUid) {
      setPickerHint('בחר תחילה את השם שלך מרשימת הישיבה כדי לשייך את הכרטיסייה.');
      searchInputRef.current?.focus();
      return;
    }
    setPickerHint(null);
    onSignIn(selectedClaimUid);
  };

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

      {/* Main Centered Login Flow */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 flex items-center justify-center">
        <div className="w-full flex flex-col justify-center">
          <div className="w-full">
            <p className="text-sm font-semibold text-[#B45309]">
              ישיבת אורות שאול · בית המדרש
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-5xl font-black text-[#1C1917] leading-[1.14] text-balance">
              או חברותא או מיתותא (או סתם ניסיון לפעם אחת)
            </h1>
            <p className="mt-3.5 text-sm sm:text-base text-[#57534E] leading-relaxed">
              תפסיק לסמן לכולם מהסטנדר מרחוק — בוא נמצא לך מישהו לריב איתו על רש״י בכבוד. בחר
              את שמך מהרשימה, התחבר עם Google, וסגור סדר לפני שהקפה מתקרר.
            </p>

            {/* Claim Your Card Roster Selector */}
            <div className="mt-6 rounded-2xl bg-white border border-[#D6D3CD] p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-[#1C1917] flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#1E3A8A]" />
                  <span>מי אתה מרשימת הישיבה? (Claim Your Card)</span>
                </span>
                {selectedStudent && (
                  <button
                    type="button"
                    onClick={() => setSelectedClaimUid('')}
                    className="text-[11px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    שנה בחירה
                  </button>
                )}
              </div>

              {selectedStudent ? (
                <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-700/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={selectedStudent.photoUrl}
                      alt={selectedStudent.displayName}
                      className="w-10 h-10 rounded-lg object-cover object-top border border-emerald-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1C1917] truncate">
                        {selectedStudent.displayName}
                      </p>
                      <p className="text-xs text-[#15803D] font-medium">
                        {selectedStudent.shiur} · נבחר לשיוך הכרטיסייה
                      </p>
                    </div>
                  </div>
                  <Check className="w-5 h-5 text-[#15803D] shrink-0" />
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#78716C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={rosterQuery}
                      onChange={(e) => {
                        setRosterQuery(e.target.value);
                        setPickerHint(null);
                      }}
                      placeholder="חפש את שמך המלא או השיעור..."
                      aria-label="חיפוש שמך ברשימת הישיבה"
                      className="w-full min-h-[40px] pr-9 pl-8 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:bg-white"
                    />
                    {rosterQuery && (
                      <button
                        type="button"
                        onClick={() => setRosterQuery('')}
                        aria-label="נקה חיפוש"
                        className="absolute left-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#78716C] hover:bg-[#E7E5E0] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="max-h-44 overflow-y-auto divide-y divide-[#F1EFEA] border border-[#E7E5E0] rounded-xl bg-[#FAF9F7]">
                    {filteredRoster.length === 0 ? (
                      <p className="p-3 text-xs text-[#78716C] text-center">
                        לא נמצא שם תואם ל״{rosterQuery.trim()}״
                      </p>
                    ) : (
                      filteredRoster.slice(0, 50).map((student) => (
                        <button
                          key={student.uid}
                          type="button"
                          onClick={() => {
                            setSelectedClaimUid(student.uid);
                            setPickerHint(null);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-right hover:bg-white transition-colors cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-semibold text-[#1C1917] truncate">
                            {student.displayName}
                          </span>
                          <span className="text-[11px] font-medium text-[#78716C] shrink-0">
                            {student.shiur}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}

              {pickerHint && (
                <p className="text-xs text-[#BE123C] font-semibold" role="alert">
                  {pickerHint}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleClaimSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-3 min-h-[52px] px-7 py-3.5 rounded-xl bg-[#1E3A8A] text-white text-base font-semibold hover:bg-[#172554] active:scale-[0.99] transition-all disabled:opacity-60 shadow-sm cursor-pointer"
              >
                <LogIn className="w-5 h-5 shrink-0" />
                <span>
                  {signingIn
                    ? 'מתחבר עם Google...'
                    : selectedStudent
                    ? `התחבר עם Google ושייך את ${selectedStudent.displayName}`
                    : 'בחר את שמך והתחבר עם Google'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSignIn(undefined)}
                disabled={signingIn}
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-xl border border-[#D6D3CD] bg-white text-xs sm:text-sm font-semibold text-[#1C1917] hover:bg-[#F1EFEA] transition-colors disabled:opacity-60 cursor-pointer"
              >
                כבר שייכת כרטיסייה בעבר? כניסה ישירה עם Google
              </button>
            </div>

            {authError && (
              <p className="mt-3 text-sm text-[#BE123C] font-medium" role="alert">
                {authError}
              </p>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 text-center text-xs text-[#78716C] border-t border-[#E7E5E0]/70">
        כל הזכויות שמורות לאבינעם הורביץ 2026
      </footer>
    </div>
  );
};
