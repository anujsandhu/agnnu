import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CircleNotch,
  Heart,
  Images,
  LockSimple,
  PaperPlaneTilt,
  Trash
} from '@phosphor-icons/react';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import {
  deleteChatMessage,
  isFirebaseConfigured,
  sendChatMessage,
  subscribeMessages,
  toggleMessageHeart
} from '../services/firestore.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';

const SWEET_QUICK_PHRASES = [
  'Good morning ☀️',
  'Missing you 🤍',
  'Ate yet? 🍽️',
  'Call me 📞',
  'Kiss ❤️',
  'Hug 🫂',
  'Good night 🌙'
];

const ROMANCE_QUICK_PHRASES = [
  'Obsessed with you 🥀',
  'Come closer tonight 🖤',
  'Yours only 💋',
  'Thinking of you 🕯️',
  'Good night my love 🌙'
];

const formatIstClock = (ts) => {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date(ts));
  } catch {
    return '';
  }
};

function formatPartnerPresence(presence, mood, isCloudLive) {
  if (presence?.online && presence?.lastSeenAt && Date.now() - presence.lastSeenAt < 90_000) {
    return mood ? `Active now · ${mood}` : `Active now on ${presence.platform || 'device'}`;
  }
  if (presence?.lastSeenAt) {
    const mins = Math.max(1, Math.floor((Date.now() - presence.lastSeenAt) / 60_000));
    const ago = mins < 60 ? `${mins}m ago` : `${Math.floor(mins / 60)}h ago`;
    return mood ? `Seen ${ago} · ${mood}` : `Last seen ${ago}`;
  }
  return mood || (isCloudLive ? 'Connected live' : 'Double-tap to favorite');
}

export default function ChatView({ me, onSwitchMe, partnerMood, partnerPresence, resolvedTheme, onLock, haptic }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const bottomRef = useRef(null);
  const lastTapRef = useRef({ id: null, at: 0 });
  const isCloudLive = isFirebaseConfigured();
  const isLight = resolvedTheme === 'light';
  const partnerOnlineNow = Boolean(
    partnerPresence?.online && partnerPresence?.lastSeenAt && Date.now() - partnerPresence.lastSeenAt < 90_000
  );
  const quickPhrases = resolvedTheme === 'romance'
    ? [...ROMANCE_QUICK_PHRASES, ...SWEET_QUICK_PHRASES]
    : SWEET_QUICK_PHRASES;

  useEffect(() => {
    const unsub = subscribeMessages((list) => setMessages(list));
    return () => unsub?.();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const partnerName = me === 'anuj' ? 'Anvesha' : 'Anuj';

  const handleSend = async (textToSend) => {
    const clean = (textToSend ?? draft).trim();
    if (!clean || sending) return;
    haptic?.(8);
    if (!textToSend) setDraft('');
    setSending(true);
    try {
      await sendChatMessage({ sender: me, text: clean });
    } finally {
      setSending(false);
    }
  };

  const uploadAndSendPhoto = async (file) => {
    if (!file || sending) return;
    haptic?.(10);
    setSending(true);
    try {
      const { src } = await compressImageForCache(file);
      let imageUrl = src;
      if (isCloudinaryConfigured()) {
        try {
          const res = await uploadToCloudinary(src);
          imageUrl = res.secureUrl;
        } catch (err) {
          console.warn('Cloudinary chat photo upload failed, using inline fallback:', err);
        }
      }
      await sendChatMessage({ sender: me, text: '', imageUrl });
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await uploadAndSendPhoto(file);
  };

  const handleMessageTap = (msg) => {
    const now = Date.now();
    if (lastTapRef.current.id === msg.id && now - lastTapRef.current.at < 320) {
      haptic?.(10);
      toggleMessageHeart(msg.id, !msg.hearted);
      lastTapRef.current = { id: null, at: 0 };
    } else {
      lastTapRef.current = { id: msg.id, at: now };
    }
  };

  return (
    <section
      className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)] pb-[calc(env(safe-area-inset-bottom,0px)+56px)] md:px-4 md:pt-3 md:pb-[84px]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col md:overflow-hidden md:rounded-3xl md:border md:border-[var(--border-subtle)] md:bg-[var(--surface-card)]/40 md:shadow-2xl md:backdrop-blur-md">
      {/* Minimal Single-Row Chat Header */}
      <header
        className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-2.5 backdrop-blur-xl"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)]/20 text-[13px] font-semibold text-[var(--accent)]">
            {partnerName[0]}
            <span
              className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface-header)] ${
                partnerOnlineNow ? 'bg-emerald-500' : isCloudLive ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
              }`}
            />
          </div>
          <div>
            <div className="font-editorial text-[17px] leading-tight font-medium italic text-[var(--text-primary)]">
              {partnerName}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {formatPartnerPresence(partnerPresence, partnerMood, isCloudLive)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              onSwitchMe();
            }}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 py-1 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95"
          >
            {me === 'anuj' ? 'Anuj' : 'Anvesha'}
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Lock app"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)] active:scale-95"
          >
            <LockSimple className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Scrollable Messages over shared wallpaper */}
      <div
        className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        {messages.map((msg) => {
          const isMine = msg.sender === me;
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
            >
              <div
                onClick={() => handleMessageTap(msg)}
                className={`group relative max-w-[78%] md:max-w-[64%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed shadow-sm backdrop-blur-md select-text ${
                  isMine
                    ? isLight
                      ? 'rounded-br-sm bg-[#1a1115] text-white'
                      : 'rounded-br-sm bg-white text-[#0b0b0e]'
                    : 'rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--bubble-in)] text-[var(--text-primary)]'
                }`}
              >
                {sanitizeImageUrl(msg.imageUrl) && (
                  <img
                    src={sanitizeImageUrl(msg.imageUrl)}
                    alt="Shared memory"
                    loading="lazy"
                    className="mb-1.5 max-h-60 md:max-h-80 w-full rounded-xl object-cover"
                  />
                )}
                {msg.text && <p className="m-0 break-words whitespace-pre-wrap">{msg.text}</p>}

                <div
                  className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                    isMine
                      ? isLight ? 'text-white/55' : 'text-[#0b0b0e]/45'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <span>{formatIstClock(msg.createdAt)}</span>
                  {msg.hearted && <Heart className="h-3 w-3 text-[#e05b6d]" weight="fill" />}
                  {isMine && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        haptic?.(6);
                        deleteChatMessage(msg.id);
                      }}
                      aria-label="Delete message"
                      className="opacity-60 hover:opacity-100"
                    >
                      <Trash className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Quick Love Chips + Composer */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-header)] px-3 pt-2 pb-2.5 backdrop-blur-md">
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {quickPhrases.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => handleSend(phrase)}
              className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11.5px] text-[var(--text-primary)] active:scale-95"
            >
              {phrase}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-1.5"
        >
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              haptic?.(8);
              setCameraOpen(true);
            }}
            title="Click photo with camera"
            aria-label="Click photo with camera"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--accent)] active:scale-95 disabled:opacity-40"
          >
            <Camera className="h-4 w-4" weight="duotone" />
          </button>

          <label
            title="Send photo from gallery"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] active:scale-95"
          >
            {sending ? <CircleNotch className="h-4 w-4 animate-spin" /> : <Images className="h-4 w-4" />}
            <input type="file" accept="image/*" hidden disabled={sending} onChange={handleSendPhoto} />
          </label>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message as ${me === 'anuj' ? 'Anuj' : 'Anvesha'}...`}
            className="h-10 min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-4 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none select-text"
          />

          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40 active:scale-95"
          >
            <PaperPlaneTilt className="h-4 w-4" weight="fill" />
          </button>
        </form>
      </div>
      </div>
      <CameraCaptureModal
        open={cameraOpen}
        title={`Snap for ${partnerName}`}
        onClose={() => setCameraOpen(false)}
        onCapture={uploadAndSendPhoto}
        haptic={haptic}
      />
    </section>
  );
}
