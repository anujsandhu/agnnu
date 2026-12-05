import { createOperationId } from '../services/offline/OperationRegistry.js';
import { getDailyPhoto } from '../utils/dailyPhoto.js';
import { memo, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'framer-motion';
import {
  Alarm,
  AirplaneTilt,
  ArrowClockwise,
  ArrowsDownUp,
  ArrowSquareOut,
  BatteryCharging,
  BatteryMedium,
  BellRinging,
  BellSlash,
  CalendarPlus,
  CaretDown,
  CaretUp,
  CellSignalFull,
  Check,
  HeartStraight,
  DotsSixVertical,
  Heart,
  Moon,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  Power,
  Sparkle,
  SpeakerHigh,
  Trash,
  Vibrate,
  WifiHigh,
  X
} from '@phosphor-icons/react';
import {
  BucketStar3D,
} from './Icons3D.jsx';
import { launchConfetti } from '../utils/confetti.js';
import { M3_CARD_EXPAND, M3_ITEM_MOTION, M3_TOAST_MOTION, m3CardProps } from '../utils/androidMotion.js';
import { hapticLight, hapticSuccess } from '../utils/haptics.js';
import { useAppStore } from '../store/useAppStore.js';
import {
  DEFAULT_US_TILE_ORDER,
  loadBucketOrder,
  loadTileOrder,
  saveBucketOrder,
  saveTileOrder
} from '../utils/tileOrder.js';
import { US_FEATURES, UsFeatureTray, useUsNavigation } from './UsNavigation.jsx';
import { watchUsCollection } from './usCollection.js';
import Premium3DIcon from './Premium3DIcon.jsx';
import UsDashboard from './UsDashboard.jsx';
import SoundtrackSheet from './SoundtrackSheet.jsx';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import WhisperChatModal from './WhisperChatModal.jsx';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { Button } from './ui/Button.jsx';
import { ConfirmDialog } from './ui/Dialog.jsx';
import { hasHigherTray } from './ui/BottomSheet.jsx';
import { EmptyState } from './ui/EmptyState.jsx';
import {
  isPoisonedPartnerEntry,
  isValidCoordinates,
  resolveSafePartnerLocation
} from '../utils/locationOwnership.js';
import { InAppSelect } from './ui/InAppSelect.jsx';
import { InAppDatePicker } from './ui/InAppDatePicker.jsx';
import { addToPhoneCalendar, openGoogleCalendar } from '../utils/calendarIntegration.js';
import {
  addBucketItem,
  addLoveNote,
  addSpecialDate,
  deleteBucketItem,
  deleteLoveNote,
  deleteSpecialDate,
  getCachedBucketList,
  getCachedLoveNotes,
  isFirebaseConfigured,
  saveCustomMoods,
  saveCustomQuickNotes,
  saveDailyAnswer,
  saveDailyQuestionPrompt,
  saveSecretWhisper,
  saveSongOfTheDay,
  sendAiFlirtNotification,
  sendCoupleAlarm,
  sendCouplePing,
  subscribeBucketList,
  subscribeLoveNotes,
  toggleBucketItem,
  updateBucketItem,
  updateLoveNote,
  updatePartnerMood
} from '../services/firestore.js';
import {
  BucketRepo,
  DELIVERY_STATUS,
  LocalDatabase,
  LoveNotesRepo,
  MessagingEngine,
  MoodsRepo,
  OPS,
  SyncEngine
} from '../services/offline/index.js';
import {
  getRetentionCutoffMs,
  getRetentionOption,
  isChatMuted,
  setChatMuted
} from '../utils/chatPreferences.js';
import {
  generateAiCringeFlirtNotification,
  generateFreshAlarmMessage,
  generateFreshLoveNoteSuggestion,
  generateFreshWhisperSuggestion,
  getOrCreateDailyQuestion
} from '../services/groq.js';
import { primeAlarmAudio, startAlarmFeedback } from '../utils/alarmAudio.js';
import { getTypingContextLabel, isTypingFresh, useTypingReporter } from '../utils/typingIndicator.js';
import { DARK_ROMANCE_PINGS } from '../data/themesAndWallpapers.js';
import {
  ALARM_MODE_META,
  ALARM_QUICK_MSGS,
  getSavedAlarmMode,
  MOODS,
  PINGS,
  QUICK_NOTES,
  saveAlarmMode
} from '../data/quickActions.js';
import {
  formatDistanceLabel,
  getTodaysQuestion,
  getUpcomingOccasions,
  haversineDistanceKm
} from '../utils/istTime.js';

const ALARM_MODE_ICONS = {
  both: Alarm,
  vibrate: Vibrate,
  ring: SpeakerHigh
};

const ALARM_MODES = ALARM_MODE_META.map((item) => ({
  ...item,
  Icon: ALARM_MODE_ICONS[item.id]
}));

const BUCKET_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'dream', label: 'Date' },
  { id: 'travel', label: 'Travel' },
  { id: 'cozy', label: 'Cozy' },
  { id: 'milestone', label: 'Milestone' }
];

const PING_ICONS = {
  miss: 'heart',
  hug: 'hug',
  kiss: 'kiss',
  date: 'calendar',
  obsessed: 'letters',
  craving: 'heart',
  midnight: 'kiss',
  candle: 'hug'
};

const INLINE_SECTIONS = ['moments', 'plans', 'letters'];

const BUCKET_PICKER_OPTIONS = BUCKET_CATEGORIES.filter((c) => c.id !== 'all');

const WHISPER_QUICK_REPLIES = [
  'Missing you 🤍',
  'Thinking of u ✨',
  'Call me? 📞',
  'On my way 🚗',
  'Love you ❤️'
];

const BUCKET_BADGE_MAP = {
  dream: 'Date',
  travel: 'Travel',
  cozy: 'Cozy',
  milestone: 'Milestone'
};

function UsCard({ tileId, children }) {
  const anchor = tileId === 'alarm' ? 'signal' : tileId === 'question' ? 'reflection' : undefined;
  return <section className="us-card us-panel" data-tile={tileId} data-notification-anchor={anchor}>{children}</section>;
}

function CardHeader({ icon, title, right }) {
  return (
    <div className="us-panel-header">
      <Premium3DIcon name={icon} size={29} />
      <h2>{title}</h2>
      {right}
    </div>
  );
}

function formatRelative(ts) {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function DraggableUsSection({ id, title, index, haptic }) {
  const dragControls = useDragControls();
  return (
    <Reorder.Item
      value={id}
      dragListener={false}
      dragControls={dragControls}
      whileDrag={{ scale: 1.015, zIndex: 30, boxShadow: '0 18px 40px rgba(0,0,0,0.38)' }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      data-no-tab-swipe
      className="us-card list-none p-2 select-none"
    >
      <div
        onPointerDown={(e) => {
          haptic?.(8);
          dragControls.start(e);
        }}
        style={{ touchAction: 'none' }}
        className="flex cursor-grab items-center justify-between gap-2 rounded-xl px-2 py-1.5 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <DotsSixVertical className="h-4.5 w-4.5 text-[var(--accent)]" weight="bold" />
          <span className="font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent-tint)] px-1.5 text-[10.5px] font-bold text-[var(--accent)]">
            #{index + 1}
          </span>
          <span className="text-[12px] font-semibold text-[var(--text-primary)]">
            {title}
          </span>
        </div>
        <span className="text-[10.5px] font-medium text-[var(--text-muted)]">Hold &amp; drag</span>
      </div>
    </Reorder.Item>
  );
}

const CoupleSpaceView = memo(function CoupleSpaceView({
  localForecast,
  me,
  deviceId = '',
  myUid = null,
  cloudAccessStatus,
  cloudAccessReason,
  notificationFocus,
  onOpenSettings,
  coupleState,
  specialDates,
  todayCheckinDoc,
  hasLocalDailyPhoto,
  checkinsLoading,
  istStatus,
  sharingLocation,
  locationPermStatus = 'prompt',
  onRequestLocation,
  onRefreshLocation,
  portraits = [],
  onOpenDaily,
  resolvedTheme,
  isOnline = true,
  onRequireInternet,
  onTrackActivity,
  editingLayout = false,
  onChangeEditingLayout,
  haptic
}) {
  const [bucketList, setBucketList] = useState(getCachedBucketList);
  const [bucketLoading, setBucketLoading] = useState(false);
  const [bucketFilter, setBucketFilter] = useState('all');
  const [bucketReorderMode, setBucketReorderMode] = useState(false);
  const [bucketOrder, setBucketOrder] = useState(() => loadBucketOrder(me));
  const [newBucketCategory, setNewBucketCategory] = useState('dream');
  const [newDateText, setNewDateText] = useState('');
  const [editingBucketId, setEditingBucketId] = useState(null);
  const [editingBucketTitle, setEditingBucketTitle] = useState('');
  const [editingBucketCat, setEditingBucketCat] = useState('dream');

  const [loveNotes, setLoveNotes] = useState(getCachedLoveNotes);
  const [notesLoading, setNotesLoading] = useState(false);
  const [expandedNoteId, setExpandedNoteId] = useState(null);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const syncStatus = useAppStore((s) => s.syncStatus);
  const lastSyncAt = useAppStore((s) => s.lastSyncAt);
  const [reconnectingCloud, setReconnectingCloud] = useState(false);
  const failedCount = useAppStore(s => s.failedCount);
  const failedType = useAppStore(s => s.failedType);
  const failedFeature = { DAILY_ANSWER_SAVE: 'Daily Moments', CHECKIN_SUBMIT: 'Daily photo',
    CONNECTION_NOTE: 'Quick note', ATTACHMENT_UPLOAD: 'Media upload', MESSAGE_SEND: 'Chat message' }[failedType];
  const needsCloudReconnect = cloudAccessStatus === 'blocked';
  const canRetrySync = !reconnectingCloud && isOnline && (needsCloudReconnect || syncStatus === 'error');
  const syncLabel = reconnectingCloud ? 'Checking cloud access…' : !isOnline || syncStatus === 'offline'
    ? 'Offline · Saved on device'
    : needsCloudReconnect
      ? (cloudAccessReason === 'membership' ? 'Pairing record missing · Check device' : cloudAccessReason === 'authentication' ? 'Sign-in needs attention · Tap to retry' : 'Cloud access unavailable · Tap to retry')
      : cloudAccessStatus === 'connecting'
        ? 'Connecting to cloud'
        : syncStatus === 'syncing'
          ? 'Syncing'
          : syncStatus === 'error'
            ? (failedFeature ? `${failedFeature} needs retry · Tap for details` : failedCount ? `${failedCount} saved ${failedCount === 1 ? 'change needs' : 'changes need'} retry · Tap for details` : 'Sync needs attention · Tap for details')
            : lastSyncAt
              ? `Synced ${formatRelative(lastSyncAt)}`
              : cloudAccessStatus === 'ready' ? 'Cloud sync connected' : 'Saved on device';

  const [dailyDraft, setDailyDraft] = useState('');
  const [dailySubmission, setDailySubmission] = useState(null);
  const [confirmedMoment, setConfirmedMoment] = useState(null);
  const [queuedDailyAnswer, setQueuedDailyAnswer] = useState(null);
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [addToGoogleAfterSave, setAddToGoogleAfterSave] = useState(true);
  const [expandedOccCalId, setExpandedOccCalId] = useState(null);
  const [whisperDraft, setWhisperDraft] = useState('');
  const [optimisticWhispers, setOptimisticWhispers] = useState([]);
  const [whisperSending, setWhisperSending] = useState(false);
  const { feature, openFeature, closeFeature } = useUsNavigation();
  const whisperOpen = feature === 'whisper';
  const soundtrackOpen = feature === 'soundtrack';
  const signalOpen = feature === 'signal';
  const showHomeContent = !editingLayout;

  useEffect(() => {
    const target = notificationFocus?.target;
    if (target === 'chat') openFeature('whisper');
    else if (target === 'soundtrack') openFeature('soundtrack');
    else if (target === 'signal') openFeature('signal');
    else if (['connection', 'reflection', 'plans', 'letters'].includes(target)) closeFeature();
  }, [notificationFocus, openFeature, closeFeature]);

  useEffect(() => {
    if (!notificationFocus?.share) return;
    if (notificationFocus.target === 'chat') setWhisperDraft(notificationFocus.share.text);
    if (notificationFocus.target === 'reflection') setDailyDraft(notificationFocus.share.text);
  }, [notificationFocus]);

  const inlineTarget = ['connection', 'reflection', 'plans', 'letters'].includes(notificationFocus?.target);
  useNotificationHighlight(!feature && inlineTarget ? notificationFocus : null, notificationFocus?.target);
  useNotificationHighlight(signalOpen && notificationFocus?.target === 'signal' ? notificationFocus : null, 'signal');

  useEffect(() => {
    if (!signalOpen && !soundtrackOpen) return undefined;
    const onBack = (event) => {
      if (event.detail?.fromHistory || event.defaultPrevented || hasHigherTray(110)) return;
      event.preventDefault();
      closeFeature();
    };
    window.addEventListener('agnnu:back', onBack);
    return () => window.removeEventListener('agnnu:back', onBack);
  }, [signalOpen, soundtrackOpen, closeFeature]);
  const [chatMuted, setChatMutedState] = useState(() => isChatMuted());
  const [localRetentionOverride, setLocalRetentionOverride] = useState(null);
  const [alarmMode, setAlarmMode] = useState(getSavedAlarmMode);
  const [alarmDraft, setAlarmDraft] = useState('');
  const [alarmStatus, setAlarmStatus] = useState('');
  const [sentBadge, setSentBadge] = useState('');
  const [gpsRefreshing, setGpsRefreshing] = useState(false);
  const [tileOrder, setTileOrder] = useState(() => loadTileOrder(me));
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const dailyPrompt = getTodaysQuestion();
  const [quickBusyLabel, setQuickBusyLabel] = useState('');
  const [alarmBusy, setAlarmBusy] = useState(false);
  const [editingMoods, setEditingMoods] = useState(false);
  const [newMoodDraft, setNewMoodDraft] = useState('');
  const [moodSaving, setMoodSaving] = useState(false);
  const [moodError, setMoodError] = useState('');
  const [editingQuickNotes, setEditingQuickNotes] = useState(false);
  const [newQuickNoteDraft, setNewQuickNoteDraft] = useState('');
  const [whisperInspireBusy, setWhisperInspireBusy] = useState(false);
  const [aiPushBusy, setAiPushBusy] = useState(false);
  const [noteInspireBusy, setNoteInspireBusy] = useState(false);

  useEffect(() => {
    setTileOrder(loadTileOrder(me));
    setBucketOrder(loadBucketOrder(me));
  }, [me]);

  const inlineSectionOrder = [...new Set(
    tileOrder.map((tile) => INLINE_SECTIONS.find((id) => US_FEATURES[id].tiles.includes(tile)))
  )].filter(Boolean);

  const handleReorderSections = (nextSections) => {
    const inlineTiles = nextSections.flatMap((id) => US_FEATURES[id].tiles);
    const nextOrder = [...tileOrder.filter((tile) => !inlineTiles.includes(tile)), ...inlineTiles];
    setTileOrder(nextOrder);
    saveTileOrder(me, nextOrder);
  };

  const handleResetTileOrder = () => {
    haptic?.(10);
    const next = DEFAULT_US_TILE_ORDER.slice();
    setTileOrder(next);
    saveTileOrder(me, next);
  };

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = coupleState?.profiles?.[me] || {
    displayName: me === 'anuj' ? 'Anuj' : 'Anvesha',
    username: me === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov',
    avatarUrl: null
  };
  const partnerProfile = coupleState?.profiles?.[partnerKey] || {
    displayName: partnerKey === 'anuj' ? 'Anuj' : 'Anvesha',
    username: partnerKey === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov',
    avatarUrl: null
  };
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (me === 'anuj' ? 'Anvesha' : 'Anuj');
  const partnerTypingEntry = coupleState?.typing?.[partnerKey];
  const partnerTyping = isTypingFresh(partnerTypingEntry);
  const alarmTyping = useTypingReporter(me, 'alarm');
  const whisperTyping = useTypingReporter(me, 'whisper');
  const noteTyping = useTypingReporter(me, 'note');

  useEffect(() => {
    if (!showHomeContent) return undefined;
    return watchUsCollection({
      subscribe: subscribeBucketList,
      cached: getCachedBucketList,
      reconcileRemote: (items) => BucketRepo.reconcileRemote(items),
      readLocal: () => LocalDatabase.getAll('bucketLists', { orderBy: 'createdAt', desc: true }),
      onChange: setBucketList,
      onLoading: setBucketLoading
    });
  }, [showHomeContent]);

  useEffect(() => {
    if (!showHomeContent) return undefined;
    return watchUsCollection({
      subscribe: subscribeLoveNotes,
      cached: getCachedLoveNotes,
      reconcileRemote: (notes) => LoveNotesRepo.reconcileRemote(notes),
      readLocal: () => LocalDatabase.getAll('loveNotes', { orderBy: 'createdAt', desc: true }),
      onChange: setLoveNotes,
      onLoading: setNotesLoading
    });
  }, [showHomeContent]);

  useEffect(() => {
    let alive = true;
    let refreshTimer;
    let revision = 0;
    const refreshLocalMessages = () => {
      const current = ++revision;
      MessagingEngine.listMessages('main', { pageSize: 300 })
        .then((rows) => {
          if (!alive || current !== revision) return;
          setOptimisticWhispers(
            rows
              .filter((r) => !r.deletedAt && (r.text || r.attachmentIds?.length || r.attachmentUrls?.length))
              .map((r) => ({
                id: r.messageId,
                from: r.senderId,
                text: r.text || '',
                at: r.serverCreatedAt || r.clientCreatedAt,
                createdAt: r.clientCreatedAt,
                editedAt: r.editedAt,
                attachmentIds: r.attachmentIds || [],
                attachmentUrls: r.attachmentUrls || [],
                replyToMessageId: r.replyToMessageId || null,
                replyPreview: r.replyPreview || null,
                reactions: r.reactions || {},
                deliveryStatus: r.deliveryStatus
              }))
          );
        })
        .catch(() => {});
    };

    const queueRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        refreshLocalMessages();
      }, 32);
    };
    refreshLocalMessages();
    const unsubLocalMsgs = LocalDatabase.subscribe('messages', queueRefresh);
    const unsubRemoteMsgs = MessagingEngine.subscribeRemoteConversation('main', me, queueRefresh);

    return () => {
      alive = false;
      clearTimeout(refreshTimer);
      unsubLocalMsgs?.();
      unsubRemoteMsgs?.();
    };
  }, [me]);

  const [localMoodOverride, setLocalMoodOverride] = useState(null);
  useEffect(() => {
    if (localMoodOverride && coupleState?.moods?.[me] === localMoodOverride) {
      setLocalMoodOverride(null);
    }
    if (coupleState?.moods) {
      MoodsRepo.reconcileRemote(coupleState.moods).catch(() => {});
    }
  }, [coupleState?.moods, me, localMoodOverride]);
  const myMood = localMoodOverride || coupleState?.moods?.[me] || 'Happy 😊';
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const [localNote, setLocalNote] = useState(null);
  useEffect(() => {
    let active = true;
    const read = () => LocalDatabase.get('localPreferences', 'connection-note:' + me)
      .then(row => { if (active) setLocalNote(row?.note || null); }).catch(() => {});
    read();
    const stop = LocalDatabase.subscribe('localPreferences', read);
    return () => { active = false; stop(); };
  }, [me]);
  const connectionMessages = { ...coupleState?.connectionMessages };
  const pendingNote = localNote?.from === me && localNote.id !== connectionMessages[me]?.id &&
    localNote.at >= (connectionMessages[me]?.at || 0);
  if (pendingNote) connectionMessages[me] = localNote;
  const syncedRetentionDays = coupleState?.chatRetention?.days;
  useEffect(() => {
    if (localRetentionOverride !== null && Number(syncedRetentionDays) === Number(localRetentionOverride)) {
      setLocalRetentionOverride(null);
    }
  }, [syncedRetentionDays, localRetentionOverride]);

  const activeRetentionDays =
    localRetentionOverride !== null
      ? localRetentionOverride
      : (syncedRetentionDays !== undefined && syncedRetentionDays !== null ? Number(syncedRetentionDays) : 1);
  const whisperClearedAt = Number(coupleState?.whisperClearedAt || 0);

  const secretWhisper = coupleState?.secretWhisper || null;
  const allWhisperMessages = useMemo(() => {
    const syncedRaw = [
      ...(Array.isArray(coupleState?.whisperHistory) ? coupleState.whisperHistory : []),
      ...(secretWhisper?.text || secretWhisper?.attachmentUrls?.length ? [secretWhisper] : [])
    ];
    const byId = new Map();
    for (const item of syncedRaw) {
      if (!item?.text && !item?.attachmentUrls?.length) continue;
      const ts = item.at || item.createdAt || 0;
      if (whisperClearedAt > 0 && item.id !== 'w-default' && ts <= whisperClearedAt) continue;
      const id = item.id || `w-${ts}-${item.from || 'anuj'}`;
      byId.set(id, { ...item, id, at: ts, createdAt: item.createdAt || ts });
    }
    const syncedByText = new Map();
    for (const message of byId.values()) {
      if (!message.text) continue;
      const key = JSON.stringify([message.from, message.text]);
      const matches = syncedByText.get(key) || [];
      matches.push(message);
      syncedByText.set(key, matches);
    }
    for (const opt of optimisticWhispers) {
      if (!opt?.text && !opt?.attachmentIds?.length && !opt?.attachmentUrls?.length) continue;
      const optTs = opt.at || opt.createdAt || 0;
      if (whisperClearedAt > 0 && optTs <= whisperClearedAt) continue;
      const nearby = opt.text ? syncedByText.get(JSON.stringify([opt.from, opt.text])) : null;
      const matched = byId.get(opt.id) || nearby?.find((item) => Math.abs(item.at - optTs) < 15000);
      if (matched) {
        byId.set(matched.id, {
          ...matched,
          deliveryStatus: opt.deliveryStatus || matched.deliveryStatus || DELIVERY_STATUS.SERVER_ACCEPTED,
          editedAt: opt.editedAt || matched.editedAt,
          reactions: { ...(matched.reactions || {}), ...(opt.reactions || {}) },
          attachmentIds: matched.attachmentIds?.length ? matched.attachmentIds : opt.attachmentIds,
          attachmentUrls: matched.attachmentUrls?.length ? matched.attachmentUrls : opt.attachmentUrls,
          replyToMessageId: opt.replyToMessageId !== undefined ? opt.replyToMessageId : (matched.replyToMessageId || null),
          replyPreview: opt.replyPreview !== undefined ? opt.replyPreview : (matched.replyPreview || null)
        });
      } else if (!byId.has(opt.id)) {
        byId.set(opt.id, opt);
      }
    }
    let list = Array.from(byId.values());
    if (list.some((w) => w.id !== 'w-default')) {
      list = list.filter((w) => w.id !== 'w-default');
    }
    list.sort((a, b) => (a.at || a.createdAt || 0) - (b.at || b.createdAt || 0));
    return list.slice(-300);
  }, [coupleState?.whisperHistory, secretWhisper, optimisticWhispers, whisperClearedAt]);

  const fullWhisperMessages = useMemo(() => {
    const cutoff = getRetentionCutoffMs(activeRetentionDays);
    if (!cutoff) return allWhisperMessages;
    return allWhisperMessages.filter((w) => (w.at || w.createdAt || 0) >= cutoff);
  }, [allWhisperMessages, activeRetentionDays]);

  useEffect(() => {
    if (whisperOpen && isOnline) {
      MessagingEngine.markConversationRead('main', me).catch(() => {});
    }
  }, [whisperOpen, fullWhisperMessages.length, isOnline, me]);

  const myLoc = coupleState?.locations?.[me];
  const rawPartnerLoc = coupleState?.locations?.[partnerKey];
  const partnerLoc = resolveSafePartnerLocation(rawPartnerLoc, {
    myRole: me,
    myDeviceId: deviceId,
    myUid
  });
  const myLocationAvailable = isValidCoordinates(myLoc);
  const partnerLocationAvailable = Boolean(partnerLoc);
  const distanceKm = useMemo(() => {
    if (!myLocationAvailable || !partnerLocationAvailable) return null;
    return haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng);
  }, [myLoc, partnerLoc, myLocationAvailable, partnerLocationAvailable]);
  const distanceLabel = formatDistanceLabel(distanceKm);

  const upcomingOccasions = useMemo(
    () => getUpcomingOccasions(specialDates).slice(0, 6),
    [specialDates, istStatus.days]
  );

  const syncedDailyQuestion = coupleState?.customQuestions?.[dailyPrompt.dayKey] || '';
  const dailyMoments = coupleState?.dailyMomentHistory || {};
  const currentAnswers = coupleState?.dailyAnswers?.[dailyPrompt.dayKey];
  const dailySubmissionKey = `${dailyPrompt.dayKey}:${me}`;
  const ownSubmission = dailySubmission?.key === dailySubmissionKey ? dailySubmission : null;
  const pendingAnswer = queuedDailyAnswer?.entityId === dailySubmissionKey ? queuedDailyAnswer : null;
  const confirmed = confirmedMoment?.key === 'daily-confirmed:' + dailySubmissionKey ? confirmedMoment : null;
  const dailySaving = ownSubmission?.saving || false;
  const waitingForDailySync = !confirmed && !currentAnswers?.[me] && Boolean(pendingAnswer || ownSubmission?.queued);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const readPending = async () => {
      const request = ++revision;
      try {
        const [operation, saved] = await Promise.all([
          LocalDatabase.get('syncQueue', 'daily-answer:' + dailySubmissionKey),
          LocalDatabase.get('localPreferences', 'daily-confirmed:' + dailySubmissionKey)
        ]);
        if (active && request === revision) {
          setQueuedDailyAnswer(operation);
          setConfirmedMoment(saved);
        }
      } catch { /* Keep the last local reading until the database is available. */ }
    };
    readPending();
    const unsubscribe = LocalDatabase.subscribe('syncQueue', readPending);
    const stopSaved = LocalDatabase.subscribe('localPreferences', readPending);
    return () => { active = false; unsubscribe(); stopSaved(); };
  }, [dailySubmissionKey]);
  const previousDay = Object.keys(dailyMoments).filter((key) => key < dailyPrompt.dayKey).sort().at(-1);
  const showPreviousMoment = Boolean(previousDay && !syncedDailyQuestion && !currentAnswers && !ownSubmission && !pendingAnswer && !confirmed);
  const displayedAnswers = showPreviousMoment ? dailyMoments[previousDay] : currentAnswers;
  const activeDailyQuestion = showPreviousMoment
    ? dailyMoments[previousDay].question || getTodaysQuestion(Date.parse(`${previousDay}T00:00:00+05:30`)).question
    : dailyMoments[dailyPrompt.dayKey]?.question || confirmed?.question || ownSubmission?.question || pendingAnswer?.payload.question || syncedDailyQuestion || dailyPrompt.question;
  const myAnswer = displayedAnswers?.[me] || confirmed?.answer || ownSubmission?.answer || pendingAnswer?.payload.answer || '';
  const partnerAnswer = displayedAnswers?.[partnerKey] || '';

  useEffect(() => {
    if (!isOnline || syncedDailyQuestion) return;
    let alive = true;
    getOrCreateDailyQuestion(dailyPrompt.dayKey, {
      myName: myDisplayName,
      partnerName,
      period: istStatus.greeting.period,
      exclude: dailyPrompt.question
    }).then((q) => {
      if (alive && q && q !== syncedDailyQuestion) {
        saveDailyQuestionPrompt(dailyPrompt.dayKey, q).catch(() => {});
      }
    });
    return () => {
      alive = false;
    };
  }, [dailyPrompt.dayKey, isOnline, Boolean(syncedDailyQuestion)]);

  const moodOptionsList = useMemo(() => {
    const custom = coupleState?.customMoods;
    return Array.isArray(custom) && custom.length > 0 ? custom : MOODS;
  }, [coupleState?.customMoods]);

  const greetingShortcut = QUICK_NOTES.find(({ label }) => label.startsWith(`${istStatus.greeting.title} `));
  const quickNoteOptionsList = useMemo(() => {
    const custom = coupleState?.customQuickNotes;
    return Array.isArray(custom) && custom.length > 0 ? custom : QUICK_NOTES;
  }, [coupleState?.customQuickNotes]);

  const selectMood = async (mood) => {
    setLocalMoodOverride(mood);
    try {
      await MoodsRepo.updateMood(me, mood);
      return true;
    } catch {
      setLocalMoodOverride((current) => current === mood ? null : current);
      flashSent('Could not update your mood');
      return false;
    }
  };

  const handleAddCustomMood = async (event, closePicker) => {
    event.preventDefault();
    const clean = newMoodDraft.trim();
    if (!clean || moodSaving) return;
    const existing = moodOptionsList.find((mood) => mood.toLocaleLowerCase() === clean.toLocaleLowerCase());
    if (!existing && !isOnline) {
      setMoodError('Go online to save a custom mood.');
      return;
    }
    if (!existing && moodOptionsList.length >= 16) {
      setMoodError('Remove a saved mood before adding another.');
      return;
    }
    setMoodSaving(true);
    setMoodError('');
    try {
      if (!existing) await saveCustomMoods([...moodOptionsList, clean]);
      if (await selectMood(existing || clean)) {
        setNewMoodDraft('');
        setEditingMoods(false);
        closePicker();
      } else {
        setMoodError('Could not select this mood. Try again.');
      }
    } catch {
      setMoodError('Could not save your mood. Try again.');
    } finally {
      setMoodSaving(false);
    }
  };

  const handleRemoveCustomMood = async (targetMood) => {
    if (moodSaving || moodOptionsList.length <= 1) return;
    if (!isOnline) {
      setMoodError('Go online to remove a saved mood.');
      return;
    }
    setMoodSaving(true);
    setMoodError('');
    try {
      await saveCustomMoods(moodOptionsList.filter((mood) => mood !== targetMood));
    } catch {
      setMoodError('Could not remove this mood. Try again.');
    } finally {
      setMoodSaving(false);
    }
  };

  const handleAddCustomQuickNote = async (e) => {
    e.preventDefault();
    const clean = newQuickNoteDraft.trim();
    if (!clean) return;
    if (!ensureOnline('save quick note presets')) return;
    haptic?.(8);
    if (!quickNoteOptionsList.some((q) => q.label === clean)) {
      await saveCustomQuickNotes([...quickNoteOptionsList, { label: clean, text: clean }]);
    }
    setNewQuickNoteDraft('');
  };

  const handleRemoveCustomQuickNote = async (targetLabel) => {
    if (quickNoteOptionsList.length <= 1) return;
    if (!ensureOnline('update quick note presets')) return;
    haptic?.(6);
    await saveCustomQuickNotes(quickNoteOptionsList.filter((q) => q.label !== targetLabel));
  };

  const orderedBucketList = useMemo(() => {
    if (!bucketOrder.length) return bucketList;
    const rank = new Map(bucketOrder.map((id, i) => [id, i]));
    return bucketList.slice().sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : 9999;
      const rb = rank.has(b.id) ? rank.get(b.id) : 9999;
      return ra - rb;
    });
  }, [bucketList, bucketOrder]);

  const handleReorderBucket = (nextItems) => {
    const nextIds = nextItems.map((x) => x.id);
    const fullIds = [
      ...nextIds,
      ...orderedBucketList.filter((x) => !nextIds.includes(x.id)).map((x) => x.id)
    ];
    setBucketOrder(fullIds);
    saveBucketOrder(me, fullIds);
  };

  const moveBucketBy = (itemId, delta) => {
    const curIds = orderedBucketList.map((x) => x.id);
    const idx = curIds.indexOf(itemId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= curIds.length) return;
    const next = curIds.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    hapticLight();
    setBucketOrder(next);
    saveBucketOrder(me, next);
  };

  const filteredBucketList = useMemo(() => {
    if (bucketFilter === 'all') return orderedBucketList;
    return orderedBucketList.filter((item) => (item.category || 'dream') === bucketFilter);
  }, [orderedBucketList, bucketFilter]);

  const bucketDoneCount = bucketList.filter((b) => b.done).length;
  const bucketProgressPct = bucketList.length
    ? Math.round((bucketDoneCount / bucketList.length) * 100)
    : 0;

  const flashSent = (label) => {
    setSentBadge(label);
    setTimeout(() => setSentBadge(''), 2000);
  };

  const ensureOnline = (actionLabel) => {
    if (isOnline) return true;
    onRequireInternet?.(actionLabel);
    return false;
  };

  const saveConnectionNote = async text => {
    if (!isFirebaseConfigured()) return sendCouplePing(me, text);
    const id = createOperationId();
    const note = { from: me, kind: text, at: Date.now(), id, destination: { target: 'connection', pingId: id } };
    await SyncEngine.executeLocalFirst({
      type: OPS.CONNECTION_NOTE, entityType: 'connection', entityId: me, opId: id, payload: note
    }, null, [{ table: 'localPreferences', record: { key: 'connection-note:' + me, note } }]);
  };

  const handleSendPing = async (ping) => {
    haptic?.(12);
    try {
      await saveConnectionNote(`${ping.label} ${ping.emoji}`);
    } catch {
      flashSent('Could not send your ping');
      return;
    }
    flashSent('Quick note saved');
    launchConfetti({
      particleCount: 28,
      spread: 55,
      origin: { y: 0.35 },
      colors: resolvedTheme === 'romance'
        ? ['#e0869b', '#9d174d', '#ffffff']
        : ['#b85c6e', '#ffffff', '#d9a1aa']
    });
  };

  const handleSendAiFlirtPush = async (preferEnglish = null) => {
    if (!ensureOnline('send an AI flirty push to your partner')) return;
    if (aiPushBusy) return;
    haptic?.(14);
    setAiPushBusy(true);
    try {
      const generated = await generateAiCringeFlirtNotification({
        senderRole: me,
        senderName: myDisplayName,
        partnerName,
        senderDevice: coupleState?.deviceStatus?.[me] || null,
        partnerDevice: partnerDevice,
        period: istStatus.greeting.period,
        distanceKm,
        partnerMood,
        preferEnglish
      });
      await sendAiFlirtNotification({
        from: me,
        fromName: myDisplayName,
        title: generated.title,
        body: generated.body,
        triggerReason: generated.triggerReason
      });
      launchConfetti({
        particleCount: 24,
        spread: 52,
        origin: { y: 0.4 }
      });
      flashSent(`Push sent to ${partnerName} 💘`);
    } finally {
      setAiPushBusy(false);
    }
  };

  const handleQuickMessage = async (label, fallbackText) => {
    if (quickBusyLabel) return;
    haptic?.(10);
    setQuickBusyLabel(label);
    try {
      const text = fallbackText || label;
      await saveConnectionNote(text);
      flashSent('Quick note saved');
      hapticSuccess();
    } catch {
      flashSent('Could not send your quick note. Try again.');
    } finally {
      setQuickBusyLabel('');
    }
  };

  const submitWhisperText = async (
    rawText,
    { fromDraft = false, replyToMessageId = null, replyPreview = null } = {}
  ) => {
    const text = String(rawText || '').trim();
    if (!text || whisperSending) return;
    haptic?.(10);
    if (fromDraft) setWhisperDraft('');
    setWhisperSending(true);
    try {
      const msg = await MessagingEngine.sendMessage({
        conversationId: 'main',
        senderId: me,
        text,
        replyToMessageId,
        replyPreview
      });
      const mapped = {
        id: msg.messageId,
        from: msg.senderId,
        text: msg.text,
        at: msg.clientCreatedAt,
        createdAt: msg.clientCreatedAt,
        replyToMessageId: msg.replyToMessageId,
        replyPreview: msg.replyPreview,
        deliveryStatus: isOnline ? DELIVERY_STATUS.SERVER_ACCEPTED : DELIVERY_STATUS.LOCAL_PENDING
      };
      setOptimisticWhispers((prev) => [...prev.slice(-299), mapped]);
      if (isOnline) {
        flashSent('Sent 💌');
      }
    } catch {
      if (fromDraft) setWhisperDraft(text);
    } finally {
      setWhisperSending(false);
    }
  };

  const handleSendWhisperPhoto = async (attachment, captionText = '', { replyToMessageId = null, replyPreview = null } = {}) => {
    if (!attachment?.attachmentId || whisperSending) return;
    haptic?.(10);
    setWhisperSending(true);
    try {
      let uploadOpId = null;
      if (!attachment.remoteUrl) {
        const uploadOp = await SyncEngine.executeLocalFirst({
          type: OPS.ATTACHMENT_UPLOAD,
          entityType: 'attachment',
          entityId: attachment.attachmentId,
          payload: { attachmentId: attachment.attachmentId }
        });
        uploadOpId = uploadOp.opId;
      }
      const msg = await MessagingEngine.sendMessage({
        conversationId: 'main',
        senderId: me,
        text: captionText || '',
        messageType: 'image',
        attachmentIds: [attachment.attachmentId],
        attachmentUrls: attachment.remoteUrl ? [attachment.remoteUrl] : [],
        dependsOnAttachmentOpId: uploadOpId,
        replyToMessageId,
        replyPreview
      });
      const mapped = {
        id: msg.messageId,
        from: msg.senderId,
        text: msg.text || '📷 Photo',
        at: msg.clientCreatedAt,
        createdAt: msg.clientCreatedAt,
        attachmentIds: msg.attachmentIds,
        attachmentUrls: msg.attachmentUrls,
        replyToMessageId: msg.replyToMessageId,
        replyPreview: msg.replyPreview,
        deliveryStatus: isOnline ? DELIVERY_STATUS.SERVER_ACCEPTED : DELIVERY_STATUS.LOCAL_PENDING
      };
      setOptimisticWhispers((prev) => [...prev.slice(-299), mapped]);
    } finally {
      setWhisperSending(false);
    }
  };

  const handleEditWhisper = async (messageId, nextText) => {
    try {
      await MessagingEngine.editMessage({ conversationId: 'main', messageId, senderId: me, nextText });
      setOptimisticWhispers((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, text: nextText, editedAt: Date.now() } : m))
      );
      flashSent('Updated');
    } catch {
      // Non-local remote-only whisper fallback
      setOptimisticWhispers((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, text: nextText, editedAt: Date.now() } : m))
      );
    }
  };

  const handleDeleteWhisper = async (messageId) => {
    await MessagingEngine.deleteMessage({ conversationId: 'main', messageId, requesterId: me }).catch(() => {});
    setOptimisticWhispers((prev) => prev.filter((m) => m.id !== messageId));
  };

  const handleReactWhisper = async (messageId, emoji) => {
    await MessagingEngine.reactToMessage({
      conversationId: 'main',
      messageId,
      reactorId: me,
      emoji
    }).catch(() => {});
    setOptimisticWhispers((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const cur = m.reactions?.[me];
        return {
          ...m,
          reactions: { ...(m.reactions || {}), [me]: cur === emoji ? '' : emoji }
        };
      })
    );
  };

  const handleChangeChatRetention = async (days) => {
    setLocalRetentionOverride(Number(days));
    await SyncEngine.executeLocalFirst(
      {
        type: OPS.CHAT_SETTINGS_UPDATE,
        entityType: 'chatSettings',
        entityId: 'chat_retention',
        payload: { kind: 'retention', days: Number(days), who: me }
      },
      () => LocalDatabase.put('localPreferences', { key: 'chat_retention_days', value: Number(days), updatedAt: Date.now() })
    );
    flashSent(`Chat kept: ${getRetentionOption(days).label}`);
  };

  const handleClearWhisperChat = async () => {
    setOptimisticWhispers([]);
    await SyncEngine.executeLocalFirst(
      {
        type: OPS.CHAT_SETTINGS_UPDATE,
        entityType: 'chatSettings',
        entityId: 'chat_clear',
        payload: { kind: 'clear', who: me }
      },
      async () => {
        const rows = await LocalDatabase.query('messages', { where: { conversationId: 'main' } }).catch(() => []);
        await Promise.all(rows.map((r) => LocalDatabase.delete('messages', r.messageId).catch(() => {})));
      }
    );
    flashSent('Chat cleared');
  };

  const handleExportWhisperChat = () => {
    const lines = fullWhisperMessages.map((m) => {
      const who = m.from === me ? myDisplayName : partnerName;
      const when = new Date(m.at || m.createdAt || Date.now()).toLocaleString();
      const body = m.text || (m.attachmentIds?.length || m.attachmentUrls?.length ? '[Photo]' : '');
      return `[${when}] ${who}: ${body}`;
    });
    const content = `Agnnu Whisper Chat (${myDisplayName} & ${partnerName})\n${lines.join('\n')}\n`;
    if (typeof navigator !== 'undefined' && navigator.share && content.length < 30_000) {
      navigator.share({ title: `Agnnu Chat with ${partnerName}`, text: content }).catch(() => {});
      return;
    }
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agnnu-chat-${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      flashSent('Chat exported');
    } catch {
      navigator.clipboard?.writeText?.(content).catch(() => {});
      flashSent('Copied chat');
    }
  };

  const handleToggleChatMute = () => {
    const next = !chatMuted;
    setChatMuted(next);
    setChatMutedState(next);
    flashSent(next ? 'Chat muted 🔕' : 'Chat alerts on 🔔');
  };

  const handleAddBucket = async (e) => {
    e.preventDefault();
    if (!newDateText.trim()) return;
    haptic?.(8);
    const text = newDateText.trim();
    setNewDateText('');
    const created = await BucketRepo.create({ title: text, addedBy: me, category: newBucketCategory });
    setBucketList((prev) => [created, ...prev.filter((b) => b.id !== created.id)]);
  };

  const handleSaveBucketEdit = async (e) => {
    e.preventDefault();
    if (!editingBucketId || !editingBucketTitle.trim()) return;
    haptic?.(8);
    const targetId = editingBucketId;
    const nextTitle = editingBucketTitle.trim();
    const nextCat = editingBucketCat;
    const currentItem = bucketList.find((b) => b.id === targetId) || null;
    setEditingBucketId(null);
    const updated = await BucketRepo.updateFields(targetId, { title: nextTitle, category: nextCat }, currentItem);
    setBucketList((prev) => prev.map((b) => (b.id === targetId ? { ...b, ...updated } : b)));
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    haptic?.(8);
    const text = newNoteText.trim();
    const title = newNoteTitle.trim();
    setNewNoteText('');
    setNewNoteTitle('');
    try {
      const saved = await LoveNotesRepo.create({ author: me, title, body: text });
      setLoveNotes((prev) => [saved, ...prev.filter((n) => n.id !== saved.id)]);
      flashSent('Saved 💌');
      if (isOnline) onTrackActivity?.('added_love_note', 'left a love note 💌');
    } catch {
      setNewNoteText(text);
      setNewNoteTitle(title);
    }
  };

  const handleSaveNoteEdit = async (e) => {
    e.preventDefault();
    if (!editingNoteId || !editingNoteText.trim()) return;
    haptic?.(8);
    const targetId = editingNoteId;
    const nextBody = editingNoteText.trim();
    const currentNote = loveNotes.find((n) => n.id === targetId) || null;
    setEditingNoteId(null);
    const updated = await LoveNotesRepo.update({ id: targetId, body: nextBody, fallbackNote: currentNote });
    setLoveNotes((prev) => prev.map((n) => (n.id === targetId ? { ...n, ...updated } : n)));
  };

  const handleSaveDaily = async (e) => {
    e.preventDefault();
    if (showPreviousMoment) return;
    if (myAnswer) {
      flashSent('You already answered this question.');
      return;
    }
    const text = dailyDraft.trim();
    if (!text || dailySaving) return;
    haptic?.(8);
    setDailySubmission({ key: dailySubmissionKey, answer: text, question: activeDailyQuestion, saving: true });
    try {
      const queued = isFirebaseConfigured();
      const result = queued
        ? await SyncEngine.executeLocalFirst({
          type: OPS.DAILY_ANSWER_SAVE,
          entityType: 'dailyAnswer',
          entityId: dailySubmissionKey,
          opId: `daily-answer:${dailySubmissionKey}`,
          payload: { dayKey: dailyPrompt.dayKey, who: me, answer: text, question: activeDailyQuestion }
        }).then(() => ({ answer: text }))
        : await saveDailyAnswer(dailyPrompt.dayKey, me, text, activeDailyQuestion);
      setDailySubmission((current) => current?.key === dailySubmissionKey
        ? { ...current, answer: result.answer, saving: false, queued }
        : current);
      setDailyDraft((draft) => draft.trim() === text ? '' : draft);
      flashSent(result.alreadyAnswered
        ? 'You already answered this question.'
        : queued ? 'Answer saved on this device' : 'Daily answer saved 💛');
    } catch {
      setDailySubmission((current) => current?.key === dailySubmissionKey ? null : current);
      flashSent('Could not save your answer. Try again.');
    }
  };

  const handleSendAlarm = async (messageText, { freshFromAi = false } = {}) => {
    if (!ensureOnline('ring your partner’s phone alarm')) return;
    const raw = (messageText ?? alarmDraft).trim() || 'Check your phone!';
    primeAlarmAudio();
    haptic?.(16);
    if (!messageText) setAlarmDraft('');
    let clean = raw;
    if (freshFromAi && isOnline) {
      setAlarmBusy(true);
      try {
        clean = await generateFreshAlarmMessage({
          myName: myDisplayName,
          partnerName,
          baseIntent: raw
        });
      } finally {
        setAlarmBusy(false);
      }
    }
    setAlarmStatus(`Sent: "${clean.slice(0, 26)}${clean.length > 26 ? '…' : ''}"`);
    setTimeout(() => setAlarmStatus(''), 2800);
    await sendCoupleAlarm({
      from: me,
      fromName: myDisplayName,
      message: clean,
      mode: alarmMode
    });
  };

  const handleInspireWhisper = async () => {
    if (whisperInspireBusy) return;
    hapticLight();
    setWhisperInspireBusy(true);
    try {
      const text = await generateFreshWhisperSuggestion({
        myName: myDisplayName,
        partnerName,
        period: istStatus.greeting.period
      });
      if (text) setWhisperDraft(text);
    } finally {
      setWhisperInspireBusy(false);
    }
  };

  const handleSaveSong = async (song) => {
    if (!ensureOnline('share today’s song with your partner')) return false;
    haptic?.(8);
    if (!await saveSongOfTheDay(me, song)) return false;
    flashSent('Song shared 🎵');
    onTrackActivity?.('shared_song', 'shared Song of the Day 🎵');
    hapticSuccess();
    return true;
  };

  const handleInspireLoveNote = async () => {
    if (noteInspireBusy) return;
    hapticLight();
    setNoteInspireBusy(true);
    try {
      const text = await generateFreshLoveNoteSuggestion({
        myName: myDisplayName,
        partnerName,
        period: istStatus.greeting.period
      });
      if (text) setNewNoteText(text);
    } finally {
      setNoteInspireBusy(false);
    }
  };

  const handleTestAlarm = () => {
    primeAlarmAudio();
    haptic?.(14);
    const stop = startAlarmFeedback(alarmMode, { maxDurationMs: 2200 });
    setAlarmStatus('Testing alarm…');
    setTimeout(() => {
      stop();
      setAlarmStatus('');
    }, 2200);
  };

  const handleSelectAlarmMode = (mode) => {
    haptic?.(6);
    primeAlarmAudio();
    setAlarmMode(mode);
    saveAlarmMode(mode);
  };

  const handleAddOccasion = async (e) => {
    e.preventDefault();
    if (!occTitle.trim() || !occDate) return;
    const [, m, d] = occDate.split('-').map(Number);
    if (!m || !d) return;
    const title = occTitle.trim();
    haptic?.(8);

    const payload = { id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, month: m, day: d, emoji: '💝', createdAt: Date.now() };
    if (!isFirebaseConfigured()) {
      await addSpecialDate(payload);
    } else {
      await SyncEngine.executeLocalFirst({
        type: OPS.SPECIAL_DATE_CREATE,
        entityType: 'specialDate',
        entityId: payload.id,
        payload
      });
    }
    setOccTitle('');
    setOccDate('');
    flashSent('Special date + reminder saved 💝');
    if (addToGoogleAfterSave) {
      openGoogleCalendar(payload);
    }
  };

  const confirmDeleteAction = async () => {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    haptic?.(8);
    try {
      if (pendingDelete.kind === 'bucket') {
        await BucketRepo.remove(pendingDelete.id);
        setBucketList((prev) => prev.filter((b) => b.id !== pendingDelete.id));
      } else if (pendingDelete.kind === 'note') {
        await LoveNotesRepo.remove(pendingDelete.id);
        setLoveNotes((prev) => prev.filter((n) => n.id !== pendingDelete.id));
      } else if (pendingDelete.kind === 'occasion') {
        await SyncEngine.executeLocalFirst({
          type: OPS.SPECIAL_DATE_DELETE,
          entityType: 'specialDate',
          entityId: pendingDelete.id,
          payload: { id: pendingDelete.id }
        });
      }
    } finally {
      setDeleteBusy(false);
      setPendingDelete(null);
    }
  };

  const rawPartnerPresence = coupleState?.presence?.[partnerKey] || null;
  const partnerPresence = isPoisonedPartnerEntry(rawPartnerPresence, {
    myRole: me,
    myDeviceId: deviceId,
    myUid
  })
    ? null
    : rawPartnerPresence;
  const partnerOnline =
    Boolean(isOnline) &&
    Boolean(partnerPresence?.online) &&
    Date.now() - (partnerPresence?.lastSeenAt || 0) < 90_000;
  const rawPartnerDevice = coupleState?.deviceStatus?.[partnerKey] || null;
  const partnerDevice = isPoisonedPartnerEntry(rawPartnerDevice, {
    myRole: me,
    myDeviceId: deviceId,
    myUid
  })
    ? null
    : rawPartnerDevice;
  const partnerStatusUpdatedAt = Math.max(
    partnerDevice?.updatedAt || 0,
    partnerPresence?.lastSeenAt || 0
  );
  const partnerPhoneUpdatedAt = partnerDevice?.updatedAt || 0;
  const partnerPhoneFresh = Boolean(isOnline && partnerPhoneUpdatedAt && Date.now() - partnerPhoneUpdatedAt < 120_000);
  const partnerShutDown =
    partnerDevice?.powerState === 'shutdown' && !partnerOnline;

  const renderTiles = (tiles) => tiles.map((tileId, tileIndex) => {
  const wrapTile = (cardBody) => (
    <motion.div key={tileId} {...m3CardProps(tileIndex)}>
      {cardBody}
    </motion.div>
  );

  if (tileId === 'alarm') return wrapTile(
    <UsCard tileId="alarm">
      <CardHeader
        icon="signal"

        title="One-click alarm"
        right={
          <button
            type="button"
            onClick={handleTestAlarm}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
          >
            {alarmStatus || 'Test sound'}
          </button>
        }
      />

      <div
        className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-well)] p-1"
        role="group"
        aria-label="Alarm mode"
      >
        {ALARM_MODES.map((opt) => {
          const active = alarmMode === opt.id;
          const ModeIcon = opt.Icon;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectAlarmMode(opt.id)}
              className={`relative z-0 inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[12px] transition-colors cursor-pointer ${
                active
                  ? 'font-semibold text-[var(--accent-ink)]'
                  : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="alarm-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 -z-10 rounded-xl bg-[var(--accent)] shadow-sm"
                />
              )}
              <ModeIcon className="h-3.5 w-3.5 shrink-0" weight={active ? 'fill' : 'regular'} />
              <span className="truncate">{opt.shortLabel || opt.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {ALARM_QUICK_MSGS.map((msg) => (
          <motion.button
            key={msg}
            whileTap={{ scale: 0.96 }}
            type="button"
            disabled={alarmBusy}
            onClick={() => handleSendAlarm(msg, { freshFromAi: true })}
            className="app-well flex h-10 items-center justify-center px-2.5 text-[12px] font-medium text-[var(--text-primary)] cursor-pointer hover:border-[var(--border-strong)] disabled:opacity-60"
          >
            {msg}
          </motion.button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          alarmTyping.stopTyping();
          handleSendAlarm();
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={alarmDraft}
          onChange={(e) => {
            setAlarmDraft(e.target.value);
            if (e.target.value.trim()) alarmTyping.notifyTyping();
            else alarmTyping.stopTyping();
          }}
          onBlur={alarmTyping.stopTyping}
          aria-label={`Alarm message for ${partnerName}`}
          placeholder={`Alarm message for ${partnerName}…`}
          className="app-input h-10 min-w-0 flex-1 px-3.5 text-[13px] focus:outline-none select-text"
        />
        <Button type="submit" size="sm" className="h-10 px-4">
          <Alarm className="h-4 w-4" weight="fill" />
          <span>Buzz</span>
        </Button>
      </form>
    </UsCard>
  );

  if (tileId === 'mood') return (
    <section key={tileId} data-tile="mood" data-notification-anchor="connection" className="us-hero-connection" aria-labelledby="us-connection-title">
      <h2 id="us-connection-title">Connection</h2>
      <div className="us-connection-people">
        <div className="us-mood-thread" aria-hidden="true">
          <span />
          <span><HeartStraight size={15} weight="fill" /></span>
          <span />
        </div>
        <div className="us-connection-person">
          <small>You</small>
          <InAppSelect
            ariaLabel="Change your mood"
            title="Your mood"
            value={myMood}
            options={[...new Set([myMood, ...moodOptionsList])].map((mood) => ({ id: mood, label: mood }))}
            onChange={selectMood}
            onHaptic={haptic}
            className="us-mood-select"
            panelClassName="us-mood-picker"
            disabled={moodSaving}
            renderFooter={(closePicker) => (
              <div className="us-mood-picker-footer">
                <form onSubmit={(event) => handleAddCustomMood(event, closePicker)}>
                  <label className="text-sm font-semibold" htmlFor="us-custom-mood">Create a custom mood</label>
                  <div className="us-mood-form-row">
                    <input
                      id="us-custom-mood"
                      value={newMoodDraft}
                      onChange={(event) => {
                        setNewMoodDraft(event.target.value);
                        setMoodError('');
                      }}
                      placeholder="e.g. Missing your laugh"
                      maxLength={32}
                      disabled={moodSaving}
                      className="app-input min-w-0 w-full px-3 text-base"
                    />
                    <Button type="submit" size="sm" disabled={moodSaving || !newMoodDraft.trim()}>
                      {moodSaving ? 'Saving…' : 'Save & select'}
                    </Button>
                  </div>
                </form>
                {moodError && <p role="alert" className="us-mood-error">{moodError}</p>}
                {moodOptionsList.length > 1 && (
                  <button type="button" className="us-mood-manage" aria-expanded={editingMoods}
                    onClick={() => setEditingMoods((value) => !value)}>
                    {editingMoods ? 'Done managing moods' : 'Manage saved moods'}
                  </button>
                )}
                {editingMoods && moodOptionsList.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {moodOptionsList.map((mood) => (
                      <button type="button" key={mood} aria-label={`Remove ${mood}`}
                        disabled={moodSaving}
                        onClick={() => handleRemoveCustomMood(mood)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 text-xs"
                      >
                        {mood}
                        <X className="size-3" weight="bold" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          />
        </div>
        <div className="us-connection-person">
          <small>{partnerName}</small>
          <p className="us-partner-mood">{partnerMood}</p>
        </div>
      </div>

      <div className="us-ping-actions" role="group" aria-label="Send a connection message">
        {[...PINGS, ...(resolvedTheme === 'romance' ? DARK_ROMANCE_PINGS : [])].map((ping) => (
          <motion.button
            key={ping.id}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => handleSendPing(ping)}
            className="us-card us-ping-action"
          >
            <Premium3DIcon name={PING_ICONS[ping.id]} size={34} />
            <span>{ping.label}</span>
          </motion.button>
        ))}
      </div>

      {(connectionMessages[me] || connectionMessages[partnerKey]) && (
        <div className="us-connection-messages" role="group" aria-label="Latest quick messages">
          {[me, partnerKey].map((role) => {
            const message = connectionMessages[role];
            const outgoing = role === me;
            const preset = [...PINGS, ...DARK_ROMANCE_PINGS].find(
              (ping) => `${ping.label} ${ping.emoji}` === message?.kind
            );
            return (
              <div key={role} className="us-thread-message" data-outgoing={outgoing}>
                <Premium3DIcon name={PING_ICONS[preset?.id] || 'heart'} size={27} />
                <div className="min-w-0">
                  <div className="us-thread-message-meta">
                    <span>{outgoing ? (pendingNote ? `Queued for ${partnerName}` : `Sent to ${partnerName}`) : `Received from ${partnerName}`}</span>
                    {message && <small>{formatRelative(message.at)}</small>}
                  </div>
                  <p className="whitespace-pre-wrap select-text">
                    {message?.kind || (outgoing ? 'No quick message sent yet' : 'No quick message received yet')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="us-connection-details">
        {(() => {
          const lastOpenAt = Math.max(
            partnerPresence?.lastSeenAt || 0,
            coupleState?.lastActivity?.who === partnerKey
              ? coupleState.lastActivity.at || 0
              : 0
          );
          const myDevice = coupleState?.deviceStatus?.[me] || null;
          const healthCode = partnerDevice?.batteryHealth || 'good';
          const healthText =
            healthCode === 'overheat'
              ? 'Hot'
              : healthCode === 'cold'
                ? 'Cold'
                : healthCode === 'dead' || healthCode === 'over_voltage'
                  ? 'Weak'
                  : 'Good';
          const healthWarn = healthCode !== 'good';
          const mutedOffline = !partnerPhoneFresh ? 'opacity-75' : '';

          return (
            <div className="space-y-1.5">
              <div className="app-well flex items-center justify-between gap-2 px-3 py-2.5 text-[11px]">
                <span className="font-semibold text-[var(--text-muted)]">App activity</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${partnerOnline ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />
                  {partnerOnline ? 'Online now' : lastOpenAt ? `Active ${formatRelative(lastOpenAt)}` : 'No activity yet'}
                </span>
              </div>
              <div
                className="app-well flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[11px]"
                title={`${partnerName}'s phone telemetry`}
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-semibold text-[var(--text-muted)]">Phone status</span>
                  <span className={`inline-flex items-center gap-1.5 text-[var(--text-primary)] ${mutedOffline}`}>
                    {partnerShutDown && <Power className="size-3.5 shrink-0 text-[var(--status-danger)]" weight="bold" aria-hidden="true" />}
                    {partnerShutDown ? 'Switched off' : partnerPhoneUpdatedAt ? `Updated ${formatRelative(partnerPhoneUpdatedAt)}` : 'No phone update yet'}
                  </span>
                </div>

                {partnerDevice && (
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      {partnerDevice.dndActive ? (
                        <Moon className={`h-3.5 w-3.5 shrink-0 text-[var(--accent)] ${mutedOffline}`} weight="fill" aria-label="Do Not Disturb" />
                      ) : partnerDevice.ringerMode === 'silent' ? (
                        <BellSlash className={`h-3.5 w-3.5 shrink-0 text-amber-500 ${mutedOffline}`} weight="fill" aria-label="Silent" />
                      ) : partnerDevice.ringerMode === 'vibrate' ? (
                        <Vibrate className={`h-3.5 w-3.5 shrink-0 text-[var(--accent)] ${mutedOffline}`} weight="fill" aria-label="Vibrate" />
                      ) : (
                        <BellRinging className={`h-3.5 w-3.5 shrink-0 text-emerald-500 ${mutedOffline}`} weight="fill" aria-label="Sound on" />
                      )}

                      {partnerDevice.airplaneMode ? (
                        <AirplaneTilt className={`h-3.5 w-3.5 shrink-0 text-amber-500 ${mutedOffline}`} weight="fill" aria-label="Flight mode" />
                      ) : partnerDevice.network === 'wifi' ? (
                        <WifiHigh className={`h-3.5 w-3.5 shrink-0 text-emerald-500 ${mutedOffline}`} weight="bold" aria-label="Wi-Fi" />
                      ) : partnerDevice.network === 'mobile' ? (
                        <CellSignalFull className={`h-3.5 w-3.5 shrink-0 text-emerald-500 ${mutedOffline}`} weight="fill" aria-label="Mobile data" />
                      ) : null}
                    </span>

                    {typeof partnerDevice.batteryPct === 'number' && (
                      <>
                        <span className="h-3 w-px shrink-0 bg-[var(--border-strong)] opacity-60" aria-hidden="true" />
                        <span
                          className={`font-mono-num inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] ${mutedOffline} ${
                            partnerDevice.charging
                              ? 'bg-emerald-500/15 font-semibold text-emerald-500'
                              : healthWarn || partnerDevice.batteryPct <= 15
                                ? 'text-amber-500'
                                : 'text-[var(--text-muted)]'
                          }`}
                          aria-label={`Battery ${partnerDevice.batteryPct}%, ${partnerDevice.charging ? 'Charging ON' : `health ${healthText}`}`}
                        >
                          {partnerDevice.charging ? (
                            <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-emerald-500" weight="fill" />
                          ) : (
                            <BatteryMedium className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" weight="fill" />
                          )}
                          <span>
                            {partnerDevice.batteryPct}%
                            {partnerDevice.charging
                              ? ' · Charging'
                              : partnerDevice.batteryHealth
                                ? ` · ${healthText}`
                                : ''}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {typeof myDevice?.batteryPct === 'number' && (
                <div className="flex items-center justify-between px-2 text-[10.5px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span>You ({myDevice.platform || 'Device'}):</span>
                    <span className={myDevice.charging ? 'font-semibold text-emerald-500' : 'text-[var(--text-primary)]'}>
                      {myDevice.batteryPct}%{myDevice.charging ? ' · Charging ⚡' : ''}
                    </span>
                  </span>
                  {myDevice.updatedAt && (
                    <span className="opacity-80">Phone updated {formatRelative(myDevice.updatedAt)}</span>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        <div className="app-well flex flex-col gap-2 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Premium3DIcon name="location" size={27} />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                  {(sharingLocation && distanceLabel) ||
                    (!sharingLocation
                      ? 'Location off'
                      : myLocationAvailable
                        ? 'Your live GPS active'
                        : !isOnline
                          ? 'Location paused'
                          : 'Locating…')}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {partnerLocationAvailable && partnerLoc.updatedAt
                    ? `${partnerName}: ${formatRelative(partnerLoc.updatedAt)}`
                    : `${partnerName}: not shared`}
                  {sharingLocation && (
                    myLocationAvailable && myLoc.updatedAt
                      ? ` · You: ${formatRelative(myLoc.updatedAt)}`
                      : ' · Finding your location…'
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!sharingLocation || locationPermStatus !== 'granted' ? (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onRequestLocation?.();
                  }}
                  className="inline-flex h-11 shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                >
                  {locationPermStatus === 'granted' ? 'Resume sharing' : 'Allow GPS'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={gpsRefreshing}
                  onClick={async () => {
                    haptic?.(6);
                    setGpsRefreshing(true);
                    try {
                      const updated = await onRefreshLocation?.();
                      flashSent(updated ? 'Location updated' : 'Could not refresh location');
                    } catch {
                      flashSent('Could not refresh location');
                    } finally {
                      setGpsRefreshing(false);
                    }
                  }}
                  title="Refresh live GPS"
                  aria-label="Refresh live GPS"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--accent)] cursor-pointer disabled:opacity-50"
                >
                  <ArrowClockwise className={`h-3.5 w-3.5 ${gpsRefreshing ? 'animate-spin' : ''}`} weight="bold" />
                </button>
              )}
            </div>
          </div>

          {(partnerLocationAvailable || (sharingLocation && myLocationAvailable)) && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)]/70 pt-2">
              {partnerLocationAvailable && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${partnerLoc.lat},${partnerLoc.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7.5 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-[11px] font-semibold text-[var(--accent)]"
                >
                  <span>{partnerName} Map</span>
                  <ArrowSquareOut className="h-3 w-3" />
                </a>
              )}
              {sharingLocation && myLocationAvailable && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${myLoc.lat},${myLoc.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7.5 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
                >
                  <span>My Pin ({myLoc.lat.toFixed(3)}, {myLoc.lng.toFixed(3)})</span>
                  <ArrowSquareOut className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={aiPushBusy}
          onClick={() => handleSendAiFlirtPush(null)}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-tint)] px-3 py-2.5 text-[12px] font-semibold text-[var(--accent)] active:scale-[0.98] cursor-pointer disabled:opacity-60"
        >
          <Sparkle className={`h-4 w-4 ${aiPushBusy ? 'animate-spin' : ''}`} weight="fill" />
          <span>
            {aiPushBusy
              ? 'Crafting Hinglish flirt…'
              : `Send AI Hinglish / Flirty Push to ${partnerName} 💘`}
          </span>
        </button>
      </div>

    </section>
  );

  if (tileId === 'question') return wrapTile(
    <UsCard tileId="question">
      <CardHeader
        icon="reflection"
        title="Daily Moments"
        right={
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
            {dailySaving ? 'Saving…' : waitingForDailySync ? (pendingAnswer?.status === 'FAILED' ? 'Sync needs attention' : 'Saved on device · Waiting to sync') : showPreviousMoment ? 'Next question pending' : myAnswer ? 'Answered' : '1 answer per day'}
          </span>
        }
      />

      <p className="font-editorial m-0 mb-3.5 text-[17px] italic leading-snug text-[var(--text-primary)] select-text">
        {activeDailyQuestion}
      </p>

      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div className="app-well p-3">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {me === 'anuj' ? 'Anuj' : 'Anvesha'}
          </div>
          <div className="whitespace-pre-wrap break-words text-[12.5px] leading-snug text-[var(--text-primary)] select-text">
            {myAnswer || (showPreviousMoment ? 'No answer' : 'Waiting…')}
          </div>
        </div>
        <div className="app-well p-3">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {partnerName}
          </div>
          <div className="whitespace-pre-wrap break-words text-[12.5px] leading-snug text-[var(--text-primary)] select-text">
            {partnerAnswer || (showPreviousMoment ? 'No answer' : 'Waiting…')}
          </div>
        </div>
      </div>

      {notificationFocus?.target === 'reflection' && notificationFocus.share && (myAnswer || showPreviousMoment) &&
        <p role="status">Today’s answer is closed. Share this in Chat instead.</p>}
      {!myAnswer && !showPreviousMoment && (
        <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
          <input
            type="text"
            value={dailyDraft}
            onChange={(e) => setDailyDraft(e.target.value)}
            placeholder="Write your answer…"
            className="app-input h-10 min-w-0 flex-1 px-3.5 text-[13px] focus:outline-none select-text"
          />
          <Button type="submit" size="sm" disabled={!dailyDraft.trim()} className="h-10 px-4">
            Send
          </Button>
        </form>
      )}
    </UsCard>
  );

  if (tileId === 'quickNotes') return wrapTile(
    <UsCard tileId="quickNotes">
      <CardHeader
        icon="whisper"
        title="Quick notes"
        right={
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              setEditingQuickNotes((v) => !v);
            }}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--accent-tint)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)] cursor-pointer"
          >
            {editingQuickNotes ? 'Done' : '+ Add / Edit'}
          </button>
        }
      />
      <div className="grid grid-cols-2 gap-2">
        {quickNoteOptionsList.filter((item) => editingQuickNotes || item.text !== greetingShortcut?.text).map((item) => {
          const isBusy = quickBusyLabel === item.label;
          return (
            <div key={item.label} className="relative flex min-w-0">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                disabled={Boolean(quickBusyLabel)}
                onClick={() => {
                  if (editingQuickNotes) return;
                  handleQuickMessage(item.label, item.text);
                }}
                className={`app-well flex h-11 w-full min-w-0 items-center justify-center px-3 text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer hover:border-[var(--border-strong)] disabled:opacity-65 ${
                  editingQuickNotes ? 'pr-8' : ''
                }`}
              >
                <span className="truncate">{isBusy ? 'Sending…' : item.label}</span>
              </motion.button>
              {editingQuickNotes && quickNoteOptionsList.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCustomQuickNote(item.label)}
                  aria-label={`Remove ${item.label}`}
                  className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--surface-card-strong)] text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" weight="bold" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {editingQuickNotes && (
        <form onSubmit={handleAddCustomQuickNote} className="mt-2.5 flex items-center gap-2">
          <input
            type="text"
            value={newQuickNoteDraft}
            onChange={(e) => setNewQuickNoteDraft(e.target.value)}
            placeholder="Add quick note (e.g. Chai time? ☕)…"
            maxLength={36}
            className="app-input h-9 min-w-0 flex-1 px-3 text-[12px] focus:outline-none select-text"
          />
          <Button type="submit" size="sm" disabled={!newQuickNoteDraft.trim()} className="h-9 px-3">
            <Plus className="h-3.5 w-3.5" weight="bold" />
            <span>Add</span>
          </Button>
        </form>
      )}
    </UsCard>
  );

  if (tileId === 'specialDays') return wrapTile(
    <UsCard tileId="specialDays">
      <CardHeader
        icon="calendar"

        title="Special days"
      />

      <div className="space-y-2">
        {upcomingOccasions.map((occ) => {
          const calOpen = expandedOccCalId === occ.id;
          return (
          <div
            key={occ.id}
            data-notification-id={occ.id}
            className={`rounded-2xl border px-3.5 py-2.5 ${
              occ.isToday
                ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-well)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[15px] leading-none">
                  {occ.emoji}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                    {occ.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {String(occ.day).padStart(2, '0')}/{String(occ.month).padStart(2, '0')} · 9 AM reminder
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className={`font-mono-num rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    occ.isToday
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'bg-[var(--surface-card)] text-[var(--accent)]'
                  }`}
                >
                  {occ.countdown}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    setExpandedOccCalId((cur) => (cur === occ.id ? null : occ.id));
                  }}
                  title="Add to Google / Phone / Photo Calendar"
                  aria-label="Calendar reminder options"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-[var(--accent)] cursor-pointer ${
                    calOpen
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                  }`}
                >
                  <CalendarPlus className="h-3.5 w-3.5" weight="bold" />
                </button>
                {occ.isCustom && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        kind: 'occasion',
                        id: occ.id,
                        label: occ.title
                      })
                    }
                    aria-label="Delete special date"
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {calOpen && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    openGoogleCalendar(occ);
                    flashSent('Opening Google Calendar…');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] active:scale-95 cursor-pointer"
                >
                  <CalendarPlus className="h-3 w-3 text-[var(--accent)]" weight="bold" />
                  <span>Google Calendar</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    haptic?.(8);
                    await addToPhoneCalendar(occ);
                    flashSent('Added to Phone Calendar 📅');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] active:scale-95 cursor-pointer"
                >
                  <span>Phone Calendar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onOpenDaily?.();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] active:scale-95 cursor-pointer"
                >
                  <span>📷 Photo Calendar</span>
                </button>
              </div>
            )}
          </div>
          );
        })}
      </div>

      <form onSubmit={handleAddOccasion} className="mt-3 space-y-2">
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          <input
            type="text"
            value={occTitle}
            onChange={(e) => setOccTitle(e.target.value)}
            placeholder="Add milestone…"
            className="app-input h-10 min-w-0 px-3 text-[12.5px] focus:outline-none select-text"
          />
          <InAppDatePicker
            value={occDate}
            onChange={setOccDate}
            title="Pick upcoming special date"
            placeholder="Pick date"
            onHaptic={haptic}
            className="h-10 px-2.5 text-[12px]"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!occTitle.trim() || !occDate}
            aria-label="Add special occasion"
            className="h-10 w-10 px-0"
          >
            <Plus className="h-4.5 w-4.5" weight="bold" />
          </Button>
        </div>

        <label className="flex items-center gap-2 px-1 text-[11px] text-[var(--text-muted)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={addToGoogleAfterSave}
            onChange={(e) => setAddToGoogleAfterSave(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--accent)] rounded"
          />
          <span>Also open Google Calendar to add yearly reminder</span>
        </label>
      </form>
    </UsCard>
  );

  if (tileId === 'bucket') return wrapTile(
    <UsCard tileId="bucket">
      <CardHeader
        icon="plans"

        title="Bucket list"
        right={
          <div className="flex items-center gap-1.5">
            {bucketList.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setBucketReorderMode((v) => !v);
                }}
                className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                  bucketReorderMode
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                }`}
              >
                <ArrowsDownUp className="h-3 w-3" weight="bold" />
                <span>{bucketReorderMode ? 'Done' : 'Order'}</span>
              </button>
            )}
            <span className="font-mono-num rounded-full bg-[var(--accent-tint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]">
              {bucketDoneCount}/{bucketList.length} · {bucketProgressPct}%
            </span>
          </div>
        }
      />

      {/* Completion progress bar */}
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-well)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
          style={{ width: `${bucketProgressPct}%` }}
        />
      </div>

      {/* Category filter chips */}
      <div className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {BUCKET_CATEGORIES.map((cat) => {
          const active = bucketFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                haptic?.(4);
                setBucketFilter(cat.id);
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--surface-well)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        {bucketLoading ? (
          <>
            <SkeletonBlock className="h-10 w-full rounded-2xl" />
            <SkeletonBlock className="h-10 w-4/5 rounded-2xl" />
          </>
        ) : filteredBucketList.length === 0 ? (
          <EmptyState
            icon={<Sparkle className="h-5 w-5" weight="fill" />}
            title="Nothing in this list yet"
            description="Add a date, cozy night, or trip you want to share together."
          />
        ) : bucketReorderMode ? (
          <Reorder.Group
            axis="y"
            values={filteredBucketList}
            onReorder={handleReorderBucket}
            className="m-0 list-none space-y-2 p-0"
          >
            {filteredBucketList.map((item) => (
              <Reorder.Item
                key={item.id}
                value={item}
                whileDrag={{ scale: 1.015, zIndex: 20 }}
                data-no-tab-swipe
                className="app-well flex items-center justify-between gap-2 px-3.5 py-2.5 select-none"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <DotsSixVertical className="h-4 w-4 shrink-0 text-[var(--accent)] cursor-grab" weight="bold" />
                  <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {item.title}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveBucketBy(item.id, -1)}
                    aria-label={`Move ${item.title} up`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <CaretUp className="h-3.5 w-3.5" weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBucketBy(item.id, 1)}
                    aria-label={`Move ${item.title} down`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <CaretDown className="h-3.5 w-3.5" weight="bold" />
                  </button>
                </div>
              </Reorder.Item>
            ))}
          </Reorder.Group>
        ) : (
          <AnimatePresence initial={false}>
            {filteredBucketList.map((item) => {
              const isEditing = editingBucketId === item.id;
              const catLabel = BUCKET_BADGE_MAP[item.category || 'dream'] || 'Date';

              return (
                <motion.div
                  key={item.id}
                  layout
                  {...M3_ITEM_MOTION}
                  className="app-well px-3.5 py-2.5"
                >
                  {isEditing ? (
                    <form onSubmit={handleSaveBucketEdit} className="space-y-2">
                      <input
                        type="text"
                        value={editingBucketTitle}
                        onChange={(e) => setEditingBucketTitle(e.target.value)}
                        className="app-input h-9 w-full px-3 text-[13px] focus:outline-none select-text"
                        autoFocus
                      />
                      <div className="flex items-center justify-between gap-2">
                        <InAppSelect
                          value={editingBucketCat}
                          options={BUCKET_PICKER_OPTIONS}
                          onChange={setEditingBucketCat}
                          title="Bucket category"
                          ariaLabel="Bucket category"
                          className="h-8 px-3 text-[11.5px]"
                          onHaptic={haptic}
                        />
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingBucketId(null)}
                          >
                            Cancel
                          </Button>
                          <Button type="submit" size="sm">
                            Save
                          </Button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextDone = !item.done;
                          if (nextDone) {
                            hapticSuccess();
                            launchConfetti({
                              particleCount: 24,
                              spread: 52,
                              origin: { y: 0.45 },
                              colors: ['#d98a99', '#ffffff', '#b85c6e']
                            });
                          } else {
                            haptic?.(6);
                          }
                          setBucketList((prev) =>
                            prev.map((b) => (b.id === item.id ? { ...b, done: nextDone } : b))
                          );
                          BucketRepo.updateFields(item.id, { done: nextDone }, item).catch(() => {});
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            item.done
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3" weight="bold" />
                        </span>
                        <div className="min-w-0">
                          <span
                            className={`block truncate text-[13.5px] leading-snug ${
                              item.done
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[10px] font-medium text-[var(--text-muted)]">
                            {catLabel} · added by {item.addedBy === 'anuj' ? 'Anuj' : 'Anvesha'}
                          </span>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBucketId(item.id);
                            setEditingBucketTitle(item.title);
                            setEditingBucketCat(item.category || 'dream');
                          }}
                          aria-label="Edit bucket item"
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <PencilSimple className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              kind: 'bucket',
                              id: item.id,
                              label: item.title
                            })
                          }
                          aria-label="Delete bucket item"
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      <form onSubmit={handleAddBucket} className="mt-3 space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newDateText}
            onChange={(e) => setNewDateText(e.target.value)}
            placeholder="Add a shared plan…"
            className="app-input h-10 min-w-0 flex-1 px-3.5 text-[13px] focus:outline-none select-text"
          />
          <InAppSelect
            value={newBucketCategory}
            options={BUCKET_PICKER_OPTIONS}
            onChange={setNewBucketCategory}
            title="Bucket category"
            ariaLabel="Category for new bucket item"
            className="h-10 shrink-0 px-3 text-[12px]"
            onHaptic={haptic}
          />
          <Button
            type="submit"
            size="sm"
            disabled={!newDateText.trim()}
            aria-label="Add date idea"
            className="h-10 w-10 px-0 shrink-0"
          >
            <Plus className="h-4.5 w-4.5" weight="bold" />
          </Button>
        </div>
      </form>
    </UsCard>
  );

  if (tileId === 'loveNotes') return wrapTile(
    <UsCard tileId="loveNotes">
      <CardHeader
        icon="letters"

        title="Love Letters"
        right={
          <span className="font-mono-num rounded-full bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
            {loveNotes.length}
          </span>
        }
      />

      <form
        onSubmit={(e) => {
          noteTyping.stopTyping();
          handleAddNote(e);
        }}
        className="mb-4 flex flex-col gap-2"
      >
        <input
          type="text"
          value={newNoteTitle}
          onChange={(e) => setNewNoteTitle(e.target.value)}
          placeholder="Optional letter heading…"
          className="app-input h-9 w-full px-3 text-[12.5px] focus:outline-none select-text"
        />
        <textarea
          rows={2}
          value={newNoteText}
          onChange={(e) => {
            setNewNoteText(e.target.value);
            if (e.target.value.trim()) noteTyping.notifyTyping();
            else noteTyping.stopTyping();
          }}
          onBlur={noteTyping.stopTyping}
          placeholder={`Write a quiet note from ${me === 'anuj' ? 'Anuj' : 'Anvesha'}…`}
          className="app-input w-full resize-none p-3 text-[13px] focus:outline-none select-text"
        />
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button type="submit" size="md" disabled={!newNoteText.trim()} className="w-full">
            <Heart className="h-4 w-4" weight="fill" />
            <span>Save letter</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={noteInspireBusy}
            onClick={handleInspireLoveNote}
            aria-label="Generate love note idea"
          >
            <Sparkle className={`h-4 w-4 text-[var(--accent)] ${noteInspireBusy ? 'animate-spin' : ''}`} weight="fill" />
            <span>Inspire</span>
          </Button>
        </div>
      </form>

      <div className="space-y-3">
        {notesLoading ? (
          <div className="grid grid-cols-2 gap-2">
            <SkeletonBlock className="h-28 w-full rounded-2xl" />
            <SkeletonBlock className="h-28 w-full rounded-2xl" />
          </div>
        ) : (() => {
          const renderNoteCard = (note, { slotLabel = '', emptyHint = '' } = {}) => {
            if (!note) {
              return (
                <div className="app-well flex flex-col justify-between p-3 opacity-80">
                  <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                    {slotLabel}
                  </div>
                  <p className="m-0 py-3 text-[12px] italic leading-snug text-[var(--text-muted)]">
                    {emptyHint}
                  </p>
                </div>
              );
            }
            const isEditing = editingNoteId === note.id;
            const isExpanded = expandedNoteId === note.id;
            return (
              <motion.div
                key={note.id}
                layout
                {...M3_CARD_EXPAND}
                className="app-well flex flex-col justify-between p-3"
              >
                {isEditing ? (
                  <form onSubmit={handleSaveNoteEdit} className="space-y-2">
                    <textarea
                      rows={3}
                      value={editingNoteText}
                      onChange={(e) => setEditingNoteText(e.target.value)}
                      className="app-input w-full resize-none p-2.5 text-[12.5px] focus:outline-none select-text"
                      autoFocus
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingNoteId(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm">
                        Save
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setExpandedNoteId(isExpanded ? null : note.id);
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      {slotLabel && (
                        <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                          {slotLabel}
                        </div>
                      )}
                      {note.title && (
                        <div className="mb-1 text-[11.5px] font-semibold text-[var(--text-primary)]">
                          {note.title}
                        </div>
                      )}
                      <p
                        className={`font-editorial m-0 text-[13.5px] italic leading-relaxed text-[var(--text-primary)] select-text ${
                          isExpanded ? '' : 'line-clamp-4'
                        }`}
                      >
                        “{note.body}”
                      </p>
                    </button>
                    <div className="mt-2.5 flex items-center justify-between gap-1 text-[10.5px] text-[var(--text-muted)]">
                      <span className="truncate">
                        — {note.author === 'anuj' ? 'Anuj' : 'Anvesha'}
                        {note.createdAt ? ` · ${formatRelative(note.createdAt)}` : ''}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(note.id);
                            setEditingNoteText(note.body || '');
                          }}
                          aria-label="Edit love note"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <PencilSimple className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              kind: 'note',
                              id: note.id,
                              label: 'this love note'
                            })
                          }
                          aria-label="Delete note"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            );
          };

          const myLatestNote = loveNotes.find((n) => n.author === me) || null;
          const partnerLatestNote = loveNotes.find((n) => n.author === partnerKey) || null;
          const earlierNotes = loveNotes.filter(
            (n) => n.id !== myLatestNote?.id && n.id !== partnerLatestNote?.id
          );

          return (
            <>
              <div className="grid grid-cols-2 gap-2">
                {renderNoteCard(myLatestNote, {
                  slotLabel: `From ${myDisplayName}`,
                  emptyHint: 'Write your note above'
                })}
                {renderNoteCard(partnerLatestNote, {
                  slotLabel: `From ${partnerName}`,
                  emptyHint: `Waiting for ${partnerName}…`
                })}
              </div>

              {earlierNotes.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="px-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Earlier letters ({earlierNotes.length})
                  </div>
                  <AnimatePresence initial={false}>
                    {earlierNotes.map((note) => renderNoteCard(note))}
                  </AnimatePresence>
                </div>
              )}
            </>
          );
        })()}
      </div>
    </UsCard>
  );
  return null;
});

  return (
    <section
      className="us-experience relative z-10 flex h-full min-w-0 w-full flex-col text-[var(--text-primary)]"
      data-no-tab-swipe={feature ? '' : undefined}
    >
      {/* Floating Action Toast Banner */}
      <AnimatePresence>
        {sentBadge && (
          <motion.div
            {...M3_TOAST_MOTION}
            role="status"
            className="pointer-events-none fixed left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
            style={{ top: 'calc(env(safe-area-inset-top, 10px) + 56px)' }}
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]">
              <Check className="h-3 w-3" weight="bold" />
            </span>
            <span className="truncate">{sentBadge}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="us-topbar">
        <div className="us-topbar-inner">
          <h1 className="us-topbar-title">
            <span className="truncate">Anuj &amp; Anvesha</span>
            <Heart size={18} aria-hidden="true" />
          </h1>
          <button
            type="button"
            aria-label="Open profile and settings"
            className="us-profile-button"
            onClick={() => {
              haptic?.(6);
              onOpenSettings?.();
            }}
          >
            <AvatarChip src={myProfile.avatarUrl} name={myDisplayName} size="size-9" isPartner={me === 'anvesha'} />
          </button>
        </div>
      </header>

      {/* Scrollable Couple Home Space with Pull-to-Refresh */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 350))}
        className={`min-h-0 flex-1 overflow-y-auto px-3.5 pb-[calc(env(safe-area-inset-bottom,0px)+106px)] md:px-6 md:pb-[112px] ${showHomeContent ? '' : 'pt-4 md:pt-6'}`}
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {showHomeContent && (
          <UsDashboard
            forecast={localForecast}
            online={isOnline}
            me={me}
            profile={myProfile}
            partnerKey={partnerKey}
            partnerProfile={partnerProfile}
            name={myDisplayName}
            partnerName={partnerName}
            syncLabel={syncLabel}
            onSyncClick={canRetrySync ? async () => {
              haptic?.(6);
              setReconnectingCloud(true);
              try {
                const result = await SyncEngine.manualRetry();
                if (!result?.deferred && useAppStore.getState().syncStatus !== 'error') return;
              } catch {
                // Device settings gives the current sync diagnostics when the retry fails.
              } finally {
                setReconnectingCloud(false);
              }
              onOpenSettings?.('device');
            } : undefined}
            greeting={istStatus.greeting}
            daysTogether={istStatus.days}
            onNavigate={(id) => {
              haptic?.(6);
              openFeature(id);
            }}
            onCheckin={onOpenDaily}
            connection={renderTiles(['mood'])}
            onGreeting={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
            greetingBusy={quickBusyLabel === istStatus.greeting.title}
            checkins={[
              { id: 'camera', title: 'Your photo', complete: hasLocalDailyPhoto || Boolean(getDailyPhoto(todayCheckinDoc, me)) },
              { id: 'heart', title: `${partnerName}’s photo`, complete: Boolean(getDailyPhoto(todayCheckinDoc, partnerKey)) }
            ]}
            checkinsLoading={checkinsLoading}
            inlineSections={
              <div className="us-inline-sections">
                {inlineSectionOrder.map((id) => {
                  const { title, tiles } = US_FEATURES[id];
                  return (
                    <section key={id} id={`us-inline-${id}`} data-notification-anchor={id} className="us-inline-section">
                      {id === 'plans' && <h2 className="us-inline-heading">{title}</h2>}
                      <div className="us-inline-content">{renderTiles(tiles)}</div>
                    </section>
                  );
                })}
              </div>
            }
          />
        )}
        {editingLayout && (
          <div className="app-card-strong mx-auto mb-4 flex w-full max-w-2xl items-center justify-between gap-2 px-4 py-2.5">
            <span className="text-[12px] font-medium text-[var(--text-primary)]">
              Drag sections to reorder them
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={handleResetTileOrder}>
                <ArrowClockwise className="h-3.5 w-3.5" weight="bold" />
                <span>Reset</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  haptic?.(8);
                  onChangeEditingLayout?.(false);
                }}
              >
                <Check className="h-3.5 w-3.5" weight="bold" />
                <span>Done</span>
              </Button>
            </div>
          </div>
        )}

        {editingLayout && (
          <Reorder.Group aria-label="Reorder Us sections" axis="y" values={inlineSectionOrder} onReorder={handleReorderSections}
            className="m-0 mx-auto flex w-full max-w-2xl list-none flex-col gap-3.5 p-0">
            {inlineSectionOrder.map((id, index) => (
              <DraggableUsSection key={id} id={id} title={US_FEATURES[id].title} index={index} haptic={haptic} />
            ))}
          </Reorder.Group>
        )}
      </PullToRefresh>

      {/* Confirmation dialog for deleting bucket items, love notes, or special days */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove item?"
        description={
          pendingDelete
            ? `This will remove "${pendingDelete.label}" for both partners.`
            : ''
        }
        confirmLabel="Remove"
        cancelLabel="Keep"
        busy={deleteBusy}
        onConfirm={confirmDeleteAction}
        onCancel={() => setPendingDelete(null)}
      />

      <UsFeatureTray feature="signal" open={signalOpen} onClose={closeFeature} className="direct-signal-sheet">
        {signalOpen && renderTiles(US_FEATURES.signal.tiles)}
      </UsFeatureTray>

      <SoundtrackSheet sharedSong={notificationFocus?.target === 'soundtrack' ? notificationFocus.share?.song : null}
        key={me}
        open={soundtrackOpen}
        onClose={closeFeature}
        ownTrack={coupleState?.songsByPartner?.[me]}
        partnerTrack={coupleState?.songsByPartner?.[partnerKey]}
        partnerName={partnerName}
        onShare={handleSaveSong}
        formatRelative={formatRelative}
        haptic={haptic}
      />

      {whisperOpen && (
        <WhisperChatModal sharedPhoto={notificationFocus?.target === 'chat' ? notificationFocus.share?.file : null}
          open={whisperOpen}
          notificationFocus={notificationFocus?.target === 'chat' ? notificationFocus : null}
          onClose={closeFeature}
          me={me}
          partnerKey={partnerKey}
          partnerName={partnerName}
          partnerProfile={partnerProfile}
          partnerOnline={partnerOnline}
          partnerStatusUpdatedAt={partnerStatusUpdatedAt}
          partnerMood={partnerMood}
          partnerDeviceStatus={partnerDevice}
          distanceLabel={distanceLabel}
          partnerTyping={partnerTyping}
          partnerTypingTarget={partnerTypingEntry?.target}
          whisperTyping={whisperTyping}
          messages={fullWhisperMessages}
          whisperReactions={coupleState?.whisperReactions || {}}
          retentionDays={activeRetentionDays}
          retentionUpdatedBy={coupleState?.chatRetention?.updatedBy || me}
          muted={chatMuted}
          onToggleMute={handleToggleChatMute}
          onChangeRetention={handleChangeChatRetention}
          onClearChat={handleClearWhisperChat}
          onExportChat={handleExportWhisperChat}
          onBuzzPartner={() => handleSendPing({ emoji: '🤍', label: 'Thinking of you' })}
          quickReplies={WHISPER_QUICK_REPLIES}
          draft={whisperDraft}
          setDraft={setWhisperDraft}
          sending={whisperSending}
          inspireBusy={whisperInspireBusy}
          onInspire={handleInspireWhisper}
          onSendMessage={submitWhisperText}
          onSendPhoto={handleSendWhisperPhoto}
          onEditMessage={handleEditWhisper}
          onDeleteMessage={handleDeleteWhisper}
          onReactMessage={handleReactWhisper}
          formatRelative={formatRelative}
          haptic={haptic}
          artSrc="/us-cards/whisper.webp"
        />
      )}
    </section>
  );
});

export default CoupleSpaceView;
