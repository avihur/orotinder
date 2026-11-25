import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Heart, MessageSquare, Sparkles, Star, X } from 'lucide-react';
import type { StudentProfile } from '../types';

interface MatchCelebrationModalProps {
  myProfile: StudentProfile;
  peerProfile: StudentProfile;
  matchId: string;
  isSuperMatch: boolean;
  onOpenChat: (matchId: string) => void;
  onClose: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vRot: number;
  alpha: number;
}

const CONFETTI_COLORS = [
  '#FBBF24', // Gold
  '#10B981', // Emerald
  '#3B82F6', // Royal Blue
  '#F59E0B', // Amber
  '#EC4899', // Rose
  '#FFFFFF', // White shimmer
];

export const MatchCelebrationModal: React.FC<MatchCelebrationModalProps> = ({
  myProfile,
  peerProfile,
  matchId,
  isSuperMatch,
  onOpenChat,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const pieces: ConfettiPiece[] = [];
    const spawnBurst = (originX: number, originY: number, count: number, spreadVy: number) => {
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 6 + Math.random() * 12;
        pieces.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - spreadVy,
          w: 7 + Math.random() * 8,
          h: 4 + Math.random() * 6,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          alpha: 1,
        });
      }
    };

    // Initial twin side + center confetti cannon bursts
    spawnBurst(canvas.width * 0.2, canvas.height * 0.65, 55, 3);
    spawnBurst(canvas.width * 0.8, canvas.height * 0.65, 55, 3);
    spawnBurst(canvas.width * 0.5, canvas.height * 0.45, 50, 2);

    // Gentle second wave
    const waveTimer = window.setTimeout(() => {
      spawnBurst(canvas.width * 0.35, canvas.height * 0.3, 35, 1);
      spawnBurst(canvas.width * 0.65, canvas.height * 0.3, 35, 1);
    }, 550);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = pieces.length - 1; i >= 0; i -= 1) {
        const p = pieces[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24; // gravity
        p.vx *= 0.99; // air drag
        p.rot += p.vRot;
        if (p.y > canvas.height * 0.82) {
          p.alpha -= 0.025;
        }
        if (p.alpha <= 0 || p.y > canvas.height + 40) {
          pieces.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (pieces.length > 0) {
        animId = window.requestAnimationFrame(tick);
      }
    };

    animId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(waveTimer);
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-gradient-to-br from-[#0F172A]/95 via-[#1E3A8A]/92 to-[#064E3B]/95 backdrop-blur-md flex items-center justify-center p-4">
      {/* Full-Screen Confetti Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-10"
      />

      {/* Ambient Glow Behind Center Stage */}
      <motion.div
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1.15, opacity: 0.5 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="absolute w-[420px] h-[420px] rounded-full bg-gradient-to-tr from-emerald-400/40 via-amber-300/35 to-blue-400/40 blur-3xl pointer-events-none"
      />

      {/* Close Button */}
      <button
        type="button"
        onClick={onClose}
        aria-label="סגור"
        className="absolute top-5 left-5 z-30 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Main Celebration Stage */}
      <motion.div
        initial={{ scale: 0.84, opacity: 0, y: 24 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 22 }}
        className="relative z-20 w-full max-w-md text-center text-white px-4 py-6"
      >
        <motion.div
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.12 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 backdrop-blur-sm text-xs font-bold text-amber-200 mb-4"
        >
          {isSuperMatch ? (
            <>
              <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              <span>התאמת סדר בוקר קדוש!</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span>התאמה חדשה בבית המדרש</span>
            </>
          )}
        </motion.div>

        <motion.h2
          initial={{ scale: 0.75, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.14 }}
          className="font-display text-5xl sm:text-6xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
        >
          יש חברותא!
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="mt-3 text-base text-white/90"
        >
          אתה ו-<strong className="text-amber-300">{peerProfile.displayName}</strong> עשיתם סוויפ ימינה אחד על השני!
        </motion.p>

        {/* Animated Paired Avatars Coming Together */}
        <div className="mt-8 flex items-center justify-center relative">
          <motion.div
            initial={{ x: 60, rotate: 12, opacity: 0 }}
            animate={{ x: 10, rotate: -6, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 20, delay: 0.18 }}
            className="w-32 h-40 sm:w-36 sm:h-44 rounded-3xl overflow-hidden border-[3px] border-white shadow-2xl bg-[#F1EFEA]"
          >
            <img
              src={myProfile.photoUrl}
              alt={myProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </motion.div>

          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.25, 1] }}
            transition={{ delay: 0.35, duration: 0.45 }}
            className="z-10 -mx-3 w-12 h-12 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 border-2 border-white shadow-xl flex items-center justify-center text-white"
          >
            <Heart className="w-6 h-6 fill-white" />
          </motion.div>

          <motion.div
            initial={{ x: -60, rotate: -12, opacity: 0 }}
            animate={{ x: -10, rotate: 6, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 20, delay: 0.18 }}
            className="w-32 h-40 sm:w-36 sm:h-44 rounded-3xl overflow-hidden border-[3px] border-amber-300 shadow-2xl bg-[#F1EFEA]"
          >
            <img
              src={peerProfile.photoUrl}
              alt={peerProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.32 }}
          className="mt-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white/90"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-300" />
          <span>
            מסכת {peerProfile.favoriteMasechet} · {peerProfile.shiur}
          </span>
        </motion.div>

        {/* Prominent First Message CTA */}
        <motion.div
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.36 }}
          className="mt-8 flex flex-col gap-3"
        >
          <button
            type="button"
            onClick={() => onOpenChat(matchId)}
            className="inline-flex items-center justify-center gap-2.5 min-h-[54px] w-full rounded-2xl bg-gradient-to-l from-emerald-400 via-emerald-500 to-green-600 text-white text-base font-bold shadow-[0_14px_34px_-6px_rgba(16,185,129,0.75)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <MessageSquare className="w-5 h-5" />
            <span>שלח הודעה ראשונה</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] w-full rounded-2xl border border-white/25 bg-white/10 backdrop-blur-sm text-white/90 text-sm font-medium hover:bg-white/20 transition-colors cursor-pointer"
          >
            המשך לדפדף בכרטיסיות
          </button>
        </motion.div>
      </motion.div>
    </div>
  );
};
