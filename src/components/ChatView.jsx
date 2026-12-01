import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, ImagePlus, Loader2, Lock, Send, Trash2 } from 'lucide-react';
import {
  deleteChatMessage,
  isFirebaseConfigured,
  sendChatMessage,
  subscribeMessages,
  toggleMessageHeart
} from '../services/firestore.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { compressImageForCache } from '../utils/imageCache.js';

const QUICK_PHRASES = [
  'Good morning ☀️',
  'Missing you 🤍',
  'Ate yet? 🍽️',
  'Call me 📞',
  'Kiss ❤️',
  'Hug 🫂',
  'Good night 🌙'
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

export default function ChatView({ me, onSwitchMe, partnerMood, onLock, haptic }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const lastTapRef = useRef({ id: null, at: 0 });
  const isCloudLive = isFirebaseConfigured();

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

  const handleSendPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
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
      className="flex h-full w-full flex-col bg-black text-white"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 64px)' }}
    >
      {/* Top Chat Header */}
      <header
        className="flex items-center justify-between border-b border-white/10 bg-black/95 px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 10px)' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eab6aa]/15 text-[14px] font-semibold text-[#eab6aa]">
            {partnerName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-editorial text-[16px] font-medium italic text-white">{partnerName}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                  isCloudLive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/55'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isCloudLive ? 'bg-emerald-400' : 'bg-white/45'}`} />
                {isCloudLive ? 'Live' : 'Local'}
              </span>
            </div>
            <div className="text-[11px] text-white/50">
              {partnerMood ? `Mood: ${partnerMood}` : 'Tap a message twice to ❤️'}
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
            className="rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-white/85 active:scale-95"
            title="Switch who is typing on this device"
          >
            You: <span className="font-semibold text-[#eab6aa]">{me === 'anuj' ? 'Anuj' : 'Anvesha'}</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Lock app"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/85 active:scale-95"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Scrollable Messages */}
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
                className={`group relative max-w-[78%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed select-text ${
                  isMine
                    ? 'rounded-br-sm bg-white text-[#0b0b0e]'
                    : 'rounded-bl-sm border border-white/10 bg-[#16161a] text-white/95'
                }`}
              >
                {msg.imageUrl && (
                  <img
                    src={msg.imageUrl}
                    alt="Shared memory"
                    className="mb-1.5 max-h-60 w-full rounded-xl object-cover"
                  />
                )}
                {msg.text && <p className="m-0 break-words whitespace-pre-wrap">{msg.text}</p>}

                <div
                  className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                    isMine ? 'text-[#0b0b0e]/45' : 'text-white/40'
                  }`}
                >
                  <span>{formatIstClock(msg.createdAt)}</span>
                  {msg.hearted && <Heart className="h-3 w-3 fill-[#e05b6d] text-[#e05b6d]" />}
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
                      <Trash2 className="h-2.5 w-2.5" />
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
      <div className="border-t border-white/10 bg-black/95 px-3 pt-2 pb-2.5">
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => handleSend(phrase)}
              className="shrink-0 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11.5px] text-white/85 active:scale-95"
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
          className="flex items-center gap-2"
        >
          <label
            title="Send photo"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/80 active:scale-95"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            <input type="file" accept="image/*" hidden disabled={sending} onChange={handleSendPhoto} />
          </label>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Write something sweet as ${me === 'anuj' ? 'Anuj' : 'Anvesha'}...`}
            className="h-10 min-w-0 flex-1 rounded-full border border-white/15 bg-[#121215] px-4 text-[13.5px] text-white placeholder:text-white/40 focus:border-[#eab6aa]/60 focus:outline-none select-text"
          />

          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0b0b0e] disabled:opacity-40 active:scale-95"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
