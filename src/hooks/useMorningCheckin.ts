import { useCallback, useEffect, useRef, useState } from 'react';
import { getTodayDateKey } from '../types';
import type { BrowserNotificationOptions } from './useBrowserNotifications';

const MORNING_STATE_STORAGE_KEY = 'chavrutinder_morning_checkin_v1';
const MORNING_ENABLED_STORAGE_KEY = 'chavrutinder_morning_enabled_v1';

interface MorningCheckinStorage {
  dateKey: string;
  notified: boolean;
  dismissed: boolean;
}

function readStoredState(): MorningCheckinStorage {
  const today = getTodayDateKey();
  if (typeof window === 'undefined') {
    return { dateKey: today, notified: false, dismissed: false };
  }
  try {
    const raw = window.localStorage.getItem(MORNING_STATE_STORAGE_KEY);
    if (!raw) return { dateKey: today, notified: false, dismissed: false };
    const parsed = JSON.parse(raw) as Partial<MorningCheckinStorage>;
    if (parsed.dateKey !== today) {
      return { dateKey: today, notified: false, dismissed: false };
    }
    return {
      dateKey: today,
      notified: Boolean(parsed.notified),
      dismissed: Boolean(parsed.dismissed),
    };
  } catch {
    return { dateKey: today, notified: false, dismissed: false };
  }
}

function writeStoredState(state: MorningCheckinStorage) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MORNING_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function isWithinMorningWindow(now: Date): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  // Active from 08:30 AM until 13:00 PM (morning seder window)
  return minutes >= 8 * 60 + 30 && minutes < 13 * 60;
}

function getMsUntilNext0830(now: Date): number {
  const next = new Date(now);
  next.setHours(8, 30, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime() - now.getTime();
}

interface UseMorningCheckinParams {
  enabledForUser: boolean;
  isAvailableNow: boolean;
  onActivateAvailableNow: () => Promise<void>;
  fireBrowserNotification: (
    title: string,
    body: string,
    options?: BrowserNotificationOptions
  ) => Promise<void>;
}

export function useMorningCheckin({
  enabledForUser,
  isAvailableNow,
  onActivateAvailableNow,
  fireBrowserNotification,
}: UseMorningCheckinParams) {
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem(MORNING_ENABLED_STORAGE_KEY);
    return saved !== '0';
  });

  const [isPromptOpen, setIsPromptOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const now = new Date();
    const stored = readStoredState();
    return isWithinMorningWindow(now) && !stored.dismissed;
  });

  const [activating, setActivating] = useState(false);
  const handledUrlParamRef = useRef(false);
  const activateRef = useRef(onActivateAvailableNow);
  activateRef.current = onActivateAvailableNow;

  const setMorningReminderEnabled = useCallback((next: boolean) => {
    setReminderEnabled(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MORNING_ENABLED_STORAGE_KEY, next ? '1' : '0');
    }
    if (!next) {
      setIsPromptOpen(false);
    }
  }, []);

  const dismissMorningPrompt = useCallback(() => {
    const today = getTodayDateKey();
    writeStoredState({ dateKey: today, notified: true, dismissed: true });
    setIsPromptOpen(false);
  }, []);

  const acceptMorningAvailable = useCallback(async () => {
    if (activating) return;
    setActivating(true);
    try {
      await activateRef.current();
      const today = getTodayDateKey();
      writeStoredState({ dateKey: today, notified: true, dismissed: true });
      setIsPromptOpen(false);
    } finally {
      setActivating(false);
    }
  }, [activating]);

  const dispatchMorningNotification = useCallback(
    async (force = false) => {
      const today = getTodayDateKey();
      const stored = readStoredState();
      if (!force && stored.notified) return;

      writeStoredState({
        dateKey: today,
        notified: true,
        dismissed: false,
      });
      setIsPromptOpen(true);

      await fireBrowserNotification(
        'בוקר טוב! פנוי לסדר בוקר?',
        'שעה 08:30 — לחץ להפעלת מצב "פנוי עכשיו" בבית המדרש.',
        {
          tag: `morning-checkin-${today}`,
          requireInteraction: true,
          data: { defaultAction: 'set_available_now' },
          actions: [
            { action: 'set_available_now', title: 'פנוי עכשיו ✓' },
            { action: 'dismiss', title: 'לא עכשיו' },
          ],
          onClick: () => {
            void acceptMorningAvailable();
          },
        }
      );
    },
    [fireBrowserNotification, acceptMorningAvailable]
  );

  // Close prompt automatically if user already turned on "פנוי עכשיו"
  useEffect(() => {
    if (isAvailableNow && isPromptOpen) {
      const today = getTodayDateKey();
      writeStoredState({ dateKey: today, notified: true, dismissed: true });
      setIsPromptOpen(false);
    }
  }, [isAvailableNow, isPromptOpen]);

  // Handle ?morning_available=1 deep link & Service Worker notificationclick postMessage
  useEffect(() => {
    if (!enabledForUser) return;

    if (!handledUrlParamRef.current && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('morning_available') === '1') {
        handledUrlParamRef.current = true;
        params.delete('morning_available');
        const nextUrl =
          window.location.pathname +
          (params.toString() ? `?${params.toString()}` : '') +
          window.location.hash;
        window.history.replaceState({}, '', nextUrl);
        void acceptMorningAvailable();
      }
    }

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; action?: string } | null;
      if (payload?.type !== 'CHAVRUTINDER_NOTIFICATION_ACTION') return;
      if (payload.action === 'set_available_now') {
        void acceptMorningAvailable();
      } else if (payload.action === 'dismiss') {
        dismissMorningPrompt();
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [enabledForUser, acceptMorningAvailable, dismissMorningPrompt]);

  // Check morning window + schedule exact 08:30 AM trigger while open
  useEffect(() => {
    if (!enabledForUser || !reminderEnabled || isAvailableNow) {
      if (!reminderEnabled) setIsPromptOpen(false);
      return;
    }

    const evaluateNow = () => {
      const now = new Date();
      const stored = readStoredState();
      if (isWithinMorningWindow(now) && !stored.dismissed) {
        setIsPromptOpen(true);
        if (!stored.notified) {
          void dispatchMorningNotification(false);
        }
      }
    };

    evaluateNow();

    const ms = getMsUntilNext0830(new Date());
    const timer = window.setTimeout(() => {
      void dispatchMorningNotification(true);
    }, ms);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        evaluateNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabledForUser, reminderEnabled, isAvailableNow, dispatchMorningNotification]);

  return {
    reminderEnabled,
    setMorningReminderEnabled,
    isPromptOpen: enabledForUser && reminderEnabled && !isAvailableNow && isPromptOpen,
    activating,
    acceptMorningAvailable,
    dismissMorningPrompt,
    triggerPreviewNow: () => dispatchMorningNotification(true),
  };
}
