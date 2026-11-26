import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Heart,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  ThumbsDown,
  TrendingUp,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { SHIUR_OPTIONS } from '../constants/yeshivaData';
import { fetchAdminAnalytics, type AdminAnalyticsPayload } from '../services/chavrutaService';
import type { StudentProfile, SwipeDirection } from '../types';

interface AdminStatsViewProps {
  students: StudentProfile[];
}

type StatsSortMode =
  | 'most_liked'
  | 'most_passed'
  | 'most_superliked'
  | 'highest_rate'
  | 'lowest_rate'
  | 'most_matches'
  | 'most_active'
  | 'alpha';

interface SwipeDetail {
  peerUid: string;
  peerName: string;
  peerShiur: string;
  direction: SwipeDirection;
}

interface ComputedStudentStats {
  student: StudentProfile;
  isClaimedAccount: boolean;
  likesReceived: number;
  superLikesReceived: number;
  passesReceived: number;
  totalReceived: number;
  approvalRate: number | null;
  likesSent: number;
  superLikesSent: number;
  passesSent: number;
  totalSent: number;
  matchesCount: number;
  aceVotesCount: number;
  incomingDetails: SwipeDetail[];
  outgoingDetails: SwipeDetail[];
}

export const AdminStatsView: React.FC<AdminStatsViewProps> = ({ students }) => {
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [shiurFilter, setShiurFilter] = useState<string>('הכל');
  const [sortBy, setSortBy] = useState<StatsSortMode>('most_liked');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAnalytics();
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'לא הצלחנו לטעון את הסטטיסטיקות.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const studentsByUid = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    for (const s of students) {
      map.set(s.uid, s);
      if (s.claimedFromUid) {
        map.set(s.claimedFromUid, s);
      }
    }
    return map;
  }, [students]);

  const { rows, totals } = useMemo(() => {
    const swipes = analytics?.swipes ?? [];
    const matches = analytics?.matches ?? [];
    const aceVotes = analytics?.aceVotes ?? [];

    const incomingMap = new Map<string, SwipeDetail[]>();
    const outgoingMap = new Map<string, SwipeDetail[]>();
    const matchCountMap = new Map<string, number>();
    const aceCountMap = new Map<string, number>();

    const resolveCanonicalUid = (rawUid: string): string =>
      studentsByUid.get(rawUid)?.uid || rawUid;

    let totalLikes = 0;
    let totalSuperLikes = 0;
    let totalPasses = 0;

    for (const sw of swipes) {
      const fromCanonical = resolveCanonicalUid(sw.fromUid);
      const toCanonical = resolveCanonicalUid(sw.toUid);
      const fromStudent = studentsByUid.get(fromCanonical);
      const toStudent = studentsByUid.get(toCanonical);

      if (sw.direction === 'like') totalLikes += 1;
      else if (sw.direction === 'superlike') totalSuperLikes += 1;
      else if (sw.direction === 'pass') totalPasses += 1;

      const incList = incomingMap.get(toCanonical) || [];
      incList.push({
        peerUid: fromCanonical,
        peerName: fromStudent?.displayName || `משתמש (${sw.fromUid.slice(0, 6)})`,
        peerShiur: fromStudent?.shiur || '',
        direction: sw.direction,
      });
      incomingMap.set(toCanonical, incList);

      const outList = outgoingMap.get(fromCanonical) || [];
      outList.push({
        peerUid: toCanonical,
        peerName: toStudent?.displayName || `תלמיד (${sw.toUid.slice(0, 6)})`,
        peerShiur: toStudent?.shiur || '',
        direction: sw.direction,
      });
      outgoingMap.set(fromCanonical, outList);
    }

    for (const m of matches) {
      const a = resolveCanonicalUid(m.userA);
      const b = resolveCanonicalUid(m.userB);
      matchCountMap.set(a, (matchCountMap.get(a) || 0) + 1);
      if (b !== a) {
        matchCountMap.set(b, (matchCountMap.get(b) || 0) + 1);
      }
    }

    for (const v of aceVotes) {
      const target = resolveCanonicalUid(v.targetUid);
      aceCountMap.set(target, (aceCountMap.get(target) || 0) + 1);
    }

    const computedRows: ComputedStudentStats[] = students.map((student) => {
      const inc = incomingMap.get(student.uid) || [];
      const out = outgoingMap.get(student.uid) || [];

      let likesReceived = 0;
      let superLikesReceived = 0;
      let passesReceived = 0;
      for (const item of inc) {
        if (item.direction === 'like') likesReceived += 1;
        else if (item.direction === 'superlike') superLikesReceived += 1;
        else passesReceived += 1;
      }

      let likesSent = 0;
      let superLikesSent = 0;
      let passesSent = 0;
      for (const item of out) {
        if (item.direction === 'like') likesSent += 1;
        else if (item.direction === 'superlike') superLikesSent += 1;
        else passesSent += 1;
      }

      const totalReceived = likesReceived + superLikesReceived + passesReceived;
      const positiveReceived = likesReceived + superLikesReceived;
      const approvalRate =
        totalReceived > 0 ? Math.round((positiveReceived / totalReceived) * 100) : null;

      return {
        student,
        isClaimedAccount: Boolean(!student.isDemo || student.claimedByUid || student.claimedFromUid),
        likesReceived,
        superLikesReceived,
        passesReceived,
        totalReceived,
        approvalRate,
        likesSent,
        superLikesSent,
        passesSent,
        totalSent: likesSent + superLikesSent + passesSent,
        matchesCount: matchCountMap.get(student.uid) || 0,
        aceVotesCount: Math.max(student.aceVoteCount || 0, aceCountMap.get(student.uid) || 0),
        incomingDetails: inc,
        outgoingDetails: out,
      };
    });

    const totalSwipes = totalLikes + totalSuperLikes + totalPasses;
    const claimedCount = computedRows.filter((r) => r.isClaimedAccount).length;
    const globalApprovalRate =
      totalSwipes > 0 ? Math.round(((totalLikes + totalSuperLikes) / totalSwipes) * 100) : 0;

    return {
      rows: computedRows,
      totals: {
        totalSwipes,
        totalLikes,
        totalSuperLikes,
        totalPasses,
        globalApprovalRate,
        totalMatches: matches.length,
        totalAceVotes: aceVotes.length,
        claimedCount,
        totalStudents: students.length,
      },
    };
  }, [analytics, students, studentsByUid]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (shiurFilter !== 'הכל' && r.student.shiur !== shiurFilter) return false;
      if (!q) return true;
      return (
        r.student.displayName.toLowerCase().includes(q) ||
        r.student.shiur.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'most_liked') {
        const diff =
          b.likesReceived + b.superLikesReceived - (a.likesReceived + a.superLikesReceived);
        if (diff !== 0) return diff;
      } else if (sortBy === 'most_passed') {
        if (b.passesReceived !== a.passesReceived) return b.passesReceived - a.passesReceived;
      } else if (sortBy === 'most_superliked') {
        if (b.superLikesReceived !== a.superLikesReceived) {
          return b.superLikesReceived - a.superLikesReceived;
        }
      } else if (sortBy === 'highest_rate') {
        const ra = a.approvalRate ?? -1;
        const rb = b.approvalRate ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (sortBy === 'lowest_rate') {
        const ra = a.approvalRate ?? 999;
        const rb = b.approvalRate ?? 999;
        if (ra !== rb) return ra - rb;
      } else if (sortBy === 'most_matches') {
        if (b.matchesCount !== a.matchesCount) return b.matchesCount - a.matchesCount;
      } else if (sortBy === 'most_active') {
        if (b.totalSent !== a.totalSent) return b.totalSent - a.totalSent;
      }
      return a.student.displayName.localeCompare(b.student.displayName, 'he');
    });

    return list;
  }, [rows, search, shiurFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>סה״כ סוויפים</span>
            <BarChart3 className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <p className="font-mono-num text-2xl font-black text-[#1C1917]">
            {loading && !analytics ? '...' : totals.totalSwipes}
          </p>
          <p className="text-[11px] text-[#57534E]">
            אחוז אישור כולל: <strong className="text-[#15803D]">{totals.globalApprovalRate}%</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#15803D]">
            <span>אהבו (ימינה)</span>
            <Heart className="w-4 h-4 text-[#15803D] fill-emerald-600" />
          </div>
          <p className="font-mono-num text-2xl font-black text-[#15803D]">
            {loading && !analytics ? '...' : totals.totalLikes + totals.totalSuperLikes}
          </p>
          <p className="text-[11px] text-[#57534E]">
            מתוכם סופר-לייק: <strong className="text-[#B45309]">{totals.totalSuperLikes}</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#BE123C]">
            <span>נדחו (מיתותא)</span>
            <ThumbsDown className="w-4 h-4 text-[#BE123C]" />
          </div>
          <p className="font-mono-num text-2xl font-black text-[#BE123C]">
            {loading && !analytics ? '...' : totals.totalPasses}
          </p>
          <p className="text-[11px] text-[#57534E]">
            מאצ׳ים שנוצרו: <strong className="text-[#1E3A8A]">{totals.totalMatches}</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C]">
            <span>תלמידים רשומים</span>
            <Users className="w-4 h-4 text-[#B45309]" />
          </div>
          <p className="font-mono-num text-2xl font-black text-[#1C1917]">
            {totals.claimedCount}/{totals.totalStudents}
          </p>
          <p className="text-[11px] text-[#57534E]">
            הצבעות אס: <strong className="text-[#B45309]">{totals.totalAceVotes}</strong>
          </p>
        </div>
      </div>

      {/* Controls: Search, Shiur Filter, Sort Mode, Refresh */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-[#1C1917]">
              פירוט סטטיסטיקות לכל תלמיד ({filteredRows.length})
            </h3>
            <p className="text-xs text-[#78716C]">
              לחץ על כל תלמיד כדי לראות בדיוק מי אהב, מי דחה, ומי הוא סימן.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-xs font-semibold text-[#1C1917] hover:bg-[#F1EFEA] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'טוען...' : 'רענן נתונים'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#78716C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חפש שם תלמיד..."
              aria-label="חיפוש תלמיד בסטטיסטיקות"
              className="w-full min-h-[38px] pr-9 pl-3 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-xs text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:bg-white"
            />
          </div>

          <select
            value={shiurFilter}
            onChange={(e) => setShiurFilter(e.target.value)}
            aria-label="סינון לפי שיעור"
            className="w-full min-h-[38px] px-3 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-xs font-medium text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
          >
            <option value="הכל">כל השיעורים</option>
            {SHIUR_OPTIONS.map((sh) => (
              <option key={sh} value={sh}>
                {sh}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as StatsSortMode)}
            aria-label="מיון סטטיסטיקות"
            className="w-full min-h-[38px] px-3 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-xs font-medium text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
          >
            <option value="most_liked">מיון: הכי הרבה לייקים (אהבו)</option>
            <option value="most_passed">מיון: הכי הרבה נדחו (מיתותא)</option>
            <option value="most_superliked">מיון: הכי הרבה סופר-לייקים</option>
            <option value="highest_rate">מיון: אחוז אהדה (גבוה לנמוך)</option>
            <option value="lowest_rate">מיון: אחוז אהדה (נמוך לגבוה)</option>
            <option value="most_matches">מיון: הכי הרבה חברותות (מאצ׳ים)</option>
            <option value="most_active">מיון: הכי פעיל (שלח הכי הרבה)</option>
            <option value="alpha">מיון: לפי סדר הא-ב</option>
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-[#BE123C]">
            {error}
          </div>
        )}
      </div>

      {/* Per-Student Stats List */}
      <div className="bg-white rounded-2xl border border-[#E7E5E0] divide-y divide-[#E7E5E0] overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#78716C]">
            לא נמצאו תלמידים התואמים לחיפוש.
          </div>
        ) : (
          filteredRows.map((row) => {
            const isExpanded = expandedUid === row.student.uid;
            const totalLikesPos = row.likesReceived + row.superLikesReceived;

            return (
              <div key={row.student.uid} className="transition-colors">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedUid((prev) =>
                      prev === row.student.uid ? null : row.student.uid
                    )
                  }
                  className="w-full p-4 text-right hover:bg-[#FAF9F7] transition-colors cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  {/* Student Identity */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0">
                      {row.student.photoUrl ? (
                        <img
                          src={row.student.photoUrl}
                          alt={row.student.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-[#1C1917]">
                          {row.student.displayName}
                        </span>
                        <span className="text-xs text-[#78716C]">· {row.student.shiur}</span>
                        {row.isClaimedAccount && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-[#15803D]">
                            <UserCheck className="w-2.5 h-2.5" />
                            <span>נרשם</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#78716C] mt-0.5">
                        שלח בעצמו: {row.likesSent + row.superLikesSent} לייקים · {row.passesSent}{' '}
                        מיתותא
                      </p>
                    </div>
                  </div>

                  {/* Key Metrics */}
                  <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-between md:justify-end">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        title="לייקים שקיבל"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-mono-num font-bold text-[#15803D]"
                      >
                        <Heart className="w-3.5 h-3.5 fill-emerald-600" />
                        <span>{totalLikesPos}</span>
                      </span>

                      <span
                        title="סופר-לייקים (הזמנות לסדר בוקר)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-mono-num font-bold text-[#B45309]"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{row.superLikesReceived}</span>
                      </span>

                      <span
                        title="כמה פעמים נדחה (מיתותא)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-xs font-mono-num font-bold text-[#BE123C]"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        <span>{row.passesReceived}</span>
                      </span>

                      <span
                        title="אחוז אהדה"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FAF9F7] border border-[#E7E5E0] text-xs font-mono-num font-bold text-[#1C1917]"
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>{row.approvalRate !== null ? `${row.approvalRate}%` : '—'}</span>
                      </span>

                      <span
                        title="חברותות (מאצ׳ים)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-50 border border-blue-200 text-xs font-mono-num font-bold text-[#1E3A8A]"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{row.matchesCount}</span>
                      </span>

                      {row.aceVotesCount > 0 && (
                        <span
                          title="הצבעות אס"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-100/70 border border-amber-300 text-xs font-mono-num font-bold text-[#92400E]"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{row.aceVotesCount}</span>
                        </span>
                      )}
                    </div>

                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#78716C] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#78716C] shrink-0" />
                    )}
                  </div>
                </button>

                {/* Expandable Per-Peer Swipe Breakdown */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 bg-[#FAF9F7] border-t border-[#F1EFEA] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-xl bg-white border border-[#E7E5E0] p-3 space-y-2">
                      <p className="font-bold text-[#1C1917]">
                        סוויפים שנעשו על {row.student.displayName} ({row.incomingDetails.length})
                      </p>
                      {row.incomingDetails.length === 0 ? (
                        <p className="text-[#78716C]">עדיין לא נעשו סוויפים על כרטיסייה זו.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {row.incomingDetails.map((d, idx) => (
                            <span
                              key={`${d.peerUid}_${idx}`}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-medium ${
                                d.direction === 'superlike'
                                  ? 'bg-amber-50 border-amber-300 text-[#92400E]'
                                  : d.direction === 'like'
                                  ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                                  : 'bg-rose-50 border-rose-200 text-[#BE123C]'
                              }`}
                            >
                              <span>{d.peerName}</span>
                              <span className="opacity-75">
                                ({d.direction === 'superlike' ? 'סופר-לייק' : d.direction === 'like' ? 'אהב' : 'מיתותא'})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-white border border-[#E7E5E0] p-3 space-y-2">
                      <p className="font-bold text-[#1C1917]">
                        סוויפים ש-{row.student.displayName} שלח ({row.outgoingDetails.length})
                      </p>
                      {row.outgoingDetails.length === 0 ? (
                        <p className="text-[#78716C]">עדיין לא שלח סוויפים.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {row.outgoingDetails.map((d, idx) => (
                            <span
                              key={`${d.peerUid}_${idx}`}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-medium ${
                                d.direction === 'superlike'
                                  ? 'bg-amber-50 border-amber-300 text-[#92400E]'
                                  : d.direction === 'like'
                                  ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                                  : 'bg-rose-50 border-rose-200 text-[#BE123C]'
                              }`}
                            >
                              <span>{d.peerName}</span>
                              <span className="opacity-75">
                                ({d.direction === 'superlike' ? 'סופר-לייק' : d.direction === 'like' ? 'אהב' : 'מיתותא'})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
