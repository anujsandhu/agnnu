import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  Camera,
  CircleNotch,
  DownloadSimple,
  MagnifyingGlassPlus,
  Pause,
  Play,
  Plus,
  Sparkle,
  Trash,
  WarningCircle,
  WifiSlash,
  X
} from '@phosphor-icons/react';
import AppLock from './components/AppLock.jsx';
import { Album3D, Camera3D, Heart3D, StudyBook3D } from './components/Icons3D.jsx';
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
import { isChatMuted } from './utils/chatPreferences.js';
import { launchConfetti } from './utils/confetti.js';
import { triggerHaptic } from './utils/haptics.js';
import { useNativeChrome } from './utils/nativeChrome.js';
import { captureSafeError, recordScreenTransition, recordStartupReady } from './utils/monitoring.js';
import { warmPortraitWorker } from './workers/portraitWorkerClient.js';
import { useAppStore } from './store/useAppStore.js';
import { M3_SHARED_AXIS_X, M3_SPRING, M3_TOAST_MOTION } from './utils/androidMotion.js';
import { getNavigatorOnline, probeInternetConnection } from './utils/network.js';
import { sanitizeImageUrl } from './utils/sanitizeUrl.js';

const PortraitCanvas = lazy(() => import('./components/PortraitCanvas.jsx'));
const OfflineModal = lazy(() => import('./components/OfflineModal.jsx'));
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
  ensureFirebaseAuth,
  getFirebaseAuthCredentials,
  subscribeIdTokenChanges
} from './services/auth.js';
import {
  SyncEngine,
  NetworkMonitor,
  SyncStatusManager,
  MemoriesRepo
} from './services/offline/index.js';
import {
  clearCoupleAlarm,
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
  registerCoupleMember,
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
  getCurrentCheckinSlot,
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
  syncScheduledReminders,
  updateNativeWidget
} from './utils/notifications.js';
import { getTypingContextLabel, isTypingFresh } from './utils/typingIndicator.js';

const MOTIONS = [
  { id: 'breathe', label: 'Breathe' },
  { id: 'shimmer', label: 'Wave' },
  { id: 'particles', label: 'Drift' },
  { id: 'rain', label: 'Rain' }
];

const MODES = [
  { id: 'phrase', label: 'i love you' },
  { id: 'emoji', label: 'Emojis' }
];

const TABS = [
  { id: 'couple', label: 'Us', Icon: Heart3D },
  { id: 'checkin', label: 'Daily', Icon: Camera3D },
  { id: 'study', label: 'Study', Icon: StudyBook3D },
  { id: 'portrait', label: 'Album', Icon: Album3D }
];

const TAB_SLIDE_VARIANTS = M3_SHARED_AXIS_X;

const ME_STORAGE_KEY = 'anvesha_active_partner_v1';
const PAIRED_ONCE_KEY = 'anvesha_paired_once_v1';
const PAIRED_CODE_KEY = 'anvesha_paired_code_v1';
const DEVICE_ID_STORAGE_KEY = 'anvesha_device_id_v1';
const THEME_STORAGE_KEY = 'anvesha_theme_pref_v1';
const WALLPAPER_STORAGE_KEY = 'anvesha_device_wallpaper_v1';
const BG_STYLE_STORAGE_KEY = 'anvesha_device_bg_style_v1';
const HOME_MODE_STORAGE_KEY = 'anvesha_home_mode_v1';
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
  const canvasApiRef = useRef(null);
  const dayWrapRef = useRef(null);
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
  const lastTypingPushAtRef = useRef(0);
  const stopAlarmRef = useRef(null);
  const lastCheckinAtRef = useRef(0);
  const lastPhotoNotifAtRef = useRef(0);
  const activeTabRef = useRef('couple');
  const meRef = useRef('anuj');
  const lastLocSentRef = useRef({ lat: 0, lng: 0, at: 0 });
  const tabSwipeRef = useRef({ x: 0, y: 0, blocked: false });
  const navPullRef = useRef({ y: 0 });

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
  const [me, setMe] = useState(() => {
    const snap = readIdentitySync();
    return snap.me === 'anvesha' ? 'anvesha' : 'anuj';
  });
  activeTabRef.current = activeTab;
  meRef.current = me;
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
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return ['system', 'dark', 'light', 'romance'].includes(saved) ? saved : 'system';
    } catch {
      return 'system';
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
  const [checkins, setCheckins] = useState(getCachedCheckins);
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

  const builtInInitial = BUILT_IN_PORTRAITS.map((p) => ({
    ...p,
    src: p.file,
    img: null,
    isCustom: false,
    uploadedBy: 'featured'
  }));
  const [portraits, setPortraits] = useState(builtInInitial);
  const [portraitsLoading, setPortraitsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [portraitCamOpen, setPortraitCamOpen] = useState(false);
  const [portraitZoom, setPortraitZoom] = useState(1);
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
  const builtInPortraitsRef = useRef([]);
  const [homeMode, setHomeMode] = useState('album');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [motionMode, setMotionMode] = useState('breathe');
  const [renderMode, setRenderMode] = useState('phrase');
  const [autoMorph, setAutoMorph] = useState(true);
  const [istStatus, setIstStatus] = useState(() => getIstStatus());
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [dismissedMilestoneKey, setDismissedMilestoneKey] = useState(null);

  const resolvedTheme = themePref === 'system' ? (systemDark ? 'dark' : 'light') : themePref;
  const { keyboardOpen } = useNativeChrome(resolvedTheme);

  // Record startup readiness and warm Living Portrait Web Worker on idle
  useEffect(() => {
    recordStartupReady();
    const id = setTimeout(() => warmPortraitWorker(), 350);
    return () => clearTimeout(id);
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

  // Ensure authenticated Firebase couple membership whenever online & unlocked
  useEffect(() => {
    if (lockState.locked || !identityChosen || !isOnline) return;
    ensureFirebaseAuth()
      .then((res) => {
        if (res?.authenticated) {
          return registerCoupleMember({ role: me, deviceId });
        }
        return null;
      })
      .catch(() => {});
  }, [lockState.locked, identityChosen, isOnline, me, deviceId]);

  const handleChangeHomeMode = (nextMode) => {
    setHomeMode(nextMode);
    try {
      localStorage.setItem(HOME_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore
    }
  };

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
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const openIdentityPicker = useCallback(() => {
    setIdentityPickerOpen(true);
  }, []);

  const handleSelectIdentity = useCallback((nextMe, { pairingCode } = {}) => {
    setMe(nextMe);
    setIdentityChosen(true);
    setIdentityPickerOpen(false);
    persistIdentityEverywhere({
      me: nextMe,
      pairedOnce: true,
      pairingCode,
      deviceId
    });
    updatePartnerPresence(nextMe, {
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
          setMe(identity.me);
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

  // Preload lazy route chunks on idle so tab switches render without spinner delay
  useEffect(() => {
    const scheduleIdle =
      typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
        ? (fn) => window.requestIdleCallback(fn, { timeout: 1200 })
        : (fn) => window.setTimeout(fn, 450);
    const cancelIdle =
      typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function'
        ? (id) => window.cancelIdleCallback(id)
        : (id) => window.clearTimeout(id);

    const idleId = scheduleIdle(() => {
      import('./components/StudyTabView.jsx').catch(() => {});
      import('./components/AlbumView.jsx').catch(() => {});
      import('./components/DailyCheckinView.jsx').catch(() => {});
      import('./components/PortraitCanvas.jsx').catch(() => {});
      import('./components/ProfileSettingsView.jsx').catch(() => {});
    });
    return () => cancelIdle(idleId);
  }, []);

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
    if (matchedId) {
      handleSelectIdentity(matchedId);
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignore
      }
    }
  }, [coupleState?.profiles, handleSelectIdentity]);

  // Prompt first-time device owner picker ONLY after vault + Firestore device binding checks confirm unpaired
  useEffect(() => {
    if (lockState.locked || identityChosen || !identityVaultChecked) return;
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
  }, [lockState.locked, identityChosen, identityVaultChecked, coupleState, deviceId]);

  const reportActivity = useCallback(
    (kind, label) => {
      if (lockState.locked || !identityChosen || !isOnline || !kind || !label) return;
      const now = Date.now();
      const cooldownMs = kind.startsWith('viewed_') ? 8_000 : 25_000;
      if (now - (activityCooldownRef.current[kind] || 0) < cooldownMs) return;
      activityCooldownRef.current[kind] = now;
      updatePartnerActivity(meRef.current, { kind, label }).catch(() => {});
    },
    [lockState.locked, identityChosen, isOnline]
  );

  // Live online/last-seen heartbeat + foreground activity notification
  useEffect(() => {
    if (lockState.locked || !identityChosen) return undefined;
    const sendHeartbeat = (online) => {
      updatePartnerPresence(me, {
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
  }, [lockState.locked, identityChosen, me, deviceId, reportActivity]);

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
    const unsubCouple = subscribeCoupleState((next) => {
      setCoupleState(next);
      const bound = detectDeviceBindingFromState(next, deviceId);
      if (bound && !readIdentitySync().me) {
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
      if (lp && lp.id !== lastPingIdRef.current) {
        const firstLoad = lastPingIdRef.current === null;
        lastPingIdRef.current = lp.id;
        if (!firstLoad && Date.now() - lp.at < 30000) {
          setPingToast(lp);
          haptic(15);
          setTimeout(() => setPingToast(null), 4000);
        }
      }

      const aiPush = next?.lastAiPush;
      if (aiPush?.id && aiPush.id !== lastAiPushIdRef.current) {
        const firstAiLoad = lastAiPushIdRef.current === null;
        lastAiPushIdRef.current = aiPush.id;
        if (!firstAiLoad && aiPush.from !== currentMe && Date.now() - (aiPush.at || 0) < 180_000) {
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
            showInstantNotification(
              aiPush.title || `${aiPush.fromName || 'Partner'} 💘`,
              aiPush.body
            );
            setPingToast({
              id: aiPush.id,
              from: aiPush.from,
              kind: `💘 ${aiPush.body}`,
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
            showInstantNotification(`${senderName} sent a message`, sw.text || '📷 Photo');
            setPingToast({ id: sw.id, from: sw.from, kind: `💌 ${sw.text || '📷 Photo'}`, at: swTs });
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
          showAlarmNotification(`${senderName} is buzzing you`, alarm.message, alarm.mode || 'both');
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
          if (Date.now() - lastPhotoNotifAtRef.current > 8_000) {
            lastPhotoNotifAtRef.current = Date.now();
            showInstantNotification(`${partnerName} sent a photo 📸`, act.label || 'New photo');
          }
          setPingToast({
            id: act.id,
            from: act.who,
            kind: act.label || 'sent a photo 📸',
            at: act.at
          });
          setTimeout(() => setPingToast(null), 3500);
        }
      }

      const pt = next?.typing?.[partnerKey];
      const firstTypingLoad = lastTypingAtRef.current === null;
      if (isTypingFresh(pt)) {
        const isNewEvent = pt.at !== lastTypingAtRef.current;
        lastTypingAtRef.current = pt.at;
        setPartnerTyping({ who: partnerKey, target: pt.target, at: pt.at });
        if (!firstTypingLoad && isNewEvent && !isChatMuted() && Date.now() - lastTypingPushAtRef.current >= 10_000) {
          lastTypingPushAtRef.current = Date.now();
          haptic(6);
          showTypingNotification(partnerName, getTypingContextLabel(pt.target));
        }
      } else {
        if (firstTypingLoad) lastTypingAtRef.current = 0;
        setPartnerTyping(null);
        clearTypingNotification();
      }
    });

    const unsubCheckins = subscribeDailyCheckins((days) => {
      setCheckins(days);
      setCheckinsLoading(false);
      // Warm recent daily check-in photos lazily after startup so UI interactions stay unblocked
      setTimeout(() => {
        days.slice(0, 4).forEach((day) => {
          ['morning', 'evening'].forEach((slot) => {
            ['anuj', 'anvesha'].forEach((who) => {
              const url = day?.[slot]?.[who]?.imageUrl;
              if (url) cacheRemoteMedia(url).catch(() => {});
            });
          });
        });
      }, 1200);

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
        const slotLabel = morningAt >= eveningAt ? 'Morning photo' : 'Evening photo';
        if (activeTabRef.current !== 'checkin') setUnreadCheckin(true);
        setPingToast({
          id: `checkin-${latestAt}`,
          from: partner,
          kind: `sent ${slotLabel} 📸`,
          at: latestAt
        });
        haptic(15);
        if (Date.now() - lastPhotoNotifAtRef.current > 8_000) {
          lastPhotoNotifAtRef.current = Date.now();
          showInstantNotification(`${partnerName} sent a photo 📸`, slotLabel);
        }
        setTimeout(() => setPingToast(null), 4000);
      }
    });

    const unsubDates = subscribeSpecialDates((dates) => {
      setSpecialDates(dates);
    });

    return () => {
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
      const partnerLoc = cur?.locations?.[partnerKey];
      const distanceKm = (myLoc?.lat && myLoc?.lng && partnerLoc?.lat && partnerLoc?.lng)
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
    const prev = lastLocSentRef.current;
    const movedKm = prev.at ? haversineDistanceKm(prev.lat, prev.lng, lat, lng) : 999;
    if (!force && prev.at && movedKm < 0.025 && Date.now() - prev.at < 25_000) return;
    lastLocSentRef.current = { lat, lng, at: Date.now() };
    updatePartnerLocation(meRef.current, { lat, lng, updatedAt: now }).catch(() => {});
  }, []);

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
  }, [sharingLocation, me, pushCoordinates, syncCurrentLocationOnce]);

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
    const partnerId = me === 'anuj' ? 'anvesha' : 'anuj';
    const partnerName =
      coupleState?.profiles?.[partnerId]?.displayName || (partnerId === 'anvesha' ? 'Anvesha' : 'Anuj');

    getFirebaseAuthCredentials(false).then((creds) => {
      if (!alive) return;
      syncNativeBackgroundService({
        projectId: restCfg.projectId,
        apiKey: restCfg.apiKey,
        me,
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
    me,
    coupleState?.profiles,
    sharingLocation,
    permStatus.location,
    permStatus.locationBackground,
    permStatus.battery
  ]);

  // Track real online / offline state silently; only prompt modal on online-only actions
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => {
      setIsOnline(true);
      setOfflineModalOpen(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (!getNavigatorOnline()) {
      setIsOnline(false);
    }
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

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
          await updatePartnerDeviceStatus(me, {
            ringerMode: st.ringerMode || 'normal',
            dndActive: Boolean(st.dndActive),
            airplaneMode: Boolean(st.airplaneMode),
            batteryPct: typeof st.batteryPct === 'number' ? st.batteryPct : null,
            batteryHealth: st.batteryHealth || 'good',
            charging: Boolean(st.charging),
            network: st.network || 'online',
            powerState: 'on',
            platform: 'Android',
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
        const prevMine = coupleStateRef.current?.deviceStatus?.[me] || {};
        const recentAndroid =
          prevMine?.platform === 'Android' &&
          Date.now() - (prevMine?.updatedAt || 0) < 300_000;
        if (recentAndroid) return;

        await updatePartnerDeviceStatus(me, {
          ringerMode: prevMine?.ringerMode || 'normal',
          dndActive: Boolean(prevMine?.dndActive),
          airplaneMode: Boolean(prevMine?.airplaneMode),
          batteryPct: batteryPct ?? prevMine?.batteryPct ?? null,
          batteryHealth: prevMine?.batteryHealth || (batteryPct !== null ? 'good' : ''),
          charging: batteryPct !== null ? charging : Boolean(prevMine?.charging),
          network: navigator.onLine ? 'wifi' : 'offline',
          powerState: 'on',
          platform: 'Web',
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
  }, [lockState.locked, identityChosen, me]);

  const requireInternetFor = useCallback((featureText = 'use this online feature') => {
    setOfflinePromptMsg(`You have to turn on your internet to ${featureText}.`);
    setOfflineModalOpen(true);
  }, []);

  const handleRetryInternet = useCallback(async () => {
    const ok = await probeInternetConnection();
    if (ok) {
      setIsOnline(true);
      setOfflineModalOpen(false);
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
    let idlePreloadTimer = null;

    const ensureImageDecoded = async (url) => {
      if (!url) return null;
      const cached = loadedImgsRef.current.get(url);
      if (cached) return cached;
      try {
        const img = await loadImage(url);
        cacheDecodedImage(url, img);
        return img;
      } catch {
        return null;
      }
    };

    const syncMergedPortraits = async (remoteRaw) => {
      if (!builtInPortraitsRef.current.length) {
        builtInPortraitsRef.current = BUILT_IN_PORTRAITS.map((p) => ({
          ...p,
          src: p.file,
          img: loadedImgsRef.current.get(p.file) || null,
          isCustom: false,
          uploadedBy: 'featured'
        }));
      }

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

      if (!alive) return;
      const mergedList = [...builtInPortraitsRef.current, ...customPortraits];
      setPortraits(mergedList);
      setPortraitsLoading(false);

      // Eagerly decode ONLY the Picture-of-the-Day portrait so canvas paints fast without stalling other views
      const todayKey = getIstDateKey();
      const todaysCustom = mergedList.find(
        (p) => p.isCustom && p.createdAt && getIstDateKey(new Date(p.createdAt)) === todayKey
      );
      const featuredFallback = mergedList[Math.abs(istStatus?.days || 0) % Math.max(1, mergedList.length)];
      const heroTarget = todaysCustom || featuredFallback;
      if (heroTarget && !heroTarget.img) {
        ensureImageDecoded(heroTarget.src).then((img) => {
          if (!alive || !img) return;
          setPortraits((prev) =>
            prev.map((p) => (p.src === heroTarget.src && !p.img ? { ...p, img } : p))
          );
        });
      }
    };

    // Paint cached portrait metadata synchronously on first frame before IndexedDB + cloud sync finish
    const cachedRemoteMeta = getCachedPortraitsMeta();
    if (cachedRemoteMeta.length && !builtInPortraitsRef.current.length) {
      builtInPortraitsRef.current = BUILT_IN_PORTRAITS.map((p) => ({
        ...p,
        src: p.file,
        img: loadedImgsRef.current.get(p.file) || null,
        isCustom: false,
        uploadedBy: 'featured'
      }));
      const quickCustom = cachedRemoteMeta
        .filter((item) => Boolean(item?.imageUrl || item?.src))
        .map((item) => ({
          id: item.id,
          label: item.label || 'Saved Memory',
          caption: item.caption || '',
          uploadedBy: item.uploadedBy || 'anuj',
          liked: Boolean(item.liked),
          createdAt: item.createdAt || 0,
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
      setPortraits([...builtInPortraitsRef.current, ...quickCustom]);
    }
    syncMergedPortraits(cachedRemoteMeta).then(() => {
      if (!alive) return;
      unsubPortraits = subscribeFirestorePortraits((remoteRaw) => {
        syncMergedPortraits(remoteRaw);
        // Warm phone storage cache lazily so future loads need no download without contending with launch
        setTimeout(() => {
          if (!alive) return;
          remoteRaw.slice(-10).forEach((item) => {
            if (item?.imageUrl) cacheRemoteMedia(item.imageUrl).catch(() => {});
          });
        }, 1000);
      });
      idlePreloadTimer = setTimeout(() => {
        BUILT_IN_PORTRAITS.forEach((p) => {
          ensureImageDecoded(p.file).then((img) => {
            if (!alive || !img) return;
            setPortraits((prev) =>
              prev.map((item) => (item.src === p.file && !item.img ? { ...item, img } : item))
            );
          });
        });
      }, 800);
    });

    return () => {
      alive = false;
      clearTimeout(idlePreloadTimer);
      unsubPortraits?.();
    };
  }, []);

  // Ensure the active Living Portrait image is decoded whenever the user selects or advances it
  useEffect(() => {
    const active = portraits[currentIndex];
    if (!active || active.img || !active.src) return;
    let alive = true;
    const cached = loadedImgsRef.current.get(active.src);
    if (cached) {
      setPortraits((prev) => prev.map((p, idx) => (idx === currentIndex ? { ...p, img: cached } : p)));
      return undefined;
    }
    loadImage(active.src)
      .then((img) => {
        loadedImgsRef.current.set(active.src, img);
        if (!alive) return;
        setPortraits((prev) => prev.map((p) => (p.src === active.src && !p.img ? { ...p, img } : p)));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [portraits, currentIndex]);

  useEffect(() => {
    const tickSeconds = activeTab === 'portrait' && homeMode === 'living' && popoverOpen;
    const intervalMs = tickSeconds ? 1000 : 30_000;
    const id = setInterval(() => {
      const next = getIstStatus();
      setIstStatus((prev) => {
        if (
          !tickSeconds &&
          prev.dayLabel === next.dayLabel &&
          prev.greeting?.title === next.greeting?.title &&
          prev.milestone?.key === next.milestone?.key
        ) {
          return prev;
        }
        return next;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [activeTab, homeMode, popoverOpen]);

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

  useEffect(() => {
    if (!popoverOpen) return undefined;
    const onDown = (e) => {
      if (dayWrapRef.current && !dayWrapRef.current.contains(e.target)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [popoverOpen]);

  const handleAutoAdvance = useCallback(() => {
    setCurrentIndex((prev) => (portraits.length ? (prev + 1) % portraits.length : 0));
  }, [portraits.length]);

  // Laptop / desktop keyboard shortcuts on Living Portrait view
  useEffect(() => {
    if (lockState.locked || activeTab !== 'portrait' || homeMode !== 'living' || portraitCamOpen) {
      return undefined;
    }
    const onKeyDown = (e) => {
      if (/^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) return;
      if (e.key === 'ArrowRight' && portraits.length > 1) {
        setCurrentIndex((prev) => (prev + 1) % portraits.length);
      } else if (e.key === 'ArrowLeft' && portraits.length > 1) {
        setCurrentIndex((prev) => (prev - 1 + portraits.length) % portraits.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoMorph((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lockState.locked, activeTab, homeMode, portraitCamOpen, portraits.length]);

  const activePortrait = portraits[currentIndex];
  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const partnerMood = coupleState?.moods?.[partnerKey] || '';
  const partnerPresence = coupleState?.presence?.[partnerKey] || null;
  const todayOccasion = getUpcomingOccasions(specialDates).find((o) => o.isToday);
  const milestone = istStatus.milestone || (todayOccasion ? {
    key: todayOccasion.id,
    title: `${todayOccasion.emoji} ${todayOccasion.title}`,
    line: todayOccasion.line
  } : null);
  const showMilestoneBanner = Boolean(milestone && dismissedMilestoneKey !== milestone.key);

  const myLoc = coupleState?.locations?.[me];
  const partnerLoc = coupleState?.locations?.[partnerKey];
  const liveDistanceText = (myLoc?.lat && partnerLoc?.lat)
    ? formatDistanceLabel(haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng))
    : null;

  useEffect(() => {
    if (!isNativeAppPlatform()) return;
    const pName =
      coupleState?.profiles?.[partnerKey]?.displayName ||
      (partnerKey === 'anvesha' ? 'Anvesha' : 'Anuj');
    const pDev = coupleState?.deviceStatus?.[partnerKey] || null;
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
    const mDone = Boolean(todayCheckinDoc?.morning?.[me]?.imageUrl && todayCheckinDoc?.morning?.[partnerKey]?.imageUrl);
    const eDone = Boolean(todayCheckinDoc?.evening?.[me]?.imageUrl && todayCheckinDoc?.evening?.[partnerKey]?.imageUrl);
    const dailyStatusLine = `☀️ Morning ${mDone ? '✓' : '⏳'} · 🌙 Evening ${eDone ? '✓' : '⏳'}`;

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
  }, [coupleState, partnerKey, me, partnerMood, partnerPresence, liveDistanceText, istStatus?.days, portraits, checkins, specialDates]);

  useEffect(() => {
    if (lockState.locked) return undefined;
    const handleTarget = (target) => {
      if (!target) return;
      try {
        delete window.__agnnuPendingWidgetTarget;
      } catch {
        // Ignore
      }
      if (target === 'portrait') {
        setActiveTab('portrait');
        setHomeMode('album');
      } else if (target === 'checkin') {
        setActiveTab('checkin');
      } else if (target === 'chat') {
        setActiveTab('couple');
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('agnnu:open-whisper-chat'));
        }, 80);
      } else if (target === 'couple') {
        setActiveTab('couple');
      }
    };
    if (typeof window !== 'undefined' && window.__agnnuPendingWidgetTarget) {
      handleTarget(window.__agnnuPendingWidgetTarget);
    } else if (isNativeAppPlatform()) {
      window.Capacitor?.Plugins?.AppPermissions?.consumePendingWidgetTarget?.()
        .then((res) => {
          if (res?.target) handleTarget(res.target);
        })
        .catch(() => {});
    }
    const onWidgetEvent = (e) => handleTarget(e?.detail);
    window.addEventListener('agnnu:widget-action', onWidgetEvent);
    return () => window.removeEventListener('agnnu:widget-action', onWidgetEvent);
  }, [lockState.locked]);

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
      await showInstantNotification('Alerts Enabled ❤️', 'Morning, night, chat, and special day alerts are ready');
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
        const partnerId = me === 'anuj' ? 'anvesha' : 'anuj';
        const partnerName =
          coupleState?.profiles?.[partnerId]?.displayName || (partnerId === 'anvesha' ? 'Anvesha' : 'Anuj');
        const creds = await getFirebaseAuthCredentials(false).catch(() => ({}));
        await syncNativeBackgroundService({
          projectId: restCfg.projectId,
          apiKey: restCfg.apiKey,
          me,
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
    await sendCouplePing(me, 'Coming ✓').catch(() => {});
  }, [stopIncomingAlarm, me]);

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

  const handleSave = async () => {
    haptic(10);
    const filename = `iloveyou-${activePortrait ? activePortrait.id : 'portrait'}.png`;
    if (navigator.canShare && canvasApiRef.current) {
      try {
        const blob = await canvasApiRef.current.toBlob();
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'Agnnu' });
            return;
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const url = canvasApiRef.current?.toDataURL();
    if (!url) return;
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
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
    setPortraits((prev) => {
      const next = prev.filter((p) => p.id !== photo.id);
      setCurrentIndex((idx) => Math.max(0, Math.min(idx, Math.max(0, next.length - 1))));
      return next;
    });
  };

  const handleRemoveCustom = () => handleRemovePhoto(activePortrait);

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

  const handlePlayPortrait = (photoId) => {
    const idx = portraits.findIndex((p) => p.id === photoId);
    if (idx >= 0) setCurrentIndex(idx);
    handleChangeHomeMode('living');
  };

  const handleSetAlbumWallpaper = async (srcUrl) => {
    handleChangeWallpaper({ id: 'custom', customUrl: srcUrl });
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
      uploadedBy: photo.uploadedBy || me,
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
              uploadedBy: me,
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
              uploadedBy: me,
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
                uploadedBy: me,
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

      if (results.some(Boolean)) {
        setCurrentIndex((prev) => prev);
        reportActivity('sent_photo', 'Added a new photo 📸');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveDailyToAlbum = async ({ localDataUrl, finalUrl, img, cloudinaryPublicId, slot }) => {
    const id = `daily-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const label = slot === 'morning' ? 'Morning glow' : 'Evening glow';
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
          uploadedBy: me,
          liked: false,
          createdAt,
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
      uploadedBy: me,
      liked: false,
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

  const currentSlot = getCurrentCheckinSlot();
  const todayIstKey = getIstDateKey();
  const todayCheckinDoc = checkins.find((d) => d.dateKey === todayIstKey);
  const myCurrentSlotMissing = !todayCheckinDoc?.[currentSlot]?.[me]?.imageUrl;
  const myDailyAnswerMissing = !coupleState?.dailyAnswers?.[todayIstKey]?.[me];

  // Notify once per slot when daily photo task or reflection question is still left
  useEffect(() => {
    if (lockState.locked || !identityChosen || !notifEnabled || checkinsLoading) return;
    const pendingTasks = [];
    if (myCurrentSlotMissing) {
      pendingTasks.push(`${currentSlot === 'morning' ? 'Morning' : 'Evening'} check-in photo`);
    }
    if (myDailyAnswerMissing) {
      pendingTasks.push("Today's reflection question");
    }
    if (pendingTasks.length === 0) return;

    const slotStamp = `${todayIstKey}:${currentSlot}`;
    try {
      if (localStorage.getItem('agnnu_task_left_notified_v1') === slotStamp) return;
      localStorage.setItem('agnnu_task_left_notified_v1', slotStamp);
    } catch {
      return;
    }

    const timer = setTimeout(() => {
      showInstantNotification('Task left today ✨', pendingTasks.join(' & '));
    }, 3500);
    return () => clearTimeout(timer);
  }, [
    lockState.locked,
    identityChosen,
    notifEnabled,
    checkinsLoading,
    todayIstKey,
    currentSlot,
    myCurrentSlotMissing,
    myDailyAnswerMissing
  ]);

  const switchToTab = useCallback((nextTab) => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    setActiveTab((prev) => {
      if (prev === nextTab) return prev;
      const prevIdx = TABS.findIndex((t) => t.id === prev);
      const nextIdx = TABS.findIndex((t) => t.id === nextTab);
      setTabDirection(nextIdx >= prevIdx ? 1 : -1);
      return nextTab;
    });
    if (nextTab === 'checkin') setUnreadCheckin(false);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
        recordScreenTransition(nextTab, dt);
      });
    }
  }, []);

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
      if (activeTab === 'portrait' && homeMode === 'living') {
        handleChangeHomeMode('album');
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
    homeMode,
    handleDismissUpdate,
    switchToTab
  ]);

  const handleViewportTouchStart = (e) => {
    if (
      e.touches.length !== 1 ||
      lockState.locked ||
      identityPickerOpen ||
      quickTrayOpen ||
      profileSettingsOpen ||
      portraitCamOpen ||
      incomingAlarm ||
      (activeTab === 'couple' && usArrangeMode) ||
      (activeTab === 'portrait' && homeMode === 'living')
    ) {
      tabSwipeRef.current = { x: 0, y: 0, blocked: true };
      return;
    }
    const target = e.target;
    const blocked = Boolean(
      target?.closest?.('.overflow-x-auto, input, textarea, select, canvas, [data-no-tab-swipe]')
    );
    tabSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, blocked };
  };

  const handleViewportTouchEnd = (e) => {
    const start = tabSwipeRef.current;
    if (start.blocked || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 62 || Math.abs(dx) < Math.abs(dy) * 1.65) return;

    const curIdx = TABS.findIndex((t) => t.id === activeTab);
    if (curIdx < 0) return;
    const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
    if (nextIdx >= 0 && nextIdx < TABS.length) {
      haptic(8);
      switchToTab(TABS[nextIdx].id);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <main
      data-theme={resolvedTheme}
      onTouchStart={handleViewportTouchStart}
      onTouchEnd={handleViewportTouchEnd}
      className="fixed inset-0 overflow-hidden opacity-100"
      style={{
        backgroundColor:
          resolvedTheme === 'light'
            ? '#FAF6F2'
            : resolvedTheme === 'romance'
              ? '#140B0F'
              : '#121113'
      }}
    >
      {/* Subtle Ambient Theme Surface Layer (Non-Personal) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
        style={
          bgImageUrl
            ? {
                backgroundImage: `url("${bgImageUrl}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }
            : { background: activeWallpaperPreset.background }
        }
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-colors duration-200"
        style={{
          background: activeTab === 'portrait' && homeMode === 'living'
            ? 'rgba(10, 8, 10, 0.44)'
            : resolvedTheme === 'light'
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
              const kind = String(pingToast.kind || '').toLowerCase();
              setPingToast(null);
              if (kind.includes('photo')) {
                switchToTab('checkin');
              } else if (kind.includes('whisper') || kind.includes('message')) {
                switchToTab('couple');
                setTimeout(() => window.dispatchEvent(new CustomEvent('agnnu:open-whisper-chat')), 80);
              } else {
                switchToTab('couple');
              }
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
        <motion.div
          key={activeTab === 'portrait' ? `portrait-${homeMode}` : activeTab}
          initial={{ opacity: 0.72, x: tabDirection >= 0 ? 12 : -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.14, ease: [0.2, 0, 0, 1] }}
          style={{ willChange: 'transform, opacity' }}
          className="h-full w-full"
        >
          <Suspense fallback={<TabSuspenseFallback activeTab={activeTab} />}>
              {/* Tab 3A: Home Shared Photo Album */}
              {activeTab === 'portrait' && homeMode === 'album' && (
                <AlbumView
                  portraits={portraits}
                  loadingPortraits={portraitsLoading}
                  me={me}
                  profiles={coupleState?.profiles}
                  isOnline={isOnline}
                  onRequireInternet={requireInternetFor}
                  onTrackActivity={reportActivity}
                  onOpenSettings={() => setProfileSettingsOpen(true)}
                  onSwitchMe={openIdentityPicker}
                  onChangeHomeMode={handleChangeHomeMode}
                  istStatus={istStatus}
                  uploading={uploading}
                  onUploadFiles={processPortraitFiles}
                  onOpenCamera={(cap) => {
                    pendingCamCaptionRef.current = cap || '';
                    setPortraitCamOpen(true);
                  }}
                  onPlayPortrait={handlePlayPortrait}
                  onSetWallpaper={handleSetAlbumWallpaper}
                  onUpdatePhoto={handleUpdatePortraitPhoto}
                  onDeletePhoto={handleRemovePhoto}
                  onToggleLike={handleTogglePhotoLike}
                  haptic={haptic}
                />
              )}

      {/* Tab 1B: Living Portrait */}
      {activeTab === 'portrait' && homeMode === 'living' && (
        <>
          <div
            className="fixed inset-0 z-0 transition-transform duration-300 ease-out"
            style={{ transform: `scale(${portraitZoom})`, transformOrigin: 'center center' }}
          >
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[#0D0A0C]">
                  <CircleNotch className="h-7 w-7 animate-spin text-[var(--accent)]" />
                </div>
              }
            >
              <PortraitCanvas
                ref={canvasApiRef}
                portraits={portraits}
                currentIndex={currentIndex}
                motion={motionMode}
                renderMode={renderMode}
                autoMorph={autoMorph && !lockState.locked && !portraitCamOpen}
                onAutoAdvance={handleAutoAdvance}
              />
            </Suspense>
          </div>

          <header
            className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center bg-gradient-to-b from-black/88 via-black/50 to-transparent px-3 pb-5"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
          >
            <div className="flex w-full max-w-[460px] md:max-w-[600px] flex-col items-center gap-2">
              <div className="pointer-events-auto flex w-full items-center justify-between gap-1.5 rounded-full border border-white/14 bg-[#141114]/94 px-1.5 py-1.5 backdrop-blur-xl shadow-[0_12px_32px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 items-center gap-1">
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => {
                      haptic(6);
                      handleChangeHomeMode('album');
                    }}
                    title="Back to Album"
                    aria-label="Back to Album"
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11.5px] font-semibold text-[#F6F1EE] transition-colors hover:bg-white/16 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#D98A99]" weight="bold" />
                    <span>Back</span>
                  </motion.button>
                  {!isOnline && (
                    <span
                      title="Offline"
                      aria-label="Offline"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-300/25 bg-amber-500/12 text-amber-200"
                    >
                      <WifiSlash className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                <div
                  ref={dayWrapRef}
                  className="relative flex min-w-0 flex-col items-center justify-center"
                  onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setPopoverOpen(true)}
                  onMouseLeave={() => window.matchMedia('(hover: hover)').matches && setPopoverOpen(false)}
                >
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      haptic(6);
                      setPopoverOpen((o) => !o);
                    }}
                    aria-expanded={popoverOpen}
                    aria-haspopup="dialog"
                    className={`font-mono-num inline-flex h-8 shrink-0 items-center rounded-full border px-2.5 text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
                      milestone || popoverOpen
                        ? 'border-[#D98A99]/60 bg-[#D98A99] text-[#180D11]'
                        : 'border-white/14 bg-white/8 text-[#F6F1EE] hover:bg-white/14'
                    }`}
                  >
                    {istStatus.dayLabel}
                  </motion.button>

                  <AnimatePresence>
                    {popoverOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.96 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        role="dialog"
                        aria-label="Propose Day Details"
                        className="absolute top-[calc(100%+12px)] left-1/2 z-[90] w-[244px] -translate-x-1/2 rounded-2xl border border-white/15 bg-[#161316] px-4 py-3.5 text-center text-[#F6F1EE] shadow-[0_20px_48px_rgba(0,0,0,0.88)]"
                      >
                        <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D98A99]">
                          Propose Day
                        </div>
                        <div className="font-editorial mb-2 text-[17px] italic font-medium tracking-tight text-[#F6F1EE]">
                          18 November 2026
                        </div>
                        <div className="font-mono-num mb-1.5 rounded-xl bg-white/8 px-2.5 py-1.5 text-[11px] font-medium text-[#D98A99]">
                          {istStatus.liveText}
                        </div>
                        {liveDistanceText && (
                          <div className="mb-1 text-[11px] font-semibold text-[#F6F1EE]/90">
                            {liveDistanceText}
                          </div>
                        )}
                        <div className="text-[11px] text-[#B7ADB1]">
                          Shared live counter
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => {
                      haptic(6);
                      setPortraitZoom((z) => (z === 1 ? 1.18 : z === 1.18 ? 1.38 : 1));
                    }}
                    title="Cycle portrait zoom"
                    aria-label="Cycle portrait zoom"
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-full px-2 text-[10.5px] font-mono-num font-semibold transition-colors cursor-pointer ${
                      portraitZoom > 1
                        ? 'bg-[#D98A99] text-[#180D11]'
                        : 'bg-white/10 text-[#F6F1EE] hover:bg-white/16'
                    }`}
                  >
                    <MagnifyingGlassPlus className="h-3.5 w-3.5" />
                    <span>{portraitZoom === 1 ? '1x' : `${portraitZoom.toFixed(1)}x`}</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => {
                      haptic(8);
                      setAutoMorph((v) => !v);
                    }}
                    title={autoMorph ? 'Pause cycle' : 'Play cycle'}
                    aria-label="Toggle auto-cycle"
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      autoMorph
                        ? 'bg-[#D98A99] text-[#180D11]'
                        : 'bg-white/10 text-[#F6F1EE] hover:bg-white/16'
                    }`}
                  >
                    {autoMorph ? <Pause className="h-3.5 w-3.5" weight="fill" /> : <Play className="h-3.5 w-3.5 pl-0.5" weight="fill" />}
                  </motion.button>

                  {activePortrait?.isCustom && (
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={handleRemoveCustom}
                      title="Remove photo"
                      aria-label="Remove saved photo"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#F6F1EE] transition-colors hover:bg-red-500/25 hover:text-red-200 cursor-pointer"
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </motion.button>
                  )}

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={handleSave}
                    title="Save snapshot"
                    aria-label="Save snapshot"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#F6F1EE] transition-colors hover:bg-white/16 cursor-pointer"
                  >
                    <DownloadSimple className="h-3.5 w-3.5" />
                  </motion.button>
                </div>
              </div>

              <AnimatePresence>
                {showMilestoneBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    className="pointer-events-auto flex w-[min(312px,86vw)] items-start justify-between gap-2.5 rounded-2xl border border-white/15 bg-[#1A181B]/97 px-3.5 py-2.5 text-left text-[#F6F1EE] shadow-[0_14px_34px_rgba(0,0,0,0.65)]"
                  >
                    <div className="min-w-0">
                      <div className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#D98A99]">
                        {milestone.title}
                      </div>
                      <div className="font-editorial text-[13px] italic leading-snug text-[#F6F1EE]">
                        {milestone.line}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        haptic(6);
                        setDismissedMilestoneKey(milestone.key);
                      }}
                      aria-label="Dismiss reminder"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#F6F1EE]/80 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </header>

          {/* Editorial Dark Gallery Console above Floating Navigation */}
          <div
            className="pointer-events-none fixed inset-x-0 z-10 flex justify-center px-3 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] md:bottom-[100px]"
          >
            <div
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }
              }}
              onTouchEnd={(e) => {
                if (e.changedTouches.length !== 1 || portraits.length < 2) return;
                const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
                const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                  haptic(8);
                  setCurrentIndex((prev) => (prev + (dx < 0 ? 1 : -1) + portraits.length) % portraits.length);
                }
              }}
              className="pointer-events-auto flex w-full max-w-[440px] md:max-w-[540px] flex-col gap-2.5 rounded-2xl border border-white/14 bg-[#161316]/94 p-2.5 text-[#F6F1EE] shadow-[0_18px_42px_rgba(0,0,0,0.68)]"
            >
              <div className="flex w-full flex-wrap items-center justify-center gap-2 px-0.5 py-0.5" role="tablist" aria-label="Portraits">
                {portraits.map((p, idx) => {
                  const isActive = idx === currentIndex;
                  return (
                    <motion.button
                      key={p.id}
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      animate={{ scale: isActive ? 1.07 : 1, opacity: isActive ? 1 : 0.55 }}
                      transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                      role="tab"
                      aria-label={p.label}
                      aria-selected={isActive}
                      onClick={() => {
                        haptic(6);
                        setCurrentIndex(idx);
                      }}
                      className={`h-9 w-9 max-[350px]:h-[32px] max-[350px]:w-[32px] shrink-0 overflow-hidden rounded-[9px] bg-[#242024] cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-[#D98A99] shadow-[0_4px_12px_rgba(0,0,0,0.4)]'
                          : 'ring-1 ring-white/15'
                      }`}
                    >
                      <img
                        src={p.src}
                        alt={p.label}
                        className="block h-full w-full object-cover"
                        style={p.thumbPos ? { objectPosition: p.thumbPos } : undefined}
                      />
                    </motion.button>
                  );
                })}
              </div>

              <div className="h-px w-full bg-white/10" aria-hidden="true" />

              <div className="grid grid-cols-4 rounded-xl bg-white/6 p-[3px]" role="group" aria-label="Motion">
                {MOTIONS.map((m) => {
                  const active = motionMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        haptic(6);
                        setMotionMode(m.id);
                      }}
                      className={`relative z-0 h-[28px] rounded-[9px] px-1 text-[11.5px] whitespace-nowrap transition-colors cursor-pointer ${
                        active ? 'font-semibold text-[#180D11]' : 'font-medium text-[#A69CA0]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="motion-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-[9px] bg-[#D98A99] shadow-sm"
                        />
                      )}
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid w-full grid-cols-[1.15fr_1fr] gap-1.5">
                <div className="grid grid-cols-2 rounded-xl bg-white/6 p-[3px]" role="group" aria-label="Portrait style">
                  {MODES.map((m) => {
                    const active = renderMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          haptic(8);
                          setRenderMode(m.id);
                        }}
                        className={`relative z-0 h-[30px] rounded-[9px] px-1.5 text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                          active ? 'font-semibold text-[#180D11]' : 'font-medium text-[#A69CA0]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="mode-pill"
                            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-[9px] bg-[#D98A99] shadow-sm"
                          />
                        )}
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    haptic(8);
                    setPortraitCamOpen(true);
                  }}
                  title="Camera or add photos directly"
                  className="inline-flex h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#D98A99] px-2.5 text-[11.5px] font-semibold tracking-wide text-[#180D11] whitespace-nowrap transition-opacity disabled:opacity-65"
                >
                  {uploading ? (
                    <>
                      <CircleNotch className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" weight="bold" />
                      <span>Add photo</span>
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          </div>
        </>
      )}

              {/* Tab 2, Study Tab & Tab 3 */}
              {activeTab === 'study' && (
                <StudyTabView
                  me={me}
                  coupleState={coupleState}
                  onOpenSettings={() => setProfileSettingsOpen(true)}
                  isOnline={isOnline}
                  haptic={haptic}
                />
              )}

              {activeTab === 'checkin' && (
                <DailyCheckinView
                  me={me}
                  profiles={coupleState?.profiles}
                  onOpenSettings={() => setProfileSettingsOpen(true)}
                  onSwitchMe={openIdentityPicker}
                  checkins={checkins}
                  specialDates={specialDates}
                  loading={checkinsLoading}
                  isOnline={isOnline}
                  onRequireInternet={requireInternetFor}
                  onTrackActivity={reportActivity}
                  onSaveDailyToAlbum={handleSaveDailyToAlbum}
                  haptic={haptic}
                />
              )}

              {activeTab === 'couple' && (
                <CoupleSpaceView
                  me={me}
                  onOpenSettings={() => setProfileSettingsOpen(true)}
                  coupleState={coupleState}
                  specialDates={specialDates}
                  istStatus={istStatus}
                  sharingLocation={sharingLocation}
                  locationPermStatus={permStatus.location}
                  onRequestLocation={handleRequestLocationPermission}
                  onRefreshLocation={() => syncCurrentLocationOnce(true)}
                  myCurrentSlotMissing={myCurrentSlotMissing}
                  currentSlot={currentSlot}
                  portraits={portraits}
                  onOpenDaily={() => switchToTab('checkin')}
                  onOpenAlbum={() => {
                    switchToTab('portrait');
                    handleChangeHomeMode('album');
                  }}
                  onOpenLiving={() => {
                    switchToTab('portrait');
                    handleChangeHomeMode('living');
                  }}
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
      </TabErrorBoundary>

      {/* Flutter-Style Draggable Quick Tray Sheet (Swipe up from bottom bar or tap handle) */}
      {!lockState.locked && (
        <Suspense fallback={null}>
          <QuickTraySheet
            open={quickTrayOpen}
            me={me}
            coupleState={coupleState}
            istStatus={istStatus}
            myCurrentSlotMissing={myCurrentSlotMissing}
            currentSlot={currentSlot}
            onClose={() => setQuickTrayOpen(false)}
            onOpenDaily={() => switchToTab('checkin')}
            onOpenLiving={() => {
              switchToTab('portrait');
              handleChangeHomeMode('living');
            }}
            onOpenSettings={() => setProfileSettingsOpen(true)}
            onSwitchMe={openIdentityPicker}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Profile & System Settings Panel (opened from Profile pill in top nav) */}
      {!lockState.locked && (
        <Suspense fallback={null}>
          <ProfileSettingsView
            open={profileSettingsOpen}
            me={me}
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
            currentMe={me}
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

      {/* Contextual Offline / Turn-On-Internet Popup (for online-only Albums, Settings & Cloud Actions) */}
      {offlineModalOpen && (
        <Suspense fallback={null}>
          <OfflineModal
            open
            featureMessage={offlinePromptMsg}
            onRetry={handleRetryInternet}
            onDismiss={() => setOfflineModalOpen(false)}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Background sync runs silently; no sync status banners shown in UI */}

      {/* In-App Update Available Modal (Native Android App Only) */}
      {isNativeAppPlatform() && !lockState.locked && updateModalOpen && availableUpdate && (
        <Suspense fallback={null}>
          <UpdateModal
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
        onTouchStart={(e) => {
          if (e.touches.length === 1) navPullRef.current = { y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (e.changedTouches.length !== 1) return;
          const dy = e.changedTouches[0].clientY - navPullRef.current.y;
          if (dy < -28) {
            haptic(10);
            setQuickTrayOpen(true);
          }
        }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] md:bottom-[20px] left-1/2 z-30 w-[min(calc(100vw-24px),400px)] -translate-x-1/2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-nav)] p-1.5 shadow-[var(--shadow-nav)] transition-colors duration-150"
      >
        <div className="grid h-[54px] w-full grid-cols-4 items-stretch gap-1">
          {TABS.map(({ id, label, Icon }) => {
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
                  if (id === 'portrait') handleChangeHomeMode('album');
                  switchToTab(id);
                }}
                className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full select-none transition-colors duration-200 cursor-pointer ${
                  active
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="flutter-nav-pill"
                    transition={{ type: 'spring', stiffness: 500, damping: 36, mass: 0.7 }}
                    className="absolute inset-0 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-tint)]"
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
                    <Icon className="h-[26px] w-[26px]" active={active} />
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

      {/* App Lock Overlay */}
      <AnimatePresence>
        {lockState.checked && lockState.locked && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50"
          >
            <AppLock
              initialMode={lockState.mode}
              onUnlock={handleUnlock}
              onCancelChange={() => setLockState((prev) => ({ ...prev, locked: false, mode: 'unlock' }))}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
    </MotionConfig>
  );
}
