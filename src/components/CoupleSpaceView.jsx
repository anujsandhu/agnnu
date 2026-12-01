import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Alarm,
  ArrowSquareOut,
  Check,
  Eye,
  EyeSlash,
  Heart,
  MapPin,
  PaperPlaneTilt,
  Plus,
  SpeakerHigh,
  Trash,
  Vibrate
} from '@phosphor-icons/react';
import confetti from 'canvas-confetti';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import {
  addBucketItem,
  addLoveNote,
  addSpecialDate,
  deleteBucketItem,
  deleteLoveNote,
  deleteSpecialDate,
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

function formatRelative(ts) {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function CoupleSpaceView({
  me,
  onOpenSettings,
  coupleState,
  specialDates,
  istStatus,
  sharingLocation,
  resolvedTheme,
  haptic
}) {
  const [bucketList, setBucketList] = useState([]);
  const [bucketLoading, setBucketLoading] = useState(true);
  const [loveNotes, setLoveNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(true);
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
  const isCloudLive = isFirebaseConfigured();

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

  const handleSendPing = async (ping) => {
    haptic?.(12);
    flashSent(`Sent ${ping.emoji}`);
    confetti({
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
    haptic?.(10);
    flashSent('Alert sent');
    await sendCouplePing(me, text || label);
  };

  const handleSaveWhisper = async (e) => {
    e.preventDefault();
    if (!whisperDraft.trim()) return;
    haptic?.(10);
    const text = whisperDraft;
    setWhisperDraft('');
    setWhisperRevealed(false);
    confetti({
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
    haptic?.(8);
    const text = newDateText;
    setNewDateText('');
    await addBucketItem(text, me);
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    haptic?.(8);
    const text = newNoteText;
    setNewNoteText('');
    await addLoveNote(text, me);
  };

  const handleSaveDaily = async (e) => {
    e.preventDefault();
    if (!dailyDraft.trim()) return;
    haptic?.(8);
    const text = dailyDraft;
    setDailyDraft('');
    await saveDailyAnswer(dailyPrompt.dayKey, me, text);
  };

  const handleSendAlarm = async (messageText) => {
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
    const [, m, d] = occDate.split('-').map(Number);
    if (!m || !d) return;
    haptic?.(8);
    await addSpecialDate({ title: occTitle, month: m, day: d, emoji: '💝' });
    setOccTitle('');
    setOccDate('');
  };

  return (
    <section
      className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]"
    >
      {/* Clean Single-Row Top Bar */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-2.5 backdrop-blur-xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            <h1 className="font-editorial m-0 text-[20px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Anuj &amp; Anvesha
            </h1>
            <span
              title={isCloudLive ? 'Live sync active' : 'Device preview'}
              className={`h-2 w-2 rounded-full ${isCloudLive ? 'bg-emerald-500' : 'bg-[var(--accent)]/60'}`}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                onOpenSettings?.();
              }}
              aria-label="Open profile and settings"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] py-1 pr-2.5 pl-1 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
            >
              <AvatarChip
                src={myProfile.avatarUrl}
                name={myDisplayName}
                size="h-5 w-5"
                textSize="text-[9.5px]"
                isPartner={me === 'anvesha'}
              />
              <span>{myDisplayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Couple Moments */}
      <div
        className="flex-1 overflow-y-auto px-3.5 py-3.5 md:px-6 md:py-5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-4 lg:grid-cols-3">
          {/* Greeting + Live Distance Status */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.08)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-editorial m-0 text-[19px] font-medium italic text-[var(--text-primary)]">
                  {istStatus.greeting.title}, {myDisplayName}
                </h2>
                <p className="m-0 mt-0.5 text-[12px] text-[var(--text-muted)]">
                  {partnerTyping ? (
                    <span className="font-medium text-emerald-500">
                      {partnerName} · {getTypingContextLabel(partnerTypingEntry?.target)}
                    </span>
                  ) : coupleState?.presence?.[partnerKey]?.online &&
                    Date.now() - (coupleState?.presence?.[partnerKey]?.lastSeenAt || 0) < 90_000 ? (
                    `${partnerName} is online now · ${coupleState.presence[partnerKey].platform || 'Device'}`
                  ) : (
                    istStatus.greeting.subtitle
                  )}
                </p>
              </div>
              {sentBadge && (
                <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  {sentBadge}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
              className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] active:scale-[0.985]"
            >
              <PaperPlaneTilt className="h-4 w-4" weight="fill" />
              <span>{istStatus.greeting.buttonLabel || istStatus.greeting.title}</span>
            </button>

            <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)]/14 text-[var(--accent)]">
                  <MapPin className="h-4 w-4" weight="duotone" />
                </span>
                <div>
                  <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    {distanceLabel || (sharingLocation ? 'Waiting for location…' : 'Distance off')}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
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
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  <span>Maps</span>
                  <ArrowSquareOut className="h-3 w-3" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onOpenSettings?.();
                  }}
                  className="text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  Settings
                </button>
              )}
            </div>
          </div>

          {/* Secret Sealed Whisper */}
          <div
            className="rounded-2xl border border-[var(--border-subtle)] p-4"
            style={{ background: 'var(--surface-whisper)', color: 'var(--text-whisper)' }}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="m-0 text-[14px] font-semibold">Secret whisper</h2>
              {secretWhisper?.text && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    setWhisperRevealed((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-0.5 text-[11px] font-medium"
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
                  setWhisperRevealed((v) => !v);
                }}
                className="mb-2.5 block w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-3 text-left"
              >
                <p
                  className={`font-editorial m-0 text-[14px] italic leading-relaxed transition-all duration-300 ${
                    whisperRevealed ? 'blur-none select-text' : 'blur-[5px] select-none'
                  }`}
                >
                  “{secretWhisper.text}”
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[10.5px] opacity-70">
                  <span>
                    {whisperRevealed
                      ? `— ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'}`
                      : `From ${secretWhisper.from === 'anuj' ? 'Anuj' : 'Anvesha'} · Tap to unseal`}
                  </span>
                  <span>{formatRelative(secretWhisper.at)}</span>
                </div>
              </button>
            ) : (
              <p className="m-0 mb-2.5 text-[12px] italic opacity-70">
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
                className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] placeholder:opacity-55 focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!whisperDraft.trim()}
                className="h-9 shrink-0 rounded-xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                Seal
              </button>
            </form>
          </div>

          {/* One-Click Couple Alarm / Buzzer */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Alarm className="h-4 w-4 text-[var(--accent)]" weight="duotone" />
                <h2 className="m-0 text-[14px] font-semibold text-[var(--text-primary)]">
                  One-click alarm
                </h2>
              </div>
              <button
                type="button"
                onClick={handleTestAlarm}
                className="text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
              >
                {alarmStatus || 'Test'}
              </button>
            </div>

            {/* Mode Picker: Vibrate + Ring, Vibrate only, Ring only */}
            <div
              className="grid grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1"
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
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium whitespace-nowrap transition-all ${
                      active
                        ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)] shadow-sm'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <ModeIcon className="h-3.5 w-3.5 shrink-0" weight={active ? 'fill' : 'regular'} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 1-Click Quick Alarm Messages */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {ALARM_QUICK_MSGS.map((msg) => (
                <motion.button
                  key={msg}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => handleSendAlarm(msg)}
                  className="flex h-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2 text-[11.5px] font-medium text-[var(--text-primary)] active:opacity-80"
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
              className="mt-2.5 flex items-center gap-2"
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
                className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] active:scale-95"
              >
                <Alarm className="h-3.5 w-3.5" weight="fill" />
                <span>Buzz</span>
              </button>
            </form>
          </div>

          {/* Quick Notes */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <h2 className="m-0 mb-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
              Quick notes
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_NOTES.map((item) => (
                <motion.button
                  key={item.label}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => handleQuickMessage(item.label, item.text)}
                  className="flex h-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] active:opacity-80"
                >
                  {item.label}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Special Days */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <h2 className="m-0 mb-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
              Special days
            </h2>

            <div className="space-y-2">
              {upcomingOccasions.map((occ) => (
                <div
                  key={occ.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                    occ.isToday
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                      : 'border-[var(--border-subtle)] bg-[var(--input-bg)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="text-[16px] leading-none">{occ.emoji}</span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{occ.title}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        {String(occ.day).padStart(2, '0')}/{String(occ.month).padStart(2, '0')}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold ${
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

            <form onSubmit={handleAddOccasion} className="mt-2.5 grid grid-cols-[1fr_auto_auto] gap-1.5">
              <input
                type="text"
                value={occTitle}
                onChange={(e) => setOccTitle(e.target.value)}
                placeholder="Add milestone…"
                className="h-9 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <input
                type="date"
                value={occDate}
                onChange={(e) => setOccDate(e.target.value)}
                aria-label="Special occasion date"
                className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2 text-[11.5px] text-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!occTitle.trim() || !occDate}
                aria-label="Add special occasion"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" weight="bold" />
              </button>
            </form>
          </div>

          {/* Moods & Pings */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="m-0 text-[14px] font-semibold text-[var(--text-primary)]">
                Mood &amp; pings
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                {partnerName} · <strong className="text-[var(--accent)]">{partnerMood}</strong>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {PINGS.map((ping) => (
                <motion.button
                  key={ping.id}
                  whileTap={{ scale: 0.93 }}
                  type="button"
                  onClick={() => handleSendPing(ping)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] py-2 text-[var(--text-primary)]"
                >
                  <span className="text-[17px] leading-none">{ping.emoji}</span>
                  <span className="text-[10px] font-medium">{ping.label}</span>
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
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#e47d99]/25 bg-[#3a0f1d]/65 py-2 text-[#fde8ed]"
                  >
                    <span className="text-[17px] leading-none">{ping.emoji}</span>
                    <span className="text-[10px] font-medium">{ping.label}</span>
                  </motion.button>
                ))}
              </div>
            )}

            {lastPing && (
              <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[var(--accent)]/12 px-2.5 py-1.5 text-[11px] text-[var(--accent)]">
                <span>
                  <strong>{lastPing.from === 'anuj' ? 'Anuj' : 'Anvesha'}</strong> sent {lastPing.kind}
                </span>
                <span className="opacity-70">{formatRelative(lastPing.at)}</span>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {MOODS.map((mood) => {
                const active = myMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      updatePartnerMood(me, mood);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Question */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="mb-1 text-[11px] font-medium text-[var(--accent)]">Daily question</div>
            <p className="font-editorial m-0 mb-3 text-[15px] italic text-[var(--text-primary)]">
              {dailyPrompt.question}
            </p>

            <div className="mb-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5">
                <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                  {me === 'anuj' ? 'Anuj' : 'Anvesha'}
                </div>
                <div className="text-[12px] text-[var(--text-primary)]">{myAnswer || 'Waiting…'}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5">
                <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">{partnerName}</div>
                <div className="text-[12px] text-[var(--text-primary)]">{partnerAnswer || 'Waiting…'}</div>
              </div>
            </div>

            <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
              <input
                type="text"
                value={dailyDraft}
                onChange={(e) => setDailyDraft(e.target.value)}
                placeholder="Write your answer…"
                className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!dailyDraft.trim()}
                className="h-9 rounded-xl bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                Save
              </button>
            </form>
          </div>

          {/* Bucket List */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="m-0 text-[14px] font-semibold text-[var(--text-primary)]">
                Bucket list
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                {bucketList.filter((b) => b.done).length}/{bucketList.length}
              </span>
            </div>

            <div className="space-y-2">
              {bucketLoading ? (
                <>
                  <SkeletonBlock className="h-9 w-full rounded-xl" />
                  <SkeletonBlock className="h-9 w-4/5 rounded-xl" />
                </>
              ) : (
                bucketList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(6);
                        toggleBucketItem(item.id, !item.done);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          item.done
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-subtle)] text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" weight="bold" />
                      </span>
                      <span
                        className={`text-[13px] leading-snug ${
                          item.done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptic?.(6);
                        deleteBucketItem(item.id);
                      }}
                      aria-label="Delete bucket item"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddBucket} className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={newDateText}
                onChange={(e) => setNewDateText(e.target.value)}
                placeholder="Add a date idea…"
                className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!newDateText.trim()}
                aria-label="Add date idea"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Plus className="h-4 w-4" weight="bold" />
              </button>
            </form>
          </div>

          {/* Love Notes */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <h2 className="m-0 mb-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
              Love notes
            </h2>

            <form
              onSubmit={(e) => {
                noteTyping.stopTyping();
                handleAddNote(e);
              }}
              className="mb-3 flex flex-col gap-2"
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
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-2.5 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="submit"
                disabled={!newNoteText.trim()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              >
                <Heart className="h-3.5 w-3.5" weight="fill" />
                <span>Pin note</span>
              </button>
            </form>

            <div className="space-y-2">
              {notesLoading ? (
                <>
                  <SkeletonBlock className="h-14 w-full rounded-xl" />
                  <SkeletonBlock className="h-12 w-5/6 rounded-xl" />
                </>
              ) : (
                loveNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-3"
                  >
                    <p className="font-editorial m-0 text-[13.5px] italic leading-relaxed text-[var(--text-primary)] select-text">
                      “{note.body}”
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                      <span>— {note.author === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          deleteLoveNote(note.id);
                        }}
                        aria-label="Delete note"
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Trash className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
