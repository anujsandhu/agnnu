import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'framer-motion';
import {
  Alarm,
  AirplaneTilt,
  ArrowClockwise,
  ArrowsDownUp,
  ArrowsOutSimple,
  ArrowSquareOut,
  BatteryCharging,
  BatteryMedium,
  BellRinging,
  BellSlash,
  CalendarPlus,
  Camera,
  CaretDown,
  CaretUp,
  CellSignalFull,
  Check,
  DotsSixVertical,
  Heart,
  Moon,
  PaperPlaneTilt,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Power,
  Sparkle,
  SpeakerHigh,
  Trash,
  Vibrate,
  WifiHigh,
  X
} from '@phosphor-icons/react';
const WhisperChatModal = lazy(() => import('./WhisperChatModal.jsx'));
import {
  Bell3D,
  BucketStar3D,
  Calendar3D,
  ChatBubble3D,
  EnvelopeLove3D,
  HeartSpark3D,
  MusicNote3D,
  Pin3D,
  SparkStar3D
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
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { Button } from './ui/Button.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import { ConfirmDialog } from './ui/Dialog.jsx';
import { EmptyState } from './ui/EmptyState.jsx';
import { InAppSelect } from './ui/InAppSelect.jsx';
import { InAppDatePicker } from './ui/InAppDatePicker.jsx';
import { StatusBadge } from './ui/StatusBadge.jsx';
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
  generateFreshQuickNote,
  generateFreshWhisperSuggestion,
  getCachedHeroLine,
  getOrCreateDailyHeroLine,
  getOrCreateDailyQuestion
} from '../services/groq.js';
import { primeAlarmAudio, startAlarmFeedback } from '../utils/alarmAudio.js';
import { getTypingContextLabel, isTypingFresh, useTypingReporter } from '../utils/typingIndicator.js';
import { getSafeExternalSongUrl, parseYoutubeVideoId } from '../utils/youtube.js';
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

const US_CARD_ART = {
  hero: '/us-cards/hero.webp',
  song: '/us-cards/mood.webp',
  whisper: '/us-cards/whisper.webp',
  alarm: '/us-cards/alarm.webp',
  mood: '/us-cards/mood.webp',
  question: '/us-cards/question.webp',
  quickNotes: '/us-cards/quicknotes.webp',
  specialDays: '/us-cards/specialdays.webp',
  bucket: '/us-cards/bucket.webp',
  loveNotes: '/us-cards/lovenotes.webp'
};

function UsCard({ tileId, children }) {
  const isHero = tileId === 'hero';
  const isWhisper = tileId === 'whisper';
  const artSrc = US_CARD_ART[tileId] || null;

  if (isWhisper) {
    return (
      <div
        className="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-4 shadow-[var(--shadow-card)]"
        style={{ background: 'var(--surface-whisper)', color: 'var(--text-whisper)' }}
      >
        <CardArtwork src={artSrc} opacity={0.18} />
        <div className="relative z-10">{children}</div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${isHero ? 'app-card-strong p-5 md:p-6' : 'app-card p-5'}`}>
      <CardArtwork src={artSrc} opacity={0.22} />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function CardHeader({ Icon, eyebrow = '', title, right }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="h-10 w-10 shrink-0" />
        <div className="min-w-0">
          {eyebrow && (
            <div className="type-label text-[var(--accent)] opacity-85 truncate">{eyebrow}</div>
          )}
          <h2 className="m-0 truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
        </div>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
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

function DeliveryTick({ status }) {
  if (status === DELIVERY_STATUS.READ) {
    return <span className="ml-1 font-semibold text-sky-400" title="Read">✓✓</span>;
  }
  if (status === DELIVERY_STATUS.DELIVERED) {
    return <span className="ml-1 font-semibold" title="Delivered">✓✓</span>;
  }
  if (status === DELIVERY_STATUS.SERVER_ACCEPTED) {
    return <span className="ml-1" title="Sent">✓</span>;
  }
  if (status === DELIVERY_STATUS.FAILED) {
    return <span className="ml-1 text-[var(--status-danger)]" title="Failed">!</span>;
  }
  return <span className="ml-1 opacity-70" title="Sending">⏱</span>;
}

function WhisperThread({ messages, me, partnerName, showTyping, expanded = false }) {
  return (
    <div className={expanded ? 'flex flex-col gap-3' : 'flex flex-col gap-1.5'}>
      {messages.map((msg) => {
        const isMine = msg.from === me;
        const senderLabel = isMine ? 'You' : partnerName;
        const msgTs = msg.at || msg.createdAt;
        return (
          <div
            key={msg.id}
            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`${
                expanded
                  ? 'max-w-[82%] px-4 py-2.5 text-[14.5px] leading-relaxed shadow-[var(--shadow-card)]'
                  : 'max-w-[85%] px-3 py-1.5 text-[12.5px] leading-snug'
              } rounded-2xl select-text ${
                isMine
                  ? 'rounded-br-sm bg-[var(--accent)] text-[var(--accent-ink)]'
                  : expanded
                    ? 'rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] text-[var(--text-primary)]'
                    : 'rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
              }`}
            >
              <p className="m-0 break-words">
                {msg.text || (msg.attachmentIds?.length || msg.attachmentUrls?.length ? '📷 Photo' : '')}
              </p>
            </div>
            <span className={`mt-1 px-1.5 text-[var(--text-muted)] ${expanded ? 'text-[10.5px]' : 'text-[9.5px]'}`}>
              {isMine ? (
                <>
                  {formatRelative(msgTs)}
                  {msg.editedAt ? ' · edited' : ''}
                  <DeliveryTick status={msg.deliveryStatus} />
                </>
              ) : (
                `${senderLabel} · ${formatRelative(msgTs)}${msg.editedAt ? ' · edited' : ''}`
              )}
            </span>
          </div>
        );
      })}
      {showTyping && (
        <div className="flex items-start">
          <div
            className={`rounded-2xl rounded-bl-sm border border-[var(--border-subtle)] italic text-[var(--text-muted)] ${
              expanded
                ? 'bg-[var(--surface-card-strong)] px-4 py-2.5 text-[13px] shadow-[var(--shadow-card)]'
                : 'bg-[var(--surface-well)] px-3 py-1.5 text-[11px]'
            }`}
          >
            {partnerName} is typing…
          </div>
        </div>
      )}
    </div>
  );
}

function DraggableUsTile({ tileId, tileMeta, index, haptic, children }) {
  const dragControls = useDragControls();
  return (
    <Reorder.Item
      value={tileId}
      dragListener={false}
      dragControls={dragControls}
      whileDrag={{ scale: 1.015, zIndex: 30, boxShadow: '0 18px 40px rgba(0,0,0,0.38)' }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      data-no-tab-swipe
      className="list-none rounded-[26px] border border-[var(--accent)]/40 bg-[var(--surface-card)]/95 p-2 select-none"
    >
      <div
        onPointerDown={(e) => {
          haptic?.(8);
          dragControls.start(e);
        }}
        style={{ touchAction: 'none' }}
        className="mb-1.5 flex cursor-grab items-center justify-between gap-2 rounded-xl px-2 py-1.5 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <DotsSixVertical className="h-4.5 w-4.5 text-[var(--accent)]" weight="bold" />
          <span className="font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent-tint)] px-1.5 text-[10.5px] font-bold text-[var(--accent)]">
            #{index + 1}
          </span>
          <span className="text-[12px] font-semibold text-[var(--text-primary)]">
            {tileMeta.label}
          </span>
        </div>
        <span className="text-[10.5px] font-medium text-[var(--text-muted)]">Hold &amp; drag</span>
      </div>
      {children}
    </Reorder.Item>
  );
}

const CoupleSpaceView = memo(function CoupleSpaceView({
  me,
  onOpenSettings,
  coupleState,
  specialDates,
  istStatus,
  sharingLocation,
  locationPermStatus = 'prompt',
  onRequestLocation,
  onRefreshLocation,
  myCurrentSlotMissing,
  currentSlot,
  portraits = [],
  onOpenDaily,
  onOpenAlbum,
  onOpenLiving,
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

  const [dailyDraft, setDailyDraft] = useState('');
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [addToGoogleAfterSave, setAddToGoogleAfterSave] = useState(true);
  const [expandedOccCalId, setExpandedOccCalId] = useState(null);
  const [whisperDraft, setWhisperDraft] = useState('');
  const [optimisticWhispers, setOptimisticWhispers] = useState([]);
  const [whisperSending, setWhisperSending] = useState(false);
  const [whisperFullOpen, setWhisperFullOpen] = useState(false);
  const miniWhisperScrollRef = useRef(null);
  const miniTouchRef = useRef({ x: 0, y: 0, moved: false });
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

  const dailyPrompt = useMemo(() => getTodaysQuestion(), [istStatus.days]);
  const heroCacheKey = `${me}:${dailyPrompt.dayKey}`;
  const [heroLoveLine, setHeroLoveLine] = useState(() => getCachedHeroLine(heroCacheKey));
  const [heroLineBusy, setHeroLineBusy] = useState(false);
  const [quickBusyLabel, setQuickBusyLabel] = useState('');
  const [lastQuickSentText, setLastQuickSentText] = useState('');
  const [alarmBusy, setAlarmBusy] = useState(false);
  const [editingMoods, setEditingMoods] = useState(false);
  const [newMoodDraft, setNewMoodDraft] = useState('');
  const [editingQuickNotes, setEditingQuickNotes] = useState(false);
  const [newQuickNoteDraft, setNewQuickNoteDraft] = useState('');
  const [whisperInspireBusy, setWhisperInspireBusy] = useState(false);
  const [aiPushBusy, setAiPushBusy] = useState(false);
  const [noteInspireBusy, setNoteInspireBusy] = useState(false);
  const [songUrlDraft, setSongUrlDraft] = useState('');
  const [songTitleDraft, setSongTitleDraft] = useState('');
  const [songPlayEmbedded, setSongPlayEmbedded] = useState(false);
  const [songSaving, setSongSaving] = useState(false);

  useEffect(() => {
    setTileOrder(loadTileOrder(me));
    setBucketOrder(loadBucketOrder(me));
  }, [me]);

  const handleReorderTiles = (nextOrder) => {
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
    const unsubBucket = subscribeBucketList(async (items) => {
      await BucketRepo.reconcileRemote(items).catch(() => {});
      const localAll = await LocalDatabase.getAll('bucketLists', { orderBy: 'createdAt', desc: true }).catch(() => []);
      if (localAll.length > 0) {
        const pendingById = new Map(localAll.map((x) => [x.id, x]));
        const merged = [];
        for (const r of items) {
          const loc = pendingById.get(r.id);
          if (loc?.deletedAt) continue;
          merged.push(loc && loc.syncStatus === 'LOCAL_PENDING' ? loc : r);
          pendingById.delete(r.id);
        }
        for (const extra of pendingById.values()) {
          if (!extra.deletedAt && extra.syncStatus === 'LOCAL_PENDING') merged.unshift(extra);
        }
        setBucketList(merged);
      } else {
        setBucketList(items);
      }
      setBucketLoading(false);
    });
    const unsubNotes = subscribeLoveNotes(async (notes) => {
      await LoveNotesRepo.reconcileRemote(notes).catch(() => {});
      const localAll = await LocalDatabase.getAll('loveNotes', { orderBy: 'createdAt', desc: true }).catch(() => []);
      if (localAll.length > 0) {
        const pendingById = new Map(localAll.map((x) => [x.id, x]));
        const merged = [];
        for (const r of notes) {
          const loc = pendingById.get(r.id);
          if (loc?.deletedAt) continue;
          merged.push(loc && loc.syncStatus === 'LOCAL_PENDING' ? loc : r);
          pendingById.delete(r.id);
        }
        for (const extra of pendingById.values()) {
          if (!extra.deletedAt && extra.syncStatus === 'LOCAL_PENDING') merged.unshift(extra);
        }
        setLoveNotes(merged);
      } else {
        setLoveNotes(notes);
      }
      setNotesLoading(false);
    });

    const refreshLocalMessages = () => {
      MessagingEngine.listMessages('main', { pageSize: 300 })
        .then((rows) => {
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

    refreshLocalMessages();
    const unsubLocalMsgs = LocalDatabase.subscribe('messages', refreshLocalMessages);
    const unsubRemoteMsgs = MessagingEngine.subscribeRemoteConversation('main', me, refreshLocalMessages);
    const onOpenChat = () => setWhisperFullOpen(true);
    window.addEventListener('agnnu:open-whisper-chat', onOpenChat);

    return () => {
      unsubBucket?.();
      unsubNotes?.();
      unsubLocalMsgs?.();
      unsubRemoteMsgs?.();
      window.removeEventListener('agnnu:open-whisper-chat', onOpenChat);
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
  const lastPing = coupleState?.lastPing;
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
  const activeRetentionOption = getRetentionOption(activeRetentionDays);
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
    const syncedList = Array.from(byId.values());
    for (const opt of optimisticWhispers) {
      if (!opt?.text && !opt?.attachmentIds?.length && !opt?.attachmentUrls?.length) continue;
      const optTs = opt.at || opt.createdAt || 0;
      if (whisperClearedAt > 0 && optTs <= whisperClearedAt) continue;
      const matched = syncedList.find(
        (s) => s.id === opt.id || (s.from === opt.from && s.text === opt.text && Math.abs((s.at || 0) - optTs) < 15000)
      );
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

  const whisperMessages = useMemo(
    () => (fullWhisperMessages.length > 0 ? fullWhisperMessages : allWhisperMessages).slice(-30),
    [fullWhisperMessages, allWhisperMessages]
  );

  useEffect(() => {
    const el = miniWhisperScrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      if (miniWhisperScrollRef.current) {
        miniWhisperScrollRef.current.scrollTop = miniWhisperScrollRef.current.scrollHeight;
      }
    });
  }, [whisperMessages.length, partnerTyping]);

  useEffect(() => {
    if (whisperFullOpen && isOnline) {
      MessagingEngine.markConversationRead('main', me).catch(() => {});
    }
  }, [whisperFullOpen, fullWhisperMessages.length, isOnline, me]);

  const myLoc = coupleState?.locations?.[me];
  const partnerLoc = coupleState?.locations?.[partnerKey];
  const distanceKm = useMemo(() => {
    if (!myLoc?.lat || !myLoc?.lng || !partnerLoc?.lat || !partnerLoc?.lng) return null;
    return haversineDistanceKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng);
  }, [myLoc, partnerLoc]);
  const distanceLabel = formatDistanceLabel(distanceKm);

  const upcomingOccasions = useMemo(
    () => getUpcomingOccasions(specialDates).slice(0, 6),
    [specialDates, istStatus.days]
  );

  const syncedDailyQuestion = coupleState?.customQuestions?.[dailyPrompt.dayKey] || '';
  const activeDailyQuestion = syncedDailyQuestion || dailyPrompt.question;
  const myAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[me] || '';
  const partnerAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[partnerKey] || '';

  const refreshHeroLoveLine = async (manual = false) => {
    if (heroLineBusy) return;
    if (!manual) {
      const existing = getCachedHeroLine(heroCacheKey);
      if (existing) {
        setHeroLoveLine(existing);
        return;
      }
    }
    if (manual) hapticLight();
    setHeroLineBusy(true);
    try {
      const next = await getOrCreateDailyHeroLine(
        heroCacheKey,
        {
          myName: myDisplayName,
          partnerName,
          period: istStatus.greeting.period,
          dayLabel: istStatus?.dayLabel || '',
          mood: myMood,
          exclude: heroLoveLine
        },
        { force: manual }
      );
      if (next) setHeroLoveLine(next);
    } finally {
      setHeroLineBusy(false);
    }
  };

  useEffect(() => {
    const cached = getCachedHeroLine(heroCacheKey);
    if (cached) {
      setHeroLoveLine(cached);
      return;
    }
    if (!isOnline) return;
    refreshHeroLoveLine(false);
  }, [heroCacheKey, isOnline]);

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

  const quickNoteOptionsList = useMemo(() => {
    const custom = coupleState?.customQuickNotes;
    return Array.isArray(custom) && custom.length > 0 ? custom : QUICK_NOTES;
  }, [coupleState?.customQuickNotes]);

  const handleAddCustomMood = async (e) => {
    e.preventDefault();
    const clean = newMoodDraft.trim();
    if (!clean) return;
    if (!ensureOnline('save custom mood options')) return;
    haptic?.(8);
    if (!moodOptionsList.includes(clean)) {
      await saveCustomMoods([...moodOptionsList, clean]);
    }
    setNewMoodDraft('');
  };

  const handleRemoveCustomMood = async (targetMood) => {
    if (moodOptionsList.length <= 1) return;
    if (!ensureOnline('update mood options')) return;
    haptic?.(6);
    await saveCustomMoods(moodOptionsList.filter((m) => m !== targetMood));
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

  const handleSendPing = async (ping) => {
    if (!ensureOnline('send live touches & pings to your partner')) return;
    haptic?.(12);
    flashSent(`Sent ${ping.emoji}`);
    launchConfetti({
      particleCount: 28,
      spread: 55,
      origin: { y: 0.35 },
      colors: resolvedTheme === 'romance'
        ? ['#e0869b', '#9d174d', '#ffffff']
        : ['#b85c6e', '#ffffff', '#d9a1aa']
    });
    await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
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
    if (!ensureOnline('send live alerts to your partner')) return;
    if (quickBusyLabel) return;
    haptic?.(10);
    setQuickBusyLabel(label);
    try {
      const fresh = await generateFreshQuickNote({
        myName: myDisplayName,
        partnerName,
        period: istStatus.greeting.period,
        intent: label,
        myMood,
        fallbackText: fallbackText || label
      });
      flashSent('Fresh note sent');
      setLastQuickSentText(fresh);
      await sendCouplePing(me, fresh);
      hapticSuccess();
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

  const handleSaveWhisper = async (e) => {
    e.preventDefault();
    await submitWhisperText(whisperDraft, { fromDraft: true });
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
    if (myAnswer) {
      flashSent('One answer per day · Resets tomorrow');
      return;
    }
    if (!dailyDraft.trim()) return;
    if (!ensureOnline('save your daily question answer')) return;
    haptic?.(8);
    const text = dailyDraft.trim();
    setDailyDraft('');
    const res = await saveDailyAnswer(dailyPrompt.dayKey, me, text);
    if (res?.alreadyAnswered) {
      flashSent('Already answered today · New tomorrow');
    } else {
      flashSent('Daily message saved · Resets tomorrow 💛');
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

  const handleSaveSong = async (e) => {
    e.preventDefault();
    const rawUrl = songUrlDraft.trim();
    if (!rawUrl || songSaving) return;
    if (!ensureOnline('share today’s YouTube song with your partner')) return;
    const videoId = parseYoutubeVideoId(rawUrl);
    const safeUrl = videoId
      ? `https://youtu.be/${videoId}`
      : getSafeExternalSongUrl(rawUrl);
    if (!safeUrl) return;
    setSongSaving(true);
    haptic?.(8);
    try {
      await saveSongOfTheDay(me, {
        url: safeUrl,
        videoId: videoId || '',
        title: songTitleDraft.trim()
      });
      setSongUrlDraft('');
      setSongTitleDraft('');
      setSongPlayEmbedded(false);
      flashSent('Song shared 🎵');
      onTrackActivity?.('shared_song', 'shared Song of the Day 🎵');
      hapticSuccess();
    } finally {
      setSongSaving(false);
    }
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
    setOccTitle('');
    setOccDate('');

    const payload = { id: `occ-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, month: m, day: d, emoji: '💝', createdAt: Date.now() };
    if (isOnline) {
      await addSpecialDate({ title, month: m, day: d, emoji: '💝' });
    } else {
      await SyncEngine.executeLocalFirst({
        type: OPS.SPECIAL_DATE_CREATE,
        entityType: 'specialDate',
        entityId: payload.id,
        payload
      });
    }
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

  const partnerOnline =
    Boolean(isOnline) &&
    Boolean(coupleState?.presence?.[partnerKey]?.online) &&
    Date.now() - (coupleState?.presence?.[partnerKey]?.lastSeenAt || 0) < 90_000;
  const partnerDevice = coupleState?.deviceStatus?.[partnerKey] || null;
  const partnerStatusUpdatedAt = Math.max(
    partnerDevice?.updatedAt || 0,
    coupleState?.presence?.[partnerKey]?.lastSeenAt || 0
  );
  const partnerReachable =
    Boolean(isOnline) &&
    (partnerOnline || (partnerStatusUpdatedAt > 0 && Date.now() - partnerStatusUpdatedAt < 120_000));
  const partnerShutDown =
    partnerDevice?.powerState === 'shutdown' && !partnerOnline;

  return (
    <section
      className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]"
    >
      {/* Floating Action Toast Banner */}
      <AnimatePresence>
        {sentBadge && (
          <motion.div
            {...M3_TOAST_MOTION}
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

      {/* Editorial Header */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex min-h-[40px] w-full max-w-6xl items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="font-editorial m-0 truncate text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Anuj &amp; Anvesha
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                onOpenSettings?.();
              }}
              aria-label="Open profile and settings"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] p-0 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95 cursor-pointer sm:w-auto sm:gap-2 sm:py-1 sm:pr-3 sm:pl-1.5"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-7 w-7"
                textSize="text-[10px]"
                isPartner={me === 'anvesha'}
              />
              <span className="hidden sm:inline">{myDisplayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Couple Home Space with Pull-to-Refresh */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 350))}
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+106px)] md:px-6 md:pt-6 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {editingLayout && (
          <div className="app-card-strong mx-auto mb-4 flex w-full max-w-2xl items-center justify-between gap-2 px-4 py-2.5">
            <span className="text-[12px] font-medium text-[var(--text-primary)]">
              Hold &amp; drag cards to customize layout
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

        {(() => {
          const tileItems = tileOrder.map((tileId, tileIndex) => {
            const tileMeta = {
              hero: { spanClass: 'md:col-span-2 lg:col-span-3', label: 'Couple sanctuary' },
              song: { spanClass: '', label: 'Song of the day' },
              whisper: { spanClass: '', label: 'Secret whisper' },
              alarm: { spanClass: '', label: 'One-click alarm' },
              mood: { spanClass: '', label: 'Mood & pings' },
              question: { spanClass: '', label: 'Daily question' },
              quickNotes: { spanClass: '', label: 'Quick notes' },
              specialDays: { spanClass: '', label: 'Special days' },
              bucket: { spanClass: '', label: 'Bucket list' },
              loveNotes: { spanClass: 'md:col-span-2 lg:col-span-1', label: 'Love notes' }
            }[tileId];
            if (!tileMeta) return null;

            const wrapTile = (cardBody) =>
              editingLayout ? (
                <DraggableUsTile
                  key={tileId}
                  tileId={tileId}
                  tileMeta={tileMeta}
                  index={tileIndex}
                  haptic={haptic}
                >
                  {cardBody}
                </DraggableUsTile>
              ) : (
                <motion.div key={tileId} {...m3CardProps(tileIndex)} className={tileMeta.spanClass}>
                  {cardBody}
                </motion.div>
              );

            if (tileId === 'hero') return wrapTile(
              <UsCard tileId="hero">
                {/* Personalized Editorial Greeting + Organized Status & Quick Actions */}
                <div className="flex flex-col gap-3">
                  {/* Row 1: Identity Pair + Greeting + Day Pill */}
                  <div className="flex items-center gap-3.5">
                    <div className="relative flex shrink-0 items-center">
                      <AvatarChip
                        src={myProfile.avatarUrl}
                        name={myDisplayName}
                        size="h-12 w-12"
                        textSize="text-[14px]"
                        isPartner={me === 'anvesha'}
                      />
                      <div className="relative -ml-3.5">
                        <AvatarChip
                          src={partnerProfile.avatarUrl}
                          name={partnerName}
                          size="h-12 w-12"
                          textSize="text-[14px]"
                          isPartner={partnerKey === 'anvesha'}
                        />
                        {partnerOnline && (
                          <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full bg-[var(--status-success)] ring-2 ring-[var(--surface-card-strong)]" />
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-editorial m-0 truncate text-[22px] sm:text-[24px] leading-tight font-medium italic text-[var(--text-primary)]">
                          {istStatus.greeting.title}, {myDisplayName}
                        </h2>
                        {istStatus?.dayLabel && (
                          <span className="font-mono-num shrink-0 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-tint)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                            {istStatus.dayLabel}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        {partnerTyping ? (
                          <StatusBadge tone="online" pulse>
                            {partnerName} · {getTypingContextLabel(partnerTypingEntry?.target)}
                          </StatusBadge>
                        ) : partnerOnline ? (
                          <StatusBadge tone="online" pulse>
                            {partnerName} active · {coupleState.presence[partnerKey].platform || 'Device'}
                          </StatusBadge>
                        ) : (
                          <span className="type-caption truncate text-[var(--text-muted)]">
                            {istStatus.greeting.subtitle}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Full-Width One-Line Partner Phone Status Strip */}
                  {(() => {
                    const lastOpenAt = Math.max(
                      partnerStatusUpdatedAt || 0,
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
                    const mutedOffline = !partnerReachable ? 'opacity-75' : '';

                    return (
                      <div className="space-y-1.5">
                        <div
                          className="flex w-full items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3.5 py-1.5 text-[11px] font-medium leading-none text-[var(--text-primary)] whitespace-nowrap"
                          title={`${partnerName}'s live phone telemetry`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                partnerOnline
                                  ? 'bg-emerald-500'
                                  : partnerShutDown
                                    ? 'bg-[var(--status-danger)]'
                                    : !partnerReachable
                                      ? 'bg-amber-500'
                                      : 'bg-[var(--text-muted)]'
                              }`}
                            />
                            <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                              {partnerOnline ? 'Live' : lastOpenAt > 0 ? formatRelative(lastOpenAt) : 'Offline'}
                            </span>
                            {partnerShutDown ? (
                              <Power className="h-3.5 w-3.5 shrink-0 text-[var(--status-danger)]" weight="bold" aria-label="Switched off" />
                            ) : !partnerReachable ? (
                              <Power className="h-3.5 w-3.5 shrink-0 text-amber-500" weight="bold" aria-label="Offline" />
                            ) : null}
                          </span>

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
                              <span className="opacity-80">Synced {formatRelative(myDevice.updatedAt)}</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Row 3: Quick-Access Actions Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant={myCurrentSlotMissing ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => {
                        haptic?.(8);
                        onOpenDaily?.();
                      }}
                    >
                      <Camera className="h-3.5 w-3.5" weight="fill" />
                      <span>
                        {myCurrentSlotMissing
                          ? `${currentSlot === 'morning' ? 'Morning' : 'Evening'} check-in`
                          : 'Daily check-in'}
                      </span>
                    </Button>
                    {onOpenLiving && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          haptic?.(8);
                          onOpenLiving();
                        }}
                      >
                        <Sparkle className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                        <span>Living portrait</span>
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={quickBusyLabel === istStatus.greeting.title}
                      onClick={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
                    >
                      <PaperPlaneTilt className="h-3.5 w-3.5" weight="fill" />
                      <span>
                        {quickBusyLabel === istStatus.greeting.title
                          ? 'Crafting…'
                          : istStatus.greeting.buttonLabel || istStatus.greeting.title}
                      </span>
                    </Button>
                  </div>
                </div>

                {/* Romantic Live Quote Strip powered by Groq */}
                <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-tint)] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Sparkle className="h-4 w-4 shrink-0 text-[var(--accent)]" weight="fill" />
                    <p className="font-editorial m-0 text-[14px] italic leading-snug text-[var(--text-primary)] select-text">
                      “{heroLoveLine || 'Every small ordinary hour feels softer knowing we share the same sky.'}”
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={heroLineBusy}
                    onClick={() => refreshHeroLoveLine(true)}
                    aria-label="New romantic love line"
                    title="Fresh love line"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-card)] text-[var(--accent)] border border-[var(--border-subtle)] cursor-pointer disabled:opacity-50"
                  >
                    <ArrowClockwise className={`h-3.5 w-3.5 ${heroLineBusy ? 'animate-spin' : ''}`} weight="bold" />
                  </button>
                </div>

                {/* Live Connection Strip + Mood */}
                <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {/* Location & Distance (Separate Partner & Live My GPS Pins) */}
                  <div className="app-well flex flex-col gap-2 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Pin3D className="h-7 w-7 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {distanceLabel ||
                              (locationPermStatus !== 'granted' && !sharingLocation
                                ? 'Location off'
                                : myLoc?.lat
                                  ? 'Your live GPS active'
                                  : !isOnline
                                    ? 'Location paused'
                                    : 'Locating…')}
                          </div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {partnerLoc?.lat && partnerLoc?.updatedAt
                              ? `${partnerName}: ${formatRelative(partnerLoc.updatedAt)}`
                              : `${partnerName}: not shared`}
                            {' · '}
                            {myLoc?.lat && myLoc?.updatedAt
                              ? `You: ${formatRelative(myLoc.updatedAt)}`
                              : sharingLocation
                                ? 'Getting your GPS…'
                                : 'Your GPS off'}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {locationPermStatus !== 'granted' ? (
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              onRequestLocation?.();
                            }}
                            className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                          >
                            Allow GPS
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={gpsRefreshing}
                            onClick={async () => {
                              haptic?.(6);
                              setGpsRefreshing(true);
                              try {
                                await onRefreshLocation?.();
                                flashSent('Live GPS updated 📍');
                              } finally {
                                setGpsRefreshing(false);
                              }
                            }}
                            title="Refresh live GPS"
                            aria-label="Refresh live GPS"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--accent)] cursor-pointer disabled:opacity-50"
                          >
                            <ArrowClockwise className={`h-3.5 w-3.5 ${gpsRefreshing ? 'animate-spin' : ''}`} weight="bold" />
                          </button>
                        )}
                      </div>
                    </div>

                    {(partnerLoc?.lat || myLoc?.lat) && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)]/70 pt-2">
                        {partnerLoc?.lat && partnerLoc?.lng && (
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
                        {myLoc?.lat && myLoc?.lng && (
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

                  {/* Dual Mood Balance */}
                  <div className="app-well flex items-center justify-between gap-2 px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
                        {partnerName}&apos;s mood
                      </div>
                      <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                        {partnerMood}
                      </div>
                    </div>
                    <div className="h-7 w-px bg-[var(--border-subtle)]" />
                    <div className="min-w-0 text-right">
                      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
                        Your mood
                      </div>
                      <div className="truncate text-[13px] font-semibold text-[var(--accent)]">
                        {myMood}
                      </div>
                    </div>
                  </div>
                </div>
              </UsCard>
            );

            if (tileId === 'song') {
              const songEntry = coupleState?.songOfTheDay || null;
              const songVideoId = parseYoutubeVideoId(songEntry?.videoId || songEntry?.url);
              const songExternalHref = getSafeExternalSongUrl(songEntry?.url);
              const songAuthorName =
                songEntry?.addedBy === 'anvesha'
                  ? partnerKey === 'anvesha'
                    ? partnerName
                    : myDisplayName
                  : partnerKey === 'anuj'
                    ? partnerName
                    : myDisplayName;

              return wrapTile(
                <UsCard tileId="song">
                  <CardHeader
                    Icon={MusicNote3D}
                    eyebrow="Our soundtrack"
                    title="Song of the day"
                    right={
                      songEntry ? (
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                          {songAuthorName}
                        </span>
                      ) : null
                    }
                  />

                  {songEntry && (songVideoId || songExternalHref) ? (
                    <div className="mb-3.5 space-y-2.5">
                      {songVideoId ? (
                        songPlayEmbedded ? (
                          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
                            <div className="aspect-video w-full">
                              <iframe
                                src={`https://www.youtube-nocookie.com/embed/${songVideoId}?autoplay=1&rel=0`}
                                title={songEntry.title || 'Song of the day'}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="h-full w-full border-0"
                              />
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(8);
                              setSongPlayEmbedded(true);
                            }}
                            className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black text-left cursor-pointer"
                          >
                            <div className="aspect-video w-full overflow-hidden">
                              <img
                                src={`https://img.youtube.com/vi/${songVideoId}/hqdefault.jpg`}
                                alt={songEntry.title || 'YouTube song preview'}
                                loading="lazy"
                                className="h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                            </div>
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-3 text-white">
                              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-lg">
                                <Play className="ml-0.5 h-5 w-5" weight="fill" />
                              </span>
                              <span className="mt-2 rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold">
                                Tap to play in app
                              </span>
                            </div>
                          </button>
                        )
                      ) : null}

                      <div className="app-well flex items-center justify-between gap-2 px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {songEntry.title || 'Shared YouTube song'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Added by {songAuthorName}
                            {songEntry.updatedAt ? ` · ${formatRelative(songEntry.updatedAt)}` : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {songVideoId && (
                            <button
                              type="button"
                              onClick={() => {
                                haptic?.(6);
                                setSongPlayEmbedded((v) => !v);
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                            >
                              {songPlayEmbedded ? (
                                <>
                                  <Pause className="h-3.5 w-3.5" weight="fill" />
                                  <span>Hide</span>
                                </>
                              ) : (
                                <>
                                  <Play className="h-3.5 w-3.5" weight="fill" />
                                  <span>Play</span>
                                </>
                              )}
                            </button>
                          )}
                          {songExternalHref && (
                            <a
                              href={songExternalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] px-2.5 text-[11px] font-semibold text-[var(--accent)]"
                            >
                              <span>YouTube</span>
                              <ArrowSquareOut className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-3.5">
                      <EmptyState
                        icon={<MusicNote3D className="h-8 w-8" />}
                        title="No song picked today"
                        description="Drop a YouTube link for a song reminding you of us today."
                      />
                    </div>
                  )}

                  <form onSubmit={handleSaveSong} className="space-y-2">
                    <input
                      type="url"
                      value={songUrlDraft}
                      onChange={(e) => setSongUrlDraft(e.target.value)}
                      placeholder="Paste YouTube song link (youtu.be / youtube.com)…"
                      className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={songTitleDraft}
                        onChange={(e) => setSongTitleDraft(e.target.value)}
                        placeholder="Song title or dedication (optional)…"
                        maxLength={80}
                        className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                      />
                      <Button type="submit" disabled={!songUrlDraft.trim() || songSaving}>
                        {songSaving ? 'Saving…' : 'Share'}
                      </Button>
                    </div>
                  </form>
                </UsCard>
              );
            }

            if (tileId === 'whisper') return wrapTile(
              <UsCard tileId="whisper">
                <div>
                  <div
                    role={editingLayout ? undefined : 'button'}
                    tabIndex={editingLayout ? undefined : 0}
                    onClick={() => {
                      if (editingLayout) return;
                      haptic?.(6);
                      setWhisperFullOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (!editingLayout && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setWhisperFullOpen(true);
                      }
                    }}
                    className={`mb-2.5 flex items-center justify-between gap-2 ${!editingLayout ? 'cursor-pointer' : ''}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ChatBubble3D className="h-7 w-7 shrink-0" />
                      <h2 className="m-0 text-[14.5px] font-semibold tracking-tight text-[var(--text-primary)]">
                        Whisper chat
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                      <span>{activeRetentionOption.shortLabel} · {fullWhisperMessages.length || 0}</span>
                      <ArrowsOutSimple className="h-3 w-3 text-[var(--accent)]" weight="bold" />
                    </span>
                  </div>

                  {whisperMessages.length > 0 ? (
                    <div
                      ref={miniWhisperScrollRef}
                      data-nested-scroll
                      data-no-pull-refresh
                      data-no-tab-swipe
                      onTouchStart={(e) => {
                        if (e.touches.length === 1) {
                          miniTouchRef.current = {
                            x: e.touches[0].clientX,
                            y: e.touches[0].clientY,
                            moved: false
                          };
                        }
                      }}
                      onTouchMove={(e) => {
                        if (e.touches.length !== 1) return;
                        const dx = Math.abs(e.touches[0].clientX - miniTouchRef.current.x);
                        const dy = Math.abs(e.touches[0].clientY - miniTouchRef.current.y);
                        if (dx > 8 || dy > 8) {
                          miniTouchRef.current.moved = true;
                        }
                      }}
                      onClick={(e) => {
                        if (editingLayout || miniTouchRef.current.moved) {
                          miniTouchRef.current.moved = false;
                          return;
                        }
                        if (e.target.closest('button, a, input')) return;
                        haptic?.(6);
                        setWhisperFullOpen(true);
                      }}
                      style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
                      className="mb-2.5 max-h-56 overflow-y-auto overscroll-contain pr-1"
                    >
                      <WhisperThread
                        messages={whisperMessages}
                        me={me}
                        partnerName={partnerName}
                        showTyping={partnerTyping && partnerTypingEntry?.target === 'whisper'}
                      />
                    </div>
                  ) : (
                    <p
                      onClick={() => {
                        if (editingLayout) return;
                        haptic?.(6);
                        setWhisperFullOpen(true);
                      }}
                      className={`m-0 mb-2.5 text-[12px] italic text-[var(--text-muted)] ${!editingLayout ? 'cursor-pointer' : ''}`}
                    >
                      Tap to open chat between {myDisplayName} &amp; {partnerName}.
                    </p>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    whisperTyping.stopTyping();
                    handleSaveWhisper(e);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={whisperDraft}
                    onChange={(e) => {
                      setWhisperDraft(e.target.value);
                      if (e.target.value.trim()) whisperTyping.notifyTyping();
                      else whisperTyping.stopTyping();
                    }}
                    onBlur={whisperTyping.stopTyping}
                    placeholder="Write a whisper message…"
                    className="app-input h-9 min-w-0 flex-1 px-3 text-[12.5px] focus:outline-none select-text"
                  />
                  <button
                    type="button"
                    disabled={whisperInspireBusy}
                    onClick={handleInspireWhisper}
                    title="Craft a fresh romantic message"
                    aria-label="Generate message idea"
                    className="app-well inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--accent)] cursor-pointer disabled:opacity-50"
                  >
                    <Sparkle className={`h-4 w-4 ${whisperInspireBusy ? 'animate-spin' : ''}`} weight="fill" />
                  </button>
                  <Button type="submit" size="sm" disabled={!whisperDraft.trim() || whisperSending} className="h-9 px-3.5">
                    Send
                  </Button>
                </form>
              </UsCard>
            );

            if (tileId === 'alarm') return wrapTile(
              <UsCard tileId="alarm">
                <CardHeader
                  Icon={Bell3D}
                  eyebrow="Direct signal"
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

            if (tileId === 'mood') return wrapTile(
              <UsCard tileId="mood">
                <CardHeader
                  Icon={HeartSpark3D}
                  eyebrow="Touch & mood"
                  title="Mood & pings"
                  right={
                    <StatusBadge tone="accent">
                      {partnerName} · {partnerMood}
                    </StatusBadge>
                  }
                />

                <div className="grid grid-cols-4 gap-2">
                  {PINGS.map((ping) => (
                    <motion.button
                      key={ping.id}
                      whileTap={{ scale: 0.93 }}
                      type="button"
                      onClick={() => handleSendPing(ping)}
                      className="app-well flex flex-col items-center justify-center gap-1 py-2.5 text-[var(--text-primary)] cursor-pointer hover:border-[var(--border-strong)]"
                    >
                      <span className="text-[18px] leading-none">{ping.emoji}</span>
                      <span className="text-[10.5px] font-semibold">{ping.label}</span>
                    </motion.button>
                  ))}
                </div>

                {resolvedTheme === 'romance' && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {DARK_ROMANCE_PINGS.map((ping) => (
                      <motion.button
                        key={ping.id}
                        whileTap={{ scale: 0.93 }}
                        type="button"
                        onClick={() => handleSendPing(ping)}
                        className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-tint)] py-2.5 text-[var(--text-primary)] cursor-pointer"
                      >
                        <span className="text-[18px] leading-none">{ping.emoji}</span>
                        <span className="text-[10.5px] font-semibold">{ping.label}</span>
                      </motion.button>
                    ))}
                  </div>
                )}

                {lastPing && (
                  <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-tint)] px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                        From {lastPing.from === 'anuj' ? 'Anuj' : 'Anvesha'}
                      </span>
                      <span className="font-mono-num shrink-0 whitespace-nowrap text-[10.5px] text-[var(--text-muted)]">
                        {formatRelative(lastPing.at)}
                      </span>
                    </div>
                    <p className="m-0 mt-1 text-[12.5px] font-medium leading-snug text-[var(--text-primary)]">
                      {lastPing.kind}
                    </p>
                  </div>
                )}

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

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Your mood
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      setEditingMoods((v) => !v);
                    }}
                    className="text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                  >
                    {editingMoods ? 'Done' : '+ Add / Edit'}
                  </button>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {moodOptionsList.map((mood) => {
                    const active = myMood === mood;
                    return (
                      <div key={mood} className="relative flex min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingMoods) return;
                            haptic?.(6);
                            setLocalMoodOverride(mood);
                            MoodsRepo.updateMood(me, mood).catch(() => {});
                          }}
                          className={`flex h-9 w-full min-w-0 items-center justify-center rounded-full px-3 text-[11.5px] transition-colors cursor-pointer ${
                            editingMoods ? 'pr-7' : ''
                          } ${
                            active
                              ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] font-medium text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="truncate">{mood}</span>
                        </button>
                        {editingMoods && moodOptionsList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomMood(mood)}
                            aria-label={`Remove ${mood}`}
                            className="absolute top-1/2 right-1.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--surface-card-strong)] text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                          >
                            <X className="h-3 w-3" weight="bold" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {editingMoods && (
                  <form onSubmit={handleAddCustomMood} className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={newMoodDraft}
                      onChange={(e) => setNewMoodDraft(e.target.value)}
                      placeholder="Add mood (e.g. Cozy ☕)…"
                      maxLength={32}
                      className="app-input h-9 min-w-0 flex-1 px-3 text-[12px] focus:outline-none select-text"
                    />
                    <Button type="submit" size="sm" disabled={!newMoodDraft.trim()} className="h-9 px-3">
                      <Plus className="h-3.5 w-3.5" weight="bold" />
                      <span>Add</span>
                    </Button>
                  </form>
                )}
              </UsCard>
            );

            if (tileId === 'question') return wrapTile(
              <UsCard tileId="question">
                <CardHeader
                  Icon={ChatBubble3D}
                  eyebrow="Daily reflection"
                  title="Today’s question"
                  right={
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                      {myAnswer ? '1/1 sent today' : '1 msg / day'}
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
                    <div className="text-[12.5px] leading-snug text-[var(--text-primary)]">
                      {myAnswer || 'Waiting…'}
                    </div>
                  </div>
                  <div className="app-well p-3">
                    <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {partnerName}
                    </div>
                    <div className="text-[12.5px] leading-snug text-[var(--text-primary)]">
                      {partnerAnswer || 'Waiting…'}
                    </div>
                  </div>
                </div>

                {myAnswer ? (
                  <div className="app-well flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12px] text-[var(--text-muted)]">
                    <span>✓ Today&apos;s answer sent</span>
                    <span className="shrink-0 font-semibold text-[var(--accent)]">Resets tomorrow</span>
                  </div>
                ) : (
                  <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={dailyDraft}
                      onChange={(e) => setDailyDraft(e.target.value)}
                      placeholder="Write today’s 1 answer…"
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
                  Icon={SparkStar3D}
                  eyebrow="Fresh every tap"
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
                  {quickNoteOptionsList.map((item) => {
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
                          <span className="truncate">{isBusy ? 'Crafting…' : item.label}</span>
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
                {lastQuickSentText && (
                  <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-tint)] px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                        Sent to {partnerName}
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">just now</span>
                    </div>
                    <p className="m-0 mt-1 text-[12.5px] font-medium italic leading-snug text-[var(--text-primary)]">
                      “{lastQuickSentText}”
                    </p>
                  </div>
                )}
              </UsCard>
            );

            if (tileId === 'specialDays') return wrapTile(
              <UsCard tileId="specialDays">
                <CardHeader
                  Icon={Calendar3D}
                  eyebrow="Upcoming dates"
                  title="Special days"
                  right={
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(6);
                        onOpenDaily?.();
                      }}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--accent)] cursor-pointer active:scale-95"
                    >
                      Photo calendar
                    </button>
                  }
                />

                <div className="space-y-2">
                  {upcomingOccasions.map((occ) => {
                    const calOpen = expandedOccCalId === occ.id;
                    return (
                    <div
                      key={occ.id}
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
                  Icon={BucketStar3D}
                  eyebrow="Shared dreams"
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
                  Icon={EnvelopeLove3D}
                  eyebrow="Private letters"
                  title="Love notes"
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
                      <span>Save love note</span>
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

          return editingLayout ? (
            <Reorder.Group
              axis="y"
              values={tileOrder}
              onReorder={handleReorderTiles}
              className="m-0 mx-auto flex w-full max-w-2xl list-none flex-col gap-3.5 p-0"
            >
              {tileItems}
            </Reorder.Group>
          ) : (
            <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 md:items-start lg:grid-cols-3">
              {tileItems}
            </div>
          );
        })()}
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

      <Suspense fallback={null}>
        <WhisperChatModal
          open={whisperFullOpen}
          onClose={() => setWhisperFullOpen(false)}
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
          onMarkRead={() => {
            if (isOnline) MessagingEngine.markConversationRead('main', me).catch(() => {});
          }}
          formatRelative={formatRelative}
          haptic={haptic}
          artSrc={US_CARD_ART.whisper}
        />
      </Suspense>
    </section>
  );
});

export default CoupleSpaceView;
