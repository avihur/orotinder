import type { SwipeDirection } from '../types';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

function playSwish(ctx: AudioContext, startTime: number): void {
  const duration = 0.14;
  const sampleCount = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.6, startTime);
  filter.frequency.setValueAtTime(650, startTime);
  filter.frequency.exponentialRampToValueAtTime(2400, startTime + duration * 0.7);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(0.14, startTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  noise.start(startTime);
  noise.stop(startTime + duration);
}

function playLikeTing(ctx: AudioContext, startTime: number, isSuper: boolean): void {
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(isSuper ? 1318.5 : 1174.66, startTime);
  gain1.gain.setValueAtTime(0.001, startTime);
  gain1.gain.linearRampToValueAtTime(0.16, startTime + 0.012);
  gain1.gain.exponentialRampToValueAtTime(0.001, startTime + 0.19);
  osc1.connect(gain1);
  gain1.connect(ctx.destination);
  osc1.start(startTime);
  osc1.stop(startTime + 0.2);

  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  const secondStart = startTime + 0.055;
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(isSuper ? 1975.5 : 1567.98, secondStart);
  gain2.gain.setValueAtTime(0.001, secondStart);
  gain2.gain.linearRampToValueAtTime(0.14, secondStart + 0.012);
  gain2.gain.exponentialRampToValueAtTime(0.001, secondStart + 0.24);
  osc2.connect(gain2);
  gain2.connect(ctx.destination);
  osc2.start(secondStart);
  osc2.stop(secondStart + 0.25);
}

function playMitotaDown(ctx: AudioContext, startTime: number): void {
  const osc = ctx.createOscillator();
  const lowpass = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210, startTime);
  osc.frequency.exponentialRampToValueAtTime(105, startTime + 0.18);

  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(420, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(0.18, startTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);

  osc.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + 0.21);
}

export function playSwipeSound(direction: SwipeDirection): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSwish(ctx, now);
    if (direction === 'like' || direction === 'superlike') {
      playLikeTing(ctx, now + 0.045, direction === 'superlike');
    } else if (direction === 'pass') {
      playMitotaDown(ctx, now + 0.045);
    }
  } catch {
    // Ignore audio errors when autoplay/audio hardware is unavailable
  }
}
