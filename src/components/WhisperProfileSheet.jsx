import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BatteryCharging,
  BatteryMedium,
  Bell,
  BellRinging,
  BellSlash,
  CaretLeft,
  Check,
  ClockCounterClockwise,
  DownloadSimple,
  MapPin,
  SpeakerHigh,
  Trash,
  Vibrate,
  X
} from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import { ChatBubble3D } from './Icons3D.jsx';
import { CHAT_RETENTION_OPTIONS, getRetentionOption } from '../utils/chatPreferences.js';

export default function WhisperProfileSheet({
  open,
  onClose,
  partnerKey,
  partnerName,
  partnerProfile,
  partnerOnline,
  partnerStatusUpdatedAt,
  partnerMood,
  partnerDeviceStatus,
  distanceLabel,
  retentionDays,
  retentionUpdatedBy,
  messagesCount,
  photosCount,
  muted,
  onToggleMute,
  onChangeRetention,
  onExportChat,
  onClearChat,
  onBuzzPartner,
  formatRelative,
  haptic
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [savingRetention, setSavingRetention] = useState(false);

  const activeRetention = getRetentionOption(retentionDays);
  const updatedByName =
    retentionUpdatedBy === 'anvesha' ? 'Anvesha' : retentionUpdatedBy === 'anuj' ? 'Anuj' : '';

  const batteryPct =
    typeof partnerDeviceStatus?.batteryPct === 'number' ? `${partnerDeviceStatus.batteryPct}%` : null;
  const ringerLabel = partnerDeviceStatus?.dndActive
    ? 'DND on'
    : partnerDeviceStatus?.ringerMode === 'silent'
      ? 'Silent'
      : partnerDeviceStatus?.ringerMode === 'vibrate'
        ? 'Vibrate'
        : partnerDeviceStatus?.ringerMode === 'normal'
          ? 'Ring on'
          : '';

  const handleSelectRetention = async (days) => {
    if (savingRetention || Number(days) === Number(retentionDays)) return;
    haptic?.(10);
    setSavingRetention(true);
    try {
      await onChangeRetention?.(days);
    } finally {
      setSavingRetention(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ x: '100%', opacity: 0.45 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0.35 }}
          transition={{ type: 'spring', stiffness: 370, damping: 35, mass: 0.85 }}
          className="fixed inset-0 z-[125] flex flex-col bg-[var(--surface-canvas)] text-[var(--text-primary)]"
          role="dialog"
          aria-modal="true"
          aria-label={`${partnerName} chat settings`}
        >
          <header className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-3.5 pb-3 pt-[calc(env(safe-area-inset-top,12px)+10px)]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  haptic?.(6);
                  setConfirmClear(false);
                  onClose?.();
                }}
                aria-label="Back to chat"
                className="app-well inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] cursor-pointer"
              >
                <CaretLeft className="h-4.5 w-4.5" weight="bold" />
              </button>
              <div>
                <h2 className="m-0 text-[15px] font-semibold leading-tight">Chat Profile &amp; Settings</h2>
                <p className="m-0 text-[11px] text-[var(--text-muted)]">Private with {partnerName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                setConfirmClear(false);
                onClose?.();
              }}
              aria-label="Close"
              className="app-well inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] cursor-pointer"
            >
              <X className="h-4.5 w-4.5" weight="bold" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom,16px)+20px)]">
            {/* Partner Hero Card */}
            <div className="app-card-strong flex flex-col items-center p-5 text-center">
              <div className="relative mb-3">
                <AvatarChip
                  src={partnerProfile?.avatarUrl}
                  name={partnerName}
                  size="h-20 w-20"
                  textSize="text-[24px]"
                  isPartner={partnerKey === 'anvesha'}
                />
                {partnerOnline && (
                  <span className="absolute right-0.5 bottom-0.5 h-4 w-4 rounded-full bg-[var(--status-success)] ring-[3px] ring-[var(--surface-card-strong)]" />
                )}
              </div>
              <h3 className="m-0 text-[18px] font-semibold text-[var(--text-primary)]">{partnerName}</h3>
              {partnerProfile?.username && (
                <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">@{partnerProfile.username}</div>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-0.5 font-medium text-[var(--text-primary)]">
                  {partnerOnline
                    ? 'Online now'
                    : partnerStatusUpdatedAt > 0
                      ? `Last seen ${formatRelative(partnerStatusUpdatedAt)}`
                      : 'Private space'}
                </span>
                {partnerMood && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--accent-tint)] px-2.5 py-0.5 font-medium text-[var(--accent)]">
                    {partnerMood}
                  </span>
                )}
              </div>

              {(batteryPct || ringerLabel || distanceLabel) && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
                  {distanceLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-well)] px-2.5 py-1">
                      <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                      {distanceLabel}
                    </span>
                  )}
                  {batteryPct && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-well)] px-2.5 py-1">
                      {partnerDeviceStatus?.charging ? (
                        <BatteryCharging className="h-3.5 w-3.5 text-[var(--status-success)]" weight="fill" />
                      ) : (
                        <BatteryMedium className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                      )}
                      {batteryPct}
                      {partnerDeviceStatus?.charging ? ' · Charging ⚡' : ''}
                    </span>
                  )}
                  {ringerLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-well)] px-2.5 py-1">
                      {partnerDeviceStatus?.ringerMode === 'vibrate' ? (
                        <Vibrate className="h-3.5 w-3.5 text-[var(--accent)]" />
                      ) : (
                        <SpeakerHigh className="h-3.5 w-3.5 text-[var(--accent)]" />
                      )}
                      {ringerLabel}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3.5 text-center">
                <div>
                  <div className="font-mono-num text-[15px] font-semibold">{messagesCount}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">Messages</div>
                </div>
                <div>
                  <div className="font-mono-num text-[15px] font-semibold">{photosCount}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">Photos</div>
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-[var(--accent)]">{activeRetention.label}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">Chat kept</div>
                </div>
              </div>
            </div>

            {/* Store chat for how many days */}
            <div className="app-card p-4">
              <div className="mb-3 flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-tint)] text-[var(--accent)]">
                    <ClockCounterClockwise className="h-5 w-5" weight="fill" />
                  </span>
                  <div>
                    <h4 className="m-0 text-[14px] font-semibold">Store chat history</h4>
                    <p className="m-0 mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                      {activeRetention.description}
                      {updatedByName ? ` · Set by ${updatedByName}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CHAT_RETENTION_OPTIONS.map((opt) => {
                  const selected = Number(retentionDays) === opt.days;
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      disabled={savingRetention}
                      onClick={() => handleSelectRetention(opt.days)}
                      className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] cursor-pointer ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="text-[12.5px] font-semibold">{opt.label}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" weight="bold" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="app-card divide-y divide-[var(--border-subtle)] overflow-hidden p-0">
              <button
                type="button"
                onClick={() => {
                  haptic?.(8);
                  onToggleMute?.();
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-[var(--surface-well)] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-well)] text-[var(--accent)]">
                    {muted ? <BellSlash className="h-4.5 w-4.5" weight="fill" /> : <Bell className="h-4.5 w-4.5" weight="fill" />}
                  </span>
                  <div>
                    <div className="text-[13.5px] font-medium">Mute chat alerts</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {muted ? 'Whisper sounds & popups muted on this phone' : 'Receive whisper message & typing alerts'}
                    </div>
                  </div>
                </div>
                <span
                  className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    muted ? 'bg-[var(--accent)]' : 'bg-[var(--surface-well)] border border-[var(--border-subtle)]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      muted ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              {onBuzzPartner && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(12);
                    onBuzzPartner?.();
                    onClose?.();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-[var(--surface-well)] cursor-pointer"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-well)] text-[var(--accent)]">
                    <BellRinging className="h-4.5 w-4.5" weight="fill" />
                  </span>
                  <div>
                    <div className="text-[13.5px] font-medium">Buzz {partnerName}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Send a quick gentle ping to get their attention</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  haptic?.(8);
                  onExportChat?.();
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-[var(--surface-well)] cursor-pointer"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--surface-well)] text-[var(--accent)]">
                  <DownloadSimple className="h-4.5 w-4.5" weight="bold" />
                </span>
                <div>
                  <div className="text-[13.5px] font-medium">Export chat transcript</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Save visible whispers as a clean .txt file</div>
                </div>
              </button>

              <div className="px-4 py-3.5">
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(8);
                      setConfirmClear(true);
                    }}
                    className="flex w-full items-center gap-3 text-left text-[var(--status-danger)] cursor-pointer"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/12 text-[var(--status-danger)]">
                      <Trash className="h-4.5 w-4.5" weight="fill" />
                    </span>
                    <div>
                      <div className="text-[13.5px] font-medium">Clear chat history</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Remove current chat messages from both phones</div>
                    </div>
                  </button>
                ) : (
                  <div className="rounded-2xl border border-rose-500/25 bg-rose-500/10 p-3">
                    <div className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold text-[var(--status-danger)]">
                      <ChatBubble3D className="h-4 w-4" />
                      <span>Clear chat for both {partnerName} &amp; you?</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="app-well flex-1 py-2 text-[12px] font-medium text-[var(--text-primary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          haptic?.(14);
                          await onClearChat?.();
                          setConfirmClear(false);
                          onClose?.();
                        }}
                        className="flex-1 rounded-xl bg-[var(--status-danger)] py-2 text-[12px] font-semibold text-white cursor-pointer"
                      >
                        Yes, clear chat
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
