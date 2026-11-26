import React, { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Award,
  BarChart3,
  BookOpen,
  Clock,
  Coffee,
  Edit3,
  Flame,
  Heart,
  LogOut,
  MessageSquare,
  Radio,
  Star,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  COFFEE_LEVEL_LABELS,
  isAnyAce,
  isCommunityAce,
  isUnclaimedRosterDetails,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import type { MatchRecord, StudentProfile, SwipeRecord } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { StudentExpandedModal } from './StudentExpandedModal';

interface ProfileViewProps {
  profile: StudentProfile;
  mySwipes: SwipeRecord[];
  matches: MatchRecord[];
  studentsByUid?: Map<string, StudentProfile>;
  myAceVotedUids?: Set<string>;
  remainingAceVotesToday: number;
  onToggleAvailableNow?: (next: boolean) => Promise<void>;
  onAceVote?: (student: StudentProfile) => Promise<void>;
  onOpenMatchChat?: (matchId: string) => void;
  onRemoveLike?: (student: StudentProfile) => Promise<void>;
  onEdit: () => void;
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  mySwipes,
  matches,
  studentsByUid,
  myAceVotedUids,
  remainingAceVotesToday,
  onToggleAvailableNow,
  onAceVote,
  onOpenMatchChat,
  onRemoveLike,
  onEdit,
  onSignOut,
}) => {
  const [togglingAvailable, setTogglingAvailable] = useState(false);
  const [inspectedUid, setInspectedUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const ace = isAnyAce(profile);
  const commAce = isCommunityAce(profile);

  const matchesByPeerUid = useMemo(() => {
    const map = new Map<string, MatchRecord>();
    for (const m of matches) {
      const peerUid = m.userA === profile.uid ? m.userB : m.userA;
      map.set(peerUid, m);
    }
    return map;
  }, [matches, profile.uid]);

  const likedItems = useMemo(() => {
    if (!studentsByUid) return [];
    const items: Array<{ student: StudentProfile; swipe: SwipeRecord }> = [];
    for (const sw of mySwipes) {
      if (sw.direction !== 'like' && sw.direction !== 'superlike') continue;
      const st = studentsByUid.get(sw.toUid);
      if (st) items.push({ student: st, swipe: sw });
    }
    items.sort((a, b) => {
      const ta = a.swipe.createdAt?.toMillis?.() ?? 0;
      const tb = b.swipe.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items;
  }, [mySwipes, studentsByUid]);

  const inspectedItem = useMemo(
    () => (inspectedUid ? likedItems.find((item) => item.student.uid === inspectedUid) || null : null),
    [inspectedUid, likedItems]
  );

  const totalSwipes = mySwipes.length;
  const likesSent = mySwipes.filter(
    (s) => s.direction === 'like' || s.direction === 'superlike'
  ).length;
  const superLikesSent = mySwipes.filter((s) => s.direction === 'superlike').length;
  const passesSent = mySwipes.filter((s) => s.direction === 'pass').length;
  const matchRate = likesSent > 0 ? Math.min(100, Math.round((matches.length / likesSent) * 100)) : 0;

  const likePct = totalSwipes > 0 ? Math.round((likesSent / totalSwipes) * 100) : 0;
  const passPct = totalSwipes > 0 ? 100 - likePct : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Quick "פנוי לסדר עכשיו" Live Status Toggle */}
      {onToggleAvailableNow && (
        <div
          className={`rounded-2xl border p-4 flex items-center justify-between gap-4 transition-colors ${
            profile.availableNow
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/70'
              : 'bg-white border-[#E7E5E0]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                profile.availableNow
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#F1EFEA] text-[#57534E]'
              }`}
            >
              <Radio className={`w-5 h-5 ${profile.availableNow ? 'animate-pulse' : ''}`} />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm text-[#1C1917]">
                {profile.availableNow ? 'אתה מסומן כפנוי לסדר עכשיו!' : 'סטטוס: פנוי לסדר עכשיו'}
              </p>
              <p className="text-xs text-[#57534E]">
                {profile.availableNow
                  ? 'מופיע תג ירוק בולט על הכרטיסייה שלך שמוכנה לחברותא מיידית.'
                  : 'הדלק כדי להבליט לכולם שאתה פנוי ללמוד בסדר הקרוב.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={togglingAvailable}
            onClick={async () => {
              setTogglingAvailable(true);
              try {
                await onToggleAvailableNow(!profile.availableNow);
              } finally {
                setTogglingAvailable(false);
              }
            }}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              profile.availableNow
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-[#1E3A8A] text-white hover:bg-[#172554]'
            }`}
          >
            {profile.availableNow ? 'פעיל ✓ (כבה)' : 'הפעל עכשיו'}
          </button>
        </div>
      )}

      <div
        className={`relative rounded-3xl overflow-hidden ${
          ace
            ? 'bg-gradient-to-b from-[#FFFDF2] via-[#FEF7DA] to-[#FCEBA8] dark:from-[#2C2108] dark:via-[#231A07] dark:to-[#1B1405] border-2 border-amber-400 dark:border-amber-500/80 shadow-[0_12px_32px_-6px_rgba(217,119,6,0.4)]'
            : 'bg-white border border-[#E7E5E0]'
        }`}
      >
        {ace && (
          <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden rounded-3xl">
            <div className="ace-shimmer-sweep absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-12 relative z-20">
          <div className="sm:col-span-5 h-72 sm:h-auto bg-[#F1EFEA] relative">
            <img
              src={profile.photoUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${
                profile.photoUrl.startsWith('data:image/') ? 'object-center' : 'object-top'
              }`}
            />
          </div>

          <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-5">
            <div>
              {ace && (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] mb-1.5">
                  <Award className="w-4 h-4" />
                  <span>
                    {profile.isAdminAce
                      ? profile.aceTitle || 'אס רשמי של הישיבה'
                      : commAce
                      ? 'אס הקהילה'
                      : 'אס'}
                  </span>
                </div>
              )}

              <h2 className="font-display text-3xl font-bold text-[#1C1917]">
                {profile.displayName}
              </h2>
              <p className="text-sm text-[#57534E] mt-1">
                {profile.shiur} · סדרים: {profile.sedarim.join(', ')} · מסכת {profile.favoriteMasechet}
              </p>

              <p className="mt-4 text-sm text-[#1C1917] leading-relaxed">{profile.bio}</p>

              {Array.isArray(profile.tags) && profile.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profile.tags.slice(0, 5).map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-lg bg-[#F8F7F4] border border-[#E7E5E0] text-xs font-semibold text-[#1E3A8A]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-[#78716C]">
                  עדיין לא בחרת תגיות אישיות — לחץ על ״ערוך כרטיסייה״ כדי להוסיף עד 5 תגיות שמתארות אותך.
                </p>
              )}

              <div className="mt-5 pt-4 border-t border-[#E7E5E0] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#78716C] flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5 text-[#B45309]" /> רמת קפה
                  </span>
                  <span className="font-semibold text-[#1C1917]">
                    {profile.coffeeLevel}/5 · {COFFEE_LEVEL_LABELS[profile.coffeeLevel]}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#78716C] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" /> דיוק לתפילה
                  </span>
                  <span className="font-semibold text-[#1C1917]">{profile.tefilaPunctuality}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#78716C] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#15803D]" /> סגנון לימוד
                  </span>
                  <span className="font-semibold text-[#1C1917]">{profile.learningStyle}</span>
                </div>
              </div>
            </div>

            {/* Received Summary Strip */}
            <div className="pt-4 border-t border-[#E7E5E0] grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-sm font-bold text-[#B45309] min-h-[28px] flex items-center justify-center">
                  {ace ? (profile.isAdminAce ? 'אס רשמי' : 'אס הקהילה') : 'תלמיד'}
                </div>
                <div className="text-[11px] text-[#78716C]">מעמד</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-[#1C1917] flex items-center justify-center gap-1">
                  <Heart className="w-4 h-4 text-[#15803D]" />
                  {profile.likesReceivedCount}
                </div>
                <div className="text-[11px] text-[#78716C]">לייקים שקיבלת</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-[#1C1917] flex items-center justify-center gap-1">
                  <Star className="w-4 h-4 text-[#D97706]" />
                  {profile.superLikesReceivedCount}
                </div>
                <div className="text-[11px] text-[#78716C]">סדר בוקר</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Personal Statistics Section */}
      <section className="bg-white rounded-3xl border border-[#E7E5E0] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#F1EFEA] pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#1E3A8A]" />
            <h3 className="font-display text-2xl font-bold text-[#1C1917]">
              סטטיסטיקות אישיות
            </h3>
          </div>
          <span className="text-xs font-medium text-[#78716C]">
            הצבעות אס נותרות להיום: <strong className="font-mono-num text-[#B45309]">{remainingAceVotesToday}/2</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
              <Flame className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>סה״כ סוויפים</span>
            </div>
            <p className="mt-1 font-mono-num text-2xl font-bold text-[#1C1917]">{totalSwipes}</p>
          </div>

          <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
              <MessageSquare className="w-3.5 h-3.5 text-[#15803D]" />
              <span>חברותות (Match)</span>
            </div>
            <p className="mt-1 font-mono-num text-2xl font-bold text-[#15803D]">{matches.length}</p>
          </div>

          <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
              <TrendingUp className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>אחוז התאמות</span>
            </div>
            <p className="mt-1 font-mono-num text-2xl font-bold text-[#1E3A8A]">{matchRate}%</p>
          </div>

          <div className="rounded-2xl bg-[#FAF9F7] border border-[#E7E5E0] p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#57534E]">
              <Award className="w-3.5 h-3.5 text-[#B45309]" />
              <span>הצבעות אס אליך</span>
            </div>
            <p className="mt-1 font-mono-num text-2xl font-bold text-[#B45309]">
              {profile.aceVoteCount || 0}
            </p>
          </div>
        </div>

        {/* Swipe Breakdown Progress Bar */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs text-[#57534E]">
            <span>
              הזמנות לחברותא ששלחת:{' '}
              <strong className="font-mono-num text-[#15803D]">{likesSent}</strong>
              {superLikesSent > 0 && (
                <span className="text-[#B45309]"> (מתוכן {superLikesSent} סדר בוקר)</span>
              )}
            </span>
            <span>
              מיתותא: <strong className="font-mono-num text-[#BE123C]">{passesSent}</strong>
            </span>
          </div>
          <div className="h-3 rounded-full bg-[#F1EFEA] overflow-hidden flex">
            {totalSwipes > 0 ? (
              <>
                <div
                  style={{ width: `${likePct}%` }}
                  className="bg-gradient-to-l from-emerald-500 to-green-600 transition-all"
                />
                <div
                  style={{ width: `${passPct}%` }}
                  className="bg-rose-400/80 transition-all"
                />
              </>
            ) : (
              <div className="w-full bg-[#E7E5E0]" />
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#78716C]">
            <span>{likePct}% ימינה / למעלה</span>
            <span>{passPct}% מיתותא</span>
          </div>
        </div>
      </section>

      {/* Previously Liked Student Cards */}
      <section className="bg-white rounded-3xl border border-[#E7E5E0] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#F1EFEA] pb-3">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-[#15803D]" />
            <h3 className="font-display text-2xl font-bold text-[#1C1917]">
              כרטיסיות שעשית עליהן לייק
            </h3>
          </div>
          <span className="font-mono-num text-xs font-bold text-[#78716C]">
            {likedItems.length}
          </span>
        </div>

        {likedItems.length === 0 ? (
          <p className="text-xs sm:text-sm text-[#78716C]">
            עדיין לא שלחת לייק לאף תלמיד. לאחר סוויפ ימינה או סדר בוקר תוכל לחזור לצפות בכרטיסייה כאן.
          </p>
        ) : (
          <div className="divide-y divide-[#F1EFEA] max-h-96 overflow-y-auto">
            {likedItems.map(({ student, swipe }) => {
              const match = matchesByPeerUid.get(student.uid);
              return (
                <div
                  key={student.uid}
                  className="py-2.5 px-2 flex items-center justify-between gap-2.5 hover:bg-[#FAF9F7] rounded-xl transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setInspectedUid(student.uid)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                  >
                    <div className="w-11 h-12 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0 flex items-center justify-center">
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
                        <User className="w-5 h-5 text-[#78716C]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1C1917] truncate flex items-center gap-1.5">
                        <span>{student.displayName}</span>
                        {isAnyAce(student) && (
                          <Award className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                        )}
                      </p>
                      <p className="text-xs text-[#78716C] truncate">
                        {student.shiur} ·{' '}
                        {isUnclaimedRosterDetails(student)
                          ? UNSET_DETAIL_TEXT
                          : `מסכת ${student.favoriteMasechet}`}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {match ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#15803D]">
                        מאץ׳ ✓
                      </span>
                    ) : (
                      <>
                        {swipe.direction === 'superlike' && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-[#B45309]">
                            <Star className="w-3 h-3 fill-amber-400" />
                            <span className="hidden sm:inline">סדר בוקר</span>
                          </span>
                        )}
                        {onRemoveLike && (
                          <button
                            type="button"
                            disabled={removingUid === student.uid}
                            onClick={async () => {
                              setRemovingUid(student.uid);
                              try {
                                await onRemoveLike(student);
                              } finally {
                                setRemovingUid((curr) => (curr === student.uid ? null : curr));
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-[#BE123C] transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {removingUid === student.uid ? 'מסיר...' : 'הסר לייק'}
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
      </section>

      {/* Profile Actions */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-sm font-semibold hover:bg-[#172554] transition-colors cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>ערוך כרטיסייה</span>
          </button>
          <PWAInstallButton />
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D6D3CD] bg-white text-[#BE123C] text-sm font-medium hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>התנתק</span>
        </button>
      </div>

      <AnimatePresence>
        {inspectedItem && (
          <StudentExpandedModal
            student={inspectedItem.student}
            myProfile={profile}
            canSuperLike={false}
            hasVotedAce={myAceVotedUids?.has(inspectedItem.student.uid) ?? false}
            existingSwipeDirection={inspectedItem.swipe.direction}
            matchId={matchesByPeerUid.get(inspectedItem.student.uid)?.id ?? null}
            disableSharedLayout={true}
            onClose={() => setInspectedUid(null)}
            onAceVote={onAceVote ? () => void onAceVote(inspectedItem.student) : undefined}
            onOpenMatchChat={onOpenMatchChat}
            onRemoveLike={
              onRemoveLike
                ? async () => {
                    await onRemoveLike(inspectedItem.student);
                    setInspectedUid(null);
                  }
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
};
