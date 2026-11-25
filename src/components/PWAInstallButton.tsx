import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-[#1E3A8A] text-white font-medium transition-colors hover:bg-[#172554] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>התקן לנייד</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 min-h-[40px] rounded-xl border border-[#D6D3CD] bg-white text-[#1C1917] font-medium transition-colors hover:bg-[#F1EFEA] whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-sm'
          }`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>התקן באייפון</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E7E5E0] p-6 shadow-xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-xl font-bold text-[#1C1917]">
                  הוספת חברותינדר למסך הבית
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="סגור"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F1EFEA]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#57534E] leading-relaxed list-decimal list-inside">
                <li>
                  לחץ על כפתור <strong>השיתוף (Share)</strong> בסרגל התחתון של Safari.
                </li>
                <li>
                  גלול למטה ובחר <strong>הוסף למסך הבית (Add to Home Screen)</strong>.
                </li>
                <li>
                  לחץ <strong>הוסף</strong> — האפליקציה תיפתח במסך מלא כמו אפליקציה רגילה.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172554] transition-colors"
              >
                הבנתי, תודה
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
