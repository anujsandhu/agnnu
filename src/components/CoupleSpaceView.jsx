import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Heart, Lock, Plus, Sparkles, StickyNote, Trash2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  addBucketItem,
  addLoveNote,
  deleteBucketItem,
  deleteLoveNote,
  isFirebaseConfigured,
  sendCouplePing,
  subscribeBucketList,
  subscribeLoveNotes,
  toggleBucketItem,
  updatePartnerMood
} from '../services/firestore.js';

const MOODS = ['Happy 😊', 'Missing you 🤍', 'Sleepy 🌙', 'Need hugs 🫂', 'Thinking of u ✨'];

const PINGS = [
  { id: 'miss', label: 'Miss You', emoji: '🤍' },
  { id: 'hug', label: 'Send Hug', emoji: '🫂' },
  { id: 'kiss', label: 'Send Kiss', emoji: '❤️' },
  { id: 'date', label: 'Date Soon', emoji: '✨' }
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

export default function CoupleSpaceView({ me, onSwitchMe, coupleState, istStatus, onLock, haptic }) {
  const [bucketList, setBucketList] = useState([]);
  const [loveNotes, setLoveNotes] = useState([]);
  const [newDateText, setNewDateText] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const isCloudLive = isFirebaseConfigured();

  useEffect(() => {
    const unsubBucket = subscribeBucketList(setBucketList);
    const unsubNotes = subscribeLoveNotes(setLoveNotes);
    return () => {
      unsubBucket?.();
      unsubNotes?.();
    };
  }, []);

  const myMood = coupleState?.moods?.[me] || 'Happy 😊';
  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const partnerName = me === 'anuj' ? 'Anvesha' : 'Anuj';
  const partnerMood = coupleState?.moods?.[partnerKey] || 'Happy 😊';
  const lastPing = coupleState?.lastPing;

  const handleSendPing = async (ping) => {
    haptic?.(12);
    confetti({
      particleCount: 28,
      spread: 55,
      origin: { y: 0.35 },
      colors: ['#eab6aa', '#ffffff', '#f48fb1']
    });
    await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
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
        {/* Crisp White Touch Pings & Mood Card */}
        <div className="rounded-2xl bg-white p-3.5 text-[#0b0b0e] shadow-[0_12px_30px_rgba(0,0,0,0.5)]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8f473a]">
              Live Touch Pings
            </span>
            <span className="text-[11px] text-[#0b0b0e]/55">
              {partnerName}: <strong>{partnerMood}</strong>
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PINGS.map((ping) => (
              <motion.button
                key={ping.id}
                whileTap={{ scale: 0.93 }}
                type="button"
                onClick={() => handleSendPing(ping)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#f3f3f6] py-2.5 text-[#0b0b0e] active:bg-[#e6e6ec]"
              >
                <span className="text-[18px] leading-none">{ping.emoji}</span>
                <span className="text-[10.5px] font-semibold">{ping.label}</span>
              </motion.button>
            ))}
          </div>

          {lastPing && (
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#f9efed] px-2.5 py-1.5 text-[11px] text-[#8f473a]">
              <span>
                <strong>{lastPing.from === 'anuj' ? 'Anuj' : 'Anvesha'}</strong> sent {lastPing.kind}
              </span>
              <span className="opacity-70">{formatRelative(lastPing.at)}</span>
            </div>
          )}

          {/* My Mood Selector */}
          <div className="mt-3 border-t border-black/8 pt-2.5">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#0b0b0e]/45">
              Your Mood
            </div>
            <div className="flex flex-wrap gap-1.5">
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
                      active ? 'bg-[#0b0b0e] text-white' : 'bg-[#f0f0f4] text-[#0b0b0e]/70'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          </div>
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
              <div
                key={note.id}
                className="rounded-xl border border-white/8 bg-white/[0.04] p-3"
              >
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
