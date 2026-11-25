import React, { useState } from 'react';
import { CheckCircle2, Download, MoreVertical, PlusSquare, Share, Smartphone } from 'lucide-react';

interface InstallGateModalProps {
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onConfirmInstalled: () => void;
}

export const InstallGateModal: React.FC<InstallGateModalProps> = ({
  isInstallable,
  isIOS,
  onInstall,
  onConfirmInstalled,
}) => {
  const [installing, setInstalling] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState(false);

  const handleNativeInstall = async () => {
    setInstalling(true);
    setDismissedNotice(false);
    try {
      const accepted = await onInstall();
      if (accepted) {
        onConfirmInstalled();
      } else {
        setDismissedNotice(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-gate-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0F172A]/85 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#F8F7F4] border border-[#E7E5E0] shadow-2xl overflow-hidden my-auto">
        {/* Header Banner */}
        <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E40AF] to-[#172554] px-6 py-7 text-white text-center">
          <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-white shadow-lg border-2 border-white/90 p-0.5">
            <img
              src="/pwa-192x192.png"
              alt="סמל חברותינדר"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
          <p className="mt-3 text-xs font-semibold tracking-wide text-amber-300">
            שלב חובה בפתיחה ראשונה · ישיבת אורות שאול
          </p>
          <h2 id="install-gate-title" className="mt-1 font-display text-2xl sm:text-3xl font-black">
            מורידים את חברותינדר למסך הבית
          </h2>
          <p className="mt-2 text-sm text-blue-100 leading-relaxed">
            כדי להשתמש בחברותינדר בנוחות ולקבל התראות מיידיות על חברותות ומאצ׳ים, יש להוריד
            את האפליקציה כקיצור דרך למכשיר.
          </p>
        </div>

        {/* Action Body */}
        <div className="p-6 space-y-5">
          {isInstallable ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleNativeInstall()}
                className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-base shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>{installing ? 'מתקין אפליקציה...' : 'התקן אפליקציית קיצור דרך עכשיו'}</span>
              </button>

              {dismissedNotice && (
                <p className="text-xs font-medium text-[#BE123C] text-center">
                  ההתקנה בוטלה — לחץ שוב על הכפתור למעלה ואשר הוספה למסך הבית כדי להמשיך.
                </p>
              )}

              <p className="text-xs text-[#57534E] text-center leading-relaxed">
                לאחר ההתקנה ייפתחו מיד הוראות השימוש של הסוויפ והאסים.
              </p>
            </div>
          ) : isIOS ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#E7E5E0] p-4 space-y-3 text-sm text-[#1C1917]">
                <p className="font-bold text-[#1E3A8A] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>התקנה באייפון / אייפד (Safari):</span>
                </p>
                <ol className="space-y-2.5 text-xs sm:text-sm text-[#57534E] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      לחץ על כפתור <strong className="text-[#1C1917]">השיתוף</strong>{' '}
                      <Share className="inline w-4 h-4 text-[#1E3A8A] mx-0.5" /> בסרגל התחתון של Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      גלול למטה ובחר{' '}
                      <strong className="text-[#1C1917]">הוסף למסך הבית</strong>{' '}
                      <PlusSquare className="inline w-4 h-4 text-[#1E3A8A] mx-0.5" /> (Add to Home Screen).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      לחץ <strong className="text-[#1C1917]">הוסף</strong> ופתח את האפליקציה מהאייקון
                      שנוצר במסך הבית.
                    </span>
                  </li>
                </ol>
              </div>

              <button
                type="button"
                onClick={onConfirmInstalled}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>הוספתי למסך הבית — המשך להוראות</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#E7E5E0] p-4 space-y-3">
                <p className="font-bold text-sm text-[#1E3A8A] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>הוספת קיצור דרך למסך הבית / לשולחן העבודה:</span>
                </p>
                <ol className="space-y-2 text-xs sm:text-sm text-[#57534E] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      פתח את תפריט הדפדפן <MoreVertical className="inline w-4 h-4 text-[#1C1917]" />{' '}
                      (או לחץ על אייקון ההתקנה בשורת הכתובת).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#1E3A8A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      בחר <strong className="text-[#1C1917]">התקנת אפליקציה</strong> או{' '}
                      <strong className="text-[#1C1917]">הוספה למסך הבית</strong>.
                    </span>
                  </li>
                </ol>
              </div>

              <button
                type="button"
                onClick={onConfirmInstalled}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>התקנתי קיצור דרך — המשך להוראות</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
