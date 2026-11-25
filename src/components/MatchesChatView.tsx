import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { ArrowRight, BookOpen, MessageSquare, Send, Star, User } from 'lucide-react';
import { QUICK_CHAT_PROMPTS } from '../constants/yeshivaData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sendChatMessage } from '../services/chavrutaService';
import {
  BLUEPRINT_LIMITS,
  type ChatMessageRecord,
  type MatchRecord,
  type StudentProfile,
} from '../types';

interface MatchesChatViewProps {
  myProfile: StudentProfile;
  matches: MatchRecord[];
  studentsByUid: Map<string, StudentProfile>;
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string | null) => void;
}

export const MatchesChatView: React.FC<MatchesChatViewProps> = ({
  myProfile,
  matches,
  studentsByUid,
  selectedMatchId,
  onSelectMatch,
}) => {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) || matches[0] || null,
    [matches, selectedMatchId]
  );

  const effectiveMatchId = activeMatch?.id || null;

  useEffect(() => {
    if (!effectiveMatchId) {
      setMessages([]);
      return;
    }

    const msgPath = `matches/${effectiveMatchId}/messages`;
    const q = query(
      collection(db, 'matches', effectiveMatchId, 'messages'),
      where('participants', 'array-contains', myProfile.uid),
      orderBy('createdAt', 'asc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessageRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessageRecord, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        // If composite index is still building, fallback without orderBy and sort client-side
        if (err.message.includes('index')) {
          const fallbackQ = query(
            collection(db, 'matches', effectiveMatchId, 'messages'),
            where('participants', 'array-contains', myProfile.uid)
          );
          onSnapshot(
            fallbackQ,
            (snap) => {
              const list: ChatMessageRecord[] = snap.docs
                .map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<ChatMessageRecord, 'id'>),
                }))
                .sort((a, b) => {
                  const ta = a.createdAt?.toMillis?.() ?? 0;
                  const tb = b.createdAt?.toMillis?.() ?? 0;
                  return ta - tb;
                });
              setMessages(list);
            },
            (fallbackErr) => handleFirestoreError(fallbackErr, OperationType.LIST, msgPath)
          );
        } else {
          handleFirestoreError(err, OperationType.LIST, msgPath);
        }
      }
    );

    return () => unsub();
  }, [effectiveMatchId, myProfile.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (textToSend?: string) => {
    const content = (textToSend ?? draft).trim();
    if (!activeMatch || !content || sending) return;
    setSending(true);
    try {
      await sendChatMessage(activeMatch, myProfile, content);
      if (!textToSend) setDraft('');
    } finally {
      setSending(false);
    }
  };

  if (matches.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7E5E0] p-10 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F1EFEA] text-[#1E3A8A] flex items-center justify-center mb-4">
          <MessageSquare className="w-7 h-7" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#1C1917]">
          עדיין אין מאצ׳ים פתוחים
        </h2>
        <p className="mt-2 text-sm text-[#57534E] max-w-sm mx-auto leading-relaxed">
          החלק ימינה על חבר׳ה מהישיבה או אשר התראות נכנסות — ברגע שיש התאמה הדדית ייפתח כאן
          צ׳אט לקביעת מסכת ושעה.
        </p>
      </div>
    );
  }

  const getPeer = (match: MatchRecord): StudentProfile | null => {
    const peerUid = match.userA === myProfile.uid ? match.userB : match.userA;
    return studentsByUid.get(peerUid) || null;
  };

  const activePeer = activeMatch ? getPeer(activeMatch) : null;
  const mobileShowingThread = Boolean(selectedMatchId && activeMatch);

  return (
    <div className="bg-white rounded-2xl border border-[#E7E5E0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
      {/* Matches List Column */}
      <aside
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-l border-[#E7E5E0] flex flex-col ${
          mobileShowingThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-[#E7E5E0] flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#1C1917]">חברותות ומאצ׳ים</h2>
          <span className="text-xs font-mono-num text-[#78716C]">{matches.length}</span>
        </div>

        <div className="divide-y divide-[#F1EFEA] overflow-y-auto flex-1">
          {matches.map((match) => {
            const peer = getPeer(match);
            const isSelected = activeMatch?.id === match.id;
            return (
              <button
                key={match.id}
                type="button"
                onClick={() => onSelectMatch(match.id)}
                className={`w-full px-4 py-3.5 flex items-center gap-3 text-right transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#F8F7F4]' : 'hover:bg-[#FAF9F7]'
                }`}
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0">
                  {peer?.photoUrl ? (
                    <img
                      src={peer.photoUrl}
                      alt={peer.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#1C1917] truncate">
                      {peer?.displayName || 'חברותא'}
                    </span>
                    {match.isSuperMatch && (
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-[#B45309] shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-[#78716C] truncate mt-0.5">
                    {match.lastMessageText}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Chat Thread Column */}
      <section
        className={`lg:col-span-8 flex flex-col h-[560px] ${
          !mobileShowingThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {activeMatch && (
          <>
            {/* Chat Header */}
            <div className="px-4 py-3.5 border-b border-[#E7E5E0] flex items-center justify-between gap-3 bg-[#FAF9F7]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectMatch(null)}
                  aria-label="חזור לרשימת מאצ׳ים"
                  className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#E7E5E0]/50 cursor-pointer"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0">
                  {activePeer?.photoUrl ? (
                    <img
                      src={activePeer.photoUrl}
                      alt={activePeer.displayName}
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
                  <h3 className="font-display text-lg font-bold text-[#1C1917] truncate">
                    {activePeer?.displayName || 'חברותא'}
                  </h3>
                  <p className="text-xs text-[#78716C] truncate">
                    {activePeer
                      ? `${activePeer.shiur} · סדרים: ${activePeer.sedarim.join(', ')} · מסכת ${activePeer.favoriteMasechet}`
                      : 'חברותא פעילה'}
                  </p>
                </div>
              </div>
              {activeMatch.isSuperMatch && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] whitespace-nowrap shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span>סדר בוקר</span>
                </span>
              )}
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F7F4]/60">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <BookOpen className="w-8 h-8 text-[#1E3A8A]/40 mb-2" />
                  <p className="font-display text-lg font-bold text-[#1C1917]">
                    יש חברותא! עכשיו רק סוגרים מסכת ושעה
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    בחר אחת מההודעות המהירות למטה או כתוב הודעה משלך.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderUid === myProfile.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[82%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          isMine
                            ? 'bg-[#1E3A8A] text-white rounded-tr-sm'
                            : 'bg-white border border-[#E7E5E0] text-[#1C1917] rounded-tl-sm'
                        }`}
                      >
                        <p>{msg.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick Schedule Helper Buttons */}
            <div className="px-4 py-2 border-t border-[#E7E5E0] bg-white flex items-center gap-2 overflow-x-auto">
              {QUICK_CHAT_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(prompt)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#F1EFEA] text-xs font-medium text-[#1C1917] hover:bg-[#E7E5E0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="p-3 border-t border-[#E7E5E0] bg-white flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.messageMax}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="כתוב הודעה לקביעת סדר או מסכת..."
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:bg-white"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="שלח הודעה"
                className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center hover:bg-[#172554] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
};
