import { useCallback, useEffect, useState } from 'react';

export interface BrowserNotificationAction {
  action: string;
  title: string;
}

export interface BrowserNotificationOptions {
  tag?: string;
  actions?: BrowserNotificationAction[];
  data?: Record<string, unknown>;
  requireInteraction?: boolean;
  onClick?: () => void;
}

export function useBrowserNotifications() {
  const isSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission>(
    isSupported ? Notification.permission : 'denied'
  );

  useEffect(() => {
    if (isSupported) {
      setPermission(Notification.permission);
    }
  }, [isSupported]);

  const requestPermission = useCallback(async () => {
    if (!isSupported) return 'denied' as NotificationPermission;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result;
    } catch {
      return 'denied' as NotificationPermission;
    }
  }, [isSupported]);

  const notify = useCallback(
    async (
      title: string,
      body: string,
      tagOrOptions?: string | BrowserNotificationOptions
    ) => {
      if (!isSupported || permission !== 'granted') return;
      const opts: BrowserNotificationOptions =
        typeof tagOrOptions === 'string' ? { tag: tagOrOptions } : tagOrOptions || {};

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && 'showNotification' in reg) {
            const swOptions: NotificationOptions & {
              actions?: BrowserNotificationAction[];
            } = {
              body,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              tag: opts.tag || 'chavrutinder-alert',
              dir: 'rtl',
              lang: 'he',
              data: opts.data,
              requireInteraction: opts.requireInteraction,
              ...(opts.actions ? { actions: opts.actions } : {}),
            };
            await reg.showNotification(title, swOptions);
            return;
          }
        }

        const n = new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          tag: opts.tag || 'chavrutinder-alert',
          dir: 'rtl',
          lang: 'he',
          data: opts.data,
          requireInteraction: opts.requireInteraction,
        });
        if (opts.onClick) {
          n.onclick = () => {
            window.focus();
            opts.onClick?.();
            n.close();
          };
        }
      } catch {
        // Fallback silently when notifications are restricted by iframe or OS
      }
    },
    [isSupported, permission]
  );

  return {
    isSupported,
    permission,
    requestPermission,
    notify,
  };
}
