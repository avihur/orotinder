import React, { useMemo, useState } from 'react';
import { Award, Heart, Search, Sparkles, Star, Trophy, User, X } from 'lucide-react';
import {
  calculateChavrutaCompatibility,
  getShiurRankWeight,
  isAnyAce,
  isUnclaimedRosterDetails,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import type { StudentProfile } from '../types';

type BoardFilter = 'all' | 'aces' | 'likes' | 'compatibility';

interface LeaderboardViewProps {
  students: StudentProfile[];
  myUid: string;
  myProfile?: StudentProfile | null;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  students,
  myUid,
  myProfile = null,
}) => {
  const [boardFilter, setBoardFilter] = useState<BoardFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const ranked = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = (
      boardFilter === 'aces'
        ? students.filter((s) => isAnyAce(s))
        : boardFilter === 'compatibility'
        ? students.filter((s) => s.uid !== myUid)
        : [...students]
    ).filter((s) =>
      !q
        ? true
        : s.displayName.toLowerCase().includes(q) || s.shiur.toLowerCase().includes(q)
    );

    return base.sort((a, b) => {
      const shiurDiff = getShiurRankWeight(b.shiur) - getShiurRankWeight(a.shiur);

      if (boardFilter === 'compatibility') {
        const compA = calculateChavrutaCompatibility(myProfile, a)?.score ?? 0;
        const compB = calculateChavrutaCompatibility(myProfile, b)?.score ?? 0;
        if (compB !== compA) return compB - compA;
        if (shiurDiff !== 0) return shiurDiff;
        if (b.likesReceivedCount !== a.likesReceivedCount) {
          return b.likesReceivedCount - a.likesReceivedCount;
        }
        if (b.superLikesReceivedCount !== a.superLikesReceivedCount) {
          return b.superLikesReceivedCount - a.superLikesReceivedCount;
        }
        return a.displayName.localeCompare(b.displayName, 'he');
      }

      if (boardFilter === 'likes') {
        if (b.likesReceivedCount !== a.likesReceivedCount) {
          return b.likesReceivedCount - a.likesReceivedCount;
        }
        if (b.superLikesReceivedCount !== a.superLikesReceivedCount) {
          return b.superLikesReceivedCount - a.superLikesReceivedCount;
        }
        if (shiurDiff !== 0) return shiurDiff;
        return a.displayName.localeCompare(b.displayName, 'he');
      }

      if (boardFilter === 'aces') {
        if (b.likesReceivedCount !== a.likesReceivedCount) {
          return b.likesReceivedCount - a.likesReceivedCount;
        }
        if (b.superLikesReceivedCount !== a.superLikesReceivedCount) {
          return b.superLikesReceivedCount - a.superLikesReceivedCount;
        }
        if ((b.aceVoteCount || 0) !== (a.aceVoteCount || 0)) {
          return (b.aceVoteCount || 0) - (a.aceVoteCount || 0);
        }
        if (shiurDiff !== 0) return shiurDiff;
        return a.displayName.localeCompare(b.displayName, 'he');
      }

      // 'all' (דירוג כללי): אסים ראשונים, אחריהם לפי לייקים, ובשוויון קדימות לשיעור גבוה יותר
      const aAce = isAnyAce(a) ? 1 : 0;
      const bAce = isAnyAce(b) ? 1 : 0;
      if (bAce !== aAce) return bAce - aAce;
      if (b.likesReceivedCount !== a.likesReceivedCount) {
        return b.likesReceivedCount - a.likesReceivedCount;
      }
      if (b.superLikesReceivedCount !== a.superLikesReceivedCount) {
        return b.superLikesReceivedCount - a.superLikesReceivedCount;
      }
      if (shiurDiff !== 0) return shiurDiff;
      return a.displayName.localeCompare(b.displayName, 'he');
    });
  }, [students, myUid, myProfile, boardFilter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E7E5E0]">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#1C1917]">
            דירוגים — ישיבת אורות שאול
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            צפייה בדירוגי בית המדרש: אסים, מבוקשים ודירוג התאמה אישי לחברותא.
          </p>
        </div>

        {/* Read-Only Ranking Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#EFECE6] rounded-xl w-fit max-w-full overflow-x-auto">
          {(
            [
              { id: 'all', label: 'דירוג כללי' },
              { id: 'aces', label: 'אסים בלבד' },
              { id: 'likes', label: 'הכי מבוקשים' },
              { id: 'compatibility', label: 'אחוזי התאמה' },
            ] as Array<{ id: BoardFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBoardFilter(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                boardFilter === tab.id
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#78716C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="חפש שם תלמיד או שיעור..."
          aria-label="חיפוש תלמיד בדירוגים"
          className="w-full min-h-[42px] pr-10 pl-9 rounded-xl border border-[#E7E5E0] bg-white text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="נקה חיפוש"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#78716C] hover:bg-[#F1EFEA] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {ranked.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-10 text-center">
          <Trophy className="w-8 h-8 mx-auto text-[#B45309]/50 mb-3" />
          <p className="font-display text-xl font-bold text-[#1C1917]">
            {searchQuery.trim()
              ? `לא נמצאו תוצאות עבור ״${searchQuery.trim()}״`
              : 'עדיין אין תלמידים להצגה בקטגוריה הזו'}
          </p>
          <p className="mt-1 text-sm text-[#57534E]">
            {searchQuery.trim()
              ? 'נסה לחפש שם אחר או נקה את החיפוש.'
              : 'כאשר יסומנו אסים או יצטרפו תלמידים נוספים, הם יופיעו כאן.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E7E5E0] divide-y divide-[#E7E5E0] overflow-hidden">
          {ranked.map((student, index) => {
            const isMe = student.uid === myUid;
            const ace = isAnyAce(student);
            const compatibility = !isMe
              ? calculateChavrutaCompatibility(myProfile, student)
              : null;

            return (
              <div
                key={student.uid}
                className={`px-4 sm:px-6 py-4 flex items-center gap-3.5 sm:gap-5 transition-colors ${
                  ace
                    ? 'bg-gradient-to-l from-[#FFFBEB] via-[#FEF9E7] to-white dark:from-[#2C2108] dark:via-[#211906] dark:to-[#131B2E]'
                    : 'hover:bg-[#FAF9F7]'
                }`}
              >
                {/* Rank Number */}
                <div
                  className={`w-8 text-center font-mono-num text-lg font-bold shrink-0 ${
                    index === 0
                      ? 'text-[#B45309]'
                      : index === 1
                      ? 'text-[#57534E]'
                      : index === 2
                      ? 'text-[#92400E]'
                      : 'text-[#A8A29E]'
                  }`}
                >
                  {index + 1}
                </div>

                {/* Avatar */}
                <div
                  className={`w-12 h-14 rounded-xl overflow-hidden bg-[#F1EFEA] shrink-0 ${
                    ace ? 'border-2 border-amber-400' : 'border border-[#E7E5E0]'
                  }`}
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
                    <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                </div>

                {/* Read-only Student Info + Very Small Ace Vote Count */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-lg font-bold text-[#1C1917] truncate">
                      {student.displayName}
                    </span>
                    <span className="text-xs text-[#78716C]">· {student.shiur}</span>
                    {isMe && <span className="text-xs font-medium text-[#1E3A8A]">(אתה)</span>}
                  </div>

                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#57534E] flex-wrap">
                    {ace && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                        <Award className="w-3.5 h-3.5" />
                        <span>
                          {student.aceTitle || (student.isAdminAce ? 'אס רשמי' : 'אס הקהילה')}
                        </span>
                      </span>
                    )}
                    {ace && <span aria-hidden="true">·</span>}
                    <span className="truncate">
                      {isUnclaimedRosterDetails(student) ? UNSET_DETAIL_TEXT : student.learningStyle}
                    </span>
                  </div>

                  {/* Very small subtle Ace votes indicator + mobile likes */}
                  <div className="mt-1 flex items-center gap-2.5 flex-wrap text-[10px] text-[#78716C]">
                    <span className="font-mono-num">
                      {student.aceVoteCount || 0} הצבעות אס
                    </span>
                    <span className="sm:hidden">·</span>
                    <span className="sm:hidden font-mono-num">
                      {student.likesReceivedCount} לייקים
                    </span>
                    {compatibility && (
                      <span className="sm:hidden font-mono-num font-semibold text-[#15803D]">
                        · {compatibility.score}% התאמה
                      </span>
                    )}
                  </div>
                </div>

                {/* Desktop Read-Only Counters */}
                <div className="hidden sm:flex items-center gap-5 shrink-0 text-xs">
                  {compatibility && (
                    <div className="text-center min-w-[58px]">
                      <div
                        className={`font-mono-num text-base font-bold flex items-center justify-center gap-1 ${
                          boardFilter === 'compatibility' || compatibility.score >= 75
                            ? 'text-[#15803D]'
                            : 'text-[#1E3A8A]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {compatibility.score}%
                      </div>
                      <div className="text-[#78716C]">התאמה</div>
                    </div>
                  )}

                  <div className="text-center min-w-[46px]">
                    <div className="font-mono-num text-base font-bold text-[#1C1917] flex items-center justify-center gap-1">
                      <Heart className="w-3.5 h-3.5 text-[#15803D]" />
                      {student.likesReceivedCount}
                    </div>
                    <div className="text-[#78716C]">לייקים</div>
                  </div>

                  <div className="text-center min-w-[46px]">
                    <div className="font-mono-num text-base font-bold text-[#1C1917] flex items-center justify-center gap-1">
                      <Star className="w-3.5 h-3.5 text-[#D97706]" />
                      {student.superLikesReceivedCount}
                    </div>
                    <div className="text-[#78716C]">סדר בוקר</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
