import { LocalNotifications } from '@capacitor/local-notifications';

const NOTIF_PREF_KEY = 'anvesha_notifications_enabled_v1';

const isCapacitorNative = () => Boolean(window.Capacitor?.isNativePlatform?.());

export function getNotificationsPref() {
  try {
    return localStorage.getItem(NOTIF_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setNotificationsPref(enabled) {
  try {
    localStorage.setItem(NOTIF_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore
  }
}

export async function requestNotificationAccess() {
  if (isCapacitorNative()) {
    const res = await LocalNotifications.requestPermissions();
    const granted = res.display === 'granted';
    setNotificationsPref(granted);
    return granted;
  }

  if (typeof Notification === 'undefined') return false;
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  const granted = perm === 'granted';
  setNotificationsPref(granted);
  return granted;
}

export async function showInstantNotification(title, body) {
  if (!getNotificationsPref()) return;

  if (isCapacitorNative()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2147483000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 200) }
          }
        ]
      });
    } catch {
      // Ignore native scheduling errors
    }
    return;
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.showNotification) {
      await reg.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: `anvesha-${Date.now()}`
      });
      return;
    }
    new Notification(title, { body, icon: '/icon-192.png' });
  } catch {
    // Ignore browser notification blocks
  }
}

/**
 * Schedules daily Morning (8:00 AM) & Night (10:30 PM) reminders and upcoming special occasions
 * using Android native alarms inside Capacitor APK.
 */
export async function syncScheduledReminders(occasions = []) {
  if (!getNotificationsPref()) return;

  if (isCapacitorNative()) {
    try {
      const pending = await LocalNotifications.getPending();
      if (pending?.notifications?.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }

      const items = [
        {
          id: 1001,
          title: 'Good Morning ☀️',
          body: 'Open to send your Good Morning wish & see how much I love you',
          schedule: { on: { hour: 8, minute: 0 }, repeats: true, allowWhileIdle: true }
        },
        {
          id: 1002,
          title: 'Good Night 🌙',
          body: 'Send a quick Good Night before sleeping 🤍',
          schedule: { on: { hour: 22, minute: 30 }, repeats: true, allowWhileIdle: true }
        }
      ];

      // Schedule upcoming 8 special occasions at 9:00 AM IST
      let idx = 0;
      const now = Date.now();
      for (const occ of occasions) {
        if (idx >= 8) break;
        const triggerAt = occ.targetMs + 9 * 3600 * 1000;
        if (triggerAt > now) {
          items.push({
            id: 2000 + idx,
            title: `${occ.emoji || '❤️'} ${occ.title}`,
            body: occ.line || 'Special day together!',
            schedule: { at: new Date(triggerAt), allowWhileIdle: true }
          });
          idx += 1;
        }
      }

      await LocalNotifications.schedule({ notifications: items });
    } catch {
      // Ignore if permissions revoked
    }
  }
}
