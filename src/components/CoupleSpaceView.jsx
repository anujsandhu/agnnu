import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls } from 'framer-motion';
import {
  Alarm,
  ArrowClockwise,
  ArrowSquareOut,
  Camera,
  Check,
  DotsSixVertical,
  Eye,
  EyeSlash,
  Heart,
  PaperPlaneTilt,
  Plus,
  SpeakerHigh,
  Trash,
  Vibrate
} from '@phosphor-icons/react';
import {
  Bell3D,
  BucketStar3D,
  Calendar3D,
  ChatBubble3D,
  EnvelopeLove3D,
  HeartSpark3D,
  LockHeart3D,
  Pin3D,
  SparkStar3D
} from './Icons3D.jsx';
import { launchConfetti } from '../utils/confetti.js';
import { M3_ITEM_MOTION, m3CardProps } from '../utils/androidMotion.js';
import {
  DEFAULT_US_TILE_ORDER,
  loadTileOrder,
  saveTileOrder
} from '../utils/tileOrder.js';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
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
  saveDailyAnswer,
  saveSecretWhisper,
  sendCoupleAlarm,
  sendCouplePing,
  subscribeBucketList,
  subscribeLoveNotes,
  toggleBucketItem,
  updatePartnerMood
} from '../services/firestore.js';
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

const US_CARD_ART = {
  hero: '/us-cards/hero.webp',
  whisper: '/us-cards/whisper.webp',
  alarm: '/us-cards/alarm.webp',
  mood: '/us-cards/mood.webp',
  question: '/us-cards/question.webp',
  quickNotes: '/us-cards/quicknotes.webp',
  specialDays: '/us-cards/specialdays.webp',
  bucket: '/us-cards/bucket.webp',
  loveNotes: '/us-cards/lovenotes.webp'
};

function UsCard({ tileId, resolvedTheme, children }) {
  const artSrc = US_CARD_ART[tileId];
  const isHero = tileId === 'hero';
  const isWhisper = tileId === 'whisper';
  const isLight = resolvedTheme === 'light';

  const scrimStyle = isWhisper
    ? isLight
      ? 'linear-gradient(135deg, rgba(255, 242, 246, 0.86) 0%, rgba(250, 224, 234, 0.74) 55%, rgba(246, 206, 220, 0.62) 100%)'
      : 'linear-gradient(135deg, rgba(26, 7, 15, 0.82) 0%, rgba(36, 9, 20, 0.64) 55%, rgba(18, 5, 10, 0.50) 100%)'
    : isLight
      ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.88) 0%, rgba(255, 249, 251, 0.74) 55%, rgba(255, 242, 246, 0.56) 100%)'
      : resolvedTheme === 'romance'
        ? 'linear-gradient(135deg, rgba(27, 8, 16, 0.86) 0%, rgba(27, 8, 16, 0.68) 58%, rgba(42, 11, 22, 0.50) 100%)'
        : 'linear-gradient(135deg, rgba(19, 19, 25, 0.86) 0%, rgba(19, 19, 25, 0.68) 58%, rgba(24, 24, 33, 0.50) 100%)';

  const frameClass = isWhisper
    ? 'relative overflow-hidden rounded-[24px] border border-[var(--border-strong)] p-4.5 shadow-[var(--shadow-card)] md:p-5'
    : isHero
      ? 'app-card-strong relative overflow-hidden p-4.5 md:p-5'
      : 'app-card relative overflow-hidden p-4.5 md:p-5';

  return (
    <div
      className={frameClass}
      style={isWhisper ? { color: 'var(--text-whisper)' } : undefined}
    >
      {artSrc && (
        <img
          src={artSrc}
          alt=""
          aria-hidden="true"
          loading={isHero || isWhisper ? 'eager' : 'lazy'}
          decoding="async"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover select-none transition-opacity duration-300 ${
            isLight ? 'opacity-65' : 'opacity-80'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: scrimStyle }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function CardHeader({ Icon, title, right }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[var(--surface-well)] shadow-sm backdrop-blur-sm">
          <Icon className="h-6 w-6" />
        </span>
        <h2 className="m-0 truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
          {title}
        </h2>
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
      className="list-none rounded-[26px] border border-[var(--accent)]/40 bg-[var(--surface-card)]/90 p-2 select-none"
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
          <span className="font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)]/18 px-1.5 text-[10.5px] font-bold text-[var(--accent)]">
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

export default function CoupleSpaceView({
  me,
  onOpenSettings,
  coupleState,
  specialDates,
  istStatus,
  sharingLocation,
  myCurrentSlotMissing,
  currentSlot,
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
  const [loveNotes, setLoveNotes] = useState(getCachedLoveNotes);
  const [notesLoading, setNotesLoading] = useState(false);
  const [newDateText, setNewDateText] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [dailyDraft, setDailyDraft] = useState('');
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [whisperDraft, setWhisperDraft] = useState('');
  const [whisperRevealed, setWhisperRevealed] = useState(false);
  const [alarmMode, setAlarmMode] = useState(getSavedAlarmMode);
  const [alarmDraft, setAlarmDraft] = useState('');
  const [alarmStatus, setAlarmStatus] = useState('');
  const [sentBadge, setSentBadge] = useState('');
  const [tileOrder, setTileOrder] = useState(() => loadTileOrder(me));
  const isCloudLive = isFirebaseConfigured();

  useEffect(() => {
    setTileOrder(loadTileOrder(me));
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
    const unsubBucket = subscribeBucketList((items) => {
      setBucketList(items);
      setBucketLoading(false);
    });
    const unsubNotes = subscribeLoveNotes((notes) => {
      setLoveNotes(notes);
      setNotesLoading(false);
    });
    return () => {
      unsubBucket?.();
      unsubNotes?.();
    };
  }, []);

  const myMood = coupleState?.moods?.[me] || 'Happy 😊';
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const lastPing = coupleState?.lastPing;
  const secretWhisper = coupleState?.secretWhisper || null;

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

  const dailyPrompt = useMemo(() => getTodaysQuestion(), [istStatus.days]);
  const myAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[me] || '';
  const partnerAnswer = coupleState?.dailyAnswers?.[dailyPrompt.dayKey]?.[partnerKey] || '';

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
        ? ['#e88d9c', '#9d174d', '#ffffff']
        : ['#eab6aa', '#ffffff', '#f48fb1']
    });
    await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
  };

  const handleQuickMessage = async (label, text) => {
    if (!ensureOnline('send live alerts to your partner')) return;
    haptic?.(10);
    flashSent('Alert sent');
    await sendCouplePing(me, text || label);
  };

  const handleSaveWhisper = async (e) => {
    e.preventDefault();
    if (!whisperDraft.trim()) return;
    if (!ensureOnline('seal and send a secret whisper')) return;
    haptic?.(10);
    const text = whisperDraft;
    setWhisperDraft('');
    setWhisperRevealed(false);
    launchConfetti({
      particleCount: 24,
      spread: 50,
      origin: { y: 0.4 },
      colors: ['#e88d9c', '#881337', '#ffffff']
    });
    await saveSecretWhisper(me, text);
    flashSent('Sealed');
  };

  const handleAddBucket = async (e) => {
    e.preventDefault();
    if (!newDateText.trim()) return;
    if (!ensureOnline('update your shared bucket list')) return;
    haptic?.(8);
    const text = newDateText;
    setNewDateText('');
    await addBucketItem(text, me);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    if (!ensureOnline('post a love note for your partner')) return;
    haptic?.(8);
    const text = newNoteText;
    setNewNoteText('');
    await addLoveNote(text, me);
  };

  const handleSaveDaily = async (e) => {
    e.preventDefault();
    if (!dailyDraft.trim()) return;
    if (!ensureOnline('save your daily question answer')) return;
    haptic?.(8);
    const text = dailyDraft;
    setDailyDraft('');
    await saveDailyAnswer(dailyPrompt.dayKey, me, text);
  };

  const handleSendAlarm = async (messageText) => {
    if (!ensureOnline('ring your partner’s phone alarm')) return;
    const clean = (messageText ?? alarmDraft).trim() || 'Check your phone!';
    primeAlarmAudio();
    haptic?.(16);
    if (!messageText) setAlarmDraft('');
    setAlarmStatus(`Alarm sent (${alarmMode === 'both' ? 'Vibrate + Ring' : alarmMode === 'vibrate' ? 'Vibrate' : 'Ring'})`);
    setTimeout(() => setAlarmStatus(''), 2500);
    await sendCoupleAlarm({
      from: me,
      fromName: myDisplayName,
      message: clean,
      mode: alarmMode
    });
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
    if (!ensureOnline('save a new special date')) return;
    const [, m, d] = occDate.split('-').map(Number);
    if (!m || !d) return;
    haptic?.(8);
    await addSpecialDate({ title: occTitle, month: m, day: d, emoji: '💝' });
    setOccTitle('');
    setOccDate('');
  };

  const partnerOnline =
    Boolean(coupleState?.presence?.[partnerKey]?.online) &&
    Date.now() - (coupleState?.presence?.[partnerKey]?.lastSeenAt || 0) < 90_000;

  return (
    <section
      className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]"
    >
      {/* Solid Flagship Top Bar (Clean — no Live pill or Arrange button) */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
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
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] py-1 pr-3 pl-1.5 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-6 w-6"
                textSize="text-[10px]"
                isPartner={me === 'anvesha'}
              />
              <span className="hidden sm:inline">{myDisplayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Couple Moments */}
      <div
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+104px)] md:px-6 md:pt-5 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {editingLayout && (
          <div className="app-card-strong mx-auto mb-4 flex w-full max-w-2xl items-center justify-between gap-2 px-4 py-2.5">
            <span className="text-[12px] font-medium text-[var(--text-primary)]">
              Hold &amp; drag tiles to move them
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetTileOrder}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 text-[11.5px] font-semibold text-[var(--text-muted)] active:scale-95"
              >
                <ArrowClockwise className="h-3.5 w-3.5" weight="bold" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  haptic?.(8);
                  onChangeEditingLayout?.(false);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
              >
                <Check className="h-3.5 w-3.5" weight="bold" />
                <span>Done</span>
              </button>
            </div>
          </div>
        )}

        {(() => {
          const tileItems = tileOrder.map((tileId, tileIndex) => {
            const tileMeta = {
              hero: { spanClass: 'md:col-span-2 lg:col-span-3', label: 'Couple hub' },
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
              // Flagship Hero Card: Duo Presence, Moods & Live Distance
              <UsCard tileId="hero" resolvedTheme={resolvedTheme}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                {/* Interlocked Couple Avatars */}
                <div className="relative flex shrink-0 items-center">
                  <AvatarChip
                    src={myProfile.avatarUrl}
                    name={myDisplayName}
                    size="h-12 w-12"
                    textSize="text-[15px]"
                    isPartner={me === 'anvesha'}
                  />
                  <div className="relative -ml-3.5">
                    <AvatarChip
                      src={partnerProfile.avatarUrl}
                      name={partnerName}
                      size="h-12 w-12"
                      textSize="text-[15px]"
                      isPartner={partnerKey === 'anvesha'}
                    />
                    {partnerOnline && (
                      <span className="absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-card-strong)]" />
                    )}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-editorial m-0 text-[20px] font-medium italic text-[var(--text-primary)]">
                      {istStatus.greeting.title}, {myDisplayName}
                    </h2>
                    {istStatus?.dayLabel && (
                      <span className="font-mono-num rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/14 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                        {istStatus.dayLabel}
                      </span>
                    )}
                  </div>
                  <p className="m-0 mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                    {partnerTyping ? (
                      <span className="font-semibold text-emerald-500">
                        {partnerName} · {getTypingContextLabel(partnerTypingEntry?.target)}
                      </span>
                    ) : partnerOnline ? (
                      `${partnerName} is online now · ${coupleState.presence[partnerKey].platform || 'Device'}`
                    ) : (
                      istStatus.greeting.subtitle
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {myCurrentSlotMissing && onOpenDaily && (
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(8);
                      onOpenDaily();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95"
                  >
                    <Camera className="h-3.5 w-3.5" weight="fill" />
                    <span>{currentSlot === 'morning' ? 'Morning snap' : 'Evening snap'}</span>
                  </button>
                )}
                {sentBadge && (
                  <span className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent-ink)]">
                    {sentBadge}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1.15fr_1fr_auto] md:items-center">
              {/* Distance & Location Well */}
              <div className="app-well flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[var(--surface-card)]/65 shadow-sm">
                    <Pin3D className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                      {distanceLabel || (sharingLocation ? 'Waiting for location…' : 'Distance off')}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {partnerLoc?.updatedAt
                        ? `${partnerName} · ${formatRelative(partnerLoc.updatedAt)}`
                        : `${partnerName} hasn't shared yet`}
                    </div>
                  </div>
                </div>

                {partnerLoc?.lat && partnerLoc?.lng ? (
                  <a
                    href={`https://maps.google.com/?q=${partnerLoc.lat},${partnerLoc.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11.5px] font-semibold text-[var(--accent)]"
                  >
                    <span>Maps</span>
                    <ArrowSquareOut className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      onOpenSettings?.();
                    }}
                    className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11.5px] font-semibold text-[var(--accent)]"
                  >
                    Enable
                  </button>
                )}
              </div>

              {/* Dual Mood Status Pill */}
              <div className="app-well flex items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-medium text-[var(--text-muted)]">{partnerName}&apos;s mood</div>
                  <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{partnerMood}</div>
                </div>
                <div className="h-6 w-px bg-[var(--border-subtle)]" />
                <div className="min-w-0 text-right">
                  <div className="text-[10.5px] font-medium text-[var(--text-muted)]">Your mood</div>
                  <div className="truncate text-[13px] font-semibold text-[var(--accent)]">{myMood}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
                className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-[var(--accent-ink)] shadow-md active:scale-[0.985]"
              >
                <PaperPlaneTilt className="h-4.5 w-4.5" weight="fill" />
                <span>{istStatus.greeting.buttonLabel || istStatus.greeting.title}</span>
              </button>
            </div>

            {/* Quick message & pings strip (moved from Album into Us) */}
            <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--text-muted)]">
                <PaperPlaneTilt className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                <span>Quick message &amp; pings</span>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {PINGS.map((ping) => (
                  <button
                    key={ping.id}
                    type="button"
                    onClick={() => handleSendPing(ping)}
                    className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] active:scale-95"
                  >
                    {ping.emoji} {ping.label}
                  </button>
                ))}
                {QUICK_NOTES.slice(0, 4).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleQuickMessage(item.label, item.text)}
                    className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] active:scale-95"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </UsCard>

            );

            if (tileId === 'whisper') return wrapTile(
              // Secret Sealed Whisper
              <UsCard tileId="whisper" resolvedTheme={resolvedTheme}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/15 shadow-sm">
                  <LockHeart3D className="h-6 w-6" />
                </span>
                <h2 className="m-0 text-[15px] font-semibold tracking-tight">Secret whisper</h2>
              </div>
              {secretWhisper?.text && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    setWhisperRevealed((v) => {
                      if (!v) onTrackActivity?.('viewed_whisper', 'unsealed your Secret Whisper 💌');
                      return !v;
                    });
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-black/15 px-3 text-[11.5px] font-semibold"
                >
                  {whisperRevealed ? <EyeSlash className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{whisperRevealed ? 'Hide' : 'Unseal'}</span>
                </button>
              )}
            </div>

            {secretWhisper?.text ? (
              <button
                type="button"
                onClick={() => {
                  haptic?.(8);
                  setWhisperRevealed((v) => {
                    if (!v) onTrackActivity?.('viewed_whisper', 'unsealed your Secret Whisper 💌');
                    return !v;
                  });
                }}
                className="mb-3 block w-full rounded-2xl border border-[var(--border-subtle)] bg-black/15 p-3.5 text-left"
              >
                <p
                  className={`font-editorial m-0 text-[15px] italic leading-relaxed transition-all duration-300 ${
                    whisperRevealed ? 'blur-none select-text' : 'blur-[5px] select-none'
                  }`}
                >
                  “{secretWhisper.text}”
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] opacity-75">
                  <span>
                    {whisperRevealed
                      ? `— ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'}`
                      : `From ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'} · Tap to unseal`}
                  </span>
                  <span>{formatRelative(secretWhisper.at || secretWhisper.createdAt)}</span>
                </div>
              </button>
            ) : (
              <p className="m-0 mb-3 text-[12.5px] italic opacity-75">
                Write a private midnight whisper only you two can open.
              </p>
            )}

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
                placeholder="Write a secret whisper…"
                className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/15 px-3.5 text-[13px] placeholder:opacity-55 focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!whisperDraft.trim()}
                className="h-10 shrink-0 rounded-xl bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                Seal
              </button>
            </form>
          </UsCard>

            );

            if (tileId === 'alarm') return wrapTile(
              // One-Click Couple Alarm / Buzzer
              <UsCard tileId="alarm" resolvedTheme={resolvedTheme}>
            <CardHeader
              Icon={Bell3D}
              title="One-click alarm"
              right={
                <button
                  type="button"
                  onClick={handleTestAlarm}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent)]"
                >
                  {alarmStatus || 'Test sound'}
                </button>
              }
            />

            {/* Mode Picker: Vibrate + Ring, Vibrate only, Ring only */}
            <div
              className="app-well grid grid-cols-3 p-1"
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
                    className={`inline-flex h-8.5 items-center justify-center gap-1 rounded-xl px-2 text-[11.5px] whitespace-nowrap transition-all ${
                      active
                        ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)] shadow-sm'
                        : 'font-medium text-[var(--text-muted)]'
                    }`}
                  >
                    <ModeIcon className="h-3.5 w-3.5 shrink-0" weight={active ? 'fill' : 'regular'} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 1-Click Quick Alarm Messages */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {ALARM_QUICK_MSGS.map((msg) => (
                <motion.button
                  key={msg}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => handleSendAlarm(msg)}
                  className="app-well flex h-10 items-center justify-center px-2.5 text-[12px] font-medium text-[var(--text-primary)] active:opacity-80"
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
                className="app-input h-10 min-w-0 flex-1 rounded-xl px-3.5 text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
              >
                <Alarm className="h-4 w-4" weight="fill" />
                <span>Buzz</span>
              </button>
            </form>
          </UsCard>

            );

            if (tileId === 'mood') return wrapTile(
              // Moods & Pings
              <UsCard tileId="mood" resolvedTheme={resolvedTheme}>
            <CardHeader
              Icon={HeartSpark3D}
              title="Mood & pings"
              right={
                <span className="rounded-full bg-[var(--surface-well)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {partnerName} · <strong className="text-[var(--accent)]">{partnerMood}</strong>
                </span>
              }
            />

            <div className="grid grid-cols-4 gap-2">
              {PINGS.map((ping) => (
                <motion.button
                  key={ping.id}
                  whileTap={{ scale: 0.93 }}
                  type="button"
                  onClick={() => handleSendPing(ping)}
                  className="app-well flex flex-col items-center justify-center gap-1 py-2.5 text-[var(--text-primary)]"
                >
                  <span className="text-[19px] leading-none">{ping.emoji}</span>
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
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#e47d99]/30 bg-[#3a0f1d] py-2.5 text-[#fde8ed]"
                  >
                    <span className="text-[19px] leading-none">{ping.emoji}</span>
                    <span className="text-[10.5px] font-semibold">{ping.label}</span>
                  </motion.button>
                ))}
              </div>
            )}

            {lastPing && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[var(--accent)]/12 px-3 py-2 text-[11.5px] text-[var(--accent)]">
                <span>
                  <strong>{lastPing.from === 'anuj' ? 'Anuj' : 'Anvesha'}</strong> sent {lastPing.kind}
                </span>
                <span className="opacity-75">{formatRelative(lastPing.at)}</span>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {MOODS.map((mood) => {
                const active = myMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      if (!ensureOnline('update and sync your live mood')) return;
                      haptic?.(6);
                      updatePartnerMood(me, mood);
                    }}
                    className={`rounded-full px-3 py-1.5 text-[11.5px] transition-colors ${
                      active
                        ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--surface-well)] font-medium text-[var(--text-muted)]'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          </UsCard>

            );

            if (tileId === 'question') return wrapTile(
              // Daily Question
              <UsCard tileId="question" resolvedTheme={resolvedTheme}>
            <CardHeader Icon={ChatBubble3D} title="Daily question" />

            <p className="font-editorial m-0 mb-3.5 text-[16px] italic leading-snug text-[var(--text-primary)]">
              {dailyPrompt.question}
            </p>

            <div className="mb-3 grid grid-cols-2 gap-2.5">
              <div className="app-well p-3">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {me === 'anuj' ? 'Anuj' : 'Anvesha'}
                </div>
                <div className="text-[12.5px] leading-snug text-[var(--text-primary)]">{myAnswer || 'Waiting…'}</div>
              </div>
              <div className="app-well p-3">
                <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {partnerName}
                </div>
                <div className="text-[12.5px] leading-snug text-[var(--text-primary)]">{partnerAnswer || 'Waiting…'}</div>
              </div>
            </div>

            <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
              <input
                type="text"
                value={dailyDraft}
                onChange={(e) => setDailyDraft(e.target.value)}
                placeholder="Write your answer…"
                className="app-input h-10 min-w-0 flex-1 rounded-xl px-3.5 text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!dailyDraft.trim()}
                className="h-10 rounded-xl bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                Save
              </button>
            </form>
          </UsCard>

            );

            if (tileId === 'quickNotes') return wrapTile(
              // Quick Notes
              <UsCard tileId="quickNotes" resolvedTheme={resolvedTheme}>
            <CardHeader Icon={SparkStar3D} title="Quick notes" />
            <div className="grid grid-cols-2 gap-2">
              {QUICK_NOTES.map((item) => (
                <motion.button
                  key={item.label}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => handleQuickMessage(item.label, item.text)}
                  className="app-well flex h-10 items-center justify-center px-3 text-[12.5px] font-medium text-[var(--text-primary)] active:opacity-80"
                >
                  {item.label}
                </motion.button>
              ))}
            </div>
          </UsCard>

            );

            if (tileId === 'specialDays') return wrapTile(
              // Special Days
              <UsCard tileId="specialDays" resolvedTheme={resolvedTheme}>
            <CardHeader Icon={Calendar3D} title="Special days" />

            <div className="space-y-2">
              {upcomingOccasions.map((occ) => (
                <div
                  key={occ.id}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 ${
                    occ.isToday
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-well)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[16px] leading-none">
                      {occ.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{occ.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {String(occ.day).padStart(2, '0')}/{String(occ.month).padStart(2, '0')}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono-num rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        occ.isToday
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'bg-[var(--surface-card)] text-[var(--accent)]'
                      }`}
                    >
                      {occ.countdown}
                    </span>
                    {occ.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!ensureOnline('remove a synced special date')) return;
                          haptic?.(6);
                          deleteSpecialDate(occ.id);
                        }}
                        aria-label="Delete special date"
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Trash className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddOccasion} className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
              <input
                type="text"
                value={occTitle}
                onChange={(e) => setOccTitle(e.target.value)}
                placeholder="Add milestone…"
                className="app-input h-10 min-w-0 rounded-xl px-3 text-[12.5px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <input
                type="date"
                value={occDate}
                onChange={(e) => setOccDate(e.target.value)}
                aria-label="Special occasion date"
                className="app-input h-10 rounded-xl px-2.5 text-[12px] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!occTitle.trim() || !occDate}
                aria-label="Add special occasion"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Plus className="h-4.5 w-4.5" weight="bold" />
              </button>
            </form>
          </UsCard>

            );

            if (tileId === 'bucket') return wrapTile(
              // Bucket List
              <UsCard tileId="bucket" resolvedTheme={resolvedTheme}>
            <CardHeader
              Icon={BucketStar3D}
              title="Bucket list"
              right={
                <span className="rounded-full bg-[var(--surface-well)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  {bucketList.filter((b) => b.done).length}/{bucketList.length}
                </span>
              }
            />

            <div className="space-y-2">
              {bucketLoading ? (
                <>
                  <SkeletonBlock className="h-10 w-full rounded-2xl" />
                  <SkeletonBlock className="h-10 w-4/5 rounded-2xl" />
                </>
              ) : (
                <AnimatePresence initial={false}>
                {bucketList.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    {...M3_ITEM_MOTION}
                    className="app-well flex items-center justify-between gap-2.5 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureOnline('update your shared bucket list')) return;
                        haptic?.(6);
                        toggleBucketItem(item.id, !item.done);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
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
                      <span
                        className={`text-[13.5px] leading-snug ${
                          item.done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureOnline('delete a shared bucket list item')) return;
                        haptic?.(6);
                        deleteBucketItem(item.id);
                      }}
                      aria-label="Delete bucket item"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))}
                </AnimatePresence>
              )}
            </div>

            <form onSubmit={handleAddBucket} className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={newDateText}
                onChange={(e) => setNewDateText(e.target.value)}
                placeholder="Add a date idea…"
                className="app-input h-10 min-w-0 flex-1 rounded-xl px-3.5 text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!newDateText.trim()}
                aria-label="Add date idea"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Plus className="h-4.5 w-4.5" weight="bold" />
              </button>
            </form>
          </UsCard>

            );

            if (tileId === 'loveNotes') return wrapTile(
              // Love Notes
              <UsCard tileId="loveNotes" resolvedTheme={resolvedTheme}>
            <CardHeader Icon={EnvelopeLove3D} title="Love notes" />

            <form
              onSubmit={(e) => {
                noteTyping.stopTyping();
                handleAddNote(e);
              }}
              className="mb-3.5 flex flex-col gap-2"
            >
              <textarea
                rows={2}
                value={newNoteText}
                onChange={(e) => {
                  setNewNoteText(e.target.value);
                  if (e.target.value.trim()) noteTyping.notifyTyping();
                  else noteTyping.stopTyping();
                }}
                onBlur={noteTyping.stopTyping}
                placeholder={`Leave a note from ${me === 'anuj' ? 'Anuj' : 'Anvesha'}…`}
                className="app-input w-full resize-none rounded-2xl p-3 text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!newNoteText.trim()}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Heart className="h-4 w-4" weight="fill" />
                <span>Pin note</span>
              </button>
            </form>

            <div className="space-y-2.5">
              {notesLoading ? (
                <>
                  <SkeletonBlock className="h-16 w-full rounded-2xl" />
                  <SkeletonBlock className="h-14 w-5/6 rounded-2xl" />
                </>
              ) : (
                <AnimatePresence initial={false}>
                {loveNotes.map((note) => (
                  <motion.div
                    key={note.id}
                    layout
                    {...M3_ITEM_MOTION}
                    className="app-well p-3.5"
                  >
                    <p className="font-editorial m-0 text-[14px] italic leading-relaxed text-[var(--text-primary)] select-text">
                      “{note.body}”
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>— {note.author === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!ensureOnline('delete a shared love note')) return;
                          haptic?.(6);
                          deleteLoveNote(note.id);
                        }}
                        aria-label="Delete note"
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Trash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
                </AnimatePresence>
              )}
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
      </div>
    </section>
  );
}
