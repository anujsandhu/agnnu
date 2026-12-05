import { LocalNotifications } from '@capacitor/local-notifications';
import { AppPermissions } from './appPermissionsPlugin.js';
import {
  normalizeNotificationTarget, NOTIFICATION_ACTION, NOTIFICATION_QUERY, targetForLocalNotification
} from './notificationTargets.js';

const NOTIF_PREF_KEY = 'anvesha_notifications_enabled_v1';
const TYPING_NOTIF_ID = 4001;
const AGNNU_CHIME = 'agnnu_chime.wav';
const AGNNU_ALERTS_CHANNEL = 'agnnu_alerts_chime_v1';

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
    try {
      const res = await AppPermissions.requestOne({ permission: 'notifications' });
      const granted = res?.notifications === 'granted';
      setNotificationsPref(granted);
      return granted;
    } catch {
      const res = await LocalNotifications.requestPermissions();
      const granted = res.display === 'granted';
      setNotificationsPref(granted);
      return granted;
    }
  }

  if (typeof Notification === 'undefined') return false;
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  const granted = perm === 'granted';
  setNotificationsPref(granted);
  return granted;
}

/**
 * Checks status of Camera, Geolocation, Notification, and Exact Alarm permissions.
 * Returns { camera, location, notifications, alarms } each in 'granted' | 'prompt' | 'denied'.
 */
export async function checkMandatoryPermissions() {
  if (isCapacitorNative()) {
    try {
      const nativeStatus = await AppPermissions.checkStatus();
      if (nativeStatus && nativeStatus.camera && nativeStatus.location && nativeStatus.notifications) {
        if (nativeStatus.notifications === 'granted') {
          setNotificationsPref(true);
        }
        return {
          camera: nativeStatus.camera,
          location: nativeStatus.location,
          locationBackground: nativeStatus.locationBackground || nativeStatus.location,
          notifications: nativeStatus.notifications,
          alarms: nativeStatus.alarms || 'granted',
          battery: nativeStatus.battery || 'granted'
        };
      }
    } catch {
      // Fall back to standard Capacitor / Web checks if custom plugin isn't present
    }
  }

  const result = {
    camera: 'prompt',
    location: 'prompt',
    locationBackground: 'prompt',
    notifications: 'prompt',
    alarms: 'granted',
    battery: 'granted'
  };

  if (isCapacitorNative()) {
    try {
      const notifStatus = await LocalNotifications.checkPermissions();
      result.notifications =
        notifStatus.display === 'granted' ? 'granted' : notifStatus.display === 'denied' ? 'denied' : 'prompt';
    } catch {
      result.notifications = 'prompt';
    }
  } else if (typeof Notification !== 'undefined') {
    result.notifications =
      Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
          ? 'denied'
          : 'prompt';
  } else {
    result.notifications = 'granted';
  }

  const camSessionGranted = sessionStorage.getItem('anvesha_cam_granted') === '1';
  const geoSessionGranted = sessionStorage.getItem('anvesha_geo_granted') === '1';

  if (navigator.permissions?.query) {
    try {
      const cam = await navigator.permissions.query({ name: 'camera' });
      result.camera = cam.state === 'denied' ? 'denied' : camSessionGranted ? 'granted' : cam.state;
    } catch {
      if (camSessionGranted) result.camera = 'granted';
    }
    try {
      const geo = await navigator.permissions.query({ name: 'geolocation' });
      result.location = geo.state === 'denied' ? 'denied' : geoSessionGranted ? 'granted' : geo.state;
    } catch {
      if (geoSessionGranted) result.location = 'granted';
    }
  } else {
    if (camSessionGranted) result.camera = 'granted';
    if (geoSessionGranted) result.location = 'granted';
  }

  if (result.notifications === 'granted') {
    setNotificationsPref(true);
  }
  result.locationBackground = result.location;
  return result;
}

export async function requestCameraPermission() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.requestOne({ permission: 'camera' });
      if (res?.camera) return res.camera;
    } catch {
      // Fallback to getUserMedia
    }
  }
  if (!navigator.mediaDevices?.getUserMedia) return 'granted';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    stream.getTracks().forEach((t) => {
      try { t.stop(); } catch { /* Ignore */ }
    });
    sessionStorage.setItem('anvesha_cam_granted', '1');
    return 'granted';
  } catch (err) {
    return err?.name === 'NotAllowedError' ? 'denied' : 'prompt';
  }
}

export async function requestLocationPermission() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.requestOne({ permission: 'location' });
      if (res?.location) {
        if (res.location === 'granted') {
          try { sessionStorage.setItem('anvesha_geo_granted', '1'); } catch { /* Ignore */ }
        }
        return res.location;
      }
    } catch {
      // Fallback to geolocation prompt
    }
  }
  if (!navigator.geolocation) return 'denied';
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => {
        sessionStorage.setItem('anvesha_geo_granted', '1');
        resolve('granted');
      },
      (err) => {
        resolve(err?.code === 1 ? 'denied' : 'prompt');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  });
}

export async function requestBackgroundLocationPermission() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.requestOne({ permission: 'locationBackground' });
      if (res?.locationBackground) return res.locationBackground;
    } catch {
      // Fallback to foreground location request
    }
  }
  return requestLocationPermission();
}

export async function requestBatteryUnrestrictedPermission() {
  if (isCapacitorNative()) {
    try {
      await AppPermissions.requestOne({ permission: 'battery' });
      const st = await AppPermissions.checkStatus();
      if (st?.battery) return st.battery;
    } catch {
      // Ignore fallback
    }
  }
  return 'granted';
}

export async function requestAlarmPermission() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.requestOne({ permission: 'alarms' });
      if (res?.alarms) return res.alarms;
    } catch {
      // Ignore fallback
    }
  }
  return 'granted';
}

export async function requestAllMandatoryPermissions() {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.requestAll();
      if (res?.notifications === 'granted') {
        setNotificationsPref(true);
      }
      if (res && res.camera && res.location && res.notifications) {
        return {
          camera: res.camera,
          location: res.location,
          locationBackground: res.locationBackground || res.location,
          notifications: res.notifications,
          alarms: res.alarms || 'granted',
          battery: res.battery || 'granted'
        };
      }
    } catch {
      // Fallback to individual checks below
    }
  }

  const current = await checkMandatoryPermissions();
  if (current.camera !== 'granted') await requestCameraPermission();
  if (current.location !== 'granted') await requestLocationPermission();
  if (isCapacitorNative() && current.locationBackground !== 'granted') {
    await requestBackgroundLocationPermission();
  }
  if (current.notifications !== 'granted') await requestNotificationAccess();
  if (current.alarms !== 'granted') await requestAlarmPermission();
  if (isCapacitorNative() && current.battery !== 'granted') await requestBatteryUnrestrictedPermission();
  return checkMandatoryPermissions();
}

export async function openNativeAppSettings() {
  if (!isCapacitorNative()) return false;
  try {
    await AppPermissions.openAppSettings();
    return true;
  } catch {
    return false;
  }
}

export async function syncNativeBackgroundService({
  projectId,
  apiKey,
  me,
  ownerRole = '',
  deviceId = '',
  partnerId,
  partnerName,
  sharingLocation = true,
  enabled = true,
  idToken = '',
  refreshToken = '',
  expiresAt = 0
} = {}) {
  if (!isCapacitorNative()) return null;
  try {
    return await AppPermissions.startBackgroundSync({
      projectId,
      apiKey,
      me,
      ownerRole,
      deviceId,
      partnerId,
      partnerName,
      sharingLocation,
      enabled,
      idToken,
      refreshToken,
      expiresAt
    });
  } catch {
    return null;
  }
}

export async function syncNativeAuthTokens({
  idToken = '',
  refreshToken = '',
  expiresAt = 0,
  clear = false
} = {}) {
  if (!isCapacitorNative()) return null;
  try {
    return await AppPermissions.syncAuthTokens({
      idToken,
      refreshToken,
      expiresAt,
      clear: Boolean(clear || (!idToken && !refreshToken))
    });
  } catch {
    return null;
  }
}

export async function stopNativeBackgroundService() {
  if (!isCapacitorNative()) return null;
  try {
    return await AppPermissions.stopBackgroundSync();
  } catch {
    return null;
  }
}

export async function getNativeBackgroundSyncStatus() {
  if (!isCapacitorNative()) {
    return { running: false, enabled: true, ignoringBatteryOptimizations: true, native: false };
  }
  try {
    const res = await AppPermissions.getBackgroundSyncStatus();
    return {
      running: Boolean(res?.running),
      enabled: res?.enabled !== false,
      ignoringBatteryOptimizations: Boolean(res?.ignoringBatteryOptimizations),
      native: true
    };
  } catch {
    return { running: false, enabled: true, ignoringBatteryOptimizations: false, native: true };
  }
}

export async function requestIgnoreBatteryOptimization() {
  if (!isCapacitorNative()) return { ignoring: true, opened: false };
  try {
    return await AppPermissions.requestIgnoreBatteryOptimizations();
  } catch {
    return { ignoring: false, opened: false };
  }
}

export async function updateNativeWidget(payload = {}) {
  if (!isCapacitorNative()) return null;
  try {
    return await AppPermissions.updateWidgetState(payload);
  } catch {
    return null;
  }
}

export async function getNativeDeviceStatus() {
  if (!isCapacitorNative()) return null;
  try {
    return await AppPermissions.getDeviceStatus();
  } catch {
    return null;
  }
}

export async function getNativeCurrentLocation(forceRefresh = false) {
  if (isCapacitorNative()) {
    try {
      const res = await AppPermissions.getCurrentLocation({ forceRefresh: Boolean(forceRefresh) });
      if (res && typeof res.lat === 'number' && typeof res.lng === 'number') {
        return {
          granted: true,
          lat: res.lat,
          lng: res.lng,
          accuracy: res.accuracy,
          updatedAt: res.updatedAt || Date.now()
        };
      }
      if (res && res.granted === false) {
        return { granted: false, status: res.status || 'prompt' };
      }
    } catch {
      // Fall through to web geolocation fallback below
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { granted: false, status: 'unavailable' };
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        try { sessionStorage.setItem('anvesha_geo_granted', '1'); } catch { /* Ignore */ }
        resolve({
          granted: true,
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracy: Math.round(pos.coords.accuracy || 0),
          updatedAt: Date.now()
        });
      },
      (err) => {
        resolve({
          granted: false,
          code: err?.code,
          message: err?.message || 'Location unavailable'
        });
      },
      {
        enableHighAccuracy: Boolean(forceRefresh),
        timeout: 12_000,
        maximumAge: forceRefresh ? 0 : 15_000
      }
    );
  });
}

export function subscribeToNotificationTaps(onTarget) {
  let active = true;
  let nativeListener;
  const receive = (value) => {
    const target = normalizeNotificationTarget(value);
    if (active && target) onTarget(target);
  };
  const onAction = (event) => receive(event.detail);
  const onWorkerMessage = (event) => {
    if (event.data?.type !== NOTIFICATION_ACTION) return;
    receive(event.data.target);
    event.ports?.[0]?.postMessage(true);
    event.ports?.[0]?.close();
  };
  const readNativeTarget = () => {
    AppPermissions.consumePendingNotificationTarget().then(receive).catch(() => {});
  };
  window.addEventListener(NOTIFICATION_ACTION, onAction);
  navigator.serviceWorker?.addEventListener('message', onWorkerMessage);
  if (isCapacitorNative()) {
    window.addEventListener('agnnu:native-notification', readNativeTarget);
    readNativeTarget();
    LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      receive(targetForLocalNotification(event.notification));
    }).then((handle) => {
      if (active) nativeListener = handle;
      else handle.remove();
    }).catch(() => {});
  }
  const url = new URL(window.location.href);
  const pending = url.searchParams.get(NOTIFICATION_QUERY);
  if (pending) {
    url.searchParams.delete(NOTIFICATION_QUERY);
    window.history.replaceState(window.history.state, '', url);
    try { receive(JSON.parse(pending)); } catch { /* Invalid notification link */ }
  }
  return () => {
    active = false;
    nativeListener?.remove();
    window.removeEventListener(NOTIFICATION_ACTION, onAction);
    window.removeEventListener('agnnu:native-notification', readNativeTarget);
    navigator.serviceWorker?.removeEventListener('message', onWorkerMessage);
  };
}

function wireBrowserNotification(notification, extra) {
  notification.onclick = () => {
    window.focus();
    window.dispatchEvent(new CustomEvent(NOTIFICATION_ACTION, { detail: extra }));
    notification.close();
  };
}

export async function showInstantNotification(title, body, destination) {
  const extra = normalizeNotificationTarget(destination) || { target: 'connection' };
  if (isCapacitorNative()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.createChannel({
        id: AGNNU_ALERTS_CHANNEL,
        name: 'Agnnu Notifications',
        importance: 4,
        sound: AGNNU_CHIME,
        vibration: true
      });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2147483000),
            title,
            body,
            extra,
            channelId: AGNNU_ALERTS_CHANNEL,
            sound: AGNNU_CHIME,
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
        data: extra,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: `anvesha-${Date.now()}`
      });
      return;
    }
    wireBrowserNotification(new Notification(title, { body, icon: '/icon-192.png' }), extra);
  } catch {
    // Ignore browser notification blocks
  }
}

export async function showTypingNotification(senderName, contextLabel = 'Typing a message…', destination) {
  const extra = normalizeNotificationTarget(destination) || { target: 'chat' };
  const title = `${senderName} is typing…`;
  if (isCapacitorNative()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.createChannel({
        id: 'anvesha_typing_live',
        name: 'Live Typing Status',
        description: 'Shows when your partner is typing right now',
        importance: 3,
        visibility: 1,
        vibration: false
      });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TYPING_NOTIF_ID,
            title,
            body: contextLabel,
            extra,
            channelId: 'anvesha_typing_live',
            autoCancel: true,
            schedule: { at: new Date(Date.now() + 120) }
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
        body: contextLabel,
        data: extra,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: 'anvesha-typing',
        renotify: false,
        silent: true
      });
      return;
    }
    wireBrowserNotification(new Notification(title, {
      body: contextLabel,
      icon: '/icon-192.png',
      tag: 'anvesha-typing',
      silent: true
    }), extra);
  } catch {
    // Ignore browser notification blocks
  }
}

export async function clearTypingNotification() {
  if (isCapacitorNative()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: TYPING_NOTIF_ID }] });
    } catch {
      // Ignore
    }
    return;
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const list = await reg?.getNotifications?.({ tag: 'anvesha-typing' });
    list?.forEach((n) => n.close());
  } catch {
    // Ignore
  }
}

export async function showAlarmNotification(title, body, mode = 'both', itemId) {
  const shouldVibrate = mode === 'both' || mode === 'vibrate';
  const shouldRing = mode === 'both' || mode === 'ring';

  if (isCapacitorNative()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      const channelId = `anvesha_alarm_${mode}`;
      await LocalNotifications.createChannel({
        id: channelId,
        name: `Couple Alarm (${mode})`,
        importance: 5,
        vibration: shouldVibrate,
        sound: shouldRing ? 'default' : undefined
      }).catch(() => {});

      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2147483000),
            title,
            body,
            channelId,
            extra: { target: 'signal', itemId },
            sound: shouldRing ? 'default' : undefined,
            schedule: { at: new Date(Date.now() + 100), allowWhileIdle: true }
          }
        ]
      });
    } catch {
      // Fallback gracefully
    }
    return;
  }

  await showInstantNotification(title, body, { target: 'signal', itemId });
}

/**
 * Schedules mandatory Morning (9:00 AM, 12:30 PM) & Evening (6:30 PM, 9:30 PM) daily photo
 * check-in alarms plus special occasion reminders inside Capacitor Android APK.
 */
export async function syncScheduledReminders(occasions = []) {
  if (!getNotificationsPref()) return;

  if (isCapacitorNative()) {
    try {
      const pending = await LocalNotifications.getPending();
      const dailyReminders = (pending?.notifications || []).filter(({ id }) =>
        (id >= 1001 && id <= 1005) || (id >= 2000 && id < 2100)
      );
      if (dailyReminders.length) await LocalNotifications.cancel({ notifications: dailyReminders });

      const items = [
        {
          id: 1001,
          extra: { target: 'checkin', slot: 'morning' },
          title: 'Morning photo check-in',
          body: 'Mandatory daily task: click & send your morning photo',
          schedule: { on: { hour: 9, minute: 0 }, repeats: true, allowWhileIdle: true }
        },
        {
          id: 1003,
          extra: { target: 'checkin', slot: 'morning' },
          title: 'Morning photo reminder',
          body: 'Send your morning photo before 4 PM so your streak stays unbroken',
          schedule: { on: { hour: 12, minute: 30 }, repeats: true, allowWhileIdle: true }
        },
        {
          id: 1002,
          extra: { target: 'checkin', slot: 'evening' },
          title: 'Evening photo check-in',
          body: 'Mandatory daily task: click & send your evening photo',
          schedule: { on: { hour: 18, minute: 30 }, repeats: true, allowWhileIdle: true }
        },
        {
          id: 1004,
          extra: { target: 'checkin', slot: 'evening' },
          title: 'Final evening photo alert',
          body: 'Click your evening photo before midnight tonight',
          schedule: { on: { hour: 21, minute: 30 }, repeats: true, allowWhileIdle: true }
        },
        {
          id: 1005,
          extra: { target: 'reflection' },
          title: 'Tasks & Daily Question left 💭',
          body: 'Check your Daily photo, today’s reflection question & shared bucket list!',
          schedule: { on: { hour: 20, minute: 0 }, repeats: true, allowWhileIdle: true }
        }
      ];

      let idx = 0;
      const now = Date.now();
      for (const occ of occasions) {
        if (idx >= 8) break;
        const triggerAt = occ.targetMs + 9 * 3600 * 1000;
        if (triggerAt > now) {
          items.push({
            id: 2000 + idx,
            extra: { target: 'plans', itemId: occ.id },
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

export async function showAppUpdateNotification(version, build, notes = '') {
  const versionLabel = version ? `v${String(version).replace(/^v/i, '')}` : `Build ${build || ''}`;
  const title = 'New Agnnu update available ✨';
  const body = notes
    ? `${versionLabel} on Google Play · ${notes}`
    : `${versionLabel} is ready on Google Play — tap to update.`;

  if (isCapacitorNative()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return false;
      await LocalNotifications.createChannel({
        id: 'agnnu_app_updates_v2',
        name: 'App Updates',
        description: 'Alerts when a new version of Agnnu is available on Google Play',
        sound: AGNNU_CHIME,
        importance: 4
      }).catch(() => {});
      await LocalNotifications.schedule({
        notifications: [
          {
            id: 7201,
            extra: { target: 'update' },
            title,
            body,
            channelId: 'agnnu_app_updates_v2',
            sound: AGNNU_CHIME,
            autoCancel: true,
            schedule: { at: new Date(Date.now() + 120) }
          }
        ]
      });
      return true;
    } catch {
      return false;
    }
  }

  await showInstantNotification(title, body, { target: 'update' });
  return true;
}

export async function scheduleStudyReminders(reminders = []) {
  const active = (Array.isArray(reminders) ? reminders : []).filter((r) => r && r.enabled !== false);
  if (!isCapacitorNative()) return false;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;

    const pending = await LocalNotifications.getPending();
    const existingStudy = (pending?.notifications || []).filter((n) => n.id >= 5100 && n.id <= 5149);
    if (existingStudy.length > 0) {
      await LocalNotifications.cancel({ notifications: existingStudy }).catch(() => {});
    }
    if (active.length === 0) return true;

    await LocalNotifications.createChannel({
      id: 'agnnu_study_reminders_v2',
      name: 'Study Reminders',
      description: 'Reminders for your scheduled study sessions & revision tasks',
      sound: AGNNU_CHIME,
      importance: 4,
      vibration: true
    }).catch(() => {});

    const now = Date.now();
    const toSchedule = [];
    active.slice(0, 40).forEach((rem, idx) => {
      const hour = Math.max(0, Math.min(23, Number(rem.hour ?? 18)));
      const minute = Math.max(0, Math.min(59, Number(rem.minute ?? 0)));
      const title = rem.subject ? `Study · ${rem.subject} 📚` : 'Study Time 📚';
      const body = rem.title || 'Time for your focused study session!';

      if (rem.repeatDaily !== false) {
        toSchedule.push({
          id: 5100 + idx,
          extra: { target: 'study-reminder', itemId: rem.id },
          title,
          body,
          channelId: 'agnnu_study_reminders_v2',
          sound: AGNNU_CHIME,
          schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true }
        });
      } else if (rem.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(rem.dateIso)) {
        const [y, m, d] = rem.dateIso.split('-').map(Number);
        const dt = new Date(y, m - 1, d, hour, minute, 0, 0);
        if (dt.getTime() > now) {
          toSchedule.push({
            id: 5100 + idx,
            extra: { target: 'study-reminder', itemId: rem.id },
            title,
            body,
            channelId: 'agnnu_study_reminders_v2',
          sound: AGNNU_CHIME,
            schedule: { at: dt, allowWhileIdle: true }
          });
        }
      }
    });

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
    return true;
  } catch {
    return false;
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Downloads or saves a full-resolution Album photo cleanly on both Capacitor Android (Pictures/Agnnu)
 * and Web/PWA browsers without silent cross-origin link failures.
 */
export async function saveAlbumImageToDevice({ url, fileName = 'agnnu-memory.jpg' } = {}) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return { saved: false, reason: 'missing-url' };
  const safeName = String(fileName || 'agnnu-memory.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');

  let blob = null;
  try {
    const res = await fetch(cleanUrl, { mode: 'cors' });
    if (res.ok) blob = await res.blob();
  } catch {
    // Fallback below if direct fetch unavailable
  }

  if (isCapacitorNative()) {
    try {
      let dataUrl = '';
      if (cleanUrl.startsWith('data:image/')) {
        dataUrl = cleanUrl;
      } else if (blob) {
        dataUrl = await blobToDataUrl(blob);
      }
      const res = await AppPermissions.saveImageToGallery({
        dataUrl,
        url: /^https:\/\//i.test(cleanUrl) ? cleanUrl : '',
        fileName: safeName
      });
      if (res?.saved) return { saved: true, location: res.location || 'Pictures/Agnnu' };
    } catch {
      // Fall back to browser download flow below
    }
  }

  if (blob && typeof document !== 'undefined') {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    return { saved: true, location: 'Downloads' };
  }

  if (typeof window !== 'undefined') {
    window.open(cleanUrl, '_blank', 'noopener,noreferrer');
    return { saved: true, location: 'Browser' };
  }
  return { saved: false };
}
