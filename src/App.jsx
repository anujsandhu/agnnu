import { getDailyPhoto, includeAlbumDailyPhotos } from './utils/dailyPhoto.js';
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { animate, AnimatePresence, MotionConfig, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import OfflineModal from './components/OfflineModal.jsx';
import { Sparkle, WifiSlash } from '@phosphor-icons/react';
import AppLock from './components/AppLock.jsx';
import Premium3DIcon from './components/Premium3DIcon.jsx';
import { TabSuspenseFallback } from './components/Skeletons.jsx';
import {
  checkNativePlayStoreUpdate,
  fetchRemoteVersionManifest,
  getDismissedUpdateKey,
  getNotifiedUpdateKey,
  isNativeAppPlatform,
  isUpdateNewer,
  openNativePlayStore,
  pickNewestCandidate,
  PLAY_STORE_URL,
  setDismissedUpdateKey,
  setNotifiedUpdateKey,
  startNativePlayStoreUpdate,
  subscribeWebServiceWorkerUpdates
} from './utils/appUpdater.js';
import { IncomingShareSheet } from './components/IncomingShareSheet.jsx';
import { isChatMuted } from './utils/chatPreferences.js';
import { launchConfetti } from './utils/confetti.js';
import { triggerHaptic } from './utils/haptics.js';
import './components/localSky.css';
import HeroCloudMovie from './components/HeroCloudMovie.jsx';
import { WeatherMovieContext, weatherMovieScene } from './utils/weatherMovie.js';
import { weatherPalette } from './utils/weatherPalette.js';
import { useLocalSky } from './utils/localSky.js';
import { useNativeChrome } from './utils/nativeChrome.js';
import { captureSafeError, recordScreenTransition, recordStartupReady } from './utils/monitoring.js';
import { warmPortraitWorker } from './workers/portraitWorkerClient.js';
import { useAppStore } from './store/useAppStore.js';
import { M3_SHARED_AXIS_X, M3_SPRING, M3_TOAST_MOTION } from './utils/androidMotion.js';
import { getNavigatorOnline } from './utils/network.js';
import { sanitizeImageUrl } from './utils/sanitizeUrl.js';
import { getGestureAxis } from './utils/gestureDirection.js';
import { normalizeNotificationTarget, NOTIFICATION_TABS, targetForPhotoActivity, targetForTyping } from './utils/notificationTargets.js';

const UpdateModal = lazy(() => import('./components/UpdateModal.jsx'));
const AlbumView = lazy(() => import('./components/AlbumView.jsx'));
const DailyCheckinView = lazy(() => import('./components/DailyCheckinView.jsx'));
const StudyTabView = lazy(() => import('./components/StudyTabView.jsx'));
const CoupleSpaceView = lazy(() => import('./components/CoupleSpaceView.jsx'));
const CameraCaptureModal = lazy(() => import('./components/CameraCaptureModal.jsx'));
const IdentityPickerModal = lazy(() => import('./components/IdentityPickerModal.jsx'));
const PermissionGateModal = lazy(() => import('./components/PermissionGateModal.jsx'));
const AlarmOverlayModal = lazy(() => import('./components/AlarmOverlayModal.jsx'));
const QuickTraySheet = lazy(() => import('./components/QuickTraySheet.jsx'));
const ProfileSettingsView = lazy(() => import('./components/ProfileSettingsView.jsx'));
import {
  hydrateIdentityFromVault,
  persistIdentityEverywhere,
  readIdentitySync
} from './utils/identityPersistence.js';
import { BUILT_IN_PORTRAITS } from './data/portraits.js';
import { BUILT_IN_WALLPAPERS, DEFAULT_WALLPAPER } from './data/themesAndWallpapers.js';
import { getIstStatus } from './utils/istTime.js';
import {
  cacheRemoteMedia,
  compressImageForCache,
  deletePortraitFromCache,
  loadCachedPortraits,
  loadImage,
  savePortraitToCache
} from './utils/imageCache.js';
import { isCloudinaryConfigured, uploadToCloudinary, destroyCloudinaryMedia } from './services/cloudinary.js';
import {
  attachAuthObserver,
  getFirebaseAuthCredentials,
  subscribeIdTokenChanges
} from './services/auth.js';
import {
  SyncEngine,
  NetworkMonitor,
  SyncStatusManager,
  MemoriesRepo,
  CheckinsRepo,
  LocalDatabase
} from './services/offline/index.js';
import {
  clearCoupleAlarm,
  clearPoisonedPartnerTelemetry,
  deleteFirestorePortrait,
  detectDeviceBindingFromState,
  fetchAppReleaseDoc,
  fetchRemoteLockHash,
  getCachedCheckins,
  getCachedCoupleState,
  getCachedPortraitsMeta,
  getCachedSpecialDates,
  getFirebaseRestConfig,
  isFirebaseConfigured,
  normalizeUsername,
  getCoupleAccess,
  subscribeCoupleAccess,
  verifyCoupleAccess,
  saveFirestorePortrait,
  subscribeAppRelease,
  subscribeCoupleState,
  subscribeDailyCheckins,
  subscribeFirestorePortraits,
  subscribeFirestoreStatus,
  subscribeSpecialDates,
  toggleFirestorePortraitLike,
  updatePartnerActivity,
  updatePartnerDeviceStatus,
  updatePartnerLocation,
  updatePartnerPresence,
  updateSharedWallpaper,
  sendCouplePing,
  sendAiFlirtNotification
} from './services/firestore.js';
import { generateAiCringeFlirtNotification, pickDeviceTriggerContext } from './services/groq.js';
import { primeAlarmAudio, startAlarmFeedback } from './utils/alarmAudio.js';
import { hasStoredPin, setLocalPinHash } from './utils/appLock.js';
import {
  formatDistanceLabel,
  formatOrdinal,
  getIstDateKey,
  getUpcomingOccasions,
  haversineDistanceKm
} from './utils/istTime.js';
import {
  checkMandatoryPermissions,
  clearTypingNotification,
  getNativeBackgroundSyncStatus,
  getNativeCurrentLocation,
  getNativeDeviceStatus,
  getNotificationsPref,
  openNativeAppSettings,
  requestIgnoreBatteryOptimization,
  requestLocationPermission,
  requestNotificationAccess,
  setNotificationsPref,
  showAlarmNotification,
  showAppUpdateNotification,
  showInstantNotification,
  showTypingNotification,
  stopNativeBackgroundService,
  syncNativeAuthTokens,
  syncNativeBackgroundService,
  subscribeToNotificationTaps,
  syncScheduledReminders,
  updateNativeWidget
} from './utils/notifications.js';
import { getTypingContextLabel, isTypingFresh } from './utils/typingIndicator.js';
import {
  isPoisonedPartnerEntry,
  isValidCoordinates,
  resolveSafePartnerLocation
} from './utils/locationOwnership.js';

const TABS = [
  { id: 'couple', label: 'Us', icon: 'heart' },
  { id: 'checkin', label: 'Daily', icon: 'camera' },
  { id: 'study', label: 'Study', icon: 'study' },
  { id: 'portrait', label: 'Album', icon: 'album' }
];

const FEATURED_PORTRAITS = BUILT_IN_PORTRAITS.map((photo) => ({
  ...photo,
  src: photo.file,
  img: null,
  isCustom: false,
  uploadedBy: 'featured'
}));

const TAB_SLIDE_VARIANTS = M3_SHARED_AXIS_X;

const ME_STORAGE_KEY = 'anvesha_active_partner_v1';
const PAIRED_ONCE_KEY = 'anvesha_paired_once_v1';
const PAIRED_CODE_KEY = 'anvesha_paired_code_v1';
const DEVICE_ID_STORAGE_KEY = 'anvesha_device_id_v1';
const THEME_STORAGE_KEY = 'anvesha_theme_pref_v2';
const WALLPAPER_STORAGE_KEY = 'anvesha_device_wallpaper_v1';
const BG_STYLE_STORAGE_KEY = 'anvesha_device_bg_style_v1';
const UNLOCK_SESSION_KEY = 'anvesha_unlock_session_v1';
const PROC_UNLOCKED_KEY = 'anvesha_proc_unlocked_v1';
const AUTO_LOCK_MINS_KEY = 'anvesha_auto_lock_mins_v1';
const LOCATION_PAUSED_KEY = 'anvesha_location_paused_v1';
const BG_SYNC_STORAGE_KEY = 'agnnu_bg_sync_enabled_v1';

const getSavedAutoLockMins = () => {
  try {
    const raw = localStorage.getItem(AUTO_LOCK_MINS_KEY);
    if (raw === null) return 1;
    const parsed = Number(raw);
    return [-1, 0, 1, 10, 30].includes(parsed) ? parsed : 1;
  } catch {
    return 1;
  }
};

const isSessionUnlocked = (autoLockMins) => {
  try {
    if (autoLockMins === 0) return true;
    // Cold restart (process killed / WebView recreated) always clears sessionStorage
    if (sessionStorage.getItem(PROC_UNLOCKED_KEY) !== '1') return false;
    const sess = JSON.parse(localStorage.getItem(UNLOCK_SESSION_KEY) || 'null');
    if (!sess || sess.manualLock) return false;
    if (!sess.unlockedAt) return false;
    if (autoLockMins < 0) return true;
    return Date.now() - sess.unlockedAt < autoLockMins * 60_000;
  } catch {
    return false;
  }
};

const writeUnlockSession = (unlockedAt, manualLock = false) => {
  try {
    localStorage.setItem(UNLOCK_SESSION_KEY, JSON.stringify({ unlockedAt, manualLock }));
    if (unlockedAt > 0 && !manualLock) {
      sessionStorage.setItem(PROC_UNLOCKED_KEY, '1');
    } else {
      sessionStorage.removeItem(PROC_UNLOCKED_KEY);
    }
  } catch {
    // Ignore
  }
};

const getOrCreateDeviceId = () => {
  const syncSnap = readIdentitySync();
  try {
    let id = syncSnap.deviceId || localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    }
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    persistIdentityEverywhere({
      me: syncSnap.me,
      pairedOnce: syncSnap.pairedOnce,
      pairingCode: syncSnap.pairingCode,
      deviceId: id
    });
    return id;
  } catch {
    return syncSnap.deviceId || 'dev-local';
  }
};

const getPlatformLabel = () => {
  if (typeof navigator === 'undefined') return 'Device';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone';
  return 'Laptop';
};

const getSystemPrefersDark = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const haptic = (ms = 8) => triggerHaptic(ms);

class TabErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    captureSafeError(error, { area: 'TabErrorBoundary' });
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <section className="relative z-10 flex h-full w-full items-center justify-center p-6 text-center text-[var(--text-primary)]">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-5 shadow-[var(--shadow-elevated)]">
            <h2 className="font-editorial m-0 text-[20px] font-medium italic">Something slipped</h2>
            <p className="m-0 mt-1.5 text-[12px] text-[var(--text-muted)]">
              {this.state.error?.message || 'Unable to render this view right now.'}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="mt-4 h-9 rounded-xl bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-ink)]"
            >
              Try again
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const swipeStartRef = useRef({ x: 0, y: 0 });
  const confettiFiredRef = useRef(null);
  const hiddenAtRef = useRef(0);
  const lastPingIdRef = useRef(null);
  const lastAiPushIdRef = useRef(null);
  const lastWhisperIdRef = useRef(null);
  const lastAlarmIdRef = useRef(null);
  const lastActivityIdRef = useRef(null);
  const lastPartnerOnlineRef = useRef(null);
  const lastWallpaperAtRef = useRef(0);
  const lastOnlineNotifyAtRef = useRef(0);
  const activityCooldownRef = useRef({});
  const lastTypingAtRef = useRef(null);
  const typingAlertActive = useRef(false);
  const lastTypingPushAtRef = useRef(0);
  const stopAlarmRef = useRef(null);
  const lastCheckinAtRef = useRef(0);
  const lastPhotoNotifAtRef = useRef(0);
  const activeTabRef = useRef('couple');
  const meRef = useRef('anuj');
  const lockedRoleRef = useRef(null);
  const recoveredRoleMismatchRef = useRef(false);
  const lastCleanupKeyRef = useRef('');
  const lastLocSentRef = useRef({ lat: 0, lng: 0, at: 0, role: null });
  const tabSwipeRef = useRef(null);
  const navPullRef = useRef(null);
  const tabOffset = useMotionValue(0);
  const reduceMotion = useReducedMotion();

  const [autoLockMins, setAutoLockMins] = useState(getSavedAutoLockMins);
  const [lockState, setLockState] = useState(() => ({
    checked: true,
    locked: !isSessionUnlocked(getSavedAutoLockMins()),
    mode: hasStoredPin() ? 'unlock' : 'setup'
  }));
  const [activeTab, setActiveTab] = useState('couple');
  const [tabDirection, setTabDirection] = useState(0);
  const [quickTrayOpen, setQuickTrayOpen] = useState(false);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [pendingNotification, setPendingNotification] = useState(null);
  const [notificationFocus, setNotificationFocus] = useState(null);
  const notificationSequence = useRef(0);
  const queueNotification = useCallback((value) => {
    const route = normalizeNotificationTarget(value);
    if (route) setPendingNotification({ ...route, token: ++notificationSequence.current });
  }, []);
  const [profileSettingsSection, setProfileSettingsSection] = useState(null);
  const openProfileSettings = useCallback((section) => {
    setProfileSettingsSection(section === 'notifications' || section === 'device' ? section : null);
    setProfileSettingsOpen(true);
  }, []);
  const [me, setMe] = useState(() => {
    const snap = readIdentitySync();
    return snap.me === 'anvesha' ? 'anvesha' : 'anuj';
  });
  const [coupleAccessState, setCoupleAccessState] = useState(getCoupleAccess);
  const lockedRole =
    coupleAccessState?.status === 'ready' &&
    (coupleAccessState.role === 'anuj' || coupleAccessState.role === 'anvesha')
      ? coupleAccessState.role
      : null;
  const effectiveMe = lockedRole || me;
  lockedRoleRef.current = lockedRole;
  activeTabRef.current = activeTab;
  meRef.current = effectiveMe;
  const [identityChosen, setIdentityChosen] = useState(() => {
    const snap = readIdentitySync();
    return Boolean(snap.pairedOnce || snap.me === 'anuj' || snap.me === 'anvesha');
  });
  const [identityVaultChecked, setIdentityVaultChecked] = useState(false);
  const [identityPickerOpen, setIdentityPickerOpen] = useState(false);
  const [deviceId] = useState(getOrCreateDeviceId);
  const [coupleState, setCoupleState] = useState(getCachedCoupleState);
  const coupleStateRef = useRef(coupleState);
  coupleStateRef.current = coupleState;
  const [themePref, setThemePref] = useState(() => {
    try {
      const legacy = localStorage.getItem('anvesha_theme_pref_v1');
      const saved = localStorage.getItem(THEME_STORAGE_KEY) || (legacy === 'system' ? 'weather' : legacy);
      return ['weather', 'system', 'dark', 'light', 'romance'].includes(saved) ? saved : 'weather';
    } catch {
      return 'weather';
    }
  });
  const [deviceWallpaper, setDeviceWallpaper] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WALLPAPER_STORAGE_KEY) || 'null');
      const isAllowedPreset = saved?.id && BUILT_IN_WALLPAPERS.some((w) => w.id === saved.id);
      return isAllowedPreset ? { id: saved.id, customUrl: null } : DEFAULT_WALLPAPER;
    } catch {
      return DEFAULT_WALLPAPER;
    }
  });
  const [bgStyle, setBgStyle] = useState(() => {
    try {
      return localStorage.getItem(BG_STYLE_STORAGE_KEY) === 'soft' ? 'soft' : 'crisp';
    } catch {
      return 'crisp';
    }
  });
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);
  const [specialDates, setSpecialDates] = useState(getCachedSpecialDates);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [notifEnabled, setNotifEnabled] = useState(() => getNotificationsPref());
  const [bgSyncEnabled, setBgSyncEnabled] = useState(() => {
    try {
      return localStorage.getItem(BG_SYNC_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [pingToast, setPingToast] = useState(null);
  const [partnerTyping, setPartnerTyping] = useState(null);
  const [incomingAlarm, setIncomingAlarm] = useState(null);
  const [remoteCheckins, setCheckins] = useState(getCachedCheckins);
  const [checkinsLoading, setCheckinsLoading] = useState(() => getCachedCheckins().length === 0);
  const [unreadCheckin, setUnreadCheckin] = useState(false);
  const [permStatus, setPermStatus] = useState({
    camera: 'prompt',
    location: 'prompt',
    locationBackground: 'prompt',
    notifications: 'prompt',
    alarms: 'prompt',
    battery: 'prompt'
  });
  const [permsChecked, setPermsChecked] = useState(false);

  const [isOnline, setIsOnline] = useState(getNavigatorOnline);
  const [offlinePromptMsg, setOfflinePromptMsg] = useState('');
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [usArrangeMode, setUsArrangeMode] = useState(false);

  const [portraits, setPortraits] = useState(FEATURED_PORTRAITS);
  const [portraitsLoading, setPortraitsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [portraitCamOpen, setPortraitCamOpen] = useState(false);
  const pendingCamCaptionRef = useRef('');
  const loadedImgsRef = useRef(new Map());
  const cacheDecodedImage = useCallback((url, img) => {
    if (!url || !img) return;
    if (loadedImgsRef.current.has(url)) loadedImgsRef.current.delete(url);
    while (loadedImgsRef.current.size >= 20) {
      const oldest = loadedImgsRef.current.keys().next().value;
      loadedImgsRef.current.delete(oldest);
    }
    loadedImgsRef.current.set(url, img);
  }, []);
  const [istStatus, setIstStatus] = useState(() => getIstStatus());

  const weatherTheme = themePref === 'weather';
  const sky = useLocalSky(weatherTheme, permStatus.location === 'granted' && lockState.checked && !lockState.locked, isOnline);
  const checkins = useMemo(() => includeAlbumDailyPhotos(remoteCheckins, portraits), [remoteCheckins, portraits]);
  const resolvedTheme = weatherTheme ? sky.theme : themePref === 'system' ? (systemDark ? 'dark' : 'light') : themePref;
  const palette = useMemo(() => weatherTheme ? weatherPalette(sky.condition, sky.theme) : null,
    [weatherTheme, sky.condition, sky.theme]);
  const { keyboardOpen } = useNativeChrome(resolvedTheme, palette?.['--surface-canvas']);

  // Record startup readiness without starting the Album worker on the lock screen.
  useEffect(() => {
    recordStartupReady();
  }, []);

  // Start AGNNU V5 Offline-First SyncEngine, Auth observer, & NetworkMonitor
  useEffect(() => {
    const unsubAuth = attachAuthObserver();
    const stopNet = NetworkMonitor.start();
    SyncEngine.start().catch(() => {});

    const unsubNet = NetworkMonitor.subscribe((snap) => {
      setIsOnline(snap.online);
      if (snap.online) setOfflineModalOpen(false);
    });

    const unsubFs = subscribeFirestoreStatus(() => {
      SyncStatusManager.refresh();
    });

    return () => {
      unsubAuth?.();
      stopNet?.();
      unsubNet?.();
      unsubFs?.();
      SyncEngine.stop();
    };
  }, []);

  // Keep coupleAccessState synchronized at all times so role enforcement & healing never lag
  useEffect(() => subscribeCoupleAccess(setCoupleAccessState), []);

  // Recover cloud access after reconnecting, pairing, or a server configuration change.
  useEffect(() => {
    if (lockState.locked || !isOnline) return undefined;
    const verify = () => verifyCoupleAccess().catch(() => {});
    const unsubscribe = subscribeCoupleAccess((access) => {
      setCoupleAccessState(access);
      SyncStatusManager.refresh();
      if (access.status === 'ready') SyncEngine.drainQueue();
    });
    verify();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && ['blocked', 'connecting'].includes(getCoupleAccess().status)) verify();
    }, 20_000);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [lockState.locked, isOnline]);

  const handleChangeTheme = (nextTheme) => {
    setThemePref(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore
    }
  };

  const handleChangeWallpaper = useCallback(
    (nextWallpaper) => {
      setDeviceWallpaper(nextWallpaper);
      lastWallpaperAtRef.current = Date.now();
      try {
        localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(nextWallpaper));
      } catch {
        // Ignore
      }
      if (nextWallpaper?.id && isOnline) {
        updateSharedWallpaper({
          id: nextWallpaper.id,
          customUrl: null,
          updatedBy: meRef.current
        }).catch(() => {});
      }
    },
    [isOnline]
  );

  const handleChangeBgStyle = (nextStyle) => {
    setBgStyle(nextStyle);
    try {
      localStorage.setItem(BG_STYLE_STORAGE_KEY, nextStyle);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    if (!palette) return;
    root.dataset.weatherPalette = sky.condition;
    for (const [token, value] of Object.entries(palette)) root.style.setProperty(token, value);
    return () => {
      delete root.dataset.weatherPalette;
      for (const token of Object.keys(palette)) root.style.removeProperty(token);
    };
  }, [resolvedTheme, palette, sky.condition]);

  const openIdentityPicker = useCallback(() => {
    setIdentityPickerOpen(true);
  }, []);

  const handleSelectIdentity = useCallback((nextMe, { pairingCode } = {}) => {
    const resolvedMe = lockedRoleRef.current || nextMe;
    setMe(resolvedMe);
    setIdentityChosen(true);
    setIdentityPickerOpen(false);
    persistIdentityEverywhere({
      me: resolvedMe,
      pairedOnce: true,
      pairingCode,
      deviceId
    });
    updatePartnerPresence(resolvedMe, {
      deviceId,
      platform: getPlatformLabel(),
      online: true,
      lastSeenAt: Date.now()
    }).catch(() => {});
  }, [deviceId]);

  // Recover identity / PIN from IndexedDB vault cleanly if WebView/PWA cache refreshed on update
  useEffect(() => {
    let alive = true;
    hydrateIdentityFromVault()
      .then(({ identity }) => {
        if (!alive) return;
        if (identity && (identity.me === 'anuj' || identity.me === 'anvesha')) {
          const resolvedMe = lockedRoleRef.current || identity.me;
          setMe(resolvedMe);
          setIdentityChosen(true);
          setIdentityPickerOpen(false);
        }
      })
      .finally(() => {
        if (alive) setIdentityVaultChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Warm one route at a time after unlock so parsing stays out of the startup frame.
  useEffect(() => {
    if (lockState.locked || !identityChosen) return undefined;
    const scheduleIdle = window.requestIdleCallback
      ? (fn) => window.requestIdleCallback(fn, { timeout: 1800 })
      : (fn) => window.setTimeout(fn, 450);
    const cancelIdle = window.cancelIdleCallback
      ? (id) => window.cancelIdleCallback(id)
      : (id) => window.clearTimeout(id);
    const routes = [
      () => import('./components/DailyCheckinView.jsx'),
      () => import('./components/AlbumView.jsx').then(() => warmPortraitWorker()),
      () => import('./components/StudyTabView.jsx'),
      () => import('./components/ProfileSettingsView.jsx')
    ];
    let idleId;
    let stopped = false;
    const warmNext = () => {
      if (stopped || !routes.length) return;
      idleId = scheduleIdle(() => routes.shift()().catch(() => {}).finally(warmNext));
    };
    warmNext();
    return () => {
      stopped = true;
      cancelIdle(idleId);
    };
  }, [lockState.locked, identityChosen]);

  // Auto-pair device when opened from an invite link (?u=username)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const uParam = new URLSearchParams(window.location.search).get('u');
    const clean = normalizeUsername(uParam || '');
    if (!clean) return;

    const profiles = coupleState?.profiles;
    const matchedId = ['anuj', 'anvesha'].find(
      (id) => normalizeUsername(profiles?.[id]?.username) === clean || id === clean
    );
    if (matchedId && (!lockedRole || matchedId === lockedRole)) {
      handleSelectIdentity(matchedId);
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignore
      }
    }
  }, [coupleState?.profiles, handleSelectIdentity, lockedRole]);

  // Auto-heal device identity to server-assigned role and purge any cross-profile telemetry leaks
  useEffect(() => {
    const activeRole = lockedRole || (coupleAccessState?.status === 'ready' ? me : null);
    if (!activeRole) return;
    const partnerOfActive = activeRole === 'anuj' ? 'anvesha' : 'anuj';
    const storedIdentity = readIdentitySync();
    const hadRoleMismatch = Boolean(
      lockedRole &&
      (me !== lockedRole || (storedIdentity.me && storedIdentity.me !== lockedRole))
    );

    if (hadRoleMismatch && lockedRole) {
      recoveredRoleMismatchRef.current = true;
      setMe(lockedRole);
      setIdentityChosen(true);
      setIdentityPickerOpen(false);
      persistIdentityEverywhere({
        me: lockedRole,
        pairedOnce: true,
        pairingCode: storedIdentity.pairingCode,
        deviceId
      });
      lastLocSentRef.current = { lat: 0, lng: 0, at: 0, role: null };
    }

    const pLoc = coupleState?.locations?.[partnerOfActive];
    const pPres = coupleState?.presence?.[partnerOfActive];
    const pDev = coupleState?.deviceStatus?.[partnerOfActive];
    const myUid = coupleAccessState?.uid || null;
    const hasPoisonedPartnerState =
      isPoisonedPartnerEntry(pPres, { myRole: activeRole, myDeviceId: deviceId, myUid }) ||
      isPoisonedPartnerEntry(pLoc, { myRole: activeRole, myDeviceId: deviceId, myUid }) ||
      isPoisonedPartnerEntry(pDev, { myRole: activeRole, myDeviceId: deviceId, myUid }) ||
      (recoveredRoleMismatchRef.current && (
        (pLoc && !pLoc.ownerRole && !pLoc.deviceId && !pLoc.uid) ||
        (pDev && !pDev.ownerRole && !pDev.deviceId && !pDev.uid)
      ));

    const cleanupKey = `${activeRole}:${recoveredRoleMismatchRef.current}:${pLoc?.updatedAt || 0}:${pPres?.lastSeenAt || 0}:${pDev?.updatedAt || 0}`;
    if ((hadRoleMismatch || hasPoisonedPartnerState) && lastCleanupKeyRef.current !== cleanupKey) {
      lastCleanupKeyRef.current = cleanupKey;
      clearPoisonedPartnerTelemetry(partnerOfActive, {
        myRole: activeRole,
        myDeviceId: deviceId,
        myUid,
        recoveredRoleMismatch: recoveredRoleMismatchRef.current
      }).catch(() => {});
    }
  }, [
    lockedRole,
    coupleAccessState?.status,
    coupleAccessState?.uid,
    me,
    deviceId,
    coupleState?.locations,
    coupleState?.presence,
    coupleState?.deviceStatus
  ]);

  // Prompt first-time device owner picker ONLY after vault + Firestore device binding checks confirm unpaired
  useEffect(() => {
    if (lockState.locked || identityChosen || !identityVaultChecked) return;
    if (lockedRole) {
      setMe(lockedRole);
      setIdentityChosen(true);
      setIdentityPickerOpen(false);
      persistIdentityEverywhere({
        me: lockedRole,
        pairedOnce: true,
        pairingCode: coupleState?.pairing?.code || '',
        deviceId
      });
      return;
    }
    const bound = detectDeviceBindingFromState(coupleState, deviceId);
    if (bound) {
      setMe(bound.me);
      setIdentityChosen(true);
      setIdentityPickerOpen(false);
      persistIdentityEverywhere({
        me: bound.me,
        pairedOnce: true,
        pairingCode: bound.pairingCode,
        deviceId
      });
      return;
    }
    setIdentityPickerOpen(true);
  }, [lockState.locked, identityChosen, identityVaultChecked, lockedRole, coupleState, deviceId]);

  const reportActivity = useCallback(
    (kind, label, destination) => {
      if (lockState.locked || !identityChosen || !isOnline || !kind || !label) return;
      const now = Date.now();
      const cooldownMs = kind.startsWith('viewed_') ? 8_000 : 25_000;
      if (now - (activityCooldownRef.current[kind] || 0) < cooldownMs) return;
      activityCooldownRef.current[kind] = now;
      updatePartnerActivity(meRef.current, { kind, label, destination }).catch(() => {});
    },
    [lockState.locked, identityChosen, isOnline]
  );

  // Live online/last-seen heartbeat + foreground activity notification
  useEffect(() => {
    if (lockState.locked || !identityChosen) return undefined;
    const sendHeartbeat = (online) => {
      updatePartnerPresence(effectiveMe, {
        deviceId,
        platform: getPlatformLabel(),
        online,
        lastSeenAt: Date.now()
      }).catch(() => {});
    };

    sendHeartbeat(true);
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(true);
      }
    }, 15000);

    const onVis = () => {
      const visible = document.visibilityState === 'visible';
      sendHeartbeat(visible);
    };
    const onOnline = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, [lockState.locked, identityChosen, effectiveMe, deviceId, reportActivity]);

  // Sync remote Firestore lock hash silently in background without ever gating the lock screen
  useEffect(() => {
    if (hasStoredPin()) return undefined;
    let alive = true;
    fetchRemoteLockHash()
      .then((remoteHash) => {
        if (alive && remoteHash) {
          setLocalPinHash(remoteHash);
          setLockState((prev) => (prev.locked ? { ...prev, mode: 'unlock' } : prev));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Enforce configured auto-lock timeout cleanly (-1 = lock whenever app hides/switches)
  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        if (autoLockMins === -1) {
          writeUnlockSession(0, false);
          setLockState((prev) => (prev.locked && prev.mode === 'unlock' ? prev : { checked: true, locked: true, mode: 'unlock' }));
        }
      } else if (document.visibilityState === 'visible') {
        const timeoutMs = autoLockMins > 0 ? autoLockMins * 60_000 : 0;
        const shouldLockNow =
          autoLockMins === -1 ||
          (timeoutMs > 0 && hiddenAtRef.current > 0 && Date.now() - hiddenAtRef.current >= timeoutMs);
        if (shouldLockNow) {
          writeUnlockSession(0, false);
          setLockState((prev) => (prev.locked && prev.mode === 'unlock' ? prev : { checked: true, locked: true, mode: 'unlock' }));
        }
        hiddenAtRef.current = 0;
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [autoLockMins]);

  // Keep persistent Firestore live listeners mounted once to eliminate tab-switch latency
  useEffect(() => {
    let checkinWarmTimer;
    const warmedCheckinUrls = new Set();
    const unsubCouple = subscribeCoupleState((next) => {
      setCoupleState(next);
      const bound = detectDeviceBindingFromState(next, deviceId);
      if (bound && !readIdentitySync().me && !lockedRoleRef.current) {
        setMe(bound.me);
        setIdentityChosen(true);
        setIdentityPickerOpen(false);
        persistIdentityEverywhere({
          me: bound.me,
          pairedOnce: true,
          pairingCode: bound.pairingCode,
          deviceId
        });
      }
      const wp = next?.wallpaper;
      if (
        wp?.id &&
        (wp.updatedAt || 0) > lastWallpaperAtRef.current &&
        BUILT_IN_WALLPAPERS.some((w) => w.id === wp.id)
      ) {
        lastWallpaperAtRef.current = wp.updatedAt || Date.now();
        const syncedWp = { id: wp.id, customUrl: null };
        setDeviceWallpaper((prev) => (prev?.id === syncedWp.id ? prev : syncedWp));
        try {
          localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(syncedWp));
        } catch {
          // Ignore
        }
      }

      const currentMe = meRef.current;
      const tKey = getIstDateKey();
      const arrivedQuestion = next?.customQuestions?.[tKey];
      if (arrivedQuestion) {
        const qToken = `${tKey}:${arrivedQuestion}`;
        try {
          if (localStorage.getItem('agnnu_notified_q_v1') !== qToken) {
            localStorage.setItem('agnnu_notified_q_v1', qToken);
          }
        } catch {
          // Ignore storage error
        }
      }

      const lp = next?.lastPing;
      if (lp?.id && lp.id !== lastPingIdRef.current) {
        lastPingIdRef.current = lp.id;
        if (lp.from !== currentMe && Date.now() - lp.at < 30_000) {
          let alreadyShown = false;
          try {
            const key = `agnnu_last_ping_id_v1:${currentMe}`;
            alreadyShown = localStorage.getItem(key) === lp.id;
            localStorage.setItem(key, lp.id);
          } catch {
            // The in-memory ID still deduplicates snapshots.
          }
          if (!alreadyShown) {
            setPingToast({
              ...lp,
              destination: lp.destination?.pingId === lp.id ? lp.destination : null
            });
            haptic(15);
            setTimeout(() => setPingToast((current) => current?.id === lp.id ? null : current), 4000);
          }
        }
      }

      const aiPush = next?.lastAiPush;
      if (aiPush?.id && aiPush.id !== lastAiPushIdRef.current) {
        const firstAiLoad = lastAiPushIdRef.current === null;
        lastAiPushIdRef.current = aiPush.id;
        if ((!firstAiLoad || aiPush.triggerReason === 'weather_care') && aiPush.from !== currentMe && Date.now() - (aiPush.at || 0) < 180_000) {
          let alreadyNotified = false;
          try {
            if (localStorage.getItem('agnnu_last_aipush_id_v1') === aiPush.id) {
              alreadyNotified = true;
            } else {
              localStorage.setItem('agnnu_last_aipush_id_v1', aiPush.id);
            }
          } catch {
            alreadyNotified = false;
          }
          if (!alreadyNotified && !isChatMuted()) {
            haptic(14);
            const weatherCare = aiPush.triggerReason === 'weather_care';
            const destination = { target: weatherCare ? 'checkin' : 'connection' };
            showInstantNotification(
              aiPush.title || `${aiPush.fromName || 'Partner'} 💘`,
              aiPush.body,
              destination
            );
            setPingToast({
              id: aiPush.id,
              from: aiPush.from,
              kind: weatherCare ? aiPush.body : `💘 ${aiPush.body}`,
              destination,
              at: aiPush.at
            });
            setTimeout(() => setPingToast(null), 5000);
          }
        }
      }

      const sw = next?.secretWhisper;
      if (sw?.id && sw.id !== lastWhisperIdRef.current) {
        const firstWhisperLoad = lastWhisperIdRef.current === null;
        lastWhisperIdRef.current = sw.id;
        const swTs = sw.at || sw.createdAt || 0;
        if (!firstWhisperLoad && sw.id !== 'w-default' && sw.from !== currentMe && Date.now() - swTs < 120_000) {
          if (!isChatMuted()) {
            const senderName = next?.profiles?.[sw.from]?.displayName || (sw.from === 'anuj' ? 'Anuj' : 'Anvesha');
            haptic(15);
            showInstantNotification(`${senderName} sent a message`, sw.text || '📷 Photo', { target: 'chat', itemId: sw.id });
            setPingToast({ id: sw.id, from: sw.from, kind: `💌 ${sw.text || '📷 Photo'}`, at: swTs, destination: { target: 'chat', itemId: sw.id } });
            setTimeout(() => setPingToast(null), 4500);
          }
        }
      }

      const alarm = next?.activeAlarm;
      if (!alarm) {
        if (stopAlarmRef.current) {
          stopAlarmRef.current();
          stopAlarmRef.current = null;
        }
        setIncomingAlarm(null);
      } else if (alarm.id !== lastAlarmIdRef.current) {
        const firstAlarmLoad = lastAlarmIdRef.current === null;
        lastAlarmIdRef.current = alarm.id;
        if (!firstAlarmLoad && alarm.from !== currentMe && Date.now() - (alarm.at || 0) < 120_000) {
          if (stopAlarmRef.current) stopAlarmRef.current();
          setIncomingAlarm(alarm);
          stopAlarmRef.current = startAlarmFeedback(alarm.mode || 'both');
          const senderName = next?.profiles?.[alarm.from]?.displayName || alarm.fromName || 'Partner';
          showAlarmNotification(`${senderName} is buzzing you`, alarm.message, alarm.mode || 'both', alarm.id);
        }
      }

      const partnerKey = currentMe === 'anuj' ? 'anvesha' : 'anuj';
      const partnerName = next?.profiles?.[partnerKey]?.displayName || (partnerKey === 'anuj' ? 'Anuj' : 'Anvesha');
      const partnerPres = next?.presence?.[partnerKey];
      const partnerOnlineNow =
        Boolean(partnerPres?.online) && Date.now() - (partnerPres?.lastSeenAt || 0) < 90_000;
      lastPartnerOnlineRef.current = partnerOnlineNow;

      const act = next?.lastActivity;
      if (act?.id && act.id !== lastActivityIdRef.current) {
        const firstActLoad = lastActivityIdRef.current === null;
        lastActivityIdRef.current = act.id;
        if (!firstActLoad && act.who !== currentMe && act.kind === 'sent_photo' && Date.now() - (act.at || 0) < 120_000) {
          const destination = targetForPhotoActivity(act);
          if (Date.now() - lastPhotoNotifAtRef.current > 8_000) {
            lastPhotoNotifAtRef.current = Date.now();
            showInstantNotification(`${partnerName} sent a photo 📸`, act.label || 'New photo', destination);
          }
          setPingToast({
            id: act.id,
            from: act.who,
            kind: act.label || 'sent a photo 📸',
            at: act.at,
            destination
          });
          setTimeout(() => setPingToast(null), 3500);
        }
      }

      const pt = next?.typing?.[partnerKey];
      const firstTypingLoad = lastTypingAtRef.current === null;
      if (isTypingFresh(pt)) {
        const isNewEvent = pt.at !== lastTypingAtRef.current;
        lastTypingAtRef.current = pt.at;
        typingAlertActive.current = true;
        if (isNewEvent) setPartnerTyping({ who: partnerKey, target: pt.target, at: pt.at });
        if (!firstTypingLoad && isNewEvent && !isChatMuted() && Date.now() - lastTypingPushAtRef.current >= 10_000) {
          lastTypingPushAtRef.current = Date.now();
          haptic(6);
          showTypingNotification(partnerName, getTypingContextLabel(pt.target), targetForTyping(pt.target));
        }
      } else {
        if (firstTypingLoad) lastTypingAtRef.current = 0;
        if (typingAlertActive.current) {
          typingAlertActive.current = false;
          setPartnerTyping(null);
          clearTypingNotification();
        }
      }
    });

    const unsubCheckins = subscribeDailyCheckins((days) => {
      setCheckins(days);
      setCheckinsLoading(false);
      clearTimeout(checkinWarmTimer);
      checkinWarmTimer = setTimeout(() => {
        if (warmedCheckinUrls.size >= 24) warmedCheckinUrls.clear();
        const latest = days[0];
        for (const slot of ['morning', 'evening']) {
          for (const who of ['anuj', 'anvesha']) {
            const url = latest?.[slot]?.[who]?.imageUrl;
            if (!url || warmedCheckinUrls.has(url)) continue;
            warmedCheckinUrls.add(url);
            cacheRemoteMedia(url).catch(() => warmedCheckinUrls.delete(url));
          }
        }
      }, 1800);

      const currentMe = meRef.current;
      const partner = currentMe === 'anuj' ? 'anvesha' : 'anuj';
      const partnerName = partner === 'anuj' ? 'Anuj' : 'Anvesha';
      const todayKey = getIstDateKey();
      const todayDoc = days.find((d) => d.dateKey === todayKey);
      const morningAt = todayDoc?.morning?.[partner]?.at || 0;
      const eveningAt = todayDoc?.evening?.[partner]?.at || 0;
      const latestAt = Math.max(morningAt, eveningAt);

      if (lastCheckinAtRef.current === 0) {
        lastCheckinAtRef.current = latestAt || Date.now();
      } else if (latestAt > lastCheckinAtRef.current) {
        lastCheckinAtRef.current = latestAt;
        const slot = morningAt >= eveningAt ? 'morning' : 'evening';
        const slotLabel = slot === 'morning' ? 'Morning photo' : 'Evening photo';
        const destination = { target: 'checkin', slot, dateKey: todayKey };
        if (activeTabRef.current !== 'checkin') setUnreadCheckin(true);
        setPingToast({
          id: `checkin-${latestAt}`,
          from: partner,
          kind: `sent ${slotLabel} 📸`,
          at: latestAt,
          destination
        });
        haptic(15);
        if (Date.now() - lastPhotoNotifAtRef.current > 8_000) {
          lastPhotoNotifAtRef.current = Date.now();
          showInstantNotification(`${partnerName} sent a photo 📸`, slotLabel, destination);
        }
        setTimeout(() => setPingToast(null), 4000);
      }
    });

    const unsubDates = subscribeSpecialDates((dates) => {
      setSpecialDates(dates);
    });

    return () => {
      clearTimeout(checkinWarmTimer);
      unsubCouple?.();
      unsubCheckins?.();
      unsubDates?.();
    };
  }, []);

  // Device-aware automatic AI Hinglish/English flirty notification trigger (rate-limited to >=45 min to avoid clutter)
  useEffect(() => {
    if (lockState.locked || !identityChosen || !isOnline || !notifEnabled) return undefined;
    let alive = true;

    const maybeSendDeviceAwareAiPush = async () => {
      if (!alive || !navigator.onLine || isChatMuted()) return;
      const now = Date.now();
      const AUTO_PUSH_KEY = 'agnnu_auto_ai_push_at_v1';
      let lastAutoAt = 0;
      try {
        lastAutoAt = Number(localStorage.getItem(AUTO_PUSH_KEY) || 0);
      } catch {
        lastAutoAt = 0;
      }
      if (now - lastAutoAt < 45 * 60_000) return;

      const cur = coupleStateRef.current || {};
      const currentMe = meRef.current === 'anvesha' ? 'anvesha' : 'anuj';
      const partnerKey = currentMe === 'anuj' ? 'anvesha' : 'anuj';
      const myLastPushAt = cur?.lastAiPush?.from === currentMe ? (cur.lastAiPush.at || 0) : 0;
      if (now - myLastPushAt < 35 * 60_000) return;

      const myDevice = cur?.deviceStatus?.[currentMe] || null;
      const partnerDevice = cur?.deviceStatus?.[partnerKey] || null;
      const myLoc = cur?.locations?.[currentMe];
      const partnerLoc = resolveSafePartnerLocation(cur?.locations?.[partnerKey], {
        myRole: currentMe,
        myDeviceId: deviceId,
        myUid: coupleAccessState?.uid || null
      });
      const distanceKm = (isValidCoordinates(myLoc) && partnerLoc)
        ? haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng)
        : null;
      const period = getIstStatus()?.greeting?.period || 'evening';
      const trigger = pickDeviceTriggerContext({ partnerDevice, myDevice, period, distanceKm });

      // Only send automatically on meaningful device/time signals or after >3h quiet
      const quietLongEnough = !cur?.lastAiPush?.at || (now - cur.lastAiPush.at > 3 * 3600_000);
      if (trigger.reason === 'flirty_general' && !quietLongEnough) return;

      try {
        localStorage.setItem(AUTO_PUSH_KEY, String(now));
      } catch {
        // Ignore storage error
      }

      const myName = cur?.profiles?.[currentMe]?.displayName || (currentMe === 'anuj' ? 'Anuj' : 'Anvesha');
      const partnerName = cur?.profiles?.[partnerKey]?.displayName || (partnerKey === 'anuj' ? 'Anuj' : 'Anvesha');
      const partnerMood = cur?.moods?.[partnerKey] || '';

      const generated = await generateAiCringeFlirtNotification({
        senderRole: currentMe,
        senderName: myName,
        partnerName,
        senderDevice: myDevice,
        partnerDevice,
        period,
        distanceKm,
        partnerMood
      }).catch(() => null);

      if (!alive || !generated?.body) return;
      await sendAiFlirtNotification({
        from: currentMe,
        fromName: myName,
        title: generated.title,
        body: generated.body,
        triggerReason: generated.triggerReason
      }).catch(() => {});
    };

    const initialTimer = setTimeout(maybeSendDeviceAwareAiPush, 12_000);
    const intervalId = setInterval(maybeSendDeviceAwareAiPush, 12 * 60_000);
    return () => {
      alive = false;
      clearTimeout(initialTimer);
      clearInterval(intervalId);
    };
  }, [lockState.locked, identityChosen, isOnline, notifEnabled]);

  useEffect(() => {
    if (!partnerTyping) return undefined;
    const id = setInterval(() => {
      if (!isTypingFresh(partnerTyping)) {
        typingAlertActive.current = false;
        setPartnerTyping(null);
        clearTypingNotification();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [partnerTyping]);

  const pushCoordinates = useCallback((rawLat, rawLng, updatedAt = Date.now(), force = false) => {
    const lat = Number(Number(rawLat).toFixed(5));
    const lng = Number(Number(rawLng).toFixed(5));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
    const now = updatedAt || Date.now();
    const access = getCoupleAccess();
    if (isFirebaseConfigured() && access.status !== 'ready') return;
    const targetRole =
      access.status === 'ready' && (access.role === 'anuj' || access.role === 'anvesha')
        ? access.role
        : meRef.current;
    const prev = lastLocSentRef.current;
    const movedKm = prev.at ? haversineDistanceKm(prev.lat, prev.lng, lat, lng) : 999;
    if (!force && prev.at && prev.role === targetRole && movedKm < 0.025 && Date.now() - prev.at < 25_000) return;
    lastLocSentRef.current = { lat, lng, at: Date.now(), role: targetRole };
    updatePartnerLocation(targetRole, {
      lat,
      lng,
      updatedAt: now,
      deviceId,
      ownerRole: targetRole,
      ...(access.uid ? { uid: access.uid } : {})
    }).catch(() => {});
  }, [deviceId]);

  const syncCurrentLocationOnce = useCallback(async (force = false) => {
    const res = await getNativeCurrentLocation(Boolean(force));
    if (res?.granted && typeof res.lat === 'number' && typeof res.lng === 'number') {
      setLocationError('');
      pushCoordinates(res.lat, res.lng, res.updatedAt || Date.now(), force);
      return true;
    }
    return false;
  }, [pushCoordinates]);

  // Check mandatory permissions (Camera, Location, Notifications) and auto-enable GPS & alerts
  const refreshPermissions = useCallback(async () => {
    const next = await checkMandatoryPermissions();
    setPermStatus(next);
    setPermsChecked(true);
    if (next.location === 'granted') {
      let paused = false;
      try {
        paused = localStorage.getItem(LOCATION_PAUSED_KEY) === '1';
      } catch {
        paused = false;
      }
      if (!paused) {
        setSharingLocation(true);
        setLocationError('');
        syncCurrentLocationOnce(false);
      }
    } else if (next.location === 'denied') {
      setSharingLocation(false);
    }
    if (next.notifications === 'granted') setNotifEnabled(true);
    return next;
  }, [syncCurrentLocationOnce]);

  useEffect(() => {
    if (!lockState.locked && identityChosen) {
      refreshPermissions();
    }
  }, [lockState.locked, identityChosen, refreshPermissions]);

  useEffect(() => {
    const refreshIfUnlocked = () => {
      if (!lockState.locked && identityChosen) {
        refreshPermissions();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshIfUnlocked();
      }
    };
    window.addEventListener('focus', refreshIfUnlocked);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refreshIfUnlocked);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lockState.locked, identityChosen, refreshPermissions]);

  // Live GPS location watcher + native bridge sync automatically when allowed
  useEffect(() => {
    if (!sharingLocation) return undefined;

    setLocationError('');
    syncCurrentLocationOnce(true);

    const pollId = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncCurrentLocationOnce(false);
      }
    }, 35_000);

    let watchId = null;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setLocationError('');
          pushCoordinates(pos.coords.latitude, pos.coords.longitude, Date.now(), false);
        },
        (err) => {
          if (err?.code === 1 && !isNativeAppPlatform()) {
            setLocationError('Location permission blocked in browser');
          }
        },
        { enableHighAccuracy: false, maximumAge: 45_000, timeout: 25_000 }
      );
    }

    return () => {
      clearInterval(pollId);
      if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [sharingLocation, effectiveMe, pushCoordinates, syncCurrentLocationOnce]);

  // Keep native scheduled daily Morning/Night & Special Occasion alarms synced
  useEffect(() => {
    if (!notifEnabled) return;
    const occasions = getUpcomingOccasions(specialDates);
    syncScheduledReminders(occasions);
  }, [notifEnabled, specialDates]);

  // Keep Android native background service + Firebase tokens synced for real-time GPS & partner notifications
  useEffect(() => {
    if (lockState.locked || !identityChosen) return undefined;
    if (!bgSyncEnabled) {
      stopNativeBackgroundService();
      return undefined;
    }
    const restCfg = getFirebaseRestConfig();
    if (!restCfg.projectId || !restCfg.apiKey) return undefined;
    let alive = true;
    const partnerId = effectiveMe === 'anuj' ? 'anvesha' : 'anuj';
    const partnerName =
      coupleState?.profiles?.[partnerId]?.displayName || (partnerId === 'anvesha' ? 'Anvesha' : 'Anuj');

    getFirebaseAuthCredentials(false).then((creds) => {
      if (!alive) return;
      syncNativeBackgroundService({
        projectId: restCfg.projectId,
        apiKey: restCfg.apiKey,
        me: effectiveMe,
        ownerRole: lockedRole || '',
        deviceId,
        partnerId,
        partnerName,
        sharingLocation: permStatus.location === 'granted' ? sharingLocation : false,
        enabled: true,
        ...creds
      });
    });

    const unsubToken = subscribeIdTokenChanges((creds) => {
      syncNativeAuthTokens(creds);
    });

    return () => {
      alive = false;
      unsubToken?.();
    };
  }, [
    lockState.locked,
    identityChosen,
    bgSyncEnabled,
    effectiveMe,
    lockedRole,
    deviceId,
    coupleState?.profiles,
    sharingLocation,
    permStatus.location,
    permStatus.locationBackground,
    permStatus.battery
  ]);

  // Push local phone status (sound/vibrate/silent, DND, flight mode, battery & health, network) to Firestore
  useEffect(() => {
    if (lockState.locked || !identityChosen) return undefined;
    let alive = true;
    const isNative = isNativeAppPlatform();

    const syncLocalStatus = async () => {
      try {
        if (isNative) {
          const st = await getNativeDeviceStatus();
          if (!alive || !st) return;
          await updatePartnerDeviceStatus(effectiveMe, {
            ringerMode: st.ringerMode || 'normal',
            dndActive: Boolean(st.dndActive),
            airplaneMode: Boolean(st.airplaneMode),
            batteryPct: typeof st.batteryPct === 'number' ? st.batteryPct : null,
            batteryHealth: st.batteryHealth || 'good',
            charging: Boolean(st.charging),
            network: st.network || 'online',
            powerState: 'on',
            platform: 'Android',
            deviceId,
            updatedAt: Date.now()
          });
          return;
        }

        // On Web/PWA: update battery % & reachability without clobbering active Android sound/flight telemetry
        let batteryPct = null;
        let charging = false;
        if (typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
          try {
            const bat = await navigator.getBattery();
            if (typeof bat?.level === 'number') {
              batteryPct = Math.round(bat.level * 100);
            }
            charging = Boolean(bat?.charging);
          } catch {
            // Ignore restricted battery API
          }
        }
        if (!alive) return;
        const prevMine = coupleStateRef.current?.deviceStatus?.[effectiveMe] || {};
        const recentAndroid =
          prevMine?.platform === 'Android' &&
          Date.now() - (prevMine?.updatedAt || 0) < 300_000;
        if (recentAndroid) return;

        await updatePartnerDeviceStatus(effectiveMe, {
          ringerMode: prevMine?.ringerMode || 'normal',
          dndActive: Boolean(prevMine?.dndActive),
          airplaneMode: Boolean(prevMine?.airplaneMode),
          batteryPct: batteryPct ?? prevMine?.batteryPct ?? null,
          batteryHealth: prevMine?.batteryHealth || (batteryPct !== null ? 'good' : ''),
          charging: batteryPct !== null ? charging : Boolean(prevMine?.charging),
          network: navigator.onLine ? 'wifi' : 'offline',
          powerState: 'on',
          platform: 'Web',
          deviceId,
          updatedAt: Date.now()
        });
      } catch {
        // Ignore transient status sync error
      }
    };
    syncLocalStatus();
    let webBatteryObj = null;
    if (!isNative && typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
      navigator
        .getBattery()
        .then((bat) => {
          if (!alive || !bat) return;
          webBatteryObj = bat;
          bat.addEventListener?.('chargingchange', syncLocalStatus);
          bat.addEventListener?.('levelchange', syncLocalStatus);
        })
        .catch(() => {});
    }
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') syncLocalStatus();
    }, isNative ? 10_000 : 25_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncLocalStatus();
    };
    window.addEventListener('focus', syncLocalStatus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', syncLocalStatus);
      document.removeEventListener('visibilitychange', onVis);
      webBatteryObj?.removeEventListener?.('chargingchange', syncLocalStatus);
      webBatteryObj?.removeEventListener?.('levelchange', syncLocalStatus);
    };
  }, [lockState.locked, identityChosen, effectiveMe, deviceId]);

  const requireInternetFor = useCallback((featureText = 'use this online feature') => {
    setOfflinePromptMsg(`You have to turn on your internet to ${featureText}.`);
    setOfflineModalOpen(true);
  }, []);

  const handleRetryInternet = useCallback(async () => {
    const ok = await NetworkMonitor.verifyConnectivity();
    if (ok) {
      setOfflineModalOpen(false);
      SyncEngine.manualRetry({ forceVerify: false });
    }
    return ok;
  }, []);

  const surfaceAvailableUpdate = useCallback((nextInfo, { manual = false } = {}) => {
    if (!isNativeAppPlatform()) return false;
    if (!isUpdateNewer(nextInfo)) return false;
    const key = `${nextInfo.version || 'play'}-${nextInfo.build || '0'}`;
    setAvailableUpdate((prev) => ({ ...(prev || {}), ...nextInfo }));
    if (getNotifiedUpdateKey() !== key) {
      setNotifiedUpdateKey(key);
      showAppUpdateNotification(nextInfo.version, nextInfo.build, nextInfo.notes).catch(() => {});
    }
    if (manual || getDismissedUpdateKey() !== key) {
      setUpdateModalOpen(true);
    }
    return true;
  }, []);

  const fetchLatestUpdateCandidate = useCallback(async () => {
    const [manifest, releaseDoc, playInfo] = await Promise.all([
      fetchRemoteVersionManifest(),
      fetchAppReleaseDoc(),
      checkNativePlayStoreUpdate()
    ]);
    const playCandidate = playInfo?.available
      ? {
          version: '',
          build: playInfo.availableVersionCode || undefined,
          notes: 'A new update is ready on Google Play.',
          playUrl: PLAY_STORE_URL,
          source: 'play-store'
        }
      : null;
    return pickNewestCandidate([manifest, releaseDoc, playCandidate]);
  }, []);

  useEffect(() => {
    if (!isNativeAppPlatform() || !isOnline) return undefined;
    let cancelled = false;
    fetchLatestUpdateCandidate()
      .then((candidate) => {
        if (!cancelled && candidate) {
          surfaceAvailableUpdate(candidate);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fetchLatestUpdateCandidate, isOnline, surfaceAvailableUpdate]);

  const checkForUpdates = useCallback(
    async ({ manual = false } = {}) => {
      if (!isNativeAppPlatform()) {
        return { available: false, info: null };
      }
      const candidate = await fetchLatestUpdateCandidate();
      if (manual) {
        const started = await startNativePlayStoreUpdate();
        if (started?.started) {
          return { available: true, info: candidate };
        }
      }
      if (candidate && surfaceAvailableUpdate(candidate, { manual })) {
        return { available: true, info: candidate };
      }
      if (availableUpdate && isUpdateNewer(availableUpdate)) {
        if (manual) setUpdateModalOpen(true);
        return { available: true, info: availableUpdate };
      }
      return { available: false, info: candidate };
    },
    [availableUpdate, fetchLatestUpdateCandidate, surfaceAvailableUpdate]
  );

  // Check Play Store updates ONLY inside the native Android app; on web, keep SW fresh silently.
  useEffect(() => {
    let alive = true;
    if (!isNativeAppPlatform()) {
      const unsubSw = subscribeWebServiceWorkerUpdates((registration) => {
        if (registration?.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      });
      return () => {
        alive = false;
        unsubSw?.();
      };
    }

    const unsubRelease = subscribeAppRelease((release) => {
      if (!alive || !release) return;
      surfaceAvailableUpdate(release);
    });

    checkNativePlayStoreUpdate().then((playInfo) => {
      if (!alive || !playInfo?.available) return;
      const playCandidate = {
        version: availableUpdate?.version || '',
        build: playInfo.availableVersionCode || undefined,
        notes: availableUpdate?.notes || 'A new update is ready on Google Play.',
        playUrl: PLAY_STORE_URL,
        source: 'play-store'
      };
      surfaceAvailableUpdate(playCandidate);
    });

    return () => {
      alive = false;
      unsubRelease?.();
    };
  }, [surfaceAvailableUpdate]);

  const handleApplyUpdate = useCallback(async () => {
    if (!isNativeAppPlatform()) return;
    const nativeStarted = await startNativePlayStoreUpdate();
    if (nativeStarted?.started) return;
    const openedNative = await openNativePlayStore();
    if (openedNative) return;
    const targetUrl = availableUpdate?.playUrl || PLAY_STORE_URL;
    if (targetUrl && typeof window !== 'undefined') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  }, [availableUpdate]);

  const handleDismissUpdate = useCallback(() => {
    setUpdateModalOpen(false);
    if (availableUpdate) {
      setDismissedUpdateKey(`${availableUpdate.version || 'play'}-${availableUpdate.build || '0'}`);
    }
  }, [availableUpdate]);

  // Load portraits progressively (never blocking initial render or waiting on all remote images)
  useEffect(() => {
    let alive = true;
    let unsubPortraits = () => {};
    let generation = 0;

    const syncMergedPortraits = async (remoteRaw) => {
      const request = ++generation;
      const localRaw = await loadCachedPortraits().catch(() => []);
      const mergedMap = new Map();
      for (const item of localRaw) {
        mergedMap.set(item.id, { ...item, sourceUrl: item.src });
      }
      for (const item of remoteRaw) {
        const prev = mergedMap.get(item.id) || {};
        mergedMap.set(item.id, { ...prev, ...item, sourceUrl: item.imageUrl || prev.src });
      }

      const customEntries = Array.from(mergedMap.values()).sort(
        (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
      );

      const customPortraits = customEntries
        .filter((item) => Boolean(item.sourceUrl))
        .map((item) => ({
          id: item.id,
          label: item.label || 'Saved Memory',
          caption: item.caption || '',
          uploadedBy: item.uploadedBy || 'anuj',
          liked: Boolean(item.liked),
          createdAt: item.createdAt || 0,
          dailyDateKey: item.dailyDateKey,
          dailySlot: item.dailySlot,
          width: Number(item.width) || null,
          height: Number(item.height) || null,
          bytes: Number(item.bytes) || null,
          filterLabel: item.filterLabel || '',
          src: item.sourceUrl,
          cloudinaryPublicId: item.cloudinaryPublicId || null,
          img: loadedImgsRef.current.get(item.sourceUrl) || null,
          isCustom: true,
          focal: item.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        }));

      if (!alive || request !== generation) return;
      const mergedList = [...FEATURED_PORTRAITS, ...customPortraits];
      setPortraits(mergedList);
      setPortraitsLoading(false);
    };

    // Paint cached portrait metadata synchronously on first frame before IndexedDB + cloud sync finish
    const cachedRemoteMeta = getCachedPortraitsMeta();
    if (cachedRemoteMeta.length) {
      const quickCustom = cachedRemoteMeta
        .filter((item) => Boolean(item?.imageUrl || item?.src))
        .map((item) => ({
          id: item.id,
          label: item.label || 'Saved Memory',
          caption: item.caption || '',
          uploadedBy: item.uploadedBy || 'anuj',
          liked: Boolean(item.liked),
          createdAt: item.createdAt || 0,
          dailyDateKey: item.dailyDateKey,
          dailySlot: item.dailySlot,
          width: Number(item.width) || null,
          height: Number(item.height) || null,
          bytes: Number(item.bytes) || null,
          filterLabel: item.filterLabel || '',
          src: item.imageUrl || item.src,
          cloudinaryPublicId: item.cloudinaryPublicId || null,
          img: null,
          isCustom: true,
          focal: item.focal || { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        }));
      setPortraits([...FEATURED_PORTRAITS, ...quickCustom]);
    }
    syncMergedPortraits(cachedRemoteMeta).then(() => {
      if (!alive) return;
      unsubPortraits = subscribeFirestorePortraits(syncMergedPortraits);
    });

    return () => {
      alive = false;
      unsubPortraits?.();
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const next = getIstStatus();
      setIstStatus((prev) => {
        if (
          prev.dateKey === next.dateKey &&
          prev.dayLabel === next.dayLabel &&
          prev.greeting?.title === next.greeting?.title &&
          prev.milestone?.key === next.milestone?.key
        ) {
          return prev;
        }
        return next;
      });
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const m = istStatus.milestone;
    if (!lockState.locked && m && confettiFiredRef.current !== m.key) {
      confettiFiredRef.current = m.key;
      launchConfetti({
        particleCount: 45,
        spread: 65,
        origin: { y: 0.25 },
        colors: ['#eab6aa', '#ffffff', '#f48fb1', '#ffd6cc']
      });
    }
  }, [istStatus.milestone, lockState.locked]);

  const partnerKey = effectiveMe === 'anuj' ? 'anvesha' : 'anuj';
  const partnerMood = coupleState?.moods?.[partnerKey] || '';
  const rawPartnerPresence = coupleState?.presence?.[partnerKey] || null;
  const partnerPresence = isPoisonedPartnerEntry(rawPartnerPresence, {
    myRole: effectiveMe,
    myDeviceId: deviceId,
    myUid: coupleAccessState?.uid || null
  })
    ? null
    : rawPartnerPresence;
  const myLoc = coupleState?.locations?.[effectiveMe];
  const partnerLoc = resolveSafePartnerLocation(coupleState?.locations?.[partnerKey], {
    myRole: effectiveMe,
    myDeviceId: deviceId,
    myUid: coupleAccessState?.uid || null
  });
  const liveDistanceText = (isValidCoordinates(myLoc) && partnerLoc)
    ? formatDistanceLabel(haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng))
    : null;

  useEffect(() => {
    if (!isNativeAppPlatform()) return;
    const pName =
      coupleState?.profiles?.[partnerKey]?.displayName ||
      (partnerKey === 'anvesha' ? 'Anvesha' : 'Anuj');
    const rawPDev = coupleState?.deviceStatus?.[partnerKey] || null;
    const pDev = isPoisonedPartnerEntry(rawPDev, {
      myRole: effectiveMe,
      myDeviceId: deviceId,
      myUid: coupleAccessState?.uid || null
    })
      ? null
      : rawPDev;
    const pOnline =
      Boolean(partnerPresence?.online) && Date.now() - (partnerPresence?.lastSeenAt || 0) < 90_000;
    const sw = coupleState?.secretWhisper;
    const validWhisper = sw?.id && sw.id !== 'w-default' && sw?.text ? sw : null;
    const wSender = validWhisper
      ? coupleState?.profiles?.[validWhisper.from]?.displayName ||
        (validWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha')
      : '';

    const customPortraits = (Array.isArray(portraits) ? portraits : [])
      .filter((p) => p?.isCustom && p?.src)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const latestPhoto = customPortraits[0] || (Array.isArray(portraits) ? portraits[0] : null);

    const todayCheckinDoc = checkins.find((c) => c?.dateKey === getIstDateKey());
    const photoCount = Number(Boolean(getDailyPhoto(todayCheckinDoc, effectiveMe))) +
      Number(Boolean(getDailyPhoto(todayCheckinDoc, partnerKey)));
    const dailyStatusLine = `${photoCount} of 2 daily photos shared`;

    const upcomingList = getUpcomingOccasions(specialDates);
    const nextOcc = upcomingList[0] || null;
    const nextEventLabel = nextOcc
      ? `${nextOcc.emoji || '💝'} ${nextOcc.isToday ? 'Today' : nextOcc.countdown}`
      : '';

    updateNativeWidget({
      partnerName: pName,
      dayLabel: `Day ${formatOrdinal(istStatus?.days || 0)}`,
      partnerOnline: pOnline,
      partnerLastSeenAt: partnerPresence?.lastSeenAt || pDev?.updatedAt || 0,
      batteryPct: typeof pDev?.batteryPct === 'number' ? pDev.batteryPct : -1,
      charging: Boolean(pDev?.charging),
      ringerMode: pDev?.ringerMode || '',
      dndActive: Boolean(pDev?.dndActive),
      mood: partnerMood || 'Happy 😊',
      distanceLabel: liveDistanceText ? liveDistanceText.replace(' apart', '') : '',
      dailyStatusLine,
      nextEventLabel,
      whisperText: validWhisper?.text || '',
      whisperSender: wSender,
      whisperAt: validWhisper ? validWhisper.at || validWhisper.createdAt || 0 : 0,
      albumImageUrl: latestPhoto?.src || '',
      albumLabel: latestPhoto?.label || 'Our Album'
    });
  }, [coupleState, partnerKey, effectiveMe, deviceId, coupleAccessState?.uid, partnerMood, partnerPresence, liveDistanceText, istStatus?.days, portraits, checkins, specialDates]);

  useEffect(() => {
    const widgetDestinations = { portrait: 'album', checkin: 'checkin', chat: 'chat', couple: 'connection' };
    const openWidgetTarget = (target) => {
      if (Object.hasOwn(widgetDestinations, target)) queueNotification({ target: widgetDestinations[target] });
    };
    const resolveWidgetTarget = (fallback) => {
      const consume = window.Capacitor?.Plugins?.AppPermissions?.consumePendingWidgetTarget;
      if (isNativeAppPlatform() && consume) {
        consume().then((result) => openWidgetTarget(result?.target || fallback)).catch(() => openWidgetTarget(fallback));
      } else {
        openWidgetTarget(fallback);
      }
      delete window.__agnnuPendingWidgetTarget;
    };
    const stop = subscribeToNotificationTaps(queueNotification);
    resolveWidgetTarget(window.__agnnuPendingWidgetTarget);
    const onWidgetEvent = (event) => resolveWidgetTarget(event.detail);
    window.addEventListener('agnnu:widget-action', onWidgetEvent);
    return () => {
      stop();
      window.removeEventListener('agnnu:widget-action', onWidgetEvent);
    };
  }, [queueNotification]);

  const handleRequestLocationPermission = useCallback(async () => {
    haptic(8);
    setLocationError('');
    if (permStatus.location === 'denied' && isNativeAppPlatform()) {
      await openNativeAppSettings();
      return;
    }
    const status = await requestLocationPermission();
    try { localStorage.removeItem(LOCATION_PAUSED_KEY); } catch { /* Ignore */ }
    await refreshPermissions();
    if (status === 'granted') {
      setSharingLocation(true);
      await syncCurrentLocationOnce(true);
    } else if (status === 'denied') {
      setLocationError('Allow Location in phone settings');
    }
  }, [permStatus.location, refreshPermissions, syncCurrentLocationOnce, haptic]);

  const handleToggleLocation = async () => {
    haptic(8);
    setLocationError('');
    if (permStatus.location !== 'granted') {
      await handleRequestLocationPermission();
      return;
    }
    const next = !sharingLocation;
    try {
      if (next) localStorage.removeItem(LOCATION_PAUSED_KEY);
      else localStorage.setItem(LOCATION_PAUSED_KEY, '1');
    } catch {
      // Ignore storage error
    }
    setSharingLocation(next);
    if (next) {
      await syncCurrentLocationOnce(true);
    }
  };

  const handleToggleNotif = async () => {
    haptic(8);
    if (notifEnabled) {
      setNotificationsPref(false);
      setNotifEnabled(false);
      return;
    }
    const granted = await requestNotificationAccess();
    setNotifEnabled(granted);
    if (granted) {
      await syncScheduledReminders(getUpcomingOccasions(specialDates));
      await showInstantNotification('Alerts Enabled ❤️', 'Morning, night, chat, and special day alerts are ready', { target: 'settings' });
    }
  };

  const handleToggleBgSync = async () => {
    haptic(8);
    const next = !bgSyncEnabled;
    try {
      localStorage.setItem(BG_SYNC_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    setBgSyncEnabled(next);
    if (!next) {
      await stopNativeBackgroundService();
    } else {
      const restCfg = getFirebaseRestConfig();
      if (restCfg.projectId && restCfg.apiKey) {
        const partnerId = effectiveMe === 'anuj' ? 'anvesha' : 'anuj';
        const partnerName =
          coupleState?.profiles?.[partnerId]?.displayName || (partnerId === 'anvesha' ? 'Anvesha' : 'Anuj');
        const creds = await getFirebaseAuthCredentials(false).catch(() => ({}));
        await syncNativeBackgroundService({
          projectId: restCfg.projectId,
          apiKey: restCfg.apiKey,
          me: effectiveMe,
          ownerRole: lockedRole || '',
          deviceId,
          partnerId,
          partnerName,
          sharingLocation: permStatus.location === 'granted' ? sharingLocation : false,
          enabled: true,
          ...creds
        });
      }
    }
    return getNativeBackgroundSyncStatus();
  };

  const handleRequestBatteryUnrestricted = async () => {
    haptic(8);
    await requestIgnoreBatteryOptimization();
    return getNativeBackgroundSyncStatus();
  };

  const handleUnlock = useCallback(() => {
    primeAlarmAudio();
    writeUnlockSession(Date.now(), false);
    setLockState({ checked: true, locked: false, mode: 'unlock' });
  }, []);

  const stopIncomingAlarm = useCallback(async () => {
    if (stopAlarmRef.current) {
      stopAlarmRef.current();
      stopAlarmRef.current = null;
    }
    setIncomingAlarm(null);
    await clearCoupleAlarm().catch(() => {});
  }, []);

  const acknowledgeIncomingAlarm = useCallback(async () => {
    await stopIncomingAlarm();
    await sendCouplePing(effectiveMe, 'Coming ✓', { target: 'signal' }).catch(() => {});
  }, [stopIncomingAlarm, effectiveMe]);

  const triggerLock = () => {
    haptic(8);
    writeUnlockSession(0, true);
    setLockState({ checked: true, locked: true, mode: 'unlock' });
  };

  const handleChangeAutoLockMins = (mins) => {
    setAutoLockMins(mins);
    try {
      localStorage.setItem(AUTO_LOCK_MINS_KEY, String(mins));
    } catch {
      // Ignore
    }
    if (!lockState.locked) {
      writeUnlockSession(Date.now(), false);
    }
  };

  const handleRemovePhoto = async (photo) => {
    if (!photo?.isCustom) return;
    haptic(10);
    await Promise.all([
      deletePortraitFromCache(photo.id).catch(() => {}),
      MemoriesRepo.remove(photo.id).catch(() => {}),
      deleteFirestorePortrait(photo.id).catch(() => {}),
      photo.cloudinaryPublicId
        ? destroyCloudinaryMedia(photo.cloudinaryPublicId).catch(() => {})
        : Promise.resolve()
    ]);
    setPortraits((prev) => prev.filter((p) => p.id !== photo.id));
  };


  const handleTogglePhotoLike = async (photo) => {
    if (!photo) return;
    const nextLiked = !photo.liked;
    setPortraits((prev) => prev.map((p) => (p.id === photo.id ? { ...p, liked: nextLiked } : p)));
    if (photo.isCustom) {
      savePortraitToCache({
        id: photo.id,
        label: photo.label,
        caption: photo.caption || '',
        uploadedBy: photo.uploadedBy || 'anuj',
        liked: nextLiked,
        src: photo.src,
        cloudinaryPublicId: photo.cloudinaryPublicId || null,
        createdAt: photo.createdAt || Date.now()
      }).catch(() => {});
      if (isFirebaseConfigured()) {
        toggleFirestorePortraitLike(photo.id, nextLiked).catch(() => {});
      }
    }
  };

  const handleUpdatePortraitPhoto = async (photo, editedFile, { caption = '', filterLabel = '' } = {}) => {
    if (!photo) return null;
    if (editedFile && !photo.isCustom) {
      await processPortraitFiles([editedFile], caption || photo.caption || '', { filterLabel });
      return photo.id;
    }

    let nextSrc = photo.src;
    let nextImg = photo.img || null;
    let nextCloudId = photo.cloudinaryPublicId || null;
    let nextW = photo.width || null;
    let nextH = photo.height || null;
    let nextBytes = photo.bytes || null;
    let localDataUrl = photo.src;

    if (editedFile) {
      const compressed = await compressImageForCache(editedFile, {
        maxDim: 2560,
        quality: 0.95,
        preserveOriginalMaxBytes: 9 * 1024 * 1024
      });
      localDataUrl = compressed.src;
      nextSrc = compressed.src;
      nextImg = compressed.img;
      nextW = Number(compressed.width) || compressed.img?.naturalWidth || nextW;
      nextH = Number(compressed.height) || compressed.img?.naturalHeight || nextH;
      nextBytes = Number(compressed.bytes) || editedFile.size || nextBytes;
      cacheDecodedImage(localDataUrl, nextImg);

      if (isOnline && isCloudinaryConfigured()) {
        try {
          const cloudRes = await uploadToCloudinary(localDataUrl);
          nextSrc = cloudRes.secureUrl;
          nextCloudId = cloudRes.publicId;
          nextImg = await loadImage(nextSrc);
          cacheDecodedImage(nextSrc, nextImg);
          nextW = cloudRes.width || nextW;
          nextH = cloudRes.height || nextH;
          nextBytes = cloudRes.bytes || nextBytes;
        } catch (err) {
          console.warn('Edited photo Cloudinary upload failed, keeping local cache:', err);
        }
      }
    }

    const updatedRecord = {
      id: photo.id,
      label: caption || photo.label || 'Album Memory',
      caption: caption ?? photo.caption ?? '',
      uploadedBy: photo.uploadedBy || effectiveMe,
      liked: Boolean(photo.liked),
      src: localDataUrl,
      imageUrl: nextSrc,
      cloudinaryPublicId: nextCloudId,
      width: nextW,
      height: nextH,
      bytes: nextBytes,
      filterLabel: filterLabel ?? photo.filterLabel ?? '',
      createdAt: photo.createdAt || Date.now()
    };

    setPortraits((prev) =>
      prev.map((p) =>
        p.id === photo.id
          ? {
              ...p,
              label: updatedRecord.label,
              caption: updatedRecord.caption,
              src: nextSrc,
              img: nextImg,
              cloudinaryPublicId: nextCloudId,
              width: nextW,
              height: nextH,
              bytes: nextBytes,
              filterLabel: updatedRecord.filterLabel
            }
          : p
      )
    );

    if (photo.isCustom) {
      await Promise.all([
        savePortraitToCache(updatedRecord).catch(() => {}),
        isOnline && isFirebaseConfigured()
          ? saveFirestorePortrait(updatedRecord).catch(() => {})
          : Promise.resolve()
      ]);
    }
    return photo.id;
  };

  const processPortraitFiles = async (files, caption = '', { filterLabel = '' } = {}) => {
    if (!files?.length) return;
    haptic(10);
    setUploading(true);

    try {
      const results = await Promise.all(
        files.map(async (file, offset) => {
          try {
            const {
              src: localDataUrl,
              img: localImg,
              width,
              height,
              bytes
            } = await compressImageForCache(file, {
              maxDim: 2560,
              quality: 0.95,
              preserveOriginalMaxBytes: 9 * 1024 * 1024
            });
            const id = `custom-${Date.now()}-${offset}-${Math.random().toString(36).slice(2, 6)}`;
            const label = caption || 'Album Memory';
            const createdAt = Date.now() + offset;

            cacheDecodedImage(localDataUrl, localImg);

            const optimisticItem = {
              id,
              label,
              caption,
              uploadedBy: effectiveMe,
              liked: false,
              createdAt,
              width: Number(width) || localImg?.naturalWidth || null,
              height: Number(height) || localImg?.naturalHeight || null,
              bytes: Number(bytes) || file?.size || null,
              filterLabel: filterLabel ? String(filterLabel) : '',
              src: localDataUrl,
              cloudinaryPublicId: null,
              img: localImg,
              isCustom: true,
              focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
            };

            // Show immediately on screen while uploading & persisting concurrently
            setPortraits((prev) => (prev.some((p) => p.id === id) ? prev : [...prev, optimisticItem]));

            let finalUrl = localDataUrl;
            let finalImg = localImg;
            let cloudinaryPublicId = null;

            if (isOnline && isCloudinaryConfigured()) {
              try {
                const cloudRes = await uploadToCloudinary(localDataUrl);
                finalUrl = cloudRes.secureUrl;
                cloudinaryPublicId = cloudRes.publicId;
                finalImg = await loadImage(finalUrl);
                cacheDecodedImage(finalUrl, finalImg);
                setPortraits((prev) =>
                  prev.map((p) =>
                    p.id === id
                      ? {
                          ...p,
                          src: finalUrl,
                          cloudinaryPublicId,
                          img: finalImg,
                          width: cloudRes.width || p.width,
                          height: cloudRes.height || p.height,
                          bytes: cloudRes.bytes || p.bytes
                        }
                      : p
                  )
                );
              } catch (err) {
                console.warn('Cloudinary upload failed, keeping local cache:', err);
              }
            }

            const record = {
              id,
              label,
              caption,
              uploadedBy: effectiveMe,
              liked: false,
              src: localDataUrl,
              cloudinaryPublicId,
              width: optimisticItem.width,
              height: optimisticItem.height,
              bytes: optimisticItem.bytes,
              filterLabel: optimisticItem.filterLabel,
              createdAt
            };

            const cloudSynced = Boolean(isOnline && isFirebaseConfigured() && finalUrl !== localDataUrl);
            let savedRemote = false;
            if (isOnline && isFirebaseConfigured()) {
              savedRemote = await saveFirestorePortrait({ ...record, imageUrl: finalUrl }).catch(() => false);
            }
            await Promise.all([
              savePortraitToCache(record),
              MemoriesRepo.create({
                id,
                label,
                caption,
                uploadedBy: effectiveMe,
                localDataUrl,
                remoteUrl: cloudSynced || finalUrl !== localDataUrl ? finalUrl : null,
                cloudinaryPublicId,
                alreadySynced: Boolean(savedRemote)
              }).catch(() => {})
            ]);

            return id;
          } catch (err) {
            console.error('Failed to process added image', err);
            return null;
          }
        })
      );

      const latestPhoto = results.filter(Boolean).at(-1);
      if (latestPhoto) {
        reportActivity('sent_photo', 'Added a new photo 📸', { target: 'album', itemId: latestPhoto });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveDailyToAlbum = async ({ localDataUrl, finalUrl, img, cloudinaryPublicId, dateKey, slot }) => {
    const id = `daily-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const label = 'Daily photo';
    const createdAt = Date.now();
    loadedImgsRef.current.set(finalUrl, img);

    setPortraits((prev) => {
      if (prev.some((p) => p.id === id)) return prev;
      return [
        ...prev,
        {
          id,
          label,
          caption: '',
          uploadedBy: effectiveMe,
          liked: false,
          createdAt,
          dailyDateKey: dateKey, dailySlot: slot,
          src: finalUrl,
          cloudinaryPublicId: cloudinaryPublicId || null,
          img,
          isCustom: true,
          focal: { x: 0.5, y: 0.45, zoom: 1.0, portraitAspect: 0.82, vignette: 0.72 }
        }
      ];
    });

    const record = {
      id,
      label,
      caption: '',
      uploadedBy: effectiveMe,
      liked: false,
      dailyDateKey: dateKey, dailySlot: slot,
      src: localDataUrl,
      cloudinaryPublicId: cloudinaryPublicId || null,
      createdAt
    };

    await Promise.all([
      savePortraitToCache(record).catch(() => {}),
      isFirebaseConfigured()
        ? saveFirestorePortrait({
            ...record,
            imageUrl: finalUrl
          }).catch(() => {})
        : Promise.resolve()
    ]);
  };

  const wallpaperState = deviceWallpaper || DEFAULT_WALLPAPER;
  const activeWallpaperPreset = BUILT_IN_WALLPAPERS.find((w) => w.id === wallpaperState.id) || BUILT_IN_WALLPAPERS[0];
  const bgImageUrl = sanitizeImageUrl(activeWallpaperPreset.imageUrl);

  const allPermissionsGranted =
    permStatus.camera === 'granted' &&
    permStatus.location === 'granted' &&
    permStatus.notifications === 'granted' &&
    (!isNativeAppPlatform() ||
      (permStatus.alarms === 'granted' &&
        permStatus.locationBackground === 'granted' &&
        permStatus.battery === 'granted'));

  const todayIstKey = getIstDateKey();
  const todayCheckinDoc = checkins.find((d) => d.dateKey === todayIstKey);
  const [localDailyPhoto, setLocalDailyPhoto] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      CheckinsRepo.listByDate(todayIstKey).then((photos) => {
        if (active) setLocalDailyPhoto(photos.find((photo) => photo.who === effectiveMe && photo.imageUrl) || null);
      }).catch(() => {});
    };
    refresh();
    const unsubscribe = LocalDatabase.subscribe('checkins', refresh);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [todayIstKey, effectiveMe]);
  const hasLocalDailyPhoto = localDailyPhoto?.dateKey === todayIstKey && localDailyPhoto.who === effectiveMe;
  const myCurrentSlotMissing = !hasLocalDailyPhoto && !getDailyPhoto(todayCheckinDoc, effectiveMe);
  const myDailyAnswerMissing = !coupleState?.dailyAnswers?.[todayIstKey]?.[effectiveMe];

  // Notify once per day when daily photo task or reflection question is still left
  useEffect(() => {
    if (lockState.locked || !identityChosen || !notifEnabled || checkinsLoading) return;
    const pendingTasks = [];
    if (myCurrentSlotMissing) {
      pendingTasks.push('Today’s check-in photo');
    }
    if (myDailyAnswerMissing) {
      pendingTasks.push("Today's reflection question");
    }
    if (pendingTasks.length === 0) return;

    const slotStamp = `${todayIstKey}:${effectiveMe}`;
    try {
      if (localStorage.getItem('agnnu_task_left_notified_v1') === slotStamp) return;
      localStorage.setItem('agnnu_task_left_notified_v1', slotStamp);
    } catch {
      return;
    }

    const timer = setTimeout(() => {
      showInstantNotification('Task left today ✨', pendingTasks.join(' & '), myCurrentSlotMissing
        ? { target: 'checkin', dateKey: todayIstKey }
        : { target: 'reflection' });
    }, 3500);
    return () => clearTimeout(timer);
  }, [
    lockState.locked,
    identityChosen,
    notifEnabled,
    checkinsLoading,
    todayIstKey,
    effectiveMe,
    myCurrentSlotMissing,
    myDailyAnswerMissing
  ]);

  const switchToTab = useCallback((nextTab, focus = null) => {
    setNotificationFocus(focus);
    const current = TABS.findIndex((tab) => tab.id === activeTabRef.current);
    const next = TABS.findIndex((tab) => tab.id === nextTab);
    if (nextTab === 'checkin') setUnreadCheckin(false);
    if (current === next) return;
    const startedAt = performance.now();
    activeTabRef.current = nextTab;
    setTabDirection(next >= current ? 1 : -1);
    setActiveTab(nextTab);
    requestAnimationFrame(() => recordScreenTransition(nextTab, performance.now() - startedAt));
  }, []);

  useEffect(() => {
    if (!pendingNotification || lockState.locked || !identityChosen || !permsChecked || !allPermissionsGranted) return;
    const { target } = pendingNotification;
    setPendingNotification(null);
    setQuickTrayOpen(false);
    setOfflineModalOpen(false);
    setUsArrangeMode(false);
    if (target === 'settings' || (target === 'update' && (!availableUpdate || !isNativeAppPlatform()))) {
      setNotificationFocus(pendingNotification);
      openProfileSettings(target === 'settings' ? 'notifications' : 'device');
    } else if (target === 'update') {
      setNotificationFocus(pendingNotification);
      setUpdateModalOpen(true);
    } else {
      setProfileSettingsOpen(false);
      switchToTab(NOTIFICATION_TABS[target], pendingNotification);
    }
  }, [pendingNotification, lockState.locked, identityChosen, permsChecked, allPermissionsGranted, availableUpdate, openProfileSettings, switchToTab]);

  // Android predictive/hardware Back gesture handler
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__agnnuOnBack = () => {
      const ev = new CustomEvent('agnnu:back', { cancelable: true });
      if (!window.dispatchEvent(ev)) {
        return true;
      }
      if (portraitCamOpen) {
        setPortraitCamOpen(false);
        return true;
      }
      if (offlineModalOpen) {
        setOfflineModalOpen(false);
        return true;
      }
      if (updateModalOpen) {
        handleDismissUpdate();
        return true;
      }
      if (profileSettingsOpen) {
        setProfileSettingsOpen(false);
        return true;
      }
      if (quickTrayOpen) {
        setQuickTrayOpen(false);
        return true;
      }
      if (identityPickerOpen && identityChosen) {
        setIdentityPickerOpen(false);
        return true;
      }
      if (usArrangeMode) {
        setUsArrangeMode(false);
        return true;
      }
      if (activeTab !== 'portrait') {
        switchToTab('portrait');
        return true;
      }
      return false;
    };
    return () => {
      delete window.__agnnuOnBack;
    };
  }, [
    portraitCamOpen,
    offlineModalOpen,
    updateModalOpen,
    profileSettingsOpen,
    quickTrayOpen,
    identityPickerOpen,
    identityChosen,
    usArrangeMode,
    activeTab,
    handleDismissUpdate,
    switchToTab
  ]);

  const resetTabSwipe = (immediate = false) => {
    tabSwipeRef.current = null;
    tabOffset.stop();
    if (immediate || reduceMotion || tabOffset.get() === 0) tabOffset.set(0);
    else animate(tabOffset, 0, M3_SPRING);
  };

  const handleViewportTouchStart = (event) => {
    resetTabSwipe(true);
    if (
      event.touches.length !== 1 ||
      lockState.locked ||
      identityPickerOpen ||
      quickTrayOpen ||
      profileSettingsOpen ||
      portraitCamOpen ||
      incomingAlarm ||
      (activeTab === 'couple' && usArrangeMode) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest('.overflow-x-auto, input, textarea, select, canvas, [data-no-tab-swipe]')
    ) return;

    const { clientX, clientY } = event.touches[0];
    tabSwipeRef.current = { x: clientX, y: clientY, axis: null, tab: activeTab };
  };

  const handleViewportTouchMove = (event) => {
    const start = tabSwipeRef.current;
    if (!start || event.touches.length !== 1) return;
    const dx = event.touches[0].clientX - start.x;
    const dy = event.touches[0].clientY - start.y;
    start.axis ||= getGestureAxis(dx, dy);
    if (start.axis === 'y') resetTabSwipe();
    if (start.axis !== 'x' || reduceMotion) return;

    const index = TABS.findIndex((tab) => tab.id === start.tab);
    const atEdge = (dx > 0 && index === 0) || (dx < 0 && index === TABS.length - 1);
    const travel = atEdge ? 11 : 36;
    tabOffset.set(Math.max(-travel, Math.min(travel, dx * (atEdge ? 0.1 : 0.2))));
  };

  const handleViewportTouchEnd = (event) => {
    const start = tabSwipeRef.current;
    if (!start || start.tab !== activeTab || event.changedTouches.length !== 1) {
      resetTabSwipe();
      return;
    }
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    const index = TABS.findIndex((tab) => tab.id === activeTab);
    const next = getGestureAxis(dx, dy, 62, 1.65) === 'x' && TABS[index + (dx < 0 ? 1 : -1)];
    resetTabSwipe(Boolean(next));
    if (next) {
      haptic(8);
      switchToTab(next.id);
    }
  };

  const appLockVisible = lockState.checked && lockState.locked;

  return (
    <MotionConfig reducedMotion="user">
    <WeatherMovieContext.Provider value={weatherTheme ? weatherMovieScene(sky.condition, sky.theme) : 'cloud'}>
    <main
      inert={appLockVisible}
      data-sky={weatherTheme ? sky.condition : undefined}
      data-sky-period={weatherTheme ? sky.theme : undefined}
      onTouchStart={handleViewportTouchStart}
      onTouchMove={handleViewportTouchMove}
      onTouchEnd={handleViewportTouchEnd}
      onTouchCancel={() => resetTabSwipe()}
      className="fixed inset-0 overflow-hidden opacity-100"
      style={{
        '--sky-background': weatherTheme ? sky.background : undefined,
        backgroundColor: 'var(--surface-canvas)'
      }}
    >
      {lockState.checked && !lockState.locked && identityChosen && permsChecked && allPermissionsGranted &&
        <IncomingShareSheet onChoose={(tab, focus) => {
          setProfileSettingsOpen(false);
          setQuickTrayOpen(false);
          setUsArrangeMode(false);
          switchToTab(tab, focus);
        }} />}
      {/* Subtle Ambient Theme Surface Layer (Non-Personal) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
        style={
          weatherTheme ? { background: sky.background } : bgImageUrl
            ? {
                backgroundImage: `url("${bgImageUrl}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }
            : { background: activeWallpaperPreset.background }
        }
      />
      {weatherTheme && <HeroCloudMovie backdrop />}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-colors duration-200"
        style={{
          background: weatherTheme ? (resolvedTheme === 'light' ? 'rgba(250,248,245,0.24)' : 'rgba(12,14,22,0.28)') : resolvedTheme === 'light'
              ? (bgStyle === 'soft' ? 'rgba(250, 246, 242, 0.88)' : 'rgba(250, 246, 242, 0.78)')
              : resolvedTheme === 'romance'
                ? (bgStyle === 'soft' ? 'rgba(20, 11, 15, 0.78)' : 'rgba(20, 11, 15, 0.68)')
                : (bgStyle === 'soft' ? 'rgba(18, 17, 19, 0.82)' : 'rgba(18, 17, 19, 0.72)')
        }}
      />

      {/* Live Partner Typing Push Pill (when partner is actively typing) */}
      <AnimatePresence>
        {partnerTyping && !pingToast && !lockState.locked && (
          <motion.div
            {...M3_TOAST_MOTION}
            className="pointer-events-none fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-4 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-strong)]"
            style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
            <span>
              {coupleState?.profiles?.[partnerTyping.who]?.displayName ||
                (partnerTyping.who === 'anuj' ? 'Anuj' : 'Anvesha')}{' '}
              is typing…
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Touch / Activity Toast Notification */}
      <AnimatePresence>
        {pingToast && !lockState.locked && (
          <motion.button
            type="button"
            {...M3_TOAST_MOTION}
            onClick={() => {
              haptic(6);
              setPingToast(null);
              queueNotification(pingToast.destination || { target: 'connection' });
            }}
            className="pointer-events-auto fixed left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-3.5 py-2 text-left text-[var(--text-primary)] shadow-[0_14px_34px_rgba(0,0,0,0.48)] active:scale-97 cursor-pointer"
            style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11.5px] font-bold text-[var(--accent-ink)]">
              {(pingToast.from === 'anuj' ? 'A' : 'A')}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[12px] font-semibold">
                {coupleState?.profiles?.[pingToast.from]?.displayName || (pingToast.from === 'anuj' ? 'Anuj' : 'Anvesha')}{' '}
                sent {pingToast.kind}
              </span>
              <span className="block text-[10px] font-medium text-[var(--accent)]">
                Tap to open
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Directional Compositor-Only Tab Transitions (No Forced popLayout Reflow) */}
      <TabErrorBoundary resetKey={activeTab}>
        <motion.div className="h-full w-full" style={{ x: tabOffset }} data-tab-swipe-surface>
          <motion.div
            key={activeTab}
            custom={tabDirection}
            variants={TAB_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            className="h-full w-full"
          >
            <Suspense fallback={<TabSuspenseFallback activeTab={activeTab} />}>
              {/* Tab 3A: Home Shared Photo Album */}
              {activeTab === 'portrait' && (
                <AlbumView
                  notificationFocus={notificationFocus}
                  portraits={portraits}
                  loadingPortraits={portraitsLoading}
                  me={effectiveMe}
                  profiles={coupleState?.profiles}
                  onOpenSettings={openProfileSettings}
                  onSwitchMe={openIdentityPicker}
                  uploading={uploading}
                  onOpenCamera={(cap) => {
                    pendingCamCaptionRef.current = cap || '';
                    setPortraitCamOpen(true);
                  }}
                  onUpdatePhoto={handleUpdatePortraitPhoto}
                  onDeletePhoto={handleRemovePhoto}
                  onToggleLike={handleTogglePhotoLike}
                  haptic={haptic}
                />
              )}

              {/* Tab 2, Study Tab & Tab 3 */}
              {activeTab === 'study' && (
                <StudyTabView
                  notificationFocus={notificationFocus}
                  me={effectiveMe}
                  coupleState={coupleState}
                  onOpenSettings={openProfileSettings}
                  isOnline={isOnline}
                  haptic={haptic}
                />
              )}

              {activeTab === 'checkin' && (
                <DailyCheckinView
                  notificationFocus={notificationFocus}
                  me={effectiveMe}
                  profiles={coupleState?.profiles}
                  onOpenSettings={openProfileSettings}
                  onSwitchMe={openIdentityPicker}
                  checkins={checkins}
                  specialDates={specialDates}
                  loading={checkinsLoading}
                  isOnline={isOnline}
                  onRequireInternet={requireInternetFor}
                  onTrackActivity={reportActivity}
                  myLocation={sharingLocation ? myLoc : null}
                  partnerLocation={coupleState?.deviceStatus?.[partnerKey]?.sharingLocation === false ? null : partnerLoc}
                  onSaveDailyToAlbum={handleSaveDailyToAlbum}
                  haptic={haptic}
                />
              )}

              {activeTab === 'couple' && (
                <CoupleSpaceView
                  localForecast={sky.forecast}
                  notificationFocus={notificationFocus}
                  me={effectiveMe}
                  deviceId={deviceId}
                  myUid={coupleAccessState?.uid || null}
                  cloudAccessStatus={coupleAccessState?.status}
                  cloudAccessReason={coupleAccessState?.reason}
                  onOpenSettings={openProfileSettings}
                  coupleState={coupleState}
                  specialDates={specialDates}
                  istStatus={istStatus}
                  todayCheckinDoc={todayCheckinDoc}
                  hasLocalDailyPhoto={hasLocalDailyPhoto}
                  checkinsLoading={checkinsLoading}
                  sharingLocation={sharingLocation}
                  locationPermStatus={permStatus.location}
                  onRequestLocation={handleRequestLocationPermission}
                  onRefreshLocation={() => syncCurrentLocationOnce(true)}
                  portraits={portraits}
                  onOpenDaily={() => switchToTab('checkin')}
                  resolvedTheme={resolvedTheme}
                  isOnline={isOnline}
                  onRequireInternet={requireInternetFor}
                  onTrackActivity={reportActivity}
                  editingLayout={usArrangeMode}
                  onChangeEditingLayout={setUsArrangeMode}
                  haptic={haptic}
                />
              )}
            </Suspense>
          </motion.div>
        </motion.div>
      </TabErrorBoundary>

      {/* Flutter-Style Draggable Quick Tray Sheet (Swipe up from bottom bar or tap handle) */}
      {!lockState.locked && (
        <Suspense fallback={null}>
          <QuickTraySheet
            open={quickTrayOpen}
            isOnline={isOnline}
            me={effectiveMe}
            coupleState={coupleState}
            istStatus={istStatus}
            onClose={() => setQuickTrayOpen(false)}
            onOpenDaily={() => switchToTab('checkin')}
            onOpenAlbum={() => switchToTab('portrait')}
            onOpenSettings={openProfileSettings}
            onSwitchMe={openIdentityPicker}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Profile & System Settings Panel (opened from Profile pill in top nav) */}
      {!lockState.locked && (
        <Suspense fallback={null}>
          <ProfileSettingsView
            notificationFocus={notificationFocus}
            open={profileSettingsOpen}
            initialSection={profileSettingsSection}
            me={effectiveMe}
            deviceId={deviceId}
            coupleState={coupleState}
            portraits={portraits}
            isOnline={isOnline}
            onRequireInternet={requireInternetFor}
            sharingLocation={sharingLocation}
            locationPermStatus={permStatus.location}
            locationError={locationError}
            onToggleLocation={handleToggleLocation}
            notifEnabled={notifEnabled}
            onToggleNotif={handleToggleNotif}
            bgSyncEnabled={bgSyncEnabled}
            onToggleBgSync={handleToggleBgSync}
            onRequestBatteryUnrestricted={handleRequestBatteryUnrestricted}
            themePref={themePref}
            onChangeTheme={handleChangeTheme}
            deviceWallpaper={deviceWallpaper}
            onChangeWallpaper={handleChangeWallpaper}
            bgStyle={bgStyle}
            onChangeBgStyle={handleChangeBgStyle}
            autoLockMins={autoLockMins}
            onChangeAutoLockMins={handleChangeAutoLockMins}
            onLock={triggerLock}
            onOpenChangePin={() => {
              setProfileSettingsOpen(false);
              setLockState({ checked: true, locked: true, mode: 'change' });
            }}
            availableUpdate={availableUpdate}
            onCheckUpdates={() => checkForUpdates({ manual: true })}
            onOpenUpdateModal={() => setUpdateModalOpen(true)}
            onOpenArrangeTiles={() => {
              switchToTab('couple');
              setUsArrangeMode(true);
            }}
            onSwitchIdentity={openIdentityPicker}
            onClose={() => setProfileSettingsOpen(false)}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Device Identity Picker Modal */}
      {identityPickerOpen && !lockState.locked && (
        <Suspense fallback={null}>
          <IdentityPickerModal
            open={identityPickerOpen}
            required={!identityChosen}
            currentMe={effectiveMe}
            lockedRole={lockedRole}
            deviceId={deviceId}
            presence={coupleState?.presence}
            profiles={coupleState?.profiles}
            pairing={coupleState?.pairing}
            isOnline={isOnline}
            onRequireInternet={requireInternetFor}
            onSelect={handleSelectIdentity}
            onClose={() => setIdentityPickerOpen(false)}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Urgent In-App Couple Alarm Overlay */}
      {incomingAlarm && (
        <Suspense fallback={null}>
          <AlarmOverlayModal
            alarm={incomingAlarm}
            senderProfile={coupleState?.profiles?.[incomingAlarm.from]}
            onStop={stopIncomingAlarm}
            onAcknowledge={acknowledgeIncomingAlarm}
          />
        </Suspense>
      )}

      {/* Mandatory Permissions Gate (Camera, Location, Push Notifications) */}
      {!lockState.locked && identityChosen && permsChecked && !allPermissionsGranted && (
        <Suspense fallback={null}>
          <PermissionGateModal
            status={permStatus}
            onRefreshStatus={refreshPermissions}
            haptic={haptic}
          />
        </Suspense>
      )}

      {offlineModalOpen && (
        <OfflineModal
          open
          featureMessage={offlinePromptMsg}
          onRetry={handleRetryInternet}
          onDismiss={() => setOfflineModalOpen(false)}
          haptic={haptic}
        />
      )}

      {/* Background sync runs silently; no sync status banners shown in UI */}

      {/* In-App Update Available Modal (Native Android App Only) */}
      {isNativeAppPlatform() && !lockState.locked && updateModalOpen && availableUpdate && (
        <Suspense fallback={null}>
          <UpdateModal
            notificationFocus={notificationFocus}
            open={updateModalOpen}
            updateInfo={availableUpdate}
            onUpdateNow={handleApplyUpdate}
            onLater={handleDismissUpdate}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Compact In-App Update Pill when Deferred (Native Android App Only) */}
      {isNativeAppPlatform() && !lockState.locked && isOnline && availableUpdate && !updateModalOpen && (
        <button
          type="button"
          onClick={() => {
            haptic(8);
            setUpdateModalOpen(true);
          }}
          className="fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--surface-card-strong)] px-3.5 py-1.5 text-[11.5px] font-semibold text-[var(--accent)] shadow-[var(--shadow-strong)] active:scale-95"
          style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
        >
          <Sparkle className="h-3.5 w-3.5 shrink-0" weight="fill" />
          <span>
            Update {availableUpdate.version ? `v${availableUpdate.version}` : 'available'} · Tap to update
          </span>
        </button>
      )}

      {/* Editorial Floating Navigation Dock (tucks cleanly when Android keyboard or camera is open) */}
      {!keyboardOpen && !portraitCamOpen && (
      <nav
        aria-label="Primary navigation"
        data-no-tab-swipe
        onTouchStart={(event) => {
          const touch = event.touches[0];
          navPullRef.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { navPullRef.current = null; }}
        onTouchEnd={(event) => {
          const start = navPullRef.current;
          navPullRef.current = null;
          if (!start || event.changedTouches.length !== 1) return;
          const dx = event.changedTouches[0].clientX - start.x;
          const dy = event.changedTouches[0].clientY - start.y;
          if (dy < 0 && getGestureAxis(dx, dy, 32) === 'y') {
            haptic(10);
            setQuickTrayOpen(true);
          }
        }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] md:bottom-[20px] left-1/2 z-30 w-[min(calc(100vw-24px),400px)] -translate-x-1/2 rounded-[1.5rem] border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-1.5 shadow-[var(--shadow-card)] transition-colors duration-150"
      >
        <div className="grid h-[54px] w-full grid-cols-4 items-stretch gap-1">
          {TABS.map(({ id, label, icon }) => {
            const active = activeTab === id;
            const showDot = id === 'checkin' && (unreadCheckin || myCurrentSlotMissing);
            return (
              <motion.button
                key={id}
                whileTap={{ scale: 0.95 }}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  haptic(6);
                  switchToTab(id);
                }}
                className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-[1.1rem] select-none transition-colors duration-200 cursor-pointer ${
                  active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="flutter-nav-pill"
                    transition={M3_SPRING}
                    className="absolute inset-0 rounded-[1.1rem] bg-[var(--accent-tint)]"
                  />
                )}
                <span className="relative z-10 inline-flex h-[27px] w-[27px] items-center justify-center">
                  <motion.span
                    animate={{ scale: active ? 1.08 : 0.94, y: active ? -0.5 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className={`inline-flex items-center justify-center transition-opacity duration-200 ${
                      active ? 'opacity-100' : 'opacity-72 saturate-75'
                    }`}
                  >
                    <Premium3DIcon name={icon} size={27} selected={active} />
                  </motion.span>
                  {showDot && (
                    <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface-nav)]" />
                  )}
                </span>
                <span
                  className={`relative z-10 text-[10.5px] leading-none tracking-[0.015em] ${
                    active ? 'font-semibold' : 'font-medium opacity-85'
                  }`}
                >
                  {label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>
      )}

      {/* Portrait & Album In-App Camera Modal */}
      {portraitCamOpen && (
        <Suspense fallback={null}>
          <CameraCaptureModal
            open={portraitCamOpen}
            title="Camera & Add Photo"
            allowMultiple
            onClose={() => {
              setPortraitCamOpen(false);
            }}
            onCapture={(file, meta) => {
              const cap = pendingCamCaptionRef.current;
              pendingCamCaptionRef.current = '';
              return processPortraitFiles([file], cap, meta);
            }}
            onSelectFiles={(files, meta) => {
              const cap = pendingCamCaptionRef.current;
              pendingCamCaptionRef.current = '';
              return processPortraitFiles(files, cap, meta);
            }}
            haptic={haptic}
          />
        </Suspense>
      )}

    </main>
    {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {appLockVisible && (
          <motion.div
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[200]"
          >
            <AppLock
              initialMode={lockState.mode}
              onUnlock={handleUnlock}
              onCancelChange={() => setLockState((prev) => ({ ...prev, locked: false, mode: 'unlock' }))}
            />
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    )}
    </WeatherMovieContext.Provider>
    </MotionConfig>
  );
}
