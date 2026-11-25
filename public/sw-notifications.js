self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const action =
    event.action === 'dismiss'
      ? 'dismiss'
      : event.action === 'set_available_now'
      ? 'set_available_now'
      : data.defaultAction || 'open';

  if (action === 'dismiss') {
    return;
  }

  const targetUrl = action === 'set_available_now' ? '/?morning_available=1' : '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'CHAVRUTINDER_NOTIFICATION_ACTION',
              action,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
