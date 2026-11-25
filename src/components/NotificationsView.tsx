import React, { useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  BookOpen,
  Check,
  Clock,
  Coffee,
  MessageSquare,
  Radio,
  Star,
  Sunrise,
  User,
  X,
} from 'lucide-react';
import { COFFEE_LEVEL_LABELS, isAnyAce } from '../constants/yeshivaData';
import type { NotificationRecord, StudentProfile } from '../types';

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  studentsByUid: Map<string, StudentProfile>;
  browserNotifSupported: boolean;
  browserNotifPermission: NotificationPermission;
  onRequestBrowserPermission: () => Promise<NotificationPermission>;
  onRespond: (notif: NotificationRecord, accept: boolean) => Promise<void>;
  onOpenMatchChat: (matchId: string) => void;
  isMorningPromptOpen?: boolean;
  morningActivating?: boolean;
  morningReminderEnabled?: boolean;
  isAvailableNow?: boolean;
  onToggleMorningReminder?: (next: boolean) => void;
  onAcceptMorningAvailable?: () => Promise<void>;
  onDismissMorningPrompt?: () => void;
  onTriggerMorningPreview?: () => Promise<void>;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  studentsByUid,
  browserNotifSupported,
  browserNotifPermission,
  onRequestBrowserPermission,
  onRespond,
  onOpenMatchChat,
  isMorningPromptOpen = false,
  morningActivating = false,
  morningReminderEnabled = true,
  isAvailableNow = false,
  onToggleMorningReminder,
  onAcceptMorningAvailable,
  onDismissMorningPrompt,
  onTriggerMorningPreview,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inspectStudent, setInspectStudent] = useState<StudentProfile | null>(null);

  const pendingNotifs = notifications.filter((n) => n.status === 'pending');
  const historyNotifs = notifications.filter((n) => n.status !== 'pending');

  const handleAction = async (notif: NotificationRecord, accept: boolean) => {
    setBusyId(notif.id);
    try {
      await onRespond(notif, accept);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Browser/Phone Notification Opt-in */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E7E5E0]">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#1C1917]">
            התראות ובקשות חברותא
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            כשמישהו עושה עליך סוויפ ימינה הוא מופיע כאן מיידית — תוכל לאשר או לדלג בלחיצה.
          </p>
        </div>

        {browserNotifSupported && browserNotifPermission !== 'granted' && (
          <button
            type="button"
            onClick={() => void onRequestBrowserPermission()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172554] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BellRing className="w-4 h-4" />
            <span>הפעל התראות לטלפון</span>
          </button>
        )}

        {browserNotifSupported && browserNotifPermission === 'granted' && (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#15803D] whitespace-nowrap shrink-0">
            <Check className="w-4 h-4" />
            <span>התראות מכשיר פעילות</span>
          </div>
        )}
      </div>

      {/* 08:30 Morning Seder Reminder Preference Row */}
      {onToggleMorningReminder && (
        <div className="bg-white rounded-2xl border border-[#E7E5E0] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-[#B45309] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#1C1917]">
                התראת בוקר יומית (08:30) — פנוי לסדר בוקר?
              </p>
              <p className="text-xs text-[#78716C]">
                שואלת בכל בוקר ב-08:30 ומאפשרת להפעיל ״פנוי עכשיו״ בלחיצה אחת מתוך ההתראה.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onTriggerMorningPreview && !isAvailableNow && (
              <button
                type="button"
                onClick={() => void onTriggerMorningPreview()}
                className="min-h-[36px] px-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#1E3A8A] hover:bg-[#F1EFEA] cursor-pointer"
              >
                הדגם התראה עכשיו
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleMorningReminder(!morningReminderEnabled)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                morningReminderEnabled
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-[#F1EFEA] text-[#57534E] border-[#E7E5E0]'
              }`}
            >
              {morningReminderEnabled ? 'פעיל ב-08:30 ✓' : 'כבוי'}
            </button>
          </div>
        </div>
      )}

      {/* Pending Actionable Notifications */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1C1917]">
            ממתינים לתשובה שלך ({pendingNotifs.length + (isMorningPromptOpen ? 1 : 0)})
          </h3>
        </div>

        {/* Proactive 08:30 Morning Check-in Notification Card */}
        {isMorningPromptOpen && onAcceptMorningAvailable && (
          <div className="rounded-2xl border-2 border-emerald-400/80 bg-gradient-to-l from-emerald-50 via-[#FFFDF7] to-white dark:from-emerald-950/40 dark:via-[#162238] dark:to-[#131B2E] p-4 sm:p-5 shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Sunrise className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-xl font-bold text-[#1C1917]">
                    בוקר טוב! פנוי לסדר בוקר?
                  </span>
                  <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-[#92400E]">
                    08:30
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#57534E]">
                  הפעל את מצב <strong>״פנוי עכשיו״</strong> בלחיצה אחת מתוך ההתראה כדי שחברותות
                  בבית המדרש יראו שאתה זמין ללמוד הבוקר.
                </p>
                <div className="mt-3.5 flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    disabled={morningActivating}
                    onClick={() => void onAcceptMorningAvailable()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Radio className="w-4 h-4 animate-pulse" />
                    <span>{morningActivating ? 'מפעיל...' : 'כן, הפעל "פנוי עכשיו"'}</span>
                  </button>
                  {onDismissMorningPrompt && (
                    <button
                      type="button"
                      onClick={onDismissMorningPrompt}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#D6D3CD] bg-white text-[#57534E] text-sm font-medium hover:bg-[#F1EFEA] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>לא עכשיו</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {pendingNotifs.length === 0 && !isMorningPromptOpen ? (
          <div className="bg-white rounded-2xl border border-[#E7E5E0] p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F1EFEA] text-[#78716C] flex items-center justify-center mb-3">
              <Bell className="w-6 h-6" />
            </div>
            <p className="font-display text-xl font-bold text-[#1C1917]">
              אין התראות חדשות כרגע
            </p>
            <p className="mt-1 text-sm text-[#57534E]">
              ברגע שתלמיד יעשה עליך סוויפ ימינה או ישלח הזמנה לסדר בוקר, תראה אותו כאן בזמן אמת.
            </p>
          </div>
        ) : pendingNotifs.length > 0 ? (
          <div className="space-y-3">
            {pendingNotifs.map((notif) => {
              const senderProfile = studentsByUid.get(notif.fromUid) || null;
              const isSuper = notif.type === 'incoming_superlike';
              const isMatchAlert = notif.type === 'match';
              const isBusy = busyId === notif.id;

              return (
                <div
                  key={notif.id}
                  className={`bg-white rounded-2xl border p-4 sm:p-5 transition-colors ${
                    isSuper
                      ? 'border-[#D97706]/60 bg-[#FFFDF7]'
                      : 'border-[#E7E5E0]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <button
                      type="button"
                      onClick={() => senderProfile && setInspectStudent(senderProfile)}
                      className="w-14 h-16 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0 cursor-pointer"
                    >
                      {notif.fromPhotoUrl ? (
                        <img
                          src={notif.fromPhotoUrl}
                          alt={notif.fromName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                          <User className="w-6 h-6" />
                        </div>
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-xl font-bold text-[#1C1917]">
                          {notif.fromName}
                        </span>
                        <span className="text-xs text-[#78716C]">· {notif.fromShiur}</span>
                        {isSuper && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-[#B45309]" />
                            <span>הזמנה לסדר בוקר</span>
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-[#57534E]">
                        {isMatchAlert
                          ? 'אישר את בקשת החברותא שלך! אפשר להתחיל לדבר ולקבוע סדר.'
                          : isSuper
                          ? 'שלח לך את הסופר-לייק היומי שלו! רוצה לסגור איתו סדר בוקר?'
                          : 'עשה עליך סוויפ ימינה ורוצה ללמוד איתך בחברותא. מה דעתך?'}
                      </p>

                      {senderProfile && (
                        <div className="mt-2 flex items-center gap-2 text-xs text-[#78716C] flex-wrap">
                          <span>סדרים: {senderProfile.sedarim.join(', ')}</span>
                          <span aria-hidden="true">·</span>
                          <span>{senderProfile.learningStyle}</span>
                          <button
                            type="button"
                            onClick={() => setInspectStudent(senderProfile)}
                            className="text-[#1E3A8A] font-medium hover:underline cursor-pointer mr-1"
                          >
                            צפה בכרטיסייה המלאה
                          </button>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="mt-4 flex items-center gap-2.5 flex-wrap">
                        {isMatchAlert ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              await handleAction(notif, true);
                              if (notif.matchId) onOpenMatchChat(notif.matchId);
                            }}
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172554] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>פתח צ׳אט חברותא</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(notif, true)}
                              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <BookOpen className="w-4 h-4" />
                              <span>קבע חברותא (סוויפ ימינה)</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(notif, false)}
                              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#D6D3CD] bg-white text-[#BE123C] text-sm font-medium hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                              <span>לא הפעם</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Past Notifications */}
      {historyNotifs.length > 0 && (
        <section className="pt-4 border-t border-[#E7E5E0] space-y-2.5">
          <h3 className="text-sm font-semibold text-[#57534E]">היסטוריית התראות</h3>
          <div className="divide-y divide-[#E7E5E0] bg-white rounded-2xl border border-[#E7E5E0]">
            {historyNotifs.slice(0, 15).map((notif) => (
              <div
                key={notif.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#1C1917]">{notif.fromName}</span>
                  <span className="text-[#78716C] text-xs mr-2">
                    {notif.status === 'accepted'
                      ? 'אושרה חברותא'
                      : notif.status === 'declined'
                      ? 'נדחה בנימוס'
                      : 'נצפה'}
                  </span>
                </div>
                {notif.matchId && (
                  <button
                    type="button"
                    onClick={() => onOpenMatchChat(notif.matchId)}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    לצ׳אט
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Full Student Card Inspector Modal */}
      {inspectStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#E7E5E0] overflow-hidden shadow-xl">
            <div className="relative h-64 bg-[#F1EFEA]">
              <img
                src={inspectStudent.photoUrl}
                alt={inspectStudent.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
              <button
                type="button"
                onClick={() => setInspectStudent(null)}
                aria-label="סגור"
                className="absolute top-3 left-3 min-h-[40px] min-w-[40px] rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-3 right-4 left-4 text-white">
                <h3 className="font-display text-2xl font-bold">{inspectStudent.displayName}</h3>
                <p className="text-xs text-white/85">
                  {inspectStudent.shiur} · מסכת {inspectStudent.favoriteMasechet}
                </p>
              </div>
            </div>
            <div className="p-5 space-y-4">
              {isAnyAce(inspectStudent) && (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#B45309]">
                  <Award className="w-4 h-4" />
                  <span>{inspectStudent.aceTitle || 'אס הקהילה'}</span>
                </div>
              )}
              <p className="text-sm text-[#1C1917] leading-relaxed">{inspectStudent.bio}</p>
              <div className="pt-3 border-t border-[#E7E5E0] grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#78716C] flex items-center gap-1">
                    <Coffee className="w-3.5 h-3.5 text-[#B45309]" /> רמת קפה
                  </span>
                  <p className="font-semibold text-[#1C1917] mt-0.5">
                    {inspectStudent.coffeeLevel}/5 · {COFFEE_LEVEL_LABELS[inspectStudent.coffeeLevel]}
                  </p>
                </div>
                <div>
                  <span className="text-[#78716C]">דיוק לתפילה</span>
                  <p className="font-semibold text-[#1C1917] mt-0.5">
                    {inspectStudent.tefilaPunctuality}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-[#78716C]">סגנון לימוד</span>
                  <p className="font-semibold text-[#1C1917] mt-0.5">
                    {inspectStudent.learningStyle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectStudent(null)}
                className="w-full min-h-[44px] rounded-xl bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#172554] cursor-pointer"
              >
                סגור תצוגה
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
