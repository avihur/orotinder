import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Flame,
  Heart,
  MessageSquare,
  MessageSquareQuote,
  Send,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { CHAVRUTA_REVIEW_TAGS, CHAVRUTA_TAG_CATEGORIES } from '../constants/chavrutaReviews';
import {
  calculateChavrutaCompatibility,
  COFFEE_LEVEL_LABELS,
  COMMUNITY_ACE_THRESHOLD,
  formatLastActiveHebrew,
  isAnyAce,
  isCommunityAce,
  isUnclaimedRosterDetails,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { submitAnonymousReview, upsertPersonalCardMark } from '../services/chavrutaService';
import {
  BLUEPRINT_LIMITS,
  type AnonymousReviewRecord,
  type StudentProfile,
  type SwipeDirection,
} from '../types';
import { playSwipeSound } from '../utils/swipeSounds';

interface StudentExpandedModalProps {
  student: StudentProfile;
  myProfile?: StudentProfile | null;
  nowMs?: number;
  canSuperLike: boolean;
  hasVotedAce?: boolean;
  existingSwipeDirection?: SwipeDirection | null;
  matchId?: string | null;
  disableSharedLayout?: boolean;
  onClose: () => void;
  onSwipe?: (direction: SwipeDirection) => void;
  onAceVote?: () => void;
  onOpenMatchChat?: (matchId: string) => void;
  onRemoveLike?: () => Promise<void> | void;
}

export const StudentExpandedModal: React.FC<StudentExpandedModalProps> = ({
  student,
  myProfile = null,
  nowMs,
  canSuperLike,
  hasVotedAce = false,
  existingSwipeDirection = null,
  matchId = null,
  disableSharedLayout = false,
  onClose,
  onSwipe,
  onAceVote,
  onOpenMatchChat,
  onRemoveLike,
}) => {
  const aceActive = isAnyAce(student);
  const communityAce = isCommunityAce(student);
  const detailsUnset = isUnclaimedRosterDetails(student);
  const compatibility = calculateChavrutaCompatibility(myProfile, student);
  const lastActive = formatLastActiveHebrew(student, nowMs);
  const voteProgressPct = Math.min(
    100,
    Math.round(((student.aceVoteCount || 0) / COMMUNITY_ACE_THRESHOLD) * 100)
  );

  const [primaryReviews, setPrimaryReviews] = useState<AnonymousReviewRecord[]>([]);
  const [legacyReviews, setLegacyReviews] = useState<AnonymousReviewRecord[]>([]);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [isReviewFormOpen, setIsReviewFormOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [reviewQuote, setReviewQuote] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  // Strictly private per-user card marks state
  const [personalTags, setPersonalTags] = useState<string[]>([]);
  const [personalNote, setPersonalNote] = useState<string>('');
  const [isPersonalEditOpen, setIsPersonalEditOpen] = useState(false);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [personalFeedback, setPersonalFeedback] = useState<string | null>(null);
  const [personalTagFilter, setPersonalTagFilter] = useState('');
  const [personalCategory, setPersonalCategory] = useState<string>('all');
  const [reviewTagFilter, setReviewTagFilter] = useState('');
  const [reviewCategory, setReviewCategory] = useState<string>('all');
  const [removingLike, setRemovingLike] = useState(false);

  const currentUid = auth.currentUser?.uid || null;
  const isOwnProfile = currentUid === student.uid;

  useEffect(() => {
    setActiveTagFilter(null);
    setIsReviewFormOpen(false);
    setReviewRating(5);
    setReviewTags([]);
    setReviewQuote('');
    setReviewFeedback(null);
    setPersonalTags([]);
    setPersonalNote('');
    setIsPersonalEditOpen(false);
    setPersonalFeedback(null);
    setPersonalTagFilter('');
    setPersonalCategory('all');
    setReviewTagFilter('');
    setReviewCategory('all');
  }, [student.uid]);

  // Listen to real anonymous reviews on this card (+ pre-claim roster card if claimedFromUid exists)
  useEffect(() => {
    if (!currentUid) {
      setPrimaryReviews([]);
      setLegacyReviews([]);
      return;
    }

    const reviewsPath = `students/${student.uid}/reviews`;
    const qPrimary = query(
      collection(db, 'students', student.uid, 'reviews'),
      where('targetUid', '==', student.uid)
    );

    const unsubPrimary = onSnapshot(
      qPrimary,
      (snap) => {
        const list: AnonymousReviewRecord[] = snap.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            targetUid: String(data.targetUid || student.uid),
            rating: Number(data.rating || 5),
            tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
            quote: typeof data.quote === 'string' ? data.quote : '',
            createdAt: data.createdAt || null,
          };
        });
        setPrimaryReviews(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, reviewsPath);
      }
    );

    let unsubLegacy: (() => void) | null = null;
    if (student.claimedFromUid && student.claimedFromUid !== student.uid) {
      const legacyId = student.claimedFromUid;
      const legacyPath = `students/${legacyId}/reviews`;
      const qLegacy = query(
        collection(db, 'students', legacyId, 'reviews'),
        where('targetUid', '==', legacyId)
      );
      unsubLegacy = onSnapshot(
        qLegacy,
        (snap) => {
          const list: AnonymousReviewRecord[] = snap.docs.map((docSnap) => {
            const data = docSnap.data();
            return {
              id: `legacy_${docSnap.id}`,
              targetUid: legacyId,
              rating: Number(data.rating || 5),
              tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
              quote: typeof data.quote === 'string' ? data.quote : '',
              createdAt: data.createdAt || null,
            };
          });
          setLegacyReviews(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, legacyPath);
        }
      );
    } else {
      setLegacyReviews([]);
    }

    return () => {
      unsubPrimary();
      unsubLegacy?.();
    };
  }, [currentUid, student.uid, student.claimedFromUid]);

  // Listen to strictly private personal marks saved by the signed-in user for this card
  useEffect(() => {
    if (!currentUid || isOwnProfile) {
      setPersonalTags([]);
      setPersonalNote('');
      return;
    }

    const markPath = `users/${currentUid}/cardMarks/${student.uid}`;
    const unsubMark = onSnapshot(
      doc(db, 'users', currentUid, 'cardMarks', student.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setPersonalTags(Array.isArray(data.tags) ? data.tags.map(String) : []);
          setPersonalNote(typeof data.note === 'string' ? data.note : '');
        } else {
          setPersonalTags([]);
          setPersonalNote('');
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, markPath);
      }
    );

    return () => unsubMark();
  }, [currentUid, isOwnProfile, student.uid]);

  const liveReviews = useMemo(() => {
    const merged = [...primaryReviews, ...legacyReviews];
    merged.sort((a, b) => {
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
      return bTime - aTime;
    });
    return merged;
  }, [primaryReviews, legacyReviews]);

  const reviewSummary = useMemo(() => {
    const tagCounts: Record<string, number> = {};
    let liveRatingSum = 0;
    for (const rev of liveReviews) {
      liveRatingSum += rev.rating;
      for (const tag of rev.tags) {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      }
    }

    const totalCount = liveReviews.length;
    const avgRating = totalCount > 0 ? (liveRatingSum / totalCount).toFixed(1) : null;

    const sortedTags = Object.entries(tagCounts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    const combinedReviews = liveReviews.filter(
      (rev) => rev.quote.trim().length > 0 || rev.tags.length > 0
    );

    return {
      avgRating,
      totalCount,
      sortedTags,
      combinedReviews,
    };
  }, [liveReviews]);

  const displayedReviews = useMemo(() => {
    if (!activeTagFilter) return reviewSummary.combinedReviews;
    return reviewSummary.combinedReviews.filter((rev) => rev.tags.includes(activeTagFilter));
  }, [reviewSummary.combinedReviews, activeTagFilter]);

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
    if (!onSwipe) return;
    if (direction === 'superlike' && !canSuperLike) return;
    playSwipeSound(direction);
    onSwipe(direction);
  };

  const handleToggleTagSelection = (tag: string) => {
    setReviewTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= 5) {
        return prev;
      }
      return [...prev, tag];
    });
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingReview || isOwnProfile) return;

    setSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await submitAnonymousReview(student.uid, {
        rating: reviewRating,
        tags: reviewTags,
        quote: reviewQuote,
      });
      setReviewRating(5);
      setReviewTags([]);
      setReviewQuote('');
      setActiveTagFilter(null);
      setIsReviewFormOpen(false);
      setReviewFeedback('הביקורת נשמרה באנונימיות מלאה!');
    } catch {
      setReviewFeedback('לא ניתן היה לשמור את הביקורת כרגע. נסה שוב.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleTogglePersonalTag = (tag: string) => {
    setPersonalTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= 7) return prev;
      return [...prev, tag];
    });
  };

  const handleSavePersonalMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid || isOwnProfile || savingPersonal) return;
    setSavingPersonal(true);
    setPersonalFeedback(null);
    try {
      await upsertPersonalCardMark(currentUid, student.uid, {
        tags: personalTags,
        note: personalNote,
      });
      setIsPersonalEditOpen(false);
      setPersonalFeedback('הסימונים האישיים שלך נשמרו בחשבון שלך בלבד.');
    } catch {
      setPersonalFeedback('לא ניתן היה לשמור כרגע. נסה שוב.');
    } finally {
      setSavingPersonal(false);
    }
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
        layoutId={disableSharedLayout ? undefined : `student-card-${student.uid}`}
        initial={disableSharedLayout ? { opacity: 0, scale: 0.94, y: 18 } : undefined}
        animate={disableSharedLayout ? { opacity: 1, scale: 1, y: 0 } : undefined}
        exit={disableSharedLayout ? { opacity: 0, scale: 0.95, y: 12 } : undefined}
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
          layoutId={disableSharedLayout ? undefined : `student-photo-${student.uid}`}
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

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold backdrop-blur-sm border ${
                  lastActive.isOnlineNow
                    ? 'bg-emerald-950/75 border-emerald-400/60 text-emerald-200'
                    : lastActive.hasActivity
                    ? 'bg-black/55 border-white/25 text-white/95'
                    : 'bg-black/45 border-white/15 text-white/75'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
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
                {detailsUnset ? UNSET_DETAIL_TEXT : `מסכת ${student.favoriteMasechet}`}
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
            <p className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${detailsUnset ? 'text-[#78716C] italic' : 'text-[#1C1917]'}`}>
              {detailsUnset ? UNSET_DETAIL_TEXT : student.bio}
            </p>
          </div>

          {/* Student Self-Description Tags */}
          {Array.isArray(student.tags) && student.tags.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-[#78716C] mb-2">איך הוא מתאר את עצמו</h3>
              <div className="flex flex-wrap gap-1.5">
                {student.tags.slice(0, 5).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg bg-[#F1EFEA] dark:bg-[#1B253B] border border-[#E7E5E0] dark:border-[#334155] text-xs font-semibold text-[#1C1917] dark:text-slate-100"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sedarim Availability */}
          <div>
            <h3 className="text-xs font-bold text-[#78716C] mb-2">סדרים זמינים בבית המדרש</h3>
            {detailsUnset ? (
              <p className="text-xs text-[#78716C]">{UNSET_DETAIL_TEXT}</p>
            ) : (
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
            )}
          </div>

          {/* Strictly Private Per-User Card Marks */}
          {!isOwnProfile && currentUid && (
            <section
              aria-label="הסימונים האישיים שלי"
              className="rounded-2xl bg-[#F0F4FF]/75 dark:bg-[#162038] border border-[#1E3A8A]/20 dark:border-[#334155] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3A8A] dark:text-amber-300">
                    הסימונים האישיים שלי על הכרטיסייה
                  </h3>
                  <p className="text-[11px] text-[#57534E] dark:text-slate-300">
                    נשמר אך ורק בחשבון שלך — אף משתמש אחר לא רואה או משנה זאת.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPersonalFeedback(null);
                    setIsPersonalEditOpen((v) => !v);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#131B2E] border border-[#D6D3CD] dark:border-[#334155] text-xs font-bold text-[#1E3A8A] dark:text-amber-300 hover:bg-[#F1EFEA] transition-colors cursor-pointer"
                >
                  {isPersonalEditOpen
                    ? 'סגור'
                    : personalTags.length > 0 || personalNote
                    ? 'ערוך סימונים שלי'
                    : '+ סמן לעצמי'}
                </button>
              </div>

              {(personalTags.length > 0 || personalNote) && !isPersonalEditOpen && (
                <div className="space-y-2">
                  {personalTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {personalTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-xl bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-[#1C1917] text-xs font-semibold"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {personalNote && (
                    <p className="text-xs sm:text-sm text-[#1C1917] bg-white dark:bg-[#131B2E] rounded-xl px-3 py-2 border border-[#E7E5E0] dark:border-[#27334D]">
                      {personalNote}
                    </p>
                  )}
                </div>
              )}

              {personalFeedback && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/50 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{personalFeedback}</span>
                </div>
              )}

              <AnimatePresence initial={false}>
                {isPersonalEditOpen && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSavePersonalMark}
                    className="overflow-hidden"
                  >
                    <div className="pt-2 border-t border-[#1E3A8A]/15 space-y-3">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-bold text-[#57534E]">תגיות סימון אישי (עד 7)</span>
                          <span className="font-mono-num text-[11px] font-bold text-[#1E3A8A] dark:text-amber-300">
                            {personalTags.length}/7
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mb-2">
                          <button
                            type="button"
                            onClick={() => setPersonalCategory('all')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              personalCategory === 'all'
                                ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                                : 'bg-white dark:bg-[#131B2E] text-[#57534E] border-[#D6D3CD] hover:border-[#1E3A8A]'
                            }`}
                          >
                            הכל ({CHAVRUTA_REVIEW_TAGS.length})
                          </button>
                          {CHAVRUTA_TAG_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setPersonalCategory(cat.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                personalCategory === cat.id
                                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                                  : 'bg-white dark:bg-[#131B2E] text-[#57534E] border-[#D6D3CD] hover:border-[#1E3A8A]'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="search"
                          value={personalTagFilter}
                          onChange={(e) => setPersonalTagFilter(e.target.value)}
                          placeholder="חפש תגית מצחיקה (למשל: קפה, שנ&quot;צ, רש&quot;י)..."
                          aria-label="חיפוש תגית סימון אישי"
                          className="w-full mb-2 px-3 py-1.5 rounded-xl border border-[#D6D3CD] dark:border-[#334155] bg-white dark:bg-[#131B2E] text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30"
                        />
                        <div className="flex flex-wrap gap-1.5 min-h-[150px] max-h-64 overflow-y-auto pl-1 content-start">
                          {(personalCategory === 'all'
                            ? CHAVRUTA_REVIEW_TAGS
                            : CHAVRUTA_TAG_CATEGORIES.find((c) => c.id === personalCategory)?.tags || []
                          )
                            .filter((tag) =>
                              !personalTagFilter.trim()
                                ? true
                                : tag.toLowerCase().includes(personalTagFilter.trim().toLowerCase())
                            )
                            .map((tag) => {
                              const picked = personalTags.includes(tag);
                              const maxed = personalTags.length >= 7 && !picked;
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  disabled={maxed}
                                  onClick={() => handleTogglePersonalTag(tag)}
                                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                                    picked
                                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] cursor-pointer'
                                      : maxed
                                      ? 'bg-[#F1EFEA] text-[#A8A29E] border-[#E7E5E0] opacity-55 cursor-not-allowed'
                                      : 'bg-white dark:bg-[#131B2E] text-[#1C1917] border-[#D6D3CD] hover:border-[#1E3A8A] cursor-pointer'
                                  }`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <label htmlFor="personal-card-note" className="font-bold text-[#57534E]">
                            הערה פרטית לעצמך (אופציונלי)
                          </label>
                          <span className="font-mono-num text-[11px] text-[#78716C]">
                            {personalNote.length}/{BLUEPRINT_LIMITS.cardMarkNoteMax}
                          </span>
                        </div>
                        <textarea
                          id="personal-card-note"
                          rows={2}
                          maxLength={BLUEPRINT_LIMITS.cardMarkNoteMax}
                          value={personalNote}
                          onChange={(e) => setPersonalNote(e.target.value)}
                          placeholder="תזכורת אישית לגבי הזמנים, הסגנון או ההיכרות שלך איתו..."
                          className="w-full rounded-xl border border-[#D6D3CD] dark:border-[#334155] bg-white dark:bg-[#131B2E] px-3 py-2 text-xs sm:text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/40 resize-none"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        {(personalTags.length > 0 || personalNote.trim().length > 0) && (
                          <button
                            type="button"
                            disabled={savingPersonal}
                            onClick={async () => {
                              setSavingPersonal(true);
                              try {
                                await upsertPersonalCardMark(currentUid, student.uid, {
                                  tags: [],
                                  note: '',
                                });
                                setPersonalTags([]);
                                setPersonalNote('');
                                setIsPersonalEditOpen(false);
                                setPersonalFeedback('הסימון האישי נמחק.');
                              } finally {
                                setSavingPersonal(false);
                              }
                            }}
                            className="min-h-[36px] px-3 rounded-xl border border-rose-200 bg-white text-[#BE123C] text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                          >
                            נקה סימון
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={savingPersonal}
                          className="min-h-[38px] px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {savingPersonal ? 'שומר...' : 'שמור סימון אישי'}
                        </button>
                      </div>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </section>
          )}

          {/* Anonymous Chavruta Reviews Section */}
          <section
            aria-label="ביקורות חברותות אנונימיות"
            className="rounded-2xl bg-[#FAF9F7] dark:bg-[#0F172A]/85 border border-[#E7E5E0] dark:border-[#27334D] p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <MessageSquareQuote className="w-4 h-4 text-[#B45309] shrink-0" />
                <h3 className="text-sm font-bold text-[#1C1917]">ביקורות חברותות אנונימיות</h3>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100/90 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-400/30">
                <span className="font-mono-num text-sm font-black text-[#92400E] dark:text-amber-300">
                  {reviewSummary.avgRating ? `${reviewSummary.avgRating} ★` : 'ללא דירוג'}
                </span>
                <span className="text-[11px] font-semibold text-[#78716C] dark:text-slate-300">
                  ({reviewSummary.totalCount} דירוגים)
                </span>
              </div>
            </div>

            {reviewSummary.totalCount === 0 ? (
              <p className="text-xs text-[#78716C] leading-relaxed">
                עדיין לא נוספו ביקורות אנונימיות על תלמיד זה. למדת איתו? היה הראשון לשתף!
              </p>
            ) : (
              <>
                {/* Horizontal Wrap of Review Tags with Counters */}
                {reviewSummary.sortedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {reviewSummary.sortedTags.map(([tag, count]) => {
                      const isSelected = activeTagFilter === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setActiveTagFilter((prev) => (prev === tag ? null : tag))}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-amber-400 dark:text-[#1C1917] dark:border-amber-300'
                              : 'bg-white dark:bg-[#1B253B] text-[#1C1917] dark:text-slate-100 border-[#E7E5E0] dark:border-[#334155] hover:border-amber-400/70'
                          }`}
                        >
                          <span>{tag}</span>
                          <span
                            className={`font-mono-num text-[11px] font-bold ${
                              isSelected
                                ? 'text-amber-200 dark:text-[#451A03]'
                                : 'text-[#B45309] dark:text-amber-400'
                            }`}
                          >
                            ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Anonymous Quotes List */}
                <div className="space-y-2">
                  {displayedReviews.slice(0, 6).map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl bg-white dark:bg-[#131B2E] border border-[#E7E5E0] dark:border-[#27334D] px-3 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-0.5" aria-label={`דירוג ${rev.rating} מתוך 5`}>
                          {[1, 2, 3, 4, 5].map((starIdx) => (
                            <Star
                              key={starIdx}
                              className={`w-3.5 h-3.5 ${
                                starIdx <= rev.rating
                                  ? 'text-amber-500 fill-amber-400'
                                  : 'text-[#D6D3CD] dark:text-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-medium text-[#78716C]">
                          חברותא אנונימית
                        </span>
                      </div>

                      {rev.quote && (
                        <p className="text-xs sm:text-sm text-[#1C1917] leading-relaxed">
                          &ldquo;{rev.quote}&rdquo;
                        </p>
                      )}

                      {rev.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {rev.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-lg bg-[#F1EFEA] dark:bg-[#1B253B] text-[10px] font-semibold text-[#57534E] dark:text-slate-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {activeTagFilter && displayedReviews.length === 0 && (
                    <p className="text-xs text-[#78716C] py-1">
                      עדיין אין ציטוט כתוב עם התגית &ldquo;{activeTagFilter}&rdquo; — רק הצבעות תגית.
                    </p>
                  )}
                </div>
              </>
            )}

            {reviewFeedback && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/50 rounded-xl px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{reviewFeedback}</span>
              </div>
            )}

            {/* Collapsible "+ הוסף ביקורת אנונימית" Button & Form */}
            {!isOwnProfile && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setReviewFeedback(null);
                    setIsReviewFormOpen((prev) => !prev);
                  }}
                  aria-expanded={isReviewFormOpen}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-dashed border-[#D6D3CD] dark:border-[#334155] bg-white/80 dark:bg-[#131B2E] hover:border-[#B45309] dark:hover:border-amber-400 text-xs font-bold text-[#1C1917] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isReviewFormOpen ? (
                    <>
                      <X className="w-3.5 h-3.5 text-[#78716C]" />
                      <span>סגור טופס ביקורת</span>
                    </>
                  ) : (
                    <span>+ הוסף ביקורת אנונימית</span>
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {isReviewFormOpen && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handleSubmitReview}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 pt-3 border-t border-[#E7E5E0] dark:border-[#27334D] space-y-3.5">
                        {/* 1-to-5 Star Selector */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#57534E]">
                            איך היה ללמוד איתו?
                          </span>
                          <div className="flex items-center gap-1" role="radiogroup" aria-label="בחירת דירוג כוכבים">
                            {[1, 2, 3, 4, 5].map((starValue) => (
                              <button
                                key={starValue}
                                type="button"
                                onClick={() => setReviewRating(starValue)}
                                aria-label={`${starValue} כוכבים`}
                                aria-checked={reviewRating === starValue}
                                role="radio"
                                className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-transform active:scale-90 cursor-pointer"
                              >
                                <Star
                                  className={`w-6 h-6 transition-colors ${
                                    starValue <= reviewRating
                                      ? 'text-amber-500 fill-amber-400'
                                      : 'text-[#D6D3CD] dark:text-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Multi-select Chips (max 5 tags) */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-bold text-[#57534E]">
                              בחר תגיות אופייניות (עד 5)
                            </span>
                            <span className="font-mono-num text-[11px] font-bold text-[#B45309] dark:text-amber-400">
                              נבחרו {reviewTags.length}/5
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mb-2">
                            <button
                              type="button"
                              onClick={() => setReviewCategory('all')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                reviewCategory === 'all'
                                  ? 'bg-amber-400 text-[#1C1917] border-amber-500'
                                  : 'bg-white dark:bg-[#1B253B] text-[#57534E] border-[#E7E5E0] dark:border-[#334155] hover:border-amber-400'
                              }`}
                            >
                              הכל ({CHAVRUTA_REVIEW_TAGS.length})
                            </button>
                            {CHAVRUTA_TAG_CATEGORIES.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setReviewCategory(cat.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  reviewCategory === cat.id
                                    ? 'bg-amber-400 text-[#1C1917] border-amber-500'
                                    : 'bg-white dark:bg-[#1B253B] text-[#57534E] border-[#E7E5E0] dark:border-[#334155] hover:border-amber-400'
                                }`}
                              >
                                {cat.label}
                              </button>
                            ))}
                          </div>
                          <input
                            type="search"
                            value={reviewTagFilter}
                            onChange={(e) => setReviewTagFilter(e.target.value)}
                            placeholder="חפש תגית מצחיקה (למשל: קפה, תוספות, במבה)..."
                            aria-label="חיפוש תגית לביקורת"
                            className="w-full mb-2 px-3 py-1.5 rounded-xl border border-[#D6D3CD] dark:border-[#334155] bg-white dark:bg-[#131B2E] text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                          />
                          <div className="flex flex-wrap gap-1.5 min-h-[150px] max-h-64 overflow-y-auto pl-1 content-start">
                            {(reviewCategory === 'all'
                              ? CHAVRUTA_REVIEW_TAGS
                              : CHAVRUTA_TAG_CATEGORIES.find((c) => c.id === reviewCategory)?.tags || []
                            )
                              .filter((tag) =>
                                !reviewTagFilter.trim()
                                  ? true
                                  : tag.toLowerCase().includes(reviewTagFilter.trim().toLowerCase())
                              )
                              .map((tag) => {
                                const picked = reviewTags.includes(tag);
                                const maxedOut = reviewTags.length >= 5 && !picked;
                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    disabled={maxedOut}
                                    onClick={() => handleToggleTagSelection(tag)}
                                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                                      picked
                                        ? 'bg-amber-400 text-[#1C1917] border-amber-500 font-bold cursor-pointer'
                                        : maxedOut
                                        ? 'bg-[#F1EFEA] dark:bg-[#1B253B]/40 text-[#A8A29E] dark:text-slate-500 border-[#E7E5E0] dark:border-[#27334D] opacity-55 cursor-not-allowed'
                                        : 'bg-white dark:bg-[#1B253B] text-[#1C1917] dark:text-slate-200 border-[#E7E5E0] dark:border-[#334155] hover:border-amber-400 cursor-pointer'
                                    }`}
                                  >
                                    {tag}
                                  </button>
                                );
                              })}
                          </div>
                        </div>

                        {/* Optional Short Quote Input */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <label htmlFor="anon-review-quote" className="font-bold text-[#57534E]">
                              משפט קצר אנונימי (אופציונלי)
                            </label>
                            <span className="font-mono-num text-[11px] text-[#78716C]">
                              {reviewQuote.length}/{BLUEPRINT_LIMITS.reviewQuoteMax}
                            </span>
                          </div>
                          <textarea
                            id="anon-review-quote"
                            rows={2}
                            maxLength={BLUEPRINT_LIMITS.reviewQuoteMax}
                            value={reviewQuote}
                            onChange={(e) => setReviewQuote(e.target.value)}
                            placeholder="למשל: מסביר תוספות אש אבל מסיים את כל הקפה..."
                            className="w-full rounded-xl border border-[#D6D3CD] dark:border-[#334155] bg-white dark:bg-[#131B2E] px-3 py-2 text-xs sm:text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-amber-400/60 resize-none"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-[#78716C]">
                            זהותך לא תישמר ולא תוצג
                          </span>
                          <button
                            type="submit"
                            disabled={submittingReview}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{submittingReview ? 'שומר...' : 'שלח ביקורת אנונימית'}</span>
                          </button>
                        </div>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* Structured Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E7E5E0]">
            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
                <span>סגנון לימוד</span>
              </div>
              <p className={`mt-1 text-sm ${detailsUnset ? 'text-[#78716C]' : 'font-bold text-[#1C1917]'}`}>
                {detailsUnset ? UNSET_DETAIL_TEXT : student.learningStyle}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>דיוק לתפילה</span>
              </div>
              <p className={`mt-1 text-sm ${detailsUnset ? 'text-[#78716C]' : 'font-bold text-[#1C1917]'}`}>
                {detailsUnset ? UNSET_DETAIL_TEXT : student.tefilaPunctuality}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#78716C]">
                <Coffee className="w-3.5 h-3.5 text-[#B45309]" />
                <span>רמת צריכת קפה</span>
              </div>
              {detailsUnset ? (
                <p className="mt-1 text-sm text-[#78716C]">{UNSET_DETAIL_TEXT}</p>
              ) : (
                <>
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
                </>
              )}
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

        {/* Sticky Bottom Decision / Status Bar */}
        <div className="px-5 py-3.5 border-t border-[#E7E5E0] bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-md flex items-center justify-center gap-3 shrink-0">
          {matchId && onOpenMatchChat ? (
            <>
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/50 text-xs font-bold text-[#15803D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>יש חברותא!</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMatchChat(matchId);
                }}
                className="flex-1 max-w-[200px] min-h-[46px] px-4 rounded-2xl bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>פתח צ׳אט חברותא</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-4 rounded-2xl border border-[#D6D3CD] bg-white text-[#57534E] font-semibold text-sm hover:bg-[#F1EFEA] transition-colors cursor-pointer"
              >
                סגור
              </button>
            </>
          ) : existingSwipeDirection === 'like' || existingSwipeDirection === 'superlike' ? (
            <>
              <div
                className={`flex-1 min-h-[46px] px-3 rounded-2xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                  existingSwipeDirection === 'superlike'
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-600/50 text-[#B45309]'
                    : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/50 text-[#15803D]'
                }`}
              >
                {existingSwipeDirection === 'superlike' ? (
                  <Star className="w-4 h-4 fill-amber-400 shrink-0" />
                ) : (
                  <Heart className="w-4 h-4 fill-current shrink-0" />
                )}
                <span className="truncate">
                  {existingSwipeDirection === 'superlike'
                    ? 'שלחת סדר בוקר · ממתין'
                    : 'שלחת לייק · ממתין'}
                </span>
              </div>
              {onRemoveLike && (
                <button
                  type="button"
                  disabled={removingLike}
                  onClick={async () => {
                    if (removingLike) return;
                    setRemovingLike(true);
                    try {
                      await onRemoveLike();
                      onClose();
                    } finally {
                      setRemovingLike(false);
                    }
                  }}
                  className="min-h-[46px] px-3.5 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#BE123C] font-bold text-xs sm:text-sm transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {removingLike ? 'מסיר...' : 'הסר לייק'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-4 rounded-2xl border border-[#D6D3CD] bg-white text-[#1C1917] font-bold text-sm hover:bg-[#F1EFEA] transition-colors cursor-pointer shrink-0"
              >
                סגור
              </button>
            </>
          ) : onSwipe ? (
            <>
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
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full max-w-[200px] min-h-[46px] rounded-2xl bg-[#1E3A8A] hover:bg-[#172554] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              סגור כרטיסייה
            </button>
          )}
        </div>
      </motion.article>
    </motion.div>
  );
};
