import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import {
  ArrowBendUpLeft,
  CaretDown,
  CaretLeft,
  Copy,
  Image as ImageIcon,
  Info,
  MagnifyingGlass,
  PaperPlaneTilt,
  PencilSimple,
  Sparkle,
  Trash,
  X
} from '@phosphor-icons/react';
import { BottomSheet, hasHigherTray, TrayExpandButton } from './ui/BottomSheet.jsx';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import './whisper.css';
import AvatarChip from './AvatarChip.jsx';
import Premium3DIcon from './Premium3DIcon.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import WhisperProfileSheet from './WhisperProfileSheet.jsx';
import {
  AttachmentQueue,
  DELIVERY_STATUS,
  LocalDatabase
} from '../services/offline/index.js';
import { compressImageForCache } from '../utils/imageCache.js';
import {
  CHAT_QUICK_REACTIONS,
  formatChatClock,
  formatChatDateLabel,
  getChatDateGroupKey,
  getRetentionOption
} from '../utils/chatPreferences.js';

function DeliveryTick({ status }) {
  if (status === DELIVERY_STATUS.READ) {
    return <span className="ml-1 font-semibold text-[var(--accent)]" title="Read">✓✓</span>;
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

function getReactionsForMessage(msg, whisperReactionsMap = {}) {
  const localOrMsg = msg?.reactions || {};
  const sig = whisperReactionsMap?.[msg?.id] || {};
  const merged = { ...localOrMsg, ...sig };
  const entries = [];
  for (const [who, emoji] of Object.entries(merged)) {
    if (emoji) entries.push({ who, emoji });
  }
  return entries;
}

const SwipeableBubble = memo(function SwipeableBubble({
  msg,
  isMine,
  highlighted,
  onSwipeReply,
  onDoubleTapHeart,
  onSingleTap,
  haptic,
  children
}) {
  const dragX = useMotionValue(0);
  const replyOpacity = useTransform(dragX, [0, 38], [0, 1]);
  const replyScale = useTransform(dragX, [0, 42], [0.6, 1.05]);
  const triggeredReplyRef = useRef(false);
  const tapTimerRef = useRef(null);
  const burstTimerRef = useRef(null);
  const lastTapAtRef = useRef(0);
  const [heartBurst, setHeartBurst] = useState(false);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const handleTap = (e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapAtRef.current < 270) {
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapAtRef.current = 0;
      haptic?.(12);
      setHeartBurst(true);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => {
        burstTimerRef.current = null;
        setHeartBurst(false);
      }, 650);
      onDoubleTapHeart?.(msg);
      return;
    }
    lastTapAtRef.current = now;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      tapTimerRef.current = null;
      onSingleTap?.(msg);
    }, 220);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: highlighted ? 1.02 : 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
      className={`relative flex w-full flex-col ${isMine ? 'items-end' : 'items-start'}`}
    >
      {/* Revealed Reply Indicator on Swipe Right */}
      <motion.span
        style={{ opacity: replyOpacity, scale: replyScale }}
        className="pointer-events-none absolute top-1/2 left-1 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[var(--accent)]"
        aria-hidden="true"
      >
        <ArrowBendUpLeft className="h-3.5 w-3.5" weight="bold" />
      </motion.span>

      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 66 }}
        dragElastic={{ left: 0.04, right: 0.35 }}
        dragSnapToOrigin
        style={{ x: dragX, touchAction: 'pan-y' }}
        onDrag={(_, info) => {
          if (info.offset.x > 40 && !triggeredReplyRef.current) {
            triggeredReplyRef.current = true;
            haptic?.(10);
          }
        }}
        onDragEnd={(_, info) => {
          const didTrigger = triggeredReplyRef.current || info.offset.x > 40;
          triggeredReplyRef.current = false;
          if (didTrigger) {
            onSwipeReply?.(msg);
          }
        }}
        onClick={handleTap}
        className={`relative flex w-full flex-col ${isMine ? 'items-end' : 'items-start'}`}
      >
        {children}

        <AnimatePresence>
          {heartBurst && (
            <motion.span
              initial={{ opacity: 0, scale: 0.3, y: 8 }}
              animate={{ opacity: 1, scale: 1.35, y: -14 }}
              exit={{ opacity: 0, scale: 0.8, y: -26 }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }}
              className="pointer-events-none absolute top-0 z-20 text-[22px]"
              style={isMine ? { right: '24px' } : { left: '24px' }}
            >
              ❤️
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
});

const WhisperChatModal = memo(function WhisperChatModal({
  sharedPhoto,
  open,
  notificationFocus,
  onClose,
  me,
  partnerKey,
  partnerName,
  partnerProfile,
  partnerOnline,
  partnerStatusUpdatedAt,
  partnerMood,
  partnerDeviceStatus,
  distanceLabel,
  partnerTyping,
  partnerTypingTarget,
  whisperTyping,
  messages,
  whisperReactions = {},
  retentionDays = 1,
  retentionUpdatedBy = 'anuj',
  muted = false,
  onToggleMute,
  onChangeRetention,
  onClearChat,
  onExportChat,
  onBuzzPartner,
  quickReplies = [],
  draft,
  setDraft,
  sending,
  inspireBusy,
  onInspire,
  onSendMessage,
  onSendPhoto,
  onEditMessage,
  onDeleteMessage,
  onReactMessage,
  formatRelative,
  haptic,
  artSrc
}) {
  const scrollRef = useRef(null);
  const roomRef = useRef(null);
  const revealedNotification = useRef(null);
  const onNotificationShown = useCallback((route) => { revealedNotification.current = route; }, []);
  useNotificationHighlight(open ? notificationFocus : null, 'chat', roomRef, onNotificationShown);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  const [expanded, setExpanded] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMsgId, setSelectedMsgId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const showScrollBottomRef = useRef(false);
  const [highlightedId, setHighlightedId] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [localAttachPreviews, setLocalAttachPreviews] = useState({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [modalSwipeX, setModalSwipeX] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState(80);
  const modalEdgeSwipeRef = useRef({ active: false, startX: 0, startY: 0, locked: false });

  const retentionOpt = getRetentionOption(retentionDays);
  const isPartnerTypingHere = Boolean(partnerTyping && (!partnerTypingTarget || partnerTypingTarget === 'whisper'));

  const photosCount = useMemo(
    () => messages.filter((m) => (m.attachmentUrls?.length || m.attachmentIds?.length || 0) > 0).length,
    [messages]
  );

  // Hydrate offline attachment local previews if remoteUrl isn't uploaded yet
  useEffect(() => {
    if (!open) return;
    const missingIds = [];
    for (const msg of messages) {
      if (Array.isArray(msg.attachmentIds) && (!msg.attachmentUrls || msg.attachmentUrls.length === 0)) {
        for (const id of msg.attachmentIds) {
          if (id && !localAttachPreviews[id]) missingIds.push(id);
        }
      }
    }
    if (missingIds.length === 0) return;
    let alive = true;
    Promise.all(missingIds.map((id) => LocalDatabase.get('attachments', id).catch(() => null))).then((records) => {
      if (!alive) return;
      const next = {};
      for (const rec of records) {
        if (rec?.attachmentId && (rec.remoteUrl || rec.localDataUrl || rec.thumbnailUrl)) {
          next[rec.attachmentId] = rec.remoteUrl || rec.localDataUrl || rec.thumbnailUrl;
        }
      }
      if (Object.keys(next).length > 0) {
        setLocalAttachPreviews((prev) => ({ ...prev, ...next }));
      }
    });
    return () => {
      alive = false;
    };
  }, [open, messages, localAttachPreviews]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.text || '').toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const notificationIndex = notificationFocus?.itemId
    ? filteredMessages.findIndex((message) => message.id === notificationFocus.itemId)
    : -1;
  const effectiveLimit = notificationIndex < 0
    ? visibleLimit
    : Math.max(visibleLimit, filteredMessages.length - notificationIndex);

  useEffect(() => {
    if (!notificationFocus) return;
    setSearchOpen(false);
    setSearchQuery('');
    setProfileOpen(false);
    setSelectedMsgId(null);
    setLightboxSrc(null);
  }, [notificationFocus]);

  const hiddenOlderCount = useMemo(() => {
    if (searchQuery.trim()) return 0;
    return Math.max(0, filteredMessages.length - effectiveLimit);
  }, [filteredMessages.length, searchQuery, effectiveLimit]);

  const windowedMessages = useMemo(() => {
    if (searchQuery.trim() || filteredMessages.length <= effectiveLimit) {
      return filteredMessages;
    }
    return filteredMessages.slice(-effectiveLimit);
  }, [filteredMessages, searchQuery, effectiveLimit]);

  const groupedTimeline = useMemo(() => {
    const items = [];
    let prevDateKey = '';
    for (const msg of windowedMessages) {
      const ts = msg.at || msg.createdAt || 0;
      const dateKey = getChatDateGroupKey(ts);
      if (dateKey !== prevDateKey) {
        prevDateKey = dateKey;
        items.push({ kind: 'date', key: `date-${dateKey}`, label: formatChatDateLabel(ts) });
      }
      items.push({ kind: 'msg', key: msg.id, msg });
    }
    return items;
  }, [windowedMessages]);

  useEffect(() => {
    if (!open) {
      setSelectedMsgId(null);
      setReplyTo(null);
      setEditingMsg(null);
      setProfileOpen(false);
      setSearchOpen(false);
      setSearchQuery('');
      setVisibleLimit(80);
      return undefined;
    }
    if (notificationFocus?.itemId && revealedNotification.current !== notificationFocus) return undefined;
    if (showScrollBottomRef.current) return undefined;
    const raf = requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [open, messages.length, isPartnerTypingHere, notificationFocus]);

  const closeChat = useCallback(() => {
    whisperTyping?.stopTyping?.();
    onClose?.();
  }, [onClose, whisperTyping]);

  const closeLayer = useCallback(() => {
    if (lightboxSrc) setLightboxSrc(null);
    else if (profileOpen) setProfileOpen(false);
    else if (selectedMsgId) setSelectedMsgId(null);
    else if (searchOpen) {
      setSearchOpen(false);
      setSearchQuery('');
    } else closeChat();
  }, [lightboxSrc, profileOpen, selectedMsgId, searchOpen, closeChat]);

  useEffect(() => {
    if (!open) return undefined;
    const onBack = (event) => {
      if (event.defaultPrevented || hasHigherTray(110) || (event.detail?.fromHistory && !lightboxSrc && !profileOpen && !selectedMsgId && !searchOpen)) return;
      event.preventDefault();
      closeLayer();
    };
    const onKey = (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !hasHigherTray(110)) closeLayer();
    };
    window.addEventListener('agnnu:back', onBack);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('agnnu:back', onBack);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, lightboxSrc, profileOpen, selectedMsgId, searchOpen, closeLayer]);

  useEffect(() => {
    if (!open) return undefined;
    const conversation = scrollRef.current;
    if (!conversation) return undefined;
    let lastHeight = conversation.clientHeight;
    const observer = new ResizeObserver(() => {
      if (lastHeight === conversation.clientHeight) return;
      lastHeight = conversation.clientHeight;
      if (notificationFocus?.itemId && revealedNotification.current !== notificationFocus) return;
      if (!showScrollBottomRef.current) conversation.scrollTop = conversation.scrollHeight;
    });
    observer.observe(conversation);
    return () => observer.disconnect();
  }, [open, notificationFocus]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    showScrollBottomRef.current = distFromBottom > 180;
    setShowScrollBottom(showScrollBottomRef.current);
  };

  const scrollToBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  const jumpToMessage = (messageId) => {
    if (!messageId || !scrollRef.current) return;
    const node = scrollRef.current.querySelector(`[data-msg-id="${CSS?.escape ? CSS.escape(messageId) : messageId}"]`);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(messageId);
      setTimeout(() => setHighlightedId((cur) => (cur === messageId ? null : cur)), 1400);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    whisperTyping?.stopTyping?.();
    const text = String(draft || '').trim();
    if (!text || sending) return;

    if (editingMsg) {
      const targetId = editingMsg.id;
      setEditingMsg(null);
      setDraft('');
      await onEditMessage?.(targetId, text);
      return;
    }

    const activeReply = replyTo;
    setReplyTo(null);
    await onSendMessage?.(text, {
      fromDraft: true,
      replyToMessageId: activeReply?.id || null,
      replyPreview: activeReply ? `${activeReply.from === me ? 'You' : partnerName}: ${activeReply.text || '📷 Photo'}` : null
    });
  };

  const [sentPhoto, setSentPhoto] = useState(null);
  const [shareError, setShareError] = useState('');
  const handlePickPhoto = async (e, sharedFile) => {
    const file = sharedFile || e.target.files?.[0];
    if (!sharedFile) e.target.value = '';
    if (!file || photoBusy) return;
    setPhotoBusy(true);
    try {
      const { src: compressed } = await compressImageForCache(file, { maxDim: 1080, quality: 0.82 });
      const attachment = await AttachmentQueue.saveLocalAttachment({
        localDataUrl: compressed,
        entityType: 'message',
        entityId: 'main',
        ownerId: me
      });
      setLocalAttachPreviews((prev) => ({
        ...prev,
        [attachment.attachmentId]: attachment.remoteUrl || attachment.localDataUrl || attachment.thumbnailUrl
      }));
      const activeReply = replyTo;
      setReplyTo(null);
      await onSendPhoto?.(attachment, draft.trim(), {
        replyToMessageId: activeReply?.id || null,
        replyPreview: activeReply ? `${activeReply.from === me ? 'You' : partnerName}: ${activeReply.text || '📷 Photo'}` : null
      });
      if (draft.trim()) setDraft('');
      if (sharedFile) setSentPhoto(sharedFile);
      setShareError('');
      scrollToBottom(true);
    } catch {
      setShareError('Could not send the photo. Try again.');
    } finally {
      setPhotoBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return (
    <BottomSheet open={open} label="Whisper chat" align="bottom" layer={110}
      className="whisper-tray" bodyClassName="whisper-tray-body" onBack={false}
      expanded={expanded} onExpandedChange={setExpanded} onClose={closeLayer}>
      {sharedPhoto && sharedPhoto !== sentPhoto && <button className="app-input p-3" disabled={photoBusy || sending} onClick={() => handlePickPhoto(null, sharedPhoto)}>Send shared photo</button>}
      {shareError && <p role="alert">{shareError}</p>}

        <motion.div
          animate={{ x: modalSwipeX }}
          transition={modalSwipeX > 0 ? { duration: 0 } : { type: 'spring', stiffness: 370, damping: 34 }}
          onTouchStart={(e) => {
            if (e.touches.length !== 1 || profileOpen || lightboxSrc) return;
            const x = e.touches[0].clientX;
            const y = e.touches[0].clientY;
            if (x <= 34) {
              modalEdgeSwipeRef.current = { active: true, startX: x, startY: y, locked: false };
            } else {
              modalEdgeSwipeRef.current.active = false;
            }
          }}
          onTouchMove={(e) => {
            const st = modalEdgeSwipeRef.current;
            if (!st.active || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - st.startX;
            const dy = Math.abs(e.touches[0].clientY - st.startY);
            if (!st.locked) {
              if (dy > dx && dy > 10) {
                st.active = false;
                return;
              }
              if (dx > 10) st.locked = true;
            }
            if (st.locked && dx > 0) {
              setModalSwipeX(Math.min(340, dx));
            }
          }}
          onTouchEnd={() => {
            const st = modalEdgeSwipeRef.current;
            st.active = false;
            st.locked = false;
            if (modalSwipeX > 95) {
              haptic?.(8);
              setModalSwipeX(0);
              closeChat();
            } else if (modalSwipeX > 0) {
              setModalSwipeX(0);
            }
          }}
          ref={roomRef}
          className="whisper-room"
        >
          <CardArtwork src={artSrc} opacity={0.07} />

          {/* Header with clickable Profile Photo + Name */}
          <header className="whisper-header" data-notification-anchor="chat">
            <div className="whisper-toolbar">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    closeChat();
                  }}
                  aria-label="Back to Us"
                  className="tray-close"
                >
                  <CaretLeft className="h-4.5 w-4.5" weight="bold" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    haptic?.(8);
                    setProfileOpen(true);
                  }}
                  aria-label={`Open ${partnerName} chat profile & storage settings`}
                  className="whisper-profile-trigger flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-1.5 py-1 text-left transition active:scale-[0.985] hover:bg-[var(--surface-well)]/70 cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <AvatarChip
                      src={partnerProfile?.avatarUrl}
                      name={partnerName}
                      size="h-10 w-10"
                      textSize="text-[14px]"
                      isPartner={partnerKey === 'anvesha'}
                    />
                    {partnerOnline && (
                      <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-[var(--status-success)] ring-2 ring-[var(--surface-header)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="whisper-partner-name">
                        {partnerName}
                      </h2>
                      <Info className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-75" />
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {isPartnerTypingHere
                        ? 'typing a whisper…'
                        : partnerOnline
                          ? 'Online now'
                          : partnerStatusUpdatedAt > 0
                            ? `Last seen ${formatRelative(partnerStatusUpdatedAt)}`
                            : partnerMood || 'Private conversation'}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    setSearchOpen((v) => !v);
                    setSearchQuery('');
                  }}
                  aria-label="Search chat"
                  aria-pressed={searchOpen}
                  className="tray-close whisper-search-toggle"
                >
                  <MagnifyingGlass className="h-4 w-4" weight="bold" />
                </button>
                <TrayExpandButton expanded={expanded} onChange={setExpanded} label="Whisper chat" />
              </div>
            </div>

            {searchOpen && (
              <div className="whisper-search mt-2 flex items-center gap-2">
                <div className="app-input flex h-9 flex-1 items-center gap-2 rounded-full px-3">
                  <MagnifyingGlass className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search whispers"
                    placeholder="Search whispers…"
                    className="h-full min-w-0 flex-1 bg-transparent text-[13px] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-[11px] text-[var(--text-muted)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  {filteredMessages.length} found
                </span>
              </div>
            )}
          </header>

          {/* Messages Scroll Area */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            onClick={() => setSelectedMsgId(null)}
            className="whisper-messages"
          >
            <div className="whisper-stream" data-empty={groupedTimeline.length === 0}>
              {hiddenOlderCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    haptic?.(6);
                    setVisibleLimit(effectiveLimit + 80);
                  }}
                  className="mx-auto my-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-1 text-[11px] font-medium text-[var(--accent)] shadow-xs cursor-pointer"
                >
                  Load {Math.min(80, hiddenOlderCount)} older whispers ({hiddenOlderCount} remaining)
                </button>
              )}
              {groupedTimeline.length > 0 ? (
                groupedTimeline.map((entry) => {
                  if (entry.kind === 'date') {
                    return (
                      <div key={entry.key} className="my-1.5 flex justify-center">
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card-strong)]/90 px-3 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)]">
                          {entry.label}
                        </span>
                      </div>
                    );
                  }

                  const msg = entry.msg;
                  const isMine = msg.from === me;
                  const msgTs = msg.at || msg.createdAt;
                  const reactions = getReactionsForMessage(msg, whisperReactions);
                  const isMenuOpen = selectedMsgId === msg.id;
                  const remoteImgs = Array.isArray(msg.attachmentUrls) ? msg.attachmentUrls.filter(Boolean) : [];
                  const localImgs = remoteImgs.length === 0 && Array.isArray(msg.attachmentIds)
                    ? msg.attachmentIds.map((id) => localAttachPreviews[id]).filter(Boolean)
                    : [];
                  const mediaList = remoteImgs.length > 0 ? remoteImgs : localImgs;
                  const hidePlaceholderText = mediaList.length > 0 && msg.text === '📷 Photo';

                  return (
                    <div
                      key={entry.key}
                      data-msg-id={msg.id}
                      data-notification-id={msg.id}
                      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {/* Floating Reaction + Action Bar */}
                      <AnimatePresence>
                        {isMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.88, y: 6 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.88, y: 4 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                            onClick={(e) => e.stopPropagation()}
                            className={`mb-1.5 flex flex-wrap items-center gap-1 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card-strong)] px-2 py-1.5 shadow-[var(--shadow-strong)] ${
                              isMine ? 'self-end' : 'self-start'
                            }`}
                          >
                            {CHAT_QUICK_REACTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  haptic?.(8);
                                  onReactMessage?.(msg.id, emoji);
                                  setSelectedMsgId(null);
                                }}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[16px] hover:bg-[var(--surface-well)] active:scale-110 cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                            <span className="mx-0.5 h-4 w-[1px] bg-[var(--border-subtle)]" />
                            <button
                              type="button"
                              onClick={() => {
                                haptic?.(6);
                                setReplyTo(msg);
                                setEditingMsg(null);
                                setSelectedMsgId(null);
                                inputRef.current?.focus();
                              }}
                              title="Reply"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-well)] cursor-pointer"
                            >
                              <ArrowBendUpLeft className="h-3.5 w-3.5" weight="bold" />
                            </button>
                            {msg.text && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptic?.(6);
                                  navigator.clipboard?.writeText?.(msg.text).catch(() => {});
                                  setSelectedMsgId(null);
                                }}
                                title="Copy"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-well)] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isMine && msg.text && !hidePlaceholderText && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptic?.(6);
                                  setEditingMsg(msg);
                                  setReplyTo(null);
                                  setDraft(msg.text);
                                  setSelectedMsgId(null);
                                  inputRef.current?.focus();
                                }}
                                title="Edit"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-well)] cursor-pointer"
                              >
                                <PencilSimple className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptic?.(10);
                                  onDeleteMessage?.(msg.id);
                                  setSelectedMsgId(null);
                                }}
                                title="Delete"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--status-danger)] hover:bg-rose-500/15 cursor-pointer"
                              >
                                <Trash className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <SwipeableBubble
                        msg={msg}
                        isMine={isMine}
                        highlighted={highlightedId === msg.id}
                        haptic={haptic}
                        onSwipeReply={(targetMsg) => {
                          setReplyTo(targetMsg);
                          setEditingMsg(null);
                          setSelectedMsgId(null);
                          inputRef.current?.focus();
                        }}
                        onDoubleTapHeart={(targetMsg) => {
                          onReactMessage?.(targetMsg.id, '❤️');
                          setSelectedMsgId(null);
                        }}
                        onSingleTap={(targetMsg) => {
                          haptic?.(5);
                          setSelectedMsgId((cur) => (cur === targetMsg.id ? null : targetMsg.id));
                        }}
                      >
                        <div
                          className="whisper-bubble"
                          data-own={isMine}
                          data-highlighted={highlightedId === msg.id}
                        >
                          {msg.replyPreview && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToMessage(msg.replyToMessageId);
                              }}
                              className={`mb-1.5 flex w-full flex-col rounded-lg border-l-2 px-2 py-1 text-left text-[11px] ${
                                isMine
                                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                                  : 'border-[var(--accent)] bg-[var(--surface-well)] text-[var(--text-muted)]'
                              }`}
                            >
                              <span className="line-clamp-2">{msg.replyPreview}</span>
                            </button>
                          )}

                          {mediaList.length > 0 && (
                            <div className="mb-1.5 space-y-1.5">
                              {mediaList.map((src, idx) => (
                                <button
                                  key={`${msg.id}-img-${idx}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxSrc(src);
                                  }}
                                  className="block overflow-hidden rounded-xl"
                                >
                                  <img
                                    src={src}
                                    alt="Chat attachment"
                                    className="max-h-64 w-full rounded-xl object-cover"
                                    loading="lazy"
                                  />
                                </button>
                              ))}
                            </div>
                          )}

                          {msg.text && !hidePlaceholderText && (
                            <p className="m-0 whitespace-pre-wrap break-words text-[14.5px] leading-snug">
                              {msg.text.split(/(https?:\/\/[^\s]+)/gi).map((part, index) =>
                                /^https?:\/\//i.test(part) ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline">{part}</a> : part)}
                            </p>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? 'opacity-85' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <span>{formatChatClock(msgTs)}</span>
                            {msg.editedAt && <span>· edited</span>}
                            {isMine && <DeliveryTick status={msg.deliveryStatus} />}
                          </div>
                        </div>

                        {reactions.length > 0 && (
                          <motion.div
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                            className={`mt-0.5 flex items-center gap-1 px-1 ${isMine ? 'justify-end' : 'justify-start'}`}
                          >
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] px-2 py-0.5 text-[12px] shadow-sm">
                              {reactions.map((r, i) => (
                                <span key={`${r.who}-${i}`}>{r.emoji}</span>
                              ))}
                            </span>
                          </motion.div>
                        )}
                      </SwipeableBubble>
                    </div>
                  );
                })
              ) : (
                <div className="whisper-empty">
                  <Premium3DIcon name="whisper" size={48} />
                  <p className="m-0 text-[14px] font-medium text-[var(--text-primary)]">
                    {searchQuery ? 'No matching whispers found' : `Start chatting with ${partnerName}`}
                  </p>
                  <p className="m-0 mt-1 text-[12px] text-[var(--text-muted)]">
                    {searchQuery
                      ? 'Try another word or clear the search filter.'
                      : retentionOpt.days === 0
                        ? 'Your whispers are stored permanently across both phones.'
                        : `Messages from the last ${retentionOpt.label.toLowerCase()} appear here.`}
                  </p>
                </div>
              )}

              {isPartnerTypingHere && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] px-3.5 py-2.5 shadow-[var(--shadow-card)]">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:140ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:280ms]" />
                  </div>
                </div>
              )}
            </div>
          </div>

          <AnimatePresence>
            {showScrollBottom && (
              <motion.button
                initial={{ opacity: 0, scale: 0.75, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.75, y: 10 }}
                transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                type="button"
                onClick={() => scrollToBottom(true)}
                aria-label="Scroll to latest message"
                className="whisper-latest z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] text-[var(--text-primary)] shadow-[var(--shadow-strong)] active:scale-95 cursor-pointer"
              >
                <CaretDown className="h-4.5 w-4.5" weight="bold" />
              </motion.button>
            )}
          </AnimatePresence>

          {/* Composer */}
          <div className="whisper-composer">
            <AnimatePresence>
              {(replyTo || editingMsg) && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: 6 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: 4 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="mb-2 flex items-center justify-between gap-2 overflow-hidden rounded-2xl border-l-4 border-[var(--accent)] bg-[var(--surface-well)] px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--accent)]">
                      {editingMsg
                        ? 'Editing message'
                        : `Replying to ${replyTo.from === me ? 'yourself' : partnerName}`}
                    </div>
                    <div className="truncate text-[12px] text-[var(--text-muted)]">
                      {editingMsg ? editingMsg.text : (replyTo.text || '📷 Photo')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingMsg) setDraft('');
                      setEditingMsg(null);
                      setReplyTo(null);
                    }}
                    aria-label="Cancel"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {!editingMsg && quickReplies.length > 0 && (
              <div className="whisper-presets no-scrollbar">
                {quickReplies.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setReplyTo(null);
                      onSendMessage?.(preset);
                    }}
                    className="whisper-preset"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickPhoto}
              className="hidden"
            />

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <button
                type="button"
                disabled={photoBusy || sending}
                onClick={() => {
                  haptic?.(6);
                  fileInputRef.current?.click();
                }}
                aria-label="Attach photo"
                title="Send a photo"
                className="app-well inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] active:scale-95 cursor-pointer disabled:opacity-45"
              >
                <ImageIcon className="h-5 w-5 text-[var(--accent)]" weight="duotone" />
              </button>

              <div className="app-input whisper-input">
                <input
                  ref={inputRef}
                  type="text"
                  enterKeyHint="send"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (e.target.value.trim()) whisperTyping?.notifyTyping?.();
                    else whisperTyping?.stopTyping?.();
                  }}
                  onBlur={() => whisperTyping?.stopTyping?.()}
                  aria-label={editingMsg ? 'Edit your message' : `Message ${partnerName}`}
                  placeholder={editingMsg ? 'Edit your message…' : `Message ${partnerName}…`}
                  className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                />
                {!editingMsg && (
                  <button
                    type="button"
                    disabled={inspireBusy}
                    onClick={onInspire}
                    title="Craft a fresh romantic message"
                    aria-label="Generate message idea"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--accent-tint)] cursor-pointer disabled:opacity-50"
                  >
                    <Sparkle className={`h-4.5 w-4.5 ${inspireBusy ? 'animate-spin' : ''}`} weight="fill" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label={editingMsg ? 'Save edit' : 'Send whisper'}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm active:scale-95 cursor-pointer disabled:opacity-45"
              >
                <PaperPlaneTilt className="h-4.5 w-4.5" weight="fill" />
              </button>
            </form>
          </div>

          {/* Photo Lightbox */}
          {lightboxSrc && createPortal(
            <div
              onClick={() => setLightboxSrc(null)}
              className="fixed inset-0 z-[140] flex items-center justify-center bg-black/95 p-4"
            >
              <button
                type="button"
                onClick={() => setLightboxSrc(null)}
                aria-label="Close photo"
                className="fixed top-[calc(env(safe-area-inset-top,12px)+12px)] right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer"
              >
                <X className="h-5 w-5" weight="bold" />
              </button>
              <img
                src={lightboxSrc}
                alt="Expanded chat photo"
                className="max-h-full max-w-full rounded-2xl object-contain"
              />
            </div>,
            document.body
          )}

          {/* Profile Photo Click -> Chat Profile & Retention Sheet */}
          <WhisperProfileSheet
            open={profileOpen}
            onClose={() => setProfileOpen(false)}
            partnerKey={partnerKey}
            partnerName={partnerName}
            partnerProfile={partnerProfile}
            partnerOnline={partnerOnline}
            partnerStatusUpdatedAt={partnerStatusUpdatedAt}
            partnerMood={partnerMood}
            partnerDeviceStatus={partnerDeviceStatus}
            distanceLabel={distanceLabel}
            retentionDays={retentionDays}
            retentionUpdatedBy={retentionUpdatedBy}
            messagesCount={messages.length}
            photosCount={photosCount}
            muted={muted}
            onToggleMute={onToggleMute}
            onChangeRetention={onChangeRetention}
            onExportChat={onExportChat}
            onClearChat={onClearChat}
            onBuzzPartner={onBuzzPartner}
            formatRelative={formatRelative}
            haptic={haptic}
          />
        </motion.div>
    </BottomSheet>
  );
});

export default WhisperChatModal;
