import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { Award, BookOpen, Clock, Coffee, Heart, Maximize2, Sparkles, Star, User, X } from 'lucide-react';
import {
  calculateChavrutaCompatibility,
  COFFEE_LEVEL_LABELS,
  formatLastActiveHebrew,
  isAnyAce,
  isCommunityAce,
  isUnclaimedRosterDetails,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import type { StudentProfile, SwipeDirection } from '../types';
import { playSwipeSound } from '../utils/swipeSounds';

interface SwipeCardProps {
  student: StudentProfile;
  myProfile?: StudentProfile | null;
  nowMs?: number;
  cardTags?: string[];
  isTop: boolean;
  canSuperLike: boolean;
  canAceVote?: boolean;
  alreadySwiped?: boolean;
  shakeSignal?: number;
  hasVotedAce?: boolean;
  forcedDirection?: SwipeDirection | null;
  skipInitialAnim?: boolean;
  allowedDirections?: SwipeDirection[];
  allowDoubleTapAce?: boolean;
  wrongActionHint?: string;
  onSwipe: (direction: SwipeDirection) => void;
  onPullDownFilter?: () => void;
  onDoubleTapAce?: () => void;
  onExpand?: () => void;
}

export const SwipeCard: React.FC<SwipeCardProps> = ({
  student,
  myProfile = null,
  nowMs,
  cardTags = [],
  isTop,
  canSuperLike,
  canAceVote = true,
  alreadySwiped = false,
  shakeSignal = 0,
  hasVotedAce = false,
  forcedDirection = null,
  skipInitialAnim = false,
  allowedDirections,
  allowDoubleTapAce = true,
  wrongActionHint,
  onSwipe,
  onPullDownFilter,
  onDoubleTapAce,
  onExpand,
}) => {
  const [imgError, setImgError] = useState(false);
  const [exitingDir, setExitingDir] = useState<SwipeDirection | null>(null);
  const [showAceBurst, setShowAceBurst] = useState(false);
  const [shakeNotice, setShakeNotice] = useState<string | null>(null);
  const triggeredRef = useRef(false);
  const lastTapAtRef = useRef(0);
  const lastDoubleTapAtRef = useRef(0);
  const isDraggingRef = useRef(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const cardOpacity = useMotionValue(1);

  const rotate = useTransform(x, [-260, 0, 260], [-18, 0, 18]);

  // Stamps opacity & scale
  const likeOpacity = useTransform(x, [20, 110], [0, 1]);
  const likeScale = useTransform(x, [20, 130], [0.72, 1.06]);
  const passOpacity = useTransform(x, [-110, -20], [1, 0]);
  const passScale = useTransform(x, [-130, -20], [1.06, 0.72]);
  const superOpacity = useTransform(y, [-110, -25], [1, 0]);
  const superScale = useTransform(y, [-120, -25], [1.06, 0.75]);
  const filterPullOpacity = useTransform(y, [25, 95], [0, 1]);

  // Full-card Tinder color wash overlays (green for like, red for dislike, gold for superlike)
  const likeTintOpacity = useTransform(x, [12, 140], [0, 0.44]);
  const passTintOpacity = useTransform(x, [-140, -12], [0.44, 0]);
  const superTintOpacity = useTransform(y, [-130, -18], [0.4, 0]);

  const likeBorderOpacity = useTransform(x, [15, 110], [0, 1]);
  const passBorderOpacity = useTransform(x, [-110, -15], [1, 0]);

  const flyOutAndCommit = (direction: SwipeDirection, notifyParent: boolean) => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setExitingDir(direction);
    if (notifyParent) {
      playSwipeSound(direction);
    }

    const duration = 0.28;
    const ease: [number, number, number, number] = [0.16, 1, 0.3, 1];

    if (direction === 'like') {
      void animate(x, 480, { duration, ease });
      void animate(y, 30, { duration, ease });
      void animate(cardOpacity, 0, { duration: 0.24, delay: 0.06 });
    } else if (direction === 'pass') {
      void animate(x, -480, { duration, ease });
      void animate(y, 30, { duration, ease });
      void animate(cardOpacity, 0, { duration: 0.24, delay: 0.06 });
    } else {
      void animate(y, -480, { duration, ease });
      void animate(cardOpacity, 0, { duration: 0.24, delay: 0.06 });
    }

    if (notifyParent) {
      window.setTimeout(() => {
        onSwipe(direction);
      }, 220);
    }
  };

  const triggerShake = (message?: string) => {
    if (!isTop || exitingDir) return;
    if (message) {
      setShakeNotice(message);
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      shakeTimerRef.current = window.setTimeout(() => setShakeNotice(null), 1600);
    }
    void animate(y, 0, { type: 'spring', stiffness: 520, damping: 28 });
    void animate(x, [0, -14, 14, -10, 10, -5, 5, 0], {
      duration: 0.42,
      ease: 'easeInOut',
    });
  };

  useEffect(() => {
    if (!isTop || !forcedDirection) return;
    flyOutAndCommit(forcedDirection, false);
  }, [isTop, forcedDirection]);

  useEffect(() => {
    if (!isTop || shakeSignal <= 0) return;
    triggerShake('הפעולה אינה זמינה כרגע');
  }, [isTop, shakeSignal]);

  const handleDragStart = () => {
    isDraggingRef.current = true;
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    window.setTimeout(() => {
      isDraggingRef.current = false;
    }, 60);
    if (!isTop || exitingDir) return;
    if (info.offset.y > 70 && Math.abs(info.offset.x) < 75 && onPullDownFilter) {
      onPullDownFilter();
      void animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
      void animate(y, 0, { type: 'spring', stiffness: 420, damping: 30 });
      return;
    }
    if (info.offset.y < -95 && Math.abs(info.offset.x) < 90) {
      if (allowedDirections && !allowedDirections.includes('superlike')) {
        triggerShake(wrongActionHint || 'כיוון זה אינו זמין כאן');
        return;
      }
      if (!canSuperLike) {
        triggerShake('ניצלת את ההזמנה היומית לסדר בוקר');
        return;
      }
      if (!myProfile || alreadySwiped) {
        triggerShake(
          !myProfile ? 'יש להשלים את הכרטיסייה שלך קודם' : 'כבר שלחת בקשה לתלמיד זה'
        );
        return;
      }
      flyOutAndCommit('superlike', true);
      return;
    }
    if (info.offset.x > 95 || info.velocity.x > 400) {
      if (allowedDirections && !allowedDirections.includes('like')) {
        triggerShake(wrongActionHint || 'כיוון זה אינו זמין כאן');
        return;
      }
      if (!myProfile || alreadySwiped) {
        triggerShake(
          !myProfile ? 'יש להשלים את הכרטיסייה שלך קודם' : 'כבר שלחת בקשה לתלמיד זה'
        );
        return;
      }
      flyOutAndCommit('like', true);
      return;
    }
    if (info.offset.x < -95 || info.velocity.x < -400) {
      if (allowedDirections && !allowedDirections.includes('pass')) {
        triggerShake(wrongActionHint || 'כיוון זה אינו זמין כאן');
        return;
      }
      if (!myProfile || alreadySwiped) {
        triggerShake(
          !myProfile ? 'יש להשלים את הכרטיסייה שלך קודם' : 'כבר שלחת בקשה לתלמיד זה'
        );
        return;
      }
      flyOutAndCommit('pass', true);
      return;
    }
    // Snap smoothly back to center if threshold wasn't reached
    void animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
    void animate(y, 0, { type: 'spring', stiffness: 420, damping: 30 });
  };

  const triggerDoubleTapAce = () => {
    if (!isTop || exitingDir || !onDoubleTapAce) return;
    lastDoubleTapAtRef.current = Date.now();
    if (!allowDoubleTapAce) {
      triggerShake(wrongActionHint || 'יש להחליק את הכרטיסייה לפי ההוראה');
      return;
    }
    if (!canAceVote) {
      triggerShake(
        hasVotedAce ? 'כבר הצבעת אס לתלמיד זה' : 'ניצלת את 2 הצבעות האס להיום'
      );
      onDoubleTapAce();
      return;
    }
    setShowAceBurst(true);
    window.setTimeout(() => setShowAceBurst(false), 750);
    onDoubleTapAce();
  };

  const handleCardTap = () => {
    if (!isTop || exitingDir || isDraggingRef.current) return;
    const now = Date.now();
    if (onDoubleTapAce && now - lastTapAtRef.current < 260) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapAtRef.current = 0;
      triggerDoubleTapAce();
    } else {
      lastTapAtRef.current = now;
      if (onExpand) {
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
        }
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          if (!isDraggingRef.current && !triggeredRef.current) {
            onExpand();
          }
        }, 230);
      }
    }
  };

  const aceActive = isAnyAce(student);
  const communityAce = isCommunityAce(student);
  const detailsUnset = isUnclaimedRosterDetails(student);
  const compatibility = calculateChavrutaCompatibility(myProfile, student);
  const lastActive = formatLastActiveHebrew(student, nowMs);

  return (
    <motion.article
      layoutId={isTop ? `student-card-${student.uid}` : undefined}
      style={isTop ? { x, y, rotate, opacity: cardOpacity } : undefined}
      drag={isTop && !exitingDir}
      dragMomentum={false}
      dragElastic={0.9}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onTap={handleCardTap}
      onDoubleClick={(e) => {
        e.preventDefault();
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        lastTapAtRef.current = 0;
        if (Date.now() - lastDoubleTapAtRef.current > 350) {
          triggerDoubleTapAce();
        }
      }}
      initial={
        isTop
          ? skipInitialAnim
            ? false
            : { scale: 0.96, y: 10, opacity: 0.85 }
          : { scale: 0.94, y: 14, opacity: 0.72 }
      }
      animate={isTop ? { scale: 1, y: 0, opacity: 1 } : { scale: 0.95, y: 14, opacity: 0.75 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className={`absolute inset-0 rounded-3xl overflow-hidden select-none touch-none overscroll-none flex flex-col ${
        aceActive
          ? 'bg-gradient-to-b from-[#FFFDF2] via-[#FEF7DA] to-[#FCEBA8] dark:from-[#2C2108] dark:via-[#231A07] dark:to-[#1B1405] border-2 border-amber-400 dark:border-amber-500/80 ring-1 ring-amber-300/80 shadow-[0_14px_38px_-6px_rgba(217,119,6,0.45)]'
          : 'bg-white border border-[#E7E5E0] shadow-sm'
      } ${isTop ? 'cursor-grab active:cursor-grabbing z-20' : 'pointer-events-none z-10'}`}
    >
      {/* Golden Shimmer Sweep & Sparkle Glints for Ace Cards */}
      {aceActive && (
        <div className="absolute inset-0 pointer-events-none z-25 overflow-hidden rounded-3xl">
          <div className="ace-shimmer-sweep absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent" />
          <svg
            viewBox="0 0 24 24"
            className="ace-glint absolute top-3.5 left-3.5 w-5 h-5 text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.95)]"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
          </svg>
          <svg
            viewBox="0 0 24 24"
            style={{ animationDelay: '1.1s' }}
            className="ace-glint absolute bottom-[48%] right-3.5 w-4 h-4 text-yellow-200 drop-shadow-[0_0_6px_rgba(251,191,36,0.95)]"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
          </svg>
        </div>
      )}
      {/* Portrait Area */}
      <motion.div
        layoutId={isTop ? `student-photo-${student.uid}` : undefined}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className={`relative bg-[#ECEAE4] overflow-hidden shrink-0 ${
          cardTags.length >= 4
            ? 'h-[39%] min-h-[164px]'
            : cardTags.length > 0
            ? 'h-[44%] min-h-[184px]'
            : 'h-[51%] min-h-[215px]'
        }`}
      >
        {!imgError && student.photoUrl ? (
          <img
            src={student.photoUrl}
            alt={student.displayName}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover pointer-events-none ${
              student.photoUrl.startsWith('data:image/') ? 'object-center' : 'object-top'
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#1E3A8A]/10 to-[#B45309]/10 text-[#57534E]">
            <User className="w-14 h-14 opacity-40" />
            <span className="mt-2 font-display text-lg font-bold text-[#1C1917]">
              {student.displayName}
            </span>
          </div>
        )}

        {/* Measured Scrim for WCAG AA Legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

        {/* Instant Expand Profile Trigger */}
        {isTop && onExpand && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (singleTapTimerRef.current !== null) {
                window.clearTimeout(singleTapTimerRef.current);
                singleTapTimerRef.current = null;
              }
              onExpand();
            }}
            aria-label={`הרחב פרופיל של ${student.displayName}`}
            title="פתח כרטיסייה מורחבת"
            className="absolute top-3.5 left-3.5 z-30 w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-md border border-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}

        {/* Ace Distinction Strip (metallic gold bar) or Peer Ace Vote Count */}
        {aceActive ? (
          <div className="absolute top-3.5 right-3.5 left-14 flex items-center justify-between gap-2 text-xs font-bold pointer-events-none">
            <div className="inline-flex items-center gap-1.5 bg-gradient-to-l from-amber-400 via-yellow-300 to-amber-500 text-[#451A03] px-3 py-1 rounded-lg shadow-md border border-amber-100/80">
              <Award className="w-3.5 h-3.5 text-[#78350F] shrink-0" />
              <span className="truncate max-w-[180px]">
                {student.isAdminAce
                  ? student.aceTitle || 'אס רשמי של הישיבה'
                  : communityAce
                  ? 'אס הקהילה'
                  : 'אס מוביל'}
              </span>
            </div>
            {student.aceVoteCount > 0 && (
              <span className="bg-amber-950/75 text-amber-200 border border-amber-400/50 backdrop-blur-sm px-2.5 py-1 rounded-lg font-mono-num">
                {student.aceVoteCount} הצבעות
              </span>
            )}
          </div>
        ) : (
          (student.aceVoteCount > 0 || hasVotedAce) && (
            <div className="absolute top-3.5 right-3.5 pointer-events-none">
              <span className="inline-flex items-center gap-1 bg-amber-950/75 text-amber-200 border border-amber-400/50 backdrop-blur-sm px-2.5 py-1 rounded-lg text-xs font-bold font-mono-num">
                <Award className="w-3.5 h-3.5 text-amber-300" />
                <span>{student.aceVoteCount} הצבעות אס{hasVotedAce ? ' · הצבעת ✓' : ''}</span>
              </span>
            </div>
          )
        )}

        {/* Primary Card Identity Overlay */}
        <div className="absolute bottom-0 inset-x-0 px-5 pb-3.5 pt-8 text-white pointer-events-none">
          <div className="flex items-baseline justify-between gap-2.5">
            <h3 className="font-display text-2xl sm:text-[28px] font-bold leading-tight truncate">
              {student.displayName}
            </h3>
            <span className="text-sm font-medium text-amber-200 whitespace-nowrap shrink-0">
              {student.shiur}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 flex-wrap">
            {student.availableNow && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-600/95 text-white shadow-sm backdrop-blur-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-200 animate-pulse" />
                <span>פנוי לסדר עכשיו</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold backdrop-blur-sm border ${
                lastActive.isOnlineNow
                  ? 'bg-emerald-950/75 border-emerald-400/60 text-emerald-200'
                  : lastActive.hasActivity
                  ? 'bg-black/55 border-white/25 text-white/95'
                  : 'bg-black/45 border-white/15 text-white/75'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  lastActive.isOnlineNow
                    ? 'bg-emerald-400 animate-pulse'
                    : lastActive.isRecent
                    ? 'bg-amber-300'
                    : lastActive.hasActivity
                    ? 'bg-white/70'
                    : 'bg-white/35'
                }`}
              />
              <span>{lastActive.label}</span>
            </span>
            {compatibility && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold backdrop-blur-sm ${
                  compatibility.score >= 75
                    ? 'bg-emerald-500/90 text-white'
                    : compatibility.score >= 50
                    ? 'bg-amber-400/90 text-[#1C1917]'
                    : 'bg-white/25 text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="font-mono-num">{compatibility.score}% התאמה</span>
              </span>
            )}
            {compatibility && compatibility.reasons.length > 0 && (
              <span className="text-xs text-white/90 truncate">
                משותף: {compatibility.reasons.slice(0, 2).join(' · ')}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs sm:text-[13px] text-white/85 flex-wrap">
            {detailsUnset ? (
              <span>{UNSET_DETAIL_TEXT}</span>
            ) : (
              <>
                <span>סדרים: {student.sedarim.join(' · ')}</span>
                <span aria-hidden="true">/</span>
                <span>מסכת {student.favoriteMasechet}</span>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Card Body: Bio + Tags + Clean Unboxed Humorous Metrics (overflow-hidden prevents touch scroll hijack) */}
      <div
        className={`flex-1 p-4 sm:p-5 flex flex-col justify-between overflow-hidden ${
          aceActive
            ? 'bg-gradient-to-b from-[#FFFDF2] via-[#FEF8DC] to-[#FCEBA8] dark:from-[#2C2108] dark:via-[#231A07] dark:to-[#1B1405]'
            : 'bg-white'
        }`}
      >
        <div className="space-y-1.5 min-h-0">
          <p
            className={`text-sm leading-snug ${
              cardTags.length >= 4
                ? 'line-clamp-2'
                : cardTags.length > 0
                ? 'line-clamp-2'
                : 'line-clamp-3'
            } ${detailsUnset ? 'text-[#78716C] italic' : 'text-[#1C1917]'}`}
          >
            {detailsUnset ? UNSET_DETAIL_TEXT : student.bio}
          </p>

          {cardTags.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-[96px] overflow-hidden">
              {cardTags.slice(0, 5).map((tag) => (
                <span
                  key={tag}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] leading-tight font-semibold border truncate max-w-[190px] ${
                    aceActive
                      ? 'bg-amber-100/85 border-amber-300/80 text-[#78350F]'
                      : 'bg-[#F8F7F4] border-[#E7E5E0] text-[#44403C]'
                  }`}
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div
          className={`mt-2.5 pt-3 border-t grid grid-cols-2 gap-x-3 gap-y-2 text-xs ${
            aceActive ? 'border-amber-300/70 dark:border-amber-500/35' : 'border-[#E7E5E0]'
          }`}
        >
          <div>
            <span className={`${aceActive ? 'text-[#92400E]' : 'text-[#78716C]'} flex items-center gap-1`}>
              <Coffee className="w-3.5 h-3.5 text-[#B45309]" />
              <span>רמת קפה</span>
            </span>
            <p className={`mt-0.5 truncate ${detailsUnset ? 'text-[#78716C]' : 'font-semibold text-[#1C1917]'}`}>
              {detailsUnset ? (
                UNSET_DETAIL_TEXT
              ) : (
                <>
                  <span className="font-mono-num text-[#B45309]">{student.coffeeLevel}/5</span> ·{' '}
                  {COFFEE_LEVEL_LABELS[student.coffeeLevel]}
                </>
              )}
            </p>
          </div>

          <div>
            <span className={`${aceActive ? 'text-[#92400E]' : 'text-[#78716C]'} flex items-center gap-1`}>
              <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>דיוק לתפילה</span>
            </span>
            <p className={`mt-0.5 truncate ${detailsUnset ? 'text-[#78716C]' : 'font-semibold text-[#1C1917]'}`}>
              {detailsUnset ? UNSET_DETAIL_TEXT : student.tefilaPunctuality}
            </p>
          </div>

          <div
            className={`col-span-2 pt-1.5 border-t flex items-center justify-between gap-3 ${
              aceActive ? 'border-amber-300/50' : 'border-[#F1EFEA]'
            }`}
          >
            <div className="min-w-0">
              <span className={`${aceActive ? 'text-[#92400E]' : 'text-[#78716C]'} flex items-center gap-1`}>
                <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
                <span>סגנון לימוד</span>
              </span>
              <p className={`mt-0.5 truncate ${detailsUnset ? 'text-[#78716C]' : 'font-semibold text-[#1C1917]'}`}>
                {detailsUnset ? UNSET_DETAIL_TEXT : student.learningStyle}
              </p>
            </div>
            {student.superLikesReceivedCount > 0 && (
              <div className="shrink-0 text-left">
                <span className={`${aceActive ? 'text-[#92400E]' : 'text-[#78716C]'} flex items-center justify-end gap-1`}>
                  <Star className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>סופר-לייק</span>
                </span>
                <p className="mt-0.5 font-mono-num font-semibold text-[#1C1917]">
                  {student.superLikesReceivedCount}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Card Tinder Color Overlays & Stamps */}
      {isTop && (
        <>
          {/* Green Like Wash */}
          <motion.div
            style={{ opacity: likeTintOpacity }}
            className="absolute inset-0 bg-gradient-to-br from-emerald-500/80 via-emerald-500/55 to-green-600/75 pointer-events-none z-30"
          />
          <motion.div
            style={{ opacity: likeBorderOpacity }}
            className="absolute inset-0 rounded-3xl border-[4px] border-emerald-500 pointer-events-none z-30"
          />

          {/* Red Dislike Wash */}
          <motion.div
            style={{ opacity: passTintOpacity }}
            className="absolute inset-0 bg-gradient-to-bl from-rose-600/85 via-red-500/60 to-rose-700/80 pointer-events-none z-30"
          />
          <motion.div
            style={{ opacity: passBorderOpacity }}
            className="absolute inset-0 rounded-3xl border-[4px] border-rose-500 pointer-events-none z-30"
          />

          {/* Amber Super-Like Wash */}
          {canSuperLike && (
            <motion.div
              style={{ opacity: superTintOpacity }}
              className="absolute inset-0 bg-gradient-to-t from-amber-500/80 via-amber-400/50 to-amber-500/75 pointer-events-none z-30"
            />
          )}

          {/* Tilted Tinder Stamps */}
          <motion.div
            style={{ opacity: likeOpacity, scale: likeScale }}
            className="absolute top-10 right-6 -rotate-12 px-5 py-2 rounded-2xl border-[3px] border-white bg-emerald-600/95 text-white shadow-lg pointer-events-none z-40 flex items-center gap-2"
          >
            <Heart className="w-6 h-6 fill-white" />
            <span className="font-display text-3xl font-black tracking-wide">חברותא!</span>
          </motion.div>

          <motion.div
            style={{ opacity: passOpacity, scale: passScale }}
            className="absolute top-10 left-6 rotate-12 px-5 py-2 rounded-2xl border-[3px] border-white bg-rose-600/95 text-white shadow-lg pointer-events-none z-40 flex items-center gap-2"
          >
            <X className="w-6 h-6 stroke-[3]" />
            <span className="font-display text-3xl font-black tracking-wide">מיתותא</span>
          </motion.div>

          {canSuperLike ? (
            <motion.div
              style={{ opacity: superOpacity, scale: superScale }}
              className="absolute bottom-24 inset-x-0 mx-auto w-fit px-5 py-2 rounded-2xl border-[3px] border-white bg-amber-600/95 text-white shadow-lg pointer-events-none z-40 flex items-center gap-2"
            >
              <Star className="w-5 h-5 fill-white" />
              <span className="font-display text-2xl font-black">הזמנה לסדר בוקר!</span>
            </motion.div>
          ) : (
            <motion.div
              style={{ opacity: superOpacity, scale: superScale }}
              className="absolute bottom-24 inset-x-0 mx-auto w-fit px-4 py-2 rounded-2xl border-[2px] border-white/90 bg-slate-800/90 text-amber-200 shadow-lg pointer-events-none z-40 flex items-center gap-2"
            >
              <Star className="w-4 h-4 text-amber-300" />
              <span className="font-display text-lg font-bold">סדר בוקר נוצל להיום</span>
            </motion.div>
          )}

          {onPullDownFilter && (
            <motion.div
              style={{ opacity: filterPullOpacity }}
              className="absolute top-6 inset-x-0 mx-auto w-fit px-4 py-1.5 rounded-xl border border-white/80 bg-[#1E3A8A]/95 text-white shadow-lg pointer-events-none z-40 text-xs font-bold"
            >
              שחרר לפתיחת סינון
            </motion.div>
          )}

          {shakeNotice && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute top-14 inset-x-4 mx-auto w-fit max-w-[90%] px-4 py-2 rounded-xl border border-rose-300 bg-rose-950/90 text-white shadow-xl pointer-events-none z-50 text-xs font-bold text-center backdrop-blur-sm"
            >
              {shakeNotice}
            </motion.div>
          )}

          {showAceBurst && (
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1.08, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="absolute inset-0 flex items-center justify-center pointer-events-none z-50 bg-amber-400/20"
            >
              <div className="px-6 py-3 rounded-2xl bg-gradient-to-l from-amber-500 via-yellow-400 to-amber-500 text-[#451A03] border-2 border-white shadow-xl flex items-center gap-2 font-display text-2xl font-black">
                <Award className="w-7 h-7" />
                <span>הצבעת אס!</span>
              </div>
            </motion.div>
          )}
        </>
      )}
    </motion.article>
  );
};
