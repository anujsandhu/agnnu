import { useState } from 'react';
import { BottomSheet } from './ui/BottomSheet';
import {
  Alarm,
  Camera,
  Heart,
  Sparkle,
  SpeakerHigh,
  UserSwitch,
  Vibrate,
  X
} from '@phosphor-icons/react';
import {
  ALARM_MODE_META,
  ALARM_QUICK_MSGS,
  getSavedAlarmMode,
  MOODS,
  PINGS,
  saveAlarmMode
} from '../data/quickActions.js';
import {
  sendAiFlirtNotification,
  sendCoupleAlarm,
  sendCouplePing,
  updatePartnerMood
} from '../services/firestore.js';
import {
  generateAiCringeFlirtNotification,
  generateFreshAlarmMessage
} from '../services/groq.js';
import { primeAlarmAudio } from '../utils/alarmAudio.js';
import { getTypingContextLabel, isTypingFresh, useTypingReporter } from '../utils/typingIndicator.js';
import AvatarChip from './AvatarChip.jsx';
import { Bell3D, Camera3D, HeartSpark3D } from './Icons3D.jsx';
import Premium3DIcon from './Premium3DIcon.jsx';

const MODE_ICON = {
  both: Alarm,
  vibrate: Vibrate,
  ring: SpeakerHigh
};

export default function QuickTraySheet({
  open,
  isOnline,
  me,
  coupleState,
  istStatus,
  onClose,
  onOpenDaily,
  onOpenAlbum,
  onOpenSettings,
  onSwitchMe,
  haptic
}) {
  const [alarmMode, setAlarmMode] = useState(getSavedAlarmMode);
  const [alarmDraft, setAlarmDraft] = useState('');
  const [feedback, setFeedback] = useState('');
  const [sendingPing, setSendingPing] = useState('');
  const [aiFlirtBusy, setAiFlirtBusy] = useState(false);

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = coupleState?.profiles?.[me] || {};
  const partnerProfile = coupleState?.profiles?.[partnerKey] || {};
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (partnerKey === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerOnline =
    Boolean(coupleState?.presence?.[partnerKey]?.online) &&
    Date.now() - (coupleState?.presence?.[partnerKey]?.lastSeenAt || 0) < 90_000;
  const partnerTypingEntry = coupleState?.typing?.[partnerKey];
  const partnerTyping = isTypingFresh(partnerTypingEntry);
  const { notifyTyping, stopTyping } = useTypingReporter(me, 'alarm');
  const myMood = coupleState?.moods?.[me] || 'Happy 😊';

  const flash = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 2000);
  };

  const handleSelectMode = (mode) => {
    haptic?.(6);
    primeAlarmAudio();
    setAlarmMode(mode);
    saveAlarmMode(mode);
  };

  const handleBuzz = async (messageText) => {
    const raw = (messageText ?? alarmDraft).trim() || 'Look at your phone!';
    primeAlarmAudio();
    haptic?.(16);
    if (!messageText) setAlarmDraft('');
    const clean = messageText
      ? await generateFreshAlarmMessage({
          myName: myDisplayName,
          partnerName,
          baseIntent: raw
        })
      : raw;
    flash(`Sent: "${clean.slice(0, 24)}${clean.length > 24 ? '…' : ''}"`);
    await sendCoupleAlarm({
      from: me,
      fromName: myDisplayName,
      message: clean,
      mode: alarmMode
    });
  };

  const handlePing = async (ping) => {
    if (sendingPing) return;
    if (!isOnline) {
      flash('Connect to the internet to send a ping.');
      return;
    }
    haptic?.(10);
    setSendingPing(ping.id);
    try {
      await sendCouplePing(me, `${ping.label} ${ping.emoji}`);
      flash(`Sent ${ping.emoji}`);
    } catch {
      flash('Could not send your ping. Try again.');
    } finally {
      setSendingPing('');
    }
  };

  const handleMood = async (mood) => {
    haptic?.(8);
    flash(`Mood: ${mood}`);
    await updatePartnerMood(me, mood);
  };

  const handleAiFlirtPush = async () => {
    if (aiFlirtBusy) return;
    haptic?.(14);
    setAiFlirtBusy(true);
    try {
      const generated = await generateAiCringeFlirtNotification({
        senderRole: me,
        senderName: myDisplayName,
        partnerName,
        senderDevice: coupleState?.deviceStatus?.[me] || null,
        partnerDevice: coupleState?.deviceStatus?.[partnerKey] || null,
        period: istStatus?.greeting?.period || 'evening',
        partnerMood: coupleState?.moods?.[partnerKey] || ''
      });
      await sendAiFlirtNotification({
        from: me,
        fromName: myDisplayName,
        title: generated.title,
        body: generated.body,
        triggerReason: generated.triggerReason
      });
      flash('AI Flirt Push sent 💘');
    } finally {
      setAiFlirtBusy(false);
    }
  };

  const close = () => {
    haptic?.(6);
    onClose?.();
  };

  return (
    <BottomSheet
      open={open}
      portal={false}
      label="Quick actions"
      layer={40}
      align="bottom"
      className="tray-wide"
      onClose={close}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <AvatarChip
              src={partnerProfile.avatarUrl}
              name={partnerName}
              size="h-10 w-10"
              textSize="text-[14px]"
              isPartner={partnerKey === 'anvesha'}
            />
            {partnerOnline && (
              <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full bg-[var(--status-success)] ring-2 ring-[var(--surface-card-strong)]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14.5px] font-semibold">
              {partnerName}
              {feedback ? ` · ${feedback}` : ''}
            </div>
            <div className="truncate text-[11.5px] text-[var(--text-muted)]">
              {feedback
                ? 'Delivered live'
                : partnerTyping
                  ? getTypingContextLabel(partnerTypingEntry?.target)
                  : partnerOnline
                    ? 'Online right now'
                    : istStatus?.greeting?.title || 'Thinking of you'}
            </div>
          </div>
        </div>
        <button type="button" className="tray-close" aria-label="Close quick actions" onClick={close}>
          <X size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Navigation Shortcuts */}
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => {
            haptic?.(8);
            onClose();
            onOpenDaily?.();
          }}
          className="app-well flex flex-col items-center justify-center gap-1.5 py-3 text-[11.5px] font-semibold active:scale-95"
        >
          <Camera3D className="h-5.5 w-5.5" active />
          <span>Daily snap</span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptic?.(8);
            onClose();
            onOpenAlbum?.();
          }}
          className="app-well flex flex-col items-center justify-center gap-1.5 py-3 text-[11.5px] font-semibold active:scale-95"
        >
          <Premium3DIcon name="album" size={24} />
          <span>Album</span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptic?.(8);
            onClose();
            (onOpenSettings || onSwitchMe)?.();
          }}
          className="app-well flex flex-col items-center justify-center gap-1.5 py-3 text-[11.5px] font-semibold active:scale-95"
        >
          <HeartSpark3D className="h-5.5 w-5.5" />
          <span>Settings</span>
        </button>
      </div>

      {/* One-Click Alarm Section */}
      <div className="app-well mb-4 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
            <Bell3D className="h-4.5 w-4.5" />
            <span>One-click alarm</span>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5">
            {ALARM_MODE_META.map((opt) => {
              const active = alarmMode === opt.id;
              const ModeIcon = MODE_ICON[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectMode(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] ${
                    active ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold' : 'font-medium text-[var(--text-muted)]'
                  }`}
                >
                  <ModeIcon className="h-3 w-3" weight={active ? 'fill' : 'regular'} />
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {ALARM_QUICK_MSGS.slice(0, 4).map((msg) => (
            <button
              key={msg}
              type="button"
              onClick={() => handleBuzz(msg)}
              className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1 text-[11.5px] font-medium active:scale-95"
            >
              {msg}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            stopTyping();
            handleBuzz();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={alarmDraft}
            onChange={(e) => {
              setAlarmDraft(e.target.value);
              if (e.target.value.trim()) notifyTyping();
              else stopTyping();
            }}
            onBlur={stopTyping}
            placeholder={`Buzz ${partnerName}…`}
            className="h-9.5 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[12.5px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
          />
          <button
            type="submit"
            className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] active:scale-95"
          >
            <Alarm className="h-3.5 w-3.5" weight="fill" />
            <span>Buzz</span>
          </button>
        </form>
      </div>

      {/* Quick Pings & Mood */}
      <div>
        <div className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
          <Heart className="h-3 w-3 text-[var(--accent)]" weight="fill" />
          <span>Send love &amp; update mood</span>
        </div>
        <div className="mb-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
          <button
            type="button"
            disabled={aiFlirtBusy}
            onClick={handleAiFlirtPush}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-ink)] active:scale-95 disabled:opacity-60"
          >
            <Sparkle className={`h-3 w-3 ${aiFlirtBusy ? 'animate-spin' : ''}`} weight="fill" />
            <span>{aiFlirtBusy ? 'Crafting…' : 'AI Flirt Push 💘'}</span>
          </button>
          {PINGS.map((ping) => (
            <button
              key={ping.id}
              type="button"
              disabled={Boolean(sendingPing)}
              onClick={() => handlePing(ping)}
              className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium active:scale-95"
            >
              {sendingPing === ping.id ? 'Sending…' : `${ping.emoji} ${ping.label}`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {MOODS.map((mood) => {
            const active = myMood === mood;
            return (
              <button
                key={mood}
                type="button"
                onClick={() => handleMood(mood)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium active:scale-95 ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold'
                    : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
