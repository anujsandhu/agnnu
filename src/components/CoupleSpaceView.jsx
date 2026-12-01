import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  BellOff,
  CalendarHeart,
  Check,
  ExternalLink,
  Heart,
  Lock,
  MapPin,
  MessageCircleHeart,
  Navigation,
  Plus,
  Sparkles,
  StickyNote,
  Sun,
  Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  addBucketItem,
  addLoveNote,
  addSpecialDate,
  deleteBucketItem,
  deleteLoveNote,
  deleteSpecialDate,
  isFirebaseConfigured,
  saveDailyAnswer,
  sendChatMessage,
  sendCouplePing,
  subscribeBucketList,
  subscribeLoveNotes,
  toggleBucketItem,
  updatePartnerMood
} from '../services/firestore.js';
import {
  formatDistanceLabel,
  getTodaysQuestion,
  getUpcomingOccasions,
  haversineDistanceKm
} from '../utils/istTime.js';

const MOODS = ['Happy 😊', 'Missing you 🤍', 'Sleepy 🌙', 'Need hugs 🫂', 'Thinking of u ✨'];

const PINGS = [
  { id: 'miss', label: 'Miss You', emoji: '🤍' },
  { id: 'hug', label: 'Send Hug', emoji: '🫂' },
  { id: 'kiss', label: 'Send Kiss', emoji: '❤️' },
  { id: 'date', label: 'Date Soon', emoji: '✨' }
];

const ONE_CLICK_MSGS = [
  { label: 'Good Morning ☀️', text: 'Good morning jaan ☀️🤍 Have the sweetest day!' },
  { label: 'Miss You 🤍', text: 'Missing you so much right now 🤍' },
  { label: 'Ate Yet? 🍽️', text: 'Did you eat properly? Take care of yourself ❤️' },
  { label: 'Reached Safe? 🛵', text: 'Text me once you reach safely 🤍' },
  { label: 'Call Me 📞', text: 'Free for a quick call? Wanna hear your voice 📞✨' },
  { label: 'Good Night 🌙', text: 'Good night jaan 🌙🤍 Sweet dreams, love you!' }
];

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
  onSwitchMe,
  coupleState,
  specialDates,
  istStatus,
  sharingLocation,
  locationError,
  onToggleLocation,
  notifEnabled,
  onToggleNotif,
  onLock,
  haptic
}) {
  const [bucketList, setBucketList] = useState([]);
  const [loveNotes, setLoveNotes] = useState([]);
  const [newDateText, setNewDateText] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [dailyDraft, setDailyDraft] = useState('');
  const [occTitle, setOccTitle] = useState('');
  const [occDate, setOccDate] = useState('');
  const [sentBadge, setSentBadge] = useState('');
  const isCloudLive = isFirebaseConfigured();

  useEffect(() => {
    const unsubBucket = subscribeBucketList(setBucketList);
    const unsubNotes = subscribeLoveNotes(setLoveNotes);
    return () => {
      unsubBucket?.();
      unsubNotes?.();
    };
  }, []);

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const partnerName = me === 'anuj' ? 'Anvesha' : 'Anuj';
  const myMood = coupleState?.moods?.[me] || 'Happy 😊';
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const lastPing = coupleState?.lastPing;

  // Live GPS distance calculation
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
    confetti({
      particleCount: 28,
      spread: 55,
      origin: { y: 0.35 },
      colors: ['#eab6aa', '#ffffff', '#f48fb1']
    });
    await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
    flashSent(`Sent ${ping.emoji}`);
  };

  const handleQuickMessage = async (label, text) => {
    haptic?.(10);
    await Promise.all([
      sendChatMessage({ sender: me, text }),
      sendCouplePing(me, label)
    ]);
    flashSent(`Sent "${label}"`);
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
      className="flex h-full w-full flex-col bg-black text-white"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 64px)' }}
    >
      {/* Header */}
      <header
        className="flex items-center justify-between border-b border-white/10 bg-black/95 px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-editorial m-0 text-[18px] font-medium italic text-white">Anuj &amp; Anvesha</h1>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                isCloudLive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/55'
              }`}
            >
              {isCloudLive ? 'Synced Live' : 'Local Preview'}
            </span>
          </div>
          <p className="font-mono-num m-0 mt-0.5 text-[10.5px] text-[#eab6aa]">
            18 Nov 2026 · {istStatus.liveText}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              onSwitchMe();
            }}
            className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-white/85"
          >
            You: <span className="font-semibold text-[#eab6aa]">{me === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Lock app"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/85"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Scrollable Couple Cards */}
      <div
        className="flex-1 space-y-3.5 overflow-y-auto px-3.5 py-3.5"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {/* Crisp White Greeting + Notifications + Live Distance Card */}
        <div className="rounded-2xl bg-white p-3.5 text-[#0b0b0e] shadow-[0_12px_30px_rgba(0,0,0,0.5)]">
          {/* IST Time Greeting + 1-click wish */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8f473a]">
                <Sun className="h-3.5 w-3.5" />
                <span>{istStatus.greeting.title}</span>
              </div>
              <p className="m-0 mt-0.5 text-[12px] text-[#0b0b0e]/65">{istStatus.greeting.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onToggleNotif}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                notifEnabled ? 'bg-[#0b0b0e] text-white' : 'bg-[#f0f0f4] text-[#0b0b0e]/70'
              }`}
            >
              {notifEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
              <span>{notifEnabled ? 'Alerts On' : 'Alerts Off'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleQuickMessage(istStatus.greeting.title, istStatus.greeting.quickMsg)}
            className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0b0b0e] text-[12px] font-semibold text-white active:scale-[0.985]"
          >
            <MessageCircleHeart className="h-4 w-4" />
            <span>Send “{istStatus.greeting.title}” in 1 Click</span>
          </button>

          {/* Live Distance & GPS Sharing */}
          <div className="mt-3 border-t border-black/8 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#f9efed] text-[#8f473a]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[12.5px] font-bold text-[#0b0b0e]">
                    {distanceLabel || (sharingLocation ? 'Waiting for partner location...' : 'Live Distance Off')}
                  </div>
                  <div className="text-[11px] text-[#0b0b0e]/55">
                    {partnerLoc?.updatedAt
                      ? `${partnerName} updated ${formatRelative(partnerLoc.updatedAt)}`
                      : `${partnerName} hasn't shared location yet`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleLocation}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  sharingLocation ? 'bg-emerald-600 text-white' : 'bg-[#f0f0f4] text-[#0b0b0e]'
                }`}
              >
                <Navigation className="h-3 w-3" />
                <span>{sharingLocation ? 'Sharing' : 'Share GPS'}</span>
              </button>
            </div>

            {locationError && (
              <div className="mt-1.5 text-[11px] font-medium text-red-600">{locationError}</div>
            )}

            {partnerLoc?.lat && partnerLoc?.lng && (
              <a
                href={`https://maps.google.com/?q=${partnerLoc.lat},${partnerLoc.lng}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#8f473a] underline underline-offset-2"
              >
                <span>Open {partnerName}&apos;s location in Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* One-Click Quick Messages */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/85">
              One-Click Quick Messages
            </h2>
            {sentBadge && (
              <span className="rounded-full bg-[#eab6aa]/20 px-2 py-0.5 text-[10.5px] font-medium text-[#eab6aa]">
                {sentBadge}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {ONE_CLICK_MSGS.map((item) => (
              <motion.button
                key={item.label}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => handleQuickMessage(item.label, item.text)}
                className="flex h-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] px-2.5 text-[12px] font-medium text-white/90 active:bg-white/15"
              >
                {item.label}
              </motion.button>
            ))}
          </div>
        </div>

        {/* Automatic Special Occasion Countdowns */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center gap-1.5">
            <CalendarHeart className="h-3.5 w-3.5 text-[#eab6aa]" />
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/85">
              Special Occasion Countdowns
            </h2>
          </div>

          <div className="space-y-2">
            {upcomingOccasions.map((occ) => (
              <div
                key={occ.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  occ.isToday
                    ? 'border-[#eab6aa]/60 bg-[#eab6aa]/15'
                    : 'border-white/8 bg-white/[0.04]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-[17px] leading-none">{occ.emoji}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-white">{occ.title}</div>
                    <div className="text-[10.5px] text-white/45">
                      {String(occ.day).padStart(2, '0')}/{String(occ.month).padStart(2, '0')} · IST
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      occ.isToday ? 'bg-white text-[#0b0b0e]' : 'bg-white/10 text-[#eab6aa]'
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
                      className="text-white/35 hover:text-white/75"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
              placeholder="Birthday / First Meet..."
              className="h-9 min-w-0 rounded-xl border border-white/12 bg-black/60 px-2.5 text-[12px] text-white placeholder:text-white/35 focus:border-[#eab6aa]/60 focus:outline-none select-text"
            />
            <input
              type="date"
              value={occDate}
              onChange={(e) => setOccDate(e.target.value)}
              aria-label="Special occasion date"
              className="h-9 rounded-xl border border-white/12 bg-black/60 px-2 text-[11.5px] text-white/85 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!occTitle.trim() || !occDate}
              aria-label="Add special occasion"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#0b0b0e] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Live Touch Pings & Moods */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/85">
              Touch Pings &amp; Mood
            </span>
            <span className="text-[11px] text-white/55">
              {partnerName}: <strong className="text-[#eab6aa]">{partnerMood}</strong>
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PINGS.map((ping) => (
              <motion.button
                key={ping.id}
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={() => handleSendPing(ping)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.05] py-2 text-white"
              >
                <span className="text-[17px] leading-none">{ping.emoji}</span>
                <span className="text-[10px] font-medium">{ping.label}</span>
              </motion.button>
            ))}
          </div>

          {lastPing && (
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#eab6aa]/12 px-2.5 py-1.5 text-[11px] text-[#f4d4cc]">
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
                    active ? 'bg-white text-[#0b0b0e]' : 'bg-white/8 text-white/70'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        {/* Today's Couple Question */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#eab6aa]">
            Today&apos;s Question
          </div>
          <p className="font-editorial m-0 mb-3 text-[14.5px] italic text-white/95">
            {dailyPrompt.question}
          </p>

          <div className="mb-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/8 bg-white/[0.04] p-2.5">
              <div className="mb-1 text-[10px] font-semibold uppercase text-white/45">
                {me === 'anuj' ? 'Anuj (You)' : 'Anvesha (You)'}
              </div>
              <div className="text-[12px] text-white/90">{myAnswer || 'Not answered yet'}</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.04] p-2.5">
              <div className="mb-1 text-[10px] font-semibold uppercase text-white/45">{partnerName}</div>
              <div className="text-[12px] text-white/90">{partnerAnswer || 'Waiting for reply...'}</div>
            </div>
          </div>

          <form onSubmit={handleSaveDaily} className="flex items-center gap-2">
            <input
              type="text"
              value={dailyDraft}
              onChange={(e) => setDailyDraft(e.target.value)}
              placeholder="Write your answer..."
              className="h-9 min-w-0 flex-1 rounded-xl border border-white/12 bg-black/60 px-3 text-[12px] text-white placeholder:text-white/35 focus:border-[#eab6aa]/60 focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!dailyDraft.trim()}
              className="h-9 rounded-xl bg-white px-3 text-[12px] font-semibold text-[#0b0b0e] disabled:opacity-40"
            >
              Save
            </button>
          </form>
        </div>

        {/* Date Bucket List */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#eab6aa]" />
              <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/85">
                Our Date Bucket List
              </h2>
            </div>
            <span className="text-[11px] text-white/45">
              {bucketList.filter((b) => b.done).length}/{bucketList.length} done
            </span>
          </div>

          <div className="space-y-2">
            {bucketList.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2"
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
                        ? 'border-[#eab6aa] bg-[#eab6aa] text-[#0b0b0e]'
                        : 'border-white/30 text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[2.5]" />
                  </span>
                  <span
                    className={`text-[13px] leading-snug ${
                      item.done ? 'text-white/40 line-through' : 'text-white/90'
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
                  className="text-white/30 hover:text-white/75"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddBucket} className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              value={newDateText}
              onChange={(e) => setNewDateText(e.target.value)}
              placeholder="Add a date idea together..."
              className="h-9 min-w-0 flex-1 rounded-xl border border-white/12 bg-black/60 px-3 text-[12.5px] text-white placeholder:text-white/35 focus:border-[#eab6aa]/60 focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!newDateText.trim()}
              aria-label="Add date idea"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0b0b0e] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Love Notes Jar */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-3.5">
          <div className="mb-2.5 flex items-center gap-1.5">
            <StickyNote className="h-3.5 w-3.5 text-[#eab6aa]" />
            <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/85">
              Love Notes Jar
            </h2>
          </div>

          <form onSubmit={handleAddNote} className="mb-3 flex flex-col gap-2">
            <textarea
              rows={2}
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder={`Leave a sweet note from ${me === 'anuj' ? 'Anuj' : 'Anvesha'}...`}
              className="w-full resize-none rounded-xl border border-white/12 bg-black/60 p-2.5 text-[12.5px] text-white placeholder:text-white/35 focus:border-[#eab6aa]/60 focus:outline-none select-text"
            />
            <button
              type="submit"
              disabled={!newNoteText.trim()}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#eab6aa] text-[12.5px] font-semibold text-[#0b0b0e] disabled:opacity-40"
            >
              <Heart className="h-3.5 w-3.5 fill-current" />
              <span>Pin Love Note</span>
            </button>
          </form>

          <div className="space-y-2">
            {loveNotes.map((note) => (
              <div key={note.id} className="rounded-xl border border-white/8 bg-white/[0.04] p-3">
                <p className="font-editorial m-0 text-[13.5px] italic leading-relaxed text-white/92 select-text">
                  “{note.body}”
                </p>
                <div className="mt-2 flex items-center justify-between text-[10.5px] text-white/45">
                  <span>— {note.author === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      deleteLoveNote(note.id);
                    }}
                    aria-label="Delete note"
                    className="text-white/30 hover:text-white/75"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
