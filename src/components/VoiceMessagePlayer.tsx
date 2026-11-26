import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';

interface VoiceMessagePlayerProps {
  audioData: string;
  durationSec?: number;
  isMine: boolean;
}

const WAVE_BARS = [38, 68, 52, 90, 62, 44, 82, 95, 56, 74, 48, 86, 64, 42, 76, 58, 84, 50, 68, 40];

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({
  audioData,
  durationSec = 1,
  isMine,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(Math.max(1, durationSec));
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [playError, setPlayError] = useState(false);

  useEffect(() => {
    const audio = new Audio(audioData);
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const handleError = () => {
      setIsPlaying(false);
      setPlayError(true);
    };
    const handleExternalPlay = (e: Event) => {
      const customEvent = e as CustomEvent<HTMLAudioElement>;
      if (customEvent.detail !== audio && !audio.paused) {
        audio.pause();
        setIsPlaying(false);
      }
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    window.addEventListener('chavrutinder-voice-play', handleExternalPlay);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      window.removeEventListener('chavrutinder-voice-play', handleExternalPlay);
      audioRef.current = null;
    };
  }, [audioData]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    try {
      setPlayError(false);
      window.dispatchEvent(new CustomEvent('chavrutinder-voice-play', { detail: audio }));
      audio.playbackRate = playbackRate;
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setPlayError(true);
    }
  };

  const cycleRate = () => {
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const effectiveTotal =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : totalDuration;
    const nextTime = Math.max(0, Math.min(effectiveTotal, ratio * effectiveTotal));
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const progress =
    totalDuration > 0 ? Math.min(1, Math.max(0, currentTime / totalDuration)) : 0;

  return (
    <div className="min-w-[210px] sm:min-w-[240px] flex flex-col gap-1.5" dir="ltr">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={isPlaying ? 'השהה הודעה קולית' : 'נגן הודעה קולית'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
            isMine
              ? 'bg-white text-[#1E3A8A] hover:bg-amber-100'
              : 'bg-[#1E3A8A] text-white hover:bg-[#172554]'
          }`}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        {/* Interactive Waveform Scrub Bars */}
        <div
          className="flex-1 flex items-center gap-[3px] h-8 cursor-pointer select-none"
          role="slider"
          aria-label="התקדמות שמע"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalDuration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            handleSeek(ratio);
          }}
        >
          {WAVE_BARS.map((heightPct, idx) => {
            const barRatio = (idx + 0.5) / WAVE_BARS.length;
            const active = barRatio <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  active
                    ? isMine
                      ? 'bg-amber-300'
                      : 'bg-[#1E3A8A]'
                    : isMine
                    ? 'bg-white/35'
                    : 'bg-[#D6D3CD]'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={cycleRate}
          aria-label={`מהירות ניגון ${playbackRate}x`}
          className={`px-2 py-0.5 rounded-lg text-[11px] font-mono-num font-bold shrink-0 cursor-pointer transition-colors ${
            isMine
              ? 'bg-white/15 hover:bg-white/25 text-white'
              : 'bg-[#F1EFEA] hover:bg-[#E7E5E0] text-[#1C1917]'
          }`}
        >
          {playbackRate}x
        </button>
      </div>

      <div
        className={`flex items-center justify-between text-[11px] font-mono-num px-0.5 ${
          isMine ? 'text-white/80' : 'text-[#78716C]'
        }`}
      >
        <span className="inline-flex items-center gap-1" dir="rtl">
          <Mic className="w-3 h-3 opacity-80" />
          <span>{playError ? 'שגיאת ניגון' : 'הודעה קולית'}</span>
        </span>
        <span>
          {formatDuration(isPlaying || currentTime > 0 ? currentTime : totalDuration)}
          {isPlaying || currentTime > 0 ? ` / ${formatDuration(totalDuration)}` : ''}
        </span>
      </div>
    </div>
  );
};
