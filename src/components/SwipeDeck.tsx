import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Award,
  Check,
  ChevronUp,
  Clock,
  Filter,
  Heart,
  MessageSquare,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Undo2,
  User,
  Users,
  X,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  DEMO_STUDENTS,
  isAnyAce,
  isUnclaimedRosterDetails,
  LEARNING_STYLE_OPTIONS,
  MASECHET_OPTIONS,
  matchesShiursFilter,
  SEDER_OPTIONS,
  SHIUR_OPTIONS,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import type {
  DeckFilters,
  MatchRecord,
  Seder,
  Shiur,
  StudentProfile,
  SwipeDirection,
  SwipeRecord,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { StudentExpandedModal } from './StudentExpandedModal';
import { SwipeCard } from './SwipeCard';

interface SwipeDeckProps {
  cards: StudentProfile[];
  allStudents: StudentProfile[];
  allAceStudents: StudentProfile[];
  myUid: string;
  myProfile?: StudentProfile | null;
  swipesByTargetUid: Map<string, SwipeRecord>;
  matchesByPeerUid: Map<string, MatchRecord>;
  myAceVotedUids?: Set<string>;
  remainingAceVotesToday?: number;
  filters: DeckFilters;
  onChangeFilters: (next: DeckFilters) => void;
  canSuperLikeToday: boolean;
  passedCount: number;
  isAdmin: boolean;
  demoCount: number;
  hasLegacyDemo?: boolean;
  onSwipe: (student: StudentProfile, direction: SwipeDirection) => Promise<void>;
  onAceVote?: (student: StudentProfile) => Promise<void>;
  onResetPasses: () => Promise<void>;
  onResetFilteredPasses?: (swipes: SwipeRecord[]) => Promise<void>;
  onUndoSwipe?: (targetUid: string) => Promise<void>;
  onRemoveLike?: (student: StudentProfile) => Promise<void>;
  onToggleAvailableNow?: (next: boolean) => Promise<void>;
  onOpenMatchChat?: (matchId: string) => void;
  onSeedDemoStudents?: () => Promise<void>;
}

export const SwipeDeck: React.FC<SwipeDeckProps> = ({
  cards,
  allStudents,
  allAceStudents,
  myUid,
  myProfile = null,
  swipesByTargetUid,
  matchesByPeerUid,
  myAceVotedUids,
  remainingAceVotesToday = 2,
  filters,
  onChangeFilters,
  canSuperLikeToday,
  passedCount,
  isAdmin,
  demoCount,
  hasLegacyDemo = false,
  onSwipe,
  onAceVote,
  onResetPasses,
  onResetFilteredPasses,
  onUndoSwipe,
  onRemoveLike,
  onToggleAvailableNow,
  onOpenMatchChat,
  onSeedDemoStudents,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [likedDrawerOpen, setLikedDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedUid, setPinnedUid] = useState<string | null>(null);
  const [optimisticSwipedUids, setOptimisticSwipedUids] = useState<Set<string>>(new Set());
  const [swipeUndoStack, setSwipeUndoStack] = useState<
    Array<{ student: StudentProfile; direction: SwipeDirection }>
  >([]);
  const [undoing, setUndoing] = useState(false);
  const [removingLikedUid, setRemovingLikedUid] = useState<string | null>(null);
  const [togglingAvailable, setTogglingAvailable] = useState(false);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [returningFromExpand, setReturningFromExpand] = useState(false);
  const [shakeSignal, setShakeSignal] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [personalTagsByTargetUid, setPersonalTagsByTargetUid] = useState<Map<string, string[]>>(
    () => new Map()
  );
  const [topCardReviewTags, setTopCardReviewTags] = useState<string[]>([]);
  const stageTopRef = useRef<HTMLDivElement | null>(null);
  const touchPullStartYRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!myUid) {
      setPersonalTagsByTargetUid(new Map());
      return;
    }
    const q = query(
      collection(db, 'users', myUid, 'cardMarks'),
      where('ownerUid', '==', myUid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nextMap = new Map<string, string[]>();
        for (const d of snap.docs) {
          const data = d.data();
          const targetUid = typeof data.targetUid === 'string' ? data.targetUid : d.id;
          const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
          if (tags.length > 0) {
            nextMap.set(targetUid, tags);
          }
        }
        setPersonalTagsByTargetUid(nextMap);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `users/${myUid}/cardMarks`);
      }
    );
    return () => unsub();
  }, [myUid]);

  const expandedStudent = useMemo(
    () => (expandedUid ? allStudents.find((s) => s.uid === expandedUid) || null : null),
    [allStudents, expandedUid]
  );

  const likedStudentsList = useMemo(() => {
    const items: Array<{ student: StudentProfile; swipe: SwipeRecord }> = [];
    for (const student of allStudents) {
      const sw = swipesByTargetUid.get(student.uid);
      if (sw && (sw.direction === 'like' || sw.direction === 'superlike')) {
        items.push({ student, swipe: sw });
      }
    }
    items.sort((a, b) => {
      const ta = a.swipe.createdAt?.toMillis?.() ?? 0;
      const tb = b.swipe.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items;
  }, [allStudents, swipesByTargetUid]);

  // Keep optimisticSwipedUids clean whenever swipesByTargetUid drops undone passes
  useEffect(() => {
    setOptimisticSwipedUids((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const uid of prev) {
        if (swipesByTargetUid.has(uid)) {
          next.add(uid);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [swipesByTargetUid]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const searchMatches = useMemo(() => {
    if (!trimmedQuery) return [];
    return allStudents
      .filter((s) => s.displayName.toLowerCase().includes(trimmedQuery))
      .slice(0, 8);
  }, [allStudents, trimmedQuery]);

  const filteredAcesList = useMemo(() => {
    return allAceStudents.filter(
      (s) =>
        matchesShiursFilter(s.shiur, filters.shiurs) &&
        (filters.seder === 'הכל' ? true : s.sedarim.includes(filters.seder)) &&
        (filters.availableNowOnly ? Boolean(s.availableNow) : true) &&
        (filters.masechet === 'הכל' ? true : s.favoriteMasechet === filters.masechet) &&
        (filters.learningStyle === 'הכל' ? true : s.learningStyle === filters.learningStyle)
    );
  }, [allAceStudents, filters]);

  const matchingPassedSwipes = useMemo(() => {
    const out: SwipeRecord[] = [];
    for (const s of allStudents) {
      const sw = swipesByTargetUid.get(s.uid);
      if (!sw || sw.direction !== 'pass') continue;
      if (!matchesShiursFilter(s.shiur, filters.shiurs)) continue;
      if (filters.seder !== 'הכל' && !s.sedarim.includes(filters.seder)) continue;
      if (filters.acesOnly && !isAnyAce(s)) continue;
      if (filters.availableNowOnly && !s.availableNow) continue;
      if (filters.masechet !== 'הכל' && s.favoriteMasechet !== filters.masechet) continue;
      if (filters.learningStyle !== 'הכל' && s.learningStyle !== filters.learningStyle) continue;
      out.push(sw);
    }
    return out;
  }, [allStudents, swipesByTargetUid, filters]);

  const visibleCards = useMemo(() => {
    let list = cards.filter((c) => !optimisticSwipedUids.has(c.uid));
    if (trimmedQuery) {
      list = list.filter((c) => c.displayName.toLowerCase().includes(trimmedQuery));
    }
    if (pinnedUid) {
      const idx = list.findIndex((c) => c.uid === pinnedUid);
      if (idx > 0) {
        list = [list[idx], ...list.slice(0, idx), ...list.slice(idx + 1)];
      }
    }
    return list;
  }, [cards, optimisticSwipedUids, trimmedQuery, pinnedUid]);

  const topCard = visibleCards[0] || null;
  const nextCard = visibleCards[1] || null;

  useEffect(() => {
    if (!topCard) {
      setTopCardReviewTags([]);
      return;
    }
    const targetUid = topCard.uid;
    const q = query(
      collection(db, 'students', targetUid, 'reviews'),
      where('targetUid', '==', targetUid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const counts = new Map<string, number>();
        for (const d of snap.docs) {
          const tags = Array.isArray(d.data().tags) ? d.data().tags.map(String) : [];
          for (const t of tags) {
            counts.set(t, (counts.get(t) || 0) + 1);
          }
        }
        const sorted = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([tag]) => tag);
        setTopCardReviewTags(sorted);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `students/${targetUid}/reviews`);
      }
    );
    return () => unsub();
  }, [topCard?.uid]);

  const topCardMergedTags = useMemo(() => {
    if (!topCard) return [];
    const selfTags = Array.isArray(topCard.tags) ? topCard.tags : [];
    const personal = personalTagsByTargetUid.get(topCard.uid) || [];
    return Array.from(new Set([...selfTags, ...personal, ...topCardReviewTags])).slice(0, 5);
  }, [topCard, personalTagsByTargetUid, topCardReviewTags]);

  const nextCardMergedTags = useMemo(() => {
    if (!nextCard) return [];
    const selfTags = Array.isArray(nextCard.tags) ? nextCard.tags : [];
    const personal = personalTagsByTargetUid.get(nextCard.uid) || [];
    return Array.from(new Set([...selfTags, ...personal])).slice(0, 5);
  }, [nextCard, personalTagsByTargetUid]);
  const hasActiveFilter =
    filters.shiurs.length > 0 ||
    filters.seder !== 'הכל' ||
    filters.acesOnly ||
    filters.availableNowOnly ||
    filters.masechet !== 'הכל' ||
    filters.learningStyle !== 'הכל' ||
    filters.sortBy !== 'default' ||
    trimmedQuery.length > 0;

  const commitSwipe = async (target: StudentProfile, direction: SwipeDirection) => {
    const existing = swipesByTargetUid.get(target.uid);
    if (
      !myProfile ||
      (direction === 'superlike' && !canSuperLikeToday) ||
      (existing && existing.direction !== 'pass')
    ) {
      setShakeSignal((n) => n + 1);
      return;
    }

    setOptimisticSwipedUids((prev) => {
      const next = new Set(prev);
      next.add(target.uid);
      return next;
    });
    if (pinnedUid === target.uid) {
      setPinnedUid(null);
    }
    try {
      await onSwipe(target, direction);
      setSwipeUndoStack((prev) => [...prev.slice(-19), { student: target, direction }]);
    } catch {
      setOptimisticSwipedUids((prev) => {
        const next = new Set(prev);
        next.delete(target.uid);
        return next;
      });
      setShakeSignal((n) => n + 1);
    }
  };

  const undoableStack = useMemo(
    () => swipeUndoStack.filter((item) => !matchesByPeerUid.has(item.student.uid)),
    [swipeUndoStack, matchesByPeerUid]
  );

  const handleUndoLastSwipe = async () => {
    if (undoing || undoableStack.length === 0 || !onUndoSwipe) return;
    const lastEntry = undoableStack[undoableStack.length - 1];
    const lastTarget = lastEntry.student;
    setUndoing(true);
    try {
      setSwipeUndoStack((prev) => prev.filter((item) => item.student.uid !== lastTarget.uid));
      setOptimisticSwipedUids((prev) => {
        const next = new Set(prev);
        next.delete(lastTarget.uid);
        return next;
      });
      await onUndoSwipe(lastTarget.uid);
      setPinnedUid(lastTarget.uid);
    } finally {
      setUndoing(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setPinnedUid(null);
    onChangeFilters({
      shiurs: [],
      seder: 'הכל',
      acesOnly: false,
      availableNowOnly: false,
      masechet: 'הכל',
      learningStyle: 'הכל',
      sortBy: 'default',
    });
  };

  const toggleShiurFilter = (shiur: Shiur) => {
    const exists = filters.shiurs.includes(shiur);
    const nextShiurs = exists
      ? filters.shiurs.filter((s) => s !== shiur)
      : [...filters.shiurs, shiur];
    onChangeFilters({ ...filters, shiurs: nextShiurs });
  };

  const handleResetPasses = async () => {
    setOptimisticSwipedUids(new Set());
    setSwipeUndoStack((prev) => prev.filter((item) => item.direction !== 'pass'));
    await onResetPasses();
  };

  const handleResetFilteredPasses = async () => {
    if (matchingPassedSwipes.length === 0) return;
    setOptimisticSwipedUids((prev) => {
      const next = new Set(prev);
      for (const sw of matchingPassedSwipes) {
        next.delete(sw.toUid);
      }
      return next;
    });
    setSwipeUndoStack((prev) =>
      prev.filter(
        (item) => !matchingPassedSwipes.some((sw) => sw.toUid === item.student.uid)
      )
    );
    if (onResetFilteredPasses) {
      await onResetFilteredPasses(matchingPassedSwipes);
    } else {
      await onResetPasses();
    }
  };

  const scrollToCardStage = () => {
    stageTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectStudentCard = async (student: StudentProfile, clearSearch = false) => {
    if (student.uid === myUid) return;
    const existingMatch = matchesByPeerUid.get(student.uid);
    const existingSwipe = swipesByTargetUid.get(student.uid);
    if (existingMatch || (existingSwipe && existingSwipe.direction !== 'pass')) {
      setReturningFromExpand(false);
      setExpandedUid(student.uid);
      return;
    }
    if (existingSwipe?.direction === 'pass' && onUndoSwipe) {
      setOptimisticSwipedUids((prev) => {
        const next = new Set(prev);
        next.delete(student.uid);
        return next;
      });
      await onUndoSwipe(student.uid);
    }
    if (
      !matchesShiursFilter(student.shiur, filters.shiurs) ||
      (filters.seder !== 'הכל' && !student.sedarim.includes(filters.seder)) ||
      (filters.acesOnly && !isAnyAce(student)) ||
      (filters.availableNowOnly && !student.availableNow) ||
      (filters.masechet !== 'הכל' && student.favoriteMasechet !== filters.masechet) ||
      (filters.learningStyle !== 'הכל' && student.learningStyle !== filters.learningStyle)
    ) {
      onChangeFilters({
        shiurs: [],
        seder: 'הכל',
        acesOnly: false,
        availableNowOnly: false,
        masechet: 'הכל',
        learningStyle: 'הכל',
        sortBy: filters.sortBy,
      });
    }
    if (clearSearch) {
      setSearchQuery('');
    } else {
      setSearchQuery(student.displayName);
    }
    setPinnedUid(student.uid);
    scrollToCardStage();
  };

  const handleContainerTouchStart = (e: React.TouchEvent) => {
    touchPullStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleContainerTouchEnd = (e: React.TouchEvent) => {
    if (touchPullStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchPullStartYRef.current;
    const deltaY = endY - touchPullStartYRef.current;
    touchPullStartYRef.current = null;
    if (deltaY > 65 && window.scrollY <= 8) {
      setFiltersOpen(true);
    }
  };

  return (
    <div
      ref={stageTopRef}
      onTouchStart={handleContainerTouchStart}
      onTouchEnd={handleContainerTouchEnd}
      className="flex flex-col h-full"
    >
      {/* Top Pop-Down Multi-Select Filter Drawer (Hidden until swiping down) */}
      <AnimatePresence>
        {filtersOpen && (
          <motion.div
            initial={{ opacity: 0, y: -28, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -24, height: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="overflow-hidden mb-3 max-w-[540px] w-full mx-auto"
          >
            <div className="rounded-2xl bg-white border border-[#D6D3CD] shadow-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                  <Filter className="w-4 h-4 text-[#1E3A8A]" />
                  <span>סינון חפיסה (ניתן לבחור כמה שיעורים במקביל)</span>
                </div>
                <div className="flex items-center gap-2">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
                    >
                      נקה הכל
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EFEA] text-xs font-semibold text-[#1C1917] hover:bg-[#E7E5E0] cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>סגור</span>
                  </button>
                </div>
              </div>

              {/* Wide Multi-Select Shiurim Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, shiurs: [] })}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    filters.shiurs.length === 0
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                  }`}
                >
                  {filters.shiurs.length === 0 && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>כל השיעורים</span>
                </button>

                {SHIUR_OPTIONS.map((sh) => {
                  const active = filters.shiurs.includes(sh);
                  return (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => toggleShiurFilter(sh)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-[#FAF9F7] text-[#1C1917] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{sh}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sort Order Toggle ("רגיל", "פעילים לאחרונה", "הכי מתאים לי") */}
              <div className="pt-2 border-t border-[#F1EFEA] flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#57534E]">סדר תצוגה:</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, sortBy: 'default' })}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      filters.sortBy === 'default'
                        ? 'bg-[#1C1917] text-white border-[#1C1917]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    רגיל
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, sortBy: 'lastActive' })}
                    className={`inline-flex items-center gap-1 min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      filters.sortBy === 'lastActive'
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>פעילים לאחרונה</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, sortBy: 'compatibility' })}
                    className={`inline-flex items-center gap-1 min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      filters.sortBy === 'compatibility'
                        ? 'bg-[#15803D] text-white border-[#15803D]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>הכי מתאים לי (% התאמה)</span>
                  </button>
                </div>
              </div>

              {/* Masechet & Learning Style Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#F1EFEA]">
                <select
                  aria-label="סינון לפי מסכת"
                  value={filters.masechet}
                  onChange={(e) => onChangeFilters({ ...filters, masechet: e.target.value })}
                  className="min-h-[36px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F7] text-xs font-medium text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                >
                  <option value="הכל">כל המסכתות</option>
                  {MASECHET_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      מסכת {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="סינון לפי סגנון לימוד"
                  value={filters.learningStyle}
                  onChange={(e) => onChangeFilters({ ...filters, learningStyle: e.target.value })}
                  className="min-h-[36px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F7] text-xs font-medium text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                >
                  <option value="הכל">כל סגנונות הלימוד</option>
                  {LEARNING_STYLE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Seder + Available Now + Aces Only Row */}
              <div className="pt-2 border-t border-[#F1EFEA] flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        availableNowOnly: !filters.availableNowOnly,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      filters.availableNowOnly
                        ? 'bg-[#15803D] text-white border-[#15803D]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>פנוי עכשיו</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeFilters({ ...filters, acesOnly: !filters.acesOnly })
                    }
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      filters.acesOnly
                        ? 'bg-[#B45309] text-white border-[#B45309]'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>אסים בלבד ({allAceStudents.length})</span>
                  </button>

                  {SEDER_OPTIONS.map((s: Seder) => {
                    const active = filters.seder === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          onChangeFilters({ ...filters, seder: active ? 'הכל' : s })
                        }
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#1C1917] text-white border-[#1C1917]'
                            : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                        }`}
                      >
                        סדר {s}
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs font-mono-num text-[#78716C] whitespace-nowrap">
                  {visibleCards.length} זמינים
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Top Quick-Actions Bar: Live "פנוי לסדר עכשיו" + Liked Cards + Filter Trigger */}
      <div className="mb-2.5 max-w-[440px] w-full mx-auto flex items-center justify-between gap-2">
        {myProfile && onToggleAvailableNow ? (
          <button
            type="button"
            disabled={togglingAvailable}
            onClick={async () => {
              setTogglingAvailable(true);
              try {
                await onToggleAvailableNow(!myProfile.availableNow);
              } finally {
                setTogglingAvailable(false);
              }
            }}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              myProfile.availableNow
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                myProfile.availableNow ? 'bg-emerald-200 animate-pulse' : 'bg-[#A8A29E]'
              }`}
            />
            <span>{myProfile.availableNow ? 'פנוי עכשיו ✓' : 'פנוי עכשיו'}</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setLikedDrawerOpen((v) => !v);
              setFiltersOpen(false);
            }}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              likedDrawerOpen
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-white text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>שלחתי לייק ({likedStudentsList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFiltersOpen((v) => !v);
              setLikedDrawerOpen(false);
            }}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              hasActiveFilter || filtersOpen
                ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                : 'bg-white text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>סינון ומיון</span>
          </button>
        </div>
      </div>

      {/* Pop-down Drawer: Previously Liked Student Cards */}
      <AnimatePresence>
        {likedDrawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -16, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -12, height: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="overflow-hidden mb-3 max-w-[440px] w-full mx-auto"
          >
            <div className="rounded-2xl bg-white border border-[#D6D3CD] shadow-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                  <Heart className="w-4 h-4 text-[#15803D]" />
                  <span>כרטיסיות שעשית עליהן לייק ({likedStudentsList.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLikedDrawerOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EFEA] text-xs font-semibold text-[#1C1917] hover:bg-[#E7E5E0] cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>סגור</span>
                </button>
              </div>

              {likedStudentsList.length === 0 ? (
                <p className="text-xs text-[#78716C] py-2">
                  עדיין לא שלחת לייק לאף תלמיד. כשתעשה סוויפ ימינה או סדר בוקר תוכל לחזור לצפות בכרטיסייה כאן.
                </p>
              ) : (
                <div className="divide-y divide-[#F1EFEA] max-h-72 overflow-y-auto">
                  {likedStudentsList.map(({ student, swipe }) => {
                    const match = matchesByPeerUid.get(student.uid);
                    return (
                      <div
                        key={student.uid}
                        className="py-2 px-1.5 flex items-center justify-between gap-2 hover:bg-[#FAF9F7] rounded-xl transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setReturningFromExpand(false);
                            setExpandedUid(student.uid);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-right cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0 flex items-center justify-center">
                            {student.photoUrl ? (
                              <img
                                src={student.photoUrl}
                                alt={student.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#78716C]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1C1917] truncate flex items-center gap-1.5">
                              <span>{student.displayName}</span>
                              {isAnyAce(student) && (
                                <Award className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-[#78716C] truncate">
                              {student.shiur} ·{' '}
                              {isUnclaimedRosterDetails(student)
                                ? UNSET_DETAIL_TEXT
                                : `מסכת ${student.favoriteMasechet}`}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {match ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#15803D]">
                              מאץ׳ ✓
                            </span>
                          ) : (
                            <>
                              {swipe.direction === 'superlike' && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-[#B45309]">
                                  <Star className="w-3 h-3 fill-amber-400" />
                                  סדר בוקר
                                </span>
                              )}
                              {onRemoveLike && (
                                <button
                                  type="button"
                                  disabled={removingLikedUid === student.uid}
                                  onClick={async () => {
                                    setRemovingLikedUid(student.uid);
                                    try {
                                      setSwipeUndoStack((prev) =>
                                        prev.filter((item) => item.student.uid !== student.uid)
                                      );
                                      setOptimisticSwipedUids((prev) => {
                                        const next = new Set(prev);
                                        next.delete(student.uid);
                                        return next;
                                      });
                                      await onRemoveLike(student);
                                    } finally {
                                      setRemovingLikedUid((curr) =>
                                        curr === student.uid ? null : curr
                                      );
                                    }
                                  }}
                                  className="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-[#BE123C] transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  {removingLikedUid === student.uid ? 'מסיר...' : 'הסר לייק'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Larger Focal Swipe Card Stage */}
      <LayoutGroup>
        <div className="relative w-full max-w-[440px] mx-auto h-[495px] sm:h-[545px] touch-none select-none overscroll-none">
          {topCard ? (
            <>
              {nextCard && (
                <SwipeCard
                  key={nextCard.uid}
                  student={nextCard}
                  myProfile={myProfile}
                  nowMs={nowMs}
                  cardTags={nextCardMergedTags}
                  isTop={false}
                  canSuperLike={canSuperLikeToday}
                  onSwipe={() => undefined}
                />
              )}
              {expandedUid !== topCard.uid && (
                <SwipeCard
                  key={topCard.uid}
                  student={topCard}
                  myProfile={myProfile}
                  nowMs={nowMs}
                  cardTags={topCardMergedTags}
                  isTop={true}
                  canSuperLike={canSuperLikeToday}
                  canAceVote={
                    !(myAceVotedUids?.has(topCard.uid) ?? false) && remainingAceVotesToday > 0
                  }
                  alreadySwiped={Boolean(
                    swipesByTargetUid.get(topCard.uid) &&
                      swipesByTargetUid.get(topCard.uid)?.direction !== 'pass'
                  )}
                  shakeSignal={shakeSignal}
                  hasVotedAce={myAceVotedUids?.has(topCard.uid) ?? false}
                  skipInitialAnim={returningFromExpand}
                  onPullDownFilter={() => setFiltersOpen(true)}
                  onDoubleTapAce={() => {
                    if (onAceVote) void onAceVote(topCard);
                  }}
                  onExpand={() => {
                    setReturningFromExpand(false);
                    setExpandedUid(topCard.uid);
                  }}
                  onSwipe={(dir) => {
                    setReturningFromExpand(false);
                    void commitSwipe(topCard, dir);
                  }}
                />
              )}
            </>
          ) : (
          <div className="w-full h-full rounded-3xl bg-white border border-[#E7E5E0] p-6 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F1EFEA] text-[#1E3A8A] flex items-center justify-center mb-3">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              {filters.acesOnly
                ? allAceStudents.length === 0
                  ? 'עדיין לא סומנו אסים'
                  : 'עברת על כל האסים הזמינים בחפיסה'
                : hasActiveFilter
                ? 'אין כרטיסיות התואמות לסינון'
                : 'עברת על כל תלמידי בית המדרש'}
            </h3>
            <p className="mt-1.5 text-xs sm:text-sm text-[#57534E] max-w-xs leading-relaxed">
              {filters.acesOnly
                ? allAceStudents.length === 0
                  ? 'לחץ פעמיים על כרטיסייה כדי להצביע אס, או שהמנהל יסמן אסים.'
                  : 'כל האסים מופיעים למטה ברשימת האסים, ותוכל גם להחזיר אסים שעשית עליהם מיתותא.'
                : hasActiveFilter
                ? 'החלק למטה כדי לשנות את הסינון או אפס סינונים כדי לגלות עוד חברותות.'
                : 'תוכל לרענן את המיתותות שלך, לבדוק את מסך הדירוגים, או לחכות לחבר׳ה חדשים שיירשמו.'}
            </p>

            <div className="mt-4 flex flex-col gap-2 w-full max-w-[260px]">
              {matchingPassedSwipes.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleResetFilteredPasses()}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs sm:text-sm font-medium hover:bg-[#92400E] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    החזר {matchingPassedSwipes.length}{' '}
                    {filters.acesOnly ? 'אסים' : 'תואמים'} שעשית עליהם מיתותא
                  </span>
                </button>
              )}

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs sm:text-sm font-medium hover:bg-[#172554] transition-colors cursor-pointer"
                >
                  אפס סינונים
                </button>
              )}

              {!hasActiveFilter && passedCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleResetPasses()}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#D6D3CD] bg-white text-[#1C1917] text-xs sm:text-sm font-medium hover:bg-[#F1EFEA] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>החזר {passedCount} שעשית עליהם מיתותא</span>
                </button>
              )}

              {isAdmin && (demoCount < DEMO_STUDENTS.length || hasLegacyDemo) && onSeedDemoStudents && (
                <button
                  type="button"
                  onClick={() => void onSeedDemoStudents()}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#B45309] text-white text-xs sm:text-sm font-medium hover:bg-[#92400E] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {hasLegacyDemo
                      ? `החלף ל-${DEMO_STUDENTS.length} תלמידי הישיבה`
                      : demoCount === 0
                      ? `טען ${DEMO_STUDENTS.length} כרטיסיות תלמידים`
                      : `השלם ל-${DEMO_STUDENTS.length} תלמידים (+${DEMO_STUDENTS.length - demoCount})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

        <AnimatePresence>
          {expandedStudent && (
            <StudentExpandedModal
              student={expandedStudent}
              myProfile={myProfile}
              nowMs={nowMs}
              canSuperLike={canSuperLikeToday}
              hasVotedAce={myAceVotedUids?.has(expandedStudent.uid) ?? false}
              existingSwipeDirection={swipesByTargetUid.get(expandedStudent.uid)?.direction ?? null}
              matchId={matchesByPeerUid.get(expandedStudent.uid)?.id ?? null}
              disableSharedLayout={topCard?.uid !== expandedStudent.uid}
              onClose={() => {
                setReturningFromExpand(true);
                setExpandedUid(null);
              }}
              onAceVote={onAceVote ? () => void onAceVote(expandedStudent) : undefined}
              onOpenMatchChat={onOpenMatchChat}
              onRemoveLike={
                onRemoveLike
                  ? async () => {
                      setSwipeUndoStack((prev) =>
                        prev.filter((item) => item.student.uid !== expandedStudent.uid)
                      );
                      setOptimisticSwipedUids((prev) => {
                        const next = new Set(prev);
                        next.delete(expandedStudent.uid);
                        return next;
                      });
                      await onRemoveLike(expandedStudent);
                    }
                  : undefined
              }
              onSwipe={(dir) => {
                const target = expandedStudent;
                setReturningFromExpand(false);
                setExpandedUid(null);
                void commitSwipe(target, dir);
              }}
            />
          )}
        </AnimatePresence>
      </LayoutGroup>

      {/* Undo Last Swipe (Pass / Like / Superlike) + Subtle Gesture Guide */}
      <div className="mt-2.5 max-w-[440px] w-full mx-auto text-center space-y-2">
        {undoableStack.length > 0 && onUndoSwipe && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={undoing}
              onClick={() => void handleUndoLastSwipe()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-xl border border-[#D6D3CD] bg-white text-xs font-semibold text-[#1E3A8A] shadow-sm hover:bg-[#F1EFEA] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {undoableStack[undoableStack.length - 1].direction === 'pass'
                  ? `בטל מיתותא (${undoableStack[undoableStack.length - 1].student.displayName})`
                  : `הסר לייק אחרון (${undoableStack[undoableStack.length - 1].student.displayName})`}
              </span>
            </button>
          </div>
        )}

        <div className="space-y-1">
          <p className="text-[11px] text-[#78716C]">
            לחיצה לפרטים מלאים · החלק ימינה לחברותא · שמאלה למיתותא · למעלה לסדר בוקר · לחיצה כפולה לאס
          </p>
          <p className="text-[11px] font-medium text-[#92400E]">
            נותרו היום {remainingAceVotesToday}/2 הצבעות אס · {visibleCards.length} זמינים בחפיסה
          </p>
        </div>
      </div>

      {/* Full Aces Showcase Whenever "אסים בלבד" Filter Is Active */}
      {filters.acesOnly && (
        <div className="mt-5 max-w-[440px] w-full mx-auto rounded-2xl border border-amber-300 dark:border-amber-600/60 bg-gradient-to-b from-[#FFFBEB] to-white dark:from-[#261E0A] dark:to-[#131B2E] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#92400E]">
              <Award className="w-4 h-4 text-[#B45309]" />
              <span>כל האסים בישיבה ({filteredAcesList.length})</span>
            </div>
            {allAceStudents.length > filteredAcesList.length && (
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({
                    shiurs: [],
                    seder: 'הכל',
                    acesOnly: true,
                    availableNowOnly: false,
                    masechet: 'הכל',
                    learningStyle: 'הכל',
                    sortBy: filters.sortBy,
                  })
                }
                className="text-[11px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
              >
                הצג את כל {allAceStudents.length} האסים
              </button>
            )}
          </div>

          {filteredAcesList.length === 0 ? (
            <p className="text-xs text-[#78716C]">
              אין כרגע אסים התואמים לסינון שבחרת.
            </p>
          ) : (
            <div className="divide-y divide-amber-200/60 max-h-72 overflow-y-auto">
              {filteredAcesList.map((ace) => {
                const isMe = ace.uid === myUid;
                const match = matchesByPeerUid.get(ace.uid);
                const swipe = swipesByTargetUid.get(ace.uid);
                return (
                  <div
                    key={ace.uid}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl overflow-hidden border border-amber-300 bg-[#FEF7DA] shrink-0 flex items-center justify-center">
                        {ace.photoUrl ? (
                          <img
                            src={ace.photoUrl}
                            alt={ace.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#92400E]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1C1917] truncate">
                          {ace.displayName} {isMe && <span className="text-[#1E3A8A]">(אתה)</span>}
                        </p>
                        <p className="text-[11px] text-[#B45309] truncate">
                          {ace.shiur} · {ace.aceTitle || (ace.isAdminAce ? 'אס רשמי' : 'אס הקהילה')}
                        </p>
                      </div>
                    </div>

                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => void handleSelectStudentCard(ace, true)}
                        className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-[#92400E] hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {match
                          ? 'צפה בכרטיסייה'
                          : swipe?.direction === 'pass'
                          ? 'החזר לחפיסה'
                          : swipe
                          ? 'לייק · צפה בכרטיסייה'
                          : 'הצג כרטיסייה'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Public Student Name Search Bar (Bottom of Page) */}
      <div className="mt-5 pt-4 border-t border-[#E7E5E0] max-w-[440px] w-full mx-auto relative">
        <div className="relative">
          <Search className="w-4 h-4 text-[#78716C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPinnedUid(null);
            }}
            placeholder="חפש תלמיד ספציפי לפי שם..."
            aria-label="חיפוש תלמיד לפי שם"
            className="w-full min-h-[42px] pr-10 pl-9 rounded-xl border border-[#E7E5E0] bg-white text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setPinnedUid(null);
              }}
              aria-label="נקה חיפוש"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#78716C] hover:bg-[#F1EFEA] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Instant Matching Students Results */}
        {trimmedQuery.length > 0 && topCard?.displayName.toLowerCase() !== trimmedQuery && (
          <div className="mt-2 rounded-2xl bg-white border border-[#E7E5E0] shadow-md divide-y divide-[#F1EFEA] max-h-60 overflow-y-auto">
            {searchMatches.length === 0 ? (
              <p className="p-3.5 text-xs text-[#78716C] text-center">
                לא נמצא תלמיד בשם ״{searchQuery.trim()}״
              </p>
            ) : (
              searchMatches.map((student) => {
                const match = matchesByPeerUid.get(student.uid);
                const swipe = swipesByTargetUid.get(student.uid);
                return (
                  <button
                    key={student.uid}
                    type="button"
                    onClick={() => void handleSelectStudentCard(student)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-right hover:bg-[#FAF9F7] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F1EFEA] shrink-0 flex items-center justify-center">
                        {student.photoUrl ? (
                          <img
                            src={student.photoUrl}
                            alt={student.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <User className="w-4 h-4 text-[#78716C]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1C1917] truncate flex items-center gap-1.5">
                          <span>{student.displayName}</span>
                          {isAnyAce(student) && (
                            <Award className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-[#78716C] truncate">
                          {student.shiur} · {student.favoriteMasechet}
                        </p>
                      </div>
                    </div>

                    <span className="text-[11px] font-semibold whitespace-nowrap shrink-0">
                      {match ? (
                        <span className="inline-flex items-center gap-1 text-[#1E3A8A]">
                          <MessageSquare className="w-3.5 h-3.5" />
                          מאץ׳ · צפה בכרטיסייה
                        </span>
                      ) : swipe?.direction === 'pass' ? (
                        <span className="text-[#B45309]">מיתותא · הצג מחדש</span>
                      ) : swipe ? (
                        <span className="text-[#15803D]">עשית לייק · צפה בכרטיסייה</span>
                      ) : (
                        <span className="text-[#1E3A8A]">הצג כרטיסייה</span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
