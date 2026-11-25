import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpen,
  ChevronDown,
  Clock,
  Coffee,
  Flame,
  Heart,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import {
  calculateChavrutaCompatibility,
  COFFEE_LEVEL_LABELS,
  COMMUNITY_ACE_THRESHOLD,
  isAnyAce,
  isCommunityAce,
} from '../constants/yeshivaData';
import type { StudentProfile, SwipeDirection } from '../types';
import { playSwipeSound } from '../utils/swipeSounds';

interface StudentExpandedModalProps {
  student: StudentProfile;
  myProfile?: StudentProfile | null;
  canSuperLike: boolean;
  hasVotedAce?: boolean;
  onClose: () => void;
  onSwipe: (direction: SwipeDirection) => void;
  onAceVote?: () => void;
}

export const StudentExpandedModal: React.FC<StudentExpandedModalProps> = ({
  student,
  myProfile = null,
  canSuperLike,
  hasVotedAce = false,
  onClose,
  onSwipe,
  onAceVote,
}) => {
  const aceActive = isAnyAce(student);
  const communityAce = isCommunityAce(student);
  const compatibility = calculateChavrutaCompatibility(myProfile, student);
  const voteProgressPct = Math.min(
    100,
    Math.round(((student.aceVoteCount || 0) / COMMUNITY_ACE_THRESHOLD) * 100)
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleAction = (direction: SwipeDirection) => {
    if (direction === 'superlike' && !canSuperLike) return;
    playSwipeSound(direction);
    onSwipe(direction);
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="expanded-student-name"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <motion.article
        layoutId={`student-card-${student.uid}`}
        transition={{ type: 'spring', stiffness: 320, damping: 29, mass: 0.88 }}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full h-full sm:h-[90vh] sm:max-h-[820px] sm:max-w-xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl ${
          aceActive
            ? 'bg-gradient-to-b from-[#FFFDF2] via-[#FEF7DA] to-[#FCEBA8] dark:from-[#2C2108] dark:via-[#231A07] dark:to-[#1B1405] sm:border-2 sm:border-amber-400'
            : 'bg-white dark:bg-[#131B2E] sm:border sm:border-[#E7E5E0]'
        }`}
      >
        {/* Expandable Portrait Hero */}
        <motion.div
          layoutId={`student-photo-${student.uid}`}
          transition={{ type: 'spring', stiffness: 320, damping: 29, mass: 0.88 }}
          className="relative h-[44vh] min-h-[260px] max-h-[390px] bg-[#ECEAE4] overflow-hidden shrink-0"
        >
          {student.photoUrl ? (
            <img
              src={student.photoUrl}
              alt={student.displayName}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${
                student.photoUrl.startsWith('data:image/') ? 'object-center' : 'object-top'
              }`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#1E3A8A]/10 to-[#B45309]/10 text-[#57534E]">
              <User className="w-16 h-16 opacity-40" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35" />

          {/* Top Floating Controls */}
          <div className="absolute top-3.5 inset-x-4 flex items-center justify-between gap-2 z-10">
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור פרופיל מורחב"
              className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-md border border-white/25 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              {aceActive && (
                <div className="inline-flex items-center gap-1.5 bg-gradient-to-l from-amber-400 via-yellow-300 to-amber-500 text-[#451A03] px-3 py-1.5 rounded-xl text-xs font-bold shadow-md border border-amber-100/80">
                  <Award className="w-3.5 h-3.5 text-[#78350F] shrink-0" />
                  <span>
                    {student.isAdminAce
                      ? student.aceTitle || 'אס רשמי של הישיבה'
                      : communityAce
                      ? 'אס הקהילה'
                      : 'אס מוביל'}
                  </span>
                </div>
              )}

              {onAceVote && (
                <button
                  type="button"
                  onClick={onAceVote}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl text-xs font-bold backdrop-blur-md border transition-colors cursor-pointer ${
                    hasVotedAce
                      ? 'bg-amber-400 text-[#451A03] border-amber-200'
                      : 'bg-black/50 hover:bg-amber-500/90 text-white border-white/25'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{hasVotedAce ? 'הצבעת אס ✓' : 'הצבע אס'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Identity Overlay */}
          <div className="absolute bottom-0 inset-x-0 px-5 sm:px-6 pb-4 pt-10 text-white">
            <div className="flex items-baseline justify-between gap-3">
              <h2
                id="expanded-student-name"
                className="font-display text-3xl sm:text-4xl font-black leading-tight"
              >
                {student.displayName}
              </h2>
              <span className="text-sm sm:text-base font-semibold text-amber-200 whitespace-nowrap shrink-0">
                {student.shiur}
              </span>
            </div>

            <div className="mt-2 flex items-center gap-2 flex-wrap">
              {student.availableNow && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600/95 text-white shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-200 animate-pulse" />
                  <span>פנוי לסדר עכשיו</span>
                </span>
              )}

              {compatibility && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                    compatibility.score >= 75
                      ? 'bg-emerald-500/90 text-white'
                      : compatibility.score >= 50
                      ? 'bg-amber-400/95 text-[#1C1917]'
                      : 'bg-white/25 text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="font-mono-num">{compatibility.score}% התאמה לחברותא</span>
                </span>
              )}

              <span className="text-xs sm:text-sm text-white/90">
                מסכת {student.favoriteMasechet}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Detailed Scrollable Profile Body */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.22 }}
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5"
        >
          {/* Compatibility Breakdown */}
          {compatibility && compatibility.reasons.length > 0 && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/50 p-3.5">
              <p className="text-xs font-bold text-[#15803D] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>למה אתם מתאימים ללמוד יחד?</span>
              </p>
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                {compatibility.reasons.map((reason) => (
                  <span
                    key={reason}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#131B2E] border border-emerald-200 dark:border-emerald-700/50 text-xs font-semibold text-[#1C1917]"
                  >
                    {reason}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Full Bio */}
          <div>
            <h3 className="text-xs font-bold text-[#78716C] mb-1.5">על הלימוד והחברותא</h3>
            <p className="text-sm sm:text-base text-[#1C1917] leading-relaxed whitespace-pre-line">
              {student.bio}
            </p>
          </div>

          {/* Sedarim Availability */}
          <div>
            <h3 className="text-xs font-bold text-[#78716C] mb-2">סדרים זמינים בבית המדרש</h3>
            <div className="flex items-center gap-2 flex-wrap">
              {student.sedarim.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1EFEA] border border-[#E7E5E0] text-xs font-semibold text-[#1C1917]"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>סדר {s}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Structured Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E7E5E0]">
            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
                <span>סגנון לימוד</span>
              </div>
              <p className="mt-1 text-sm font-bold text-[#1C1917]">{student.learningStyle}</p>
            </div>

            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>דיוק לתפילה</span>
              </div>
              <p className="mt-1 text-sm font-bold text-[#1C1917]">{student.tefilaPunctuality}</p>
            </div>

            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <Coffee className="w-3.5 h-3.5 text-[#B45309]" />
                <span>רמת צריכת קפה</span>
              </div>
              <p className="mt-1 text-sm font-bold text-[#1C1917]">
                <span className="font-mono-num text-[#B45309]">{student.coffeeLevel}/5</span> ·{' '}
                {COFFEE_LEVEL_LABELS[student.coffeeLevel]}
              </p>
              <div className="mt-2 flex items-center gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <span
                    key={lvl}
                    className={`h-1.5 flex-1 rounded-full ${
                      lvl <= student.coffeeLevel ? 'bg-[#B45309]' : 'bg-[#E7E5E0]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <Flame className="w-3.5 h-3.5 text-[#BE123C]" />
                <span>פופולריות בבית המדרש</span>
              </div>
              <div className="mt-1.5 flex items-center gap-4 text-xs font-semibold text-[#1C1917]">
                <span className="font-mono-num">{student.likesReceivedCount} לייקים</span>
                <span className="font-mono-num">{student.superLikesReceivedCount} סדר בוקר</span>
              </div>
              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px] text-[#78716C] mb-1">
                  <span>הצבעות אס</span>
                  <span className="font-mono-num font-bold text-[#B45309]">
                    {student.aceVoteCount || 0}/{COMMUNITY_ACE_THRESHOLD}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#E7E5E0] overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{ width: `${voteProgressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Sticky Bottom Tinder Decision Bar */}
        <div className="px-5 py-3.5 border-t border-[#E7E5E0] bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-md flex items-center justify-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => handleAction('pass')}
            aria-label="מיתותא (דילוג)"
            className="flex-1 max-w-[120px] min-h-[48px] rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#BE123C] font-bold text-sm flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
            <span>מיתותא</span>
          </button>

          <button
            type="button"
            disabled={!canSuperLike}
            onClick={() => handleAction('superlike')}
            aria-label="הזמנה לסדר בוקר"
            title={canSuperLike ? 'הזמנה לסדר בוקר (1 ביום)' : 'ניצלת את ההזמנה להיום'}
            className="w-14 min-h-[48px] rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#B45309] flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <Star className="w-5 h-5 fill-amber-400" />
          </button>

          <button
            type="button"
            onClick={() => handleAction('like')}
            aria-label="חברותא (לייק)"
            className="flex-1 max-w-[140px] min-h-[48px] rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm shadow-sm flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
          >
            <Heart className="w-5 h-5 fill-white" />
            <span>חברותא!</span>
          </button>
        </div>
      </motion.article>
    </motion.div>
  );
};
