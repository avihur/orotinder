import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  BookOpen,
  MessageSquare,
  Mic,
  Send,
  Square,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import {
  isUnclaimedRosterDetails,
  QUICK_CHAT_PROMPTS,
  UNSET_DETAIL_TEXT,
} from '../constants/yeshivaData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sendChatMessage, sendVoiceMessage } from '../services/chavrutaService';
import {
  BLUEPRINT_LIMITS,
  type ChatMessageRecord,
  type MatchRecord,
  type StudentProfile,
} from '../types';
import { StudentExpandedModal } from './StudentExpandedModal';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';

interface MatchesChatViewProps {
  myProfile: StudentProfile;
  matches: MatchRecord[];
  studentsByUid: Map<string, StudentProfile>;
  selectedMatchId: string | null;
  myAceVotedUids?: Set<string>;
  onAceVote?: (student: StudentProfile) => Promise<void>;
  onSelectMatch: (matchId: string | null) => void;
}

type NormalizedAudioMime =
  | 'audio/webm'
  | 'audio/mp4'
  | 'audio/ogg'
  | 'audio/mpeg'
  | 'audio/wav'
  | 'audio/aac';

function pickSupportedRecorderMime(): {
  recorderMime?: string;
  normalizedMime: NormalizedAudioMime;
} {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { normalizedMime: 'audio/webm' };
  }
  const candidates: Array<{ mime: string; normalized: NormalizedAudioMime }> = [
    { mime: 'audio/webm;codecs=opus', normalized: 'audio/webm' },
    { mime: 'audio/webm', normalized: 'audio/webm' },
    { mime: 'audio/mp4', normalized: 'audio/mp4' },
    { mime: 'audio/ogg;codecs=opus', normalized: 'audio/ogg' },
    { mime: 'audio/aac', normalized: 'audio/aac' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) {
      return { recorderMime: c.mime, normalizedMime: c.normalized };
    }
  }
  return { normalizedMime: 'audio/webm' };
}

function normalizeAudioMime(rawMime: string, fallback: NormalizedAudioMime): NormalizedAudioMime {
  const lower = rawMime.toLowerCase();
  if (lower.includes('mp4')) return 'audio/mp4';
  if (lower.includes('ogg')) return 'audio/ogg';
  if (lower.includes('aac')) return 'audio/aac';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'audio/mpeg';
  if (lower.includes('wav')) return 'audio/wav';
  if (lower.includes('webm')) return 'audio/webm';
  return fallback;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('READ_FAILED'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('READ_FAILED'));
    reader.readAsDataURL(blob);
  });
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const MatchesChatView: React.FC<MatchesChatViewProps> = ({
  myProfile,
  matches,
  studentsByUid,
  selectedMatchId,
  myAceVotedUids,
  onAceVote,
  onSelectMatch,
}) => {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [inspectingPeer, setInspectingPeer] = useState(false);

  // Voice note recording state
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'preview'>('idle');
  const [recordingSec, setRecordingSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>([28, 46, 36, 54, 40, 32]);
  const [recordedVoice, setRecordedVoice] = useState<{
    audioData: string;
    durationSec: number;
  } | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);
  const levelIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const autoSendOnStopRef = useRef(false);
  const cancelledRef = useRef(false);
  const activeMatchRef = useRef<MatchRecord | null>(null);

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) || matches[0] || null,
    [matches, selectedMatchId]
  );

  activeMatchRef.current = activeMatch;
  const effectiveMatchId = activeMatch?.id || null;

  const cleanupRecordingHardware = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (levelIntervalRef.current !== null) {
      window.clearInterval(levelIntervalRef.current);
      levelIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    cancelledRef.current = true;
    autoSendOnStopRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    cleanupRecordingHardware();
    audioChunksRef.current = [];
    setRecordingState('idle');
    setRecordingSec(0);
    setRecordedVoice(null);
  }, [cleanupRecordingHardware]);

  useEffect(() => {
    cancelVoiceRecording();
    setVoiceError(null);
  }, [effectiveMatchId, cancelVoiceRecording]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      cleanupRecordingHardware();
    };
  }, [cleanupRecordingHardware]);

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
    setVoiceError(null);
    try {
      await sendChatMessage(activeMatch, myProfile, content);
      if (!textToSend) setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleSendVoicePayload = async (audioData: string, durationSec: number) => {
    const matchTarget = activeMatchRef.current;
    if (!matchTarget || sending) return;
    setSending(true);
    setVoiceError(null);
    try {
      await sendVoiceMessage(matchTarget, myProfile, audioData, durationSec);
      setRecordedVoice(null);
      setRecordingState('idle');
      setRecordingSec(0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'VOICE_PAYLOAD_INVALID') {
        setVoiceError('ההקלטה כבדה או לא תקינה — נסה להקליט הודעה קצרה יותר (עד 30 שניות).');
      } else {
        setVoiceError('לא ניתן היה לשלוח את ההודעה הקולית כרגע.');
      }
    } finally {
      setSending(false);
    }
  };

  const stopRecording = (sendImmediately: boolean) => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    autoSendOnStopRef.current = sendImmediately;
    try {
      rec.stop();
    } catch {
      cancelVoiceRecording();
    }
  };

  const startRecording = async () => {
    if (sending || recordingState === 'recording' || !activeMatch) return;
    setVoiceError(null);
    setRecordedVoice(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('הדפדפן אינו תומך בהקלטת הודעות קוליות.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      mediaStreamRef.current = stream;
      cancelledRef.current = false;
      autoSendOnStopRef.current = false;
      audioChunksRef.current = [];

      const { recorderMime, normalizedMime } = pickSupportedRecorderMime();
      const recorder = recorderMime
        ? new MediaRecorder(stream, {
            mimeType: recorderMime,
            audioBitsPerSecond: 20000,
          })
        : new MediaRecorder(stream, { audioBitsPerSecond: 20000 });

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const shouldAutoSend = autoSendOnStopRef.current;
        const elapsedSec = Math.max(
          1,
          Math.min(
            BLUEPRINT_LIMITS.voiceMaxDurationSec,
            Math.round((Date.now() - recordStartedAtRef.current) / 1000)
          )
        );
        const chunks = audioChunksRef.current.slice();
        const finalMime = normalizeAudioMime(recorder.mimeType || '', normalizedMime);

        cleanupRecordingHardware();

        if (wasCancelled || chunks.length === 0) {
          setRecordingState('idle');
          setRecordingSec(0);
          return;
        }

        const audioBlob = new Blob(chunks, { type: finalMime });
        if (audioBlob.size < 400) {
          setRecordingState('idle');
          setRecordingSec(0);
          setVoiceError('ההקלטה קצרה מדי — לחץ והקלט למשך שנייה לפחות.');
          return;
        }

        void blobToDataUrl(audioBlob)
          .then((rawUrl) => {
            // Normalize prefix if browser still injected codecs parameter
            const base64Part = rawUrl.split(',')[1] || '';
            const cleanDataUrl = `data:${finalMime};base64,${base64Part}`;
            if (cleanDataUrl.length > BLUEPRINT_LIMITS.audioDataMax) {
              setRecordingState('idle');
              setRecordingSec(0);
              setVoiceError('קובץ השמע חרג מהגודל המותר — נסה הקלטה קצרה יותר.');
              return;
            }
            if (shouldAutoSend) {
              void handleSendVoicePayload(cleanDataUrl, elapsedSec);
            } else {
              setRecordedVoice({ audioData: cleanDataUrl, durationSec: elapsedSec });
              setRecordingState('preview');
            }
          })
          .catch(() => {
            setRecordingState('idle');
            setRecordingSec(0);
            setVoiceError('אירעה שגיאה בעיבוד ההקלטה.');
          });
      };

      // Optional Web Audio live waveform meter
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);
          levelIntervalRef.current = window.setInterval(() => {
            analyser.getByteFrequencyData(freqData);
            const bars = [1, 2, 3, 4, 5, 6].map((idx) => {
              const raw = freqData[idx] || 0;
              return Math.max(22, Math.min(100, Math.round((raw / 255) * 100)));
            });
            setAudioLevels(bars);
          }, 110);
        }
      } catch {
        // Fallback levels stay clean if AudioContext is unavailable
      }

      recordStartedAtRef.current = Date.now();
      setRecordingSec(0);
      setRecordingState('recording');
      recorder.start(250);

      timerIntervalRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
        setRecordingSec(sec);
        if (sec >= BLUEPRINT_LIMITS.voiceMaxDurationSec) {
          stopRecording(false);
        }
      }, 250);
    } catch (err) {
      cleanupRecordingHardware();
      setRecordingState('idle');
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setVoiceError('נדרשת הרשאת מיקרופון בדפדפן כדי להקליט הודעה קולית.');
      } else if (errName === 'NotFoundError') {
        setVoiceError('לא זוהה מיקרופון זמין במכשיר.');
      } else {
        setVoiceError('לא ניתן להתחיל הקלטה כרגע. נסה שוב.');
      }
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
                <button
                  type="button"
                  disabled={!activePeer}
                  onClick={() => activePeer && setInspectingPeer(true)}
                  className="flex items-center gap-3 min-w-0 text-right rounded-xl p-1 -m-1 hover:bg-[#F1EFEA] transition-colors cursor-pointer disabled:cursor-default"
                >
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
                    <h3 className="font-display text-lg font-bold text-[#1C1917] truncate flex items-center gap-2">
                      <span>{activePeer?.displayName || 'חברותא'}</span>
                      {activePeer && (
                        <span className="font-sans text-[11px] font-semibold text-[#1E3A8A] underline">
                          כרטיסייה
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-[#78716C] truncate">
                      {activePeer
                        ? isUnclaimedRosterDetails(activePeer)
                          ? `${activePeer.shiur} · ${UNSET_DETAIL_TEXT}`
                          : `${activePeer.shiur} · סדרים: ${activePeer.sedarim.join(', ')} · מסכת ${activePeer.favoriteMasechet}`
                        : 'חברותא פעילה'}
                    </p>
                  </div>
                </button>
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
                    בחר אחת מההודעות המהירות, כתוב הודעה או הקלט הודעה קולית קצרה.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderUid === myProfile.uid;
                  const isVoice = msg.messageType === 'voice' && Boolean(msg.audioData);
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          isMine
                            ? 'bg-[#1E3A8A] text-white rounded-tr-sm'
                            : 'bg-white border border-[#E7E5E0] text-[#1C1917] rounded-tl-sm'
                        }`}
                      >
                        {isVoice && msg.audioData ? (
                          <VoiceMessagePlayer
                            audioData={msg.audioData}
                            durationSec={msg.audioDurationSec}
                            isMine={isMine}
                          />
                        ) : (
                          <p>{msg.text}</p>
                        )}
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
                  disabled={sending || recordingState !== 'idle'}
                  onClick={() => void handleSend(prompt)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#F1EFEA] text-xs font-medium text-[#1C1917] hover:bg-[#E7E5E0] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Voice Error Notice */}
            {voiceError && (
              <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs font-semibold text-[#BE123C] flex items-center justify-between gap-2">
                <span>{voiceError}</span>
                <button
                  type="button"
                  onClick={() => setVoiceError(null)}
                  className="text-[11px] underline cursor-pointer shrink-0"
                >
                  סגור
                </button>
              </div>
            )}

            {/* Composer: Idle Text + Mic | Active Recording | Recorded Voice Preview */}
            {recordingState === 'recording' ? (
              <div className="p-3 border-t border-[#E7E5E0] bg-rose-50/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  aria-label="בטל הקלטה"
                  title="בטל הקלטה"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-rose-200 bg-white text-[#BE123C] flex items-center justify-center hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white border border-rose-200">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                    <span className="text-xs font-bold text-[#BE123C]">מקליט...</span>
                  </div>

                  <div className="flex items-center gap-1 h-5" aria-hidden="true">
                    {audioLevels.map((lvl, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${lvl}%` }}
                        className="w-1 rounded-full bg-rose-500 transition-all duration-100"
                      />
                    ))}
                  </div>

                  <span className="font-mono-num text-xs font-bold text-[#1C1917] shrink-0">
                    {formatTimer(recordingSec)} / {formatTimer(BLUEPRINT_LIMITS.voiceMaxDurationSec)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  aria-label="עצור להאזנה"
                  title="עצור להאזנה לפני שליחה"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D6D3CD] bg-white text-[#1C1917] flex items-center justify-center hover:bg-[#F1EFEA] transition-colors cursor-pointer shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => stopRecording(true)}
                  aria-label="שלח הודעה קולית"
                  title="שלח הודעה קולית עכשיו"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center hover:bg-[#172554] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            ) : recordingState === 'preview' && recordedVoice ? (
              <div className="p-3 border-t border-[#E7E5E0] bg-[#FAF9F7] flex items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    setRecordedVoice(null);
                    setRecordingState('idle');
                    setRecordingSec(0);
                  }}
                  aria-label="מחק הקלטה"
                  title="מחק והקלט מחדש"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-rose-200 bg-white text-[#BE123C] flex items-center justify-center hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white border border-[#E7E5E0]">
                  <VoiceMessagePlayer
                    audioData={recordedVoice.audioData}
                    durationSec={recordedVoice.durationSec}
                    isMine={false}
                  />
                </div>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    void handleSendVoicePayload(
                      recordedVoice.audioData,
                      recordedVoice.durationSec
                    )
                  }
                  aria-label="שלח הודעה קולית"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center hover:bg-[#172554] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            ) : (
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
                  type="button"
                  disabled={sending}
                  onClick={() => void startRecording()}
                  aria-label="הקלט הודעה קולית"
                  title="הקלט הודעה קולית קצרה (עד 30 שניות)"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] text-[#1E3A8A] flex items-center justify-center hover:bg-[#F1EFEA] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  aria-label="שלח הודעה"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center hover:bg-[#172554] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </section>

      <AnimatePresence>
        {inspectingPeer && activePeer && activeMatch && (
          <StudentExpandedModal
            student={activePeer}
            myProfile={myProfile}
            canSuperLike={false}
            hasVotedAce={myAceVotedUids?.has(activePeer.uid) ?? false}
            existingSwipeDirection={activeMatch.isSuperMatch ? 'superlike' : 'like'}
            matchId={activeMatch.id}
            disableSharedLayout={true}
            onClose={() => setInspectingPeer(false)}
            onAceVote={onAceVote ? () => void onAceVote(activePeer) : undefined}
            onOpenMatchChat={() => setInspectingPeer(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

