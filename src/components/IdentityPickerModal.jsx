import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { At, CheckCircle, DeviceMobile, Laptop, X } from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import { normalizeUsername } from '../services/firestore.js';

function formatPresenceStatus(entry, currentDeviceId) {
  if (!entry?.lastSeenAt) return 'Ready to pair';
  if (entry.deviceId && entry.deviceId === currentDeviceId) {
    return `Paired to this ${entry.platform || 'device'}`;
  }
  const ageMs = Date.now() - entry.lastSeenAt;
  if (entry.online && ageMs < 90_000) {
    return `Active now on ${entry.platform || 'device'}`;
  }
  const mins = Math.max(1, Math.floor(ageMs / 60_000));
  if (mins < 60) return `Last active ${mins}m ago · ${entry.platform || 'device'}`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last active ${hrs}h ago · ${entry.platform || 'device'}`;
  return `Paired on ${entry.platform || 'another device'}`;
}

export default function IdentityPickerModal({
  open,
  required = false,
  currentMe,
  deviceId,
  presence,
  profiles,
  onSelect,
  onClose,
  haptic
}) {
  const [usernameInput, setUsernameInput] = useState('');
  const [matchError, setMatchError] = useState('');

  const profileList = ['anuj', 'anvesha'].map((id) => {
    const p = profiles?.[id] || {};
    return {
      id,
      displayName: p.displayName || (id === 'anuj' ? 'Anuj' : 'Anvesha'),
      username: p.username || (id === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov'),
      avatarUrl: p.avatarUrl || null
    };
  });

  const handleJoinByUsername = (e) => {
    e.preventDefault();
    const cleaned = normalizeUsername(usernameInput);
    if (!cleaned) return;

    const found = profileList.find(
      (p) => normalizeUsername(p.username) === cleaned || p.id === cleaned
    );
    if (!found) {
      haptic?.(20);
      setMatchError('No profile matches that @username yet — check spelling or tap a card below.');
      return;
    }

    haptic?.(10);
    setMatchError('');
    setUsernameInput('');
    onSelect(found.id);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={!required ? onClose : undefined}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 md:items-center md:p-4"
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.85 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.85 }}
            drag={!required ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (!required && (info.offset.y > 80 || info.velocity.y > 380)) {
                haptic?.(6);
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,12px)+20px)] text-[var(--text-primary)] shadow-2xl md:rounded-3xl md:p-5"
          >
            {!required && (
              <div className="mb-3 flex justify-center md:hidden">
                <span className="h-1 w-10 rounded-full bg-[var(--text-muted)]/35" />
              </div>
            )}
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-editorial m-0 text-[22px] font-medium italic text-[var(--text-primary)]">
                  {required ? 'Pair this device' : 'This device belongs to'}
                </h2>
                <p className="m-0 mt-1 text-[12.5px] text-[var(--text-muted)]">
                  {required
                    ? 'Enter your invite @username or select your profile below.'
                    : 'Choose who is using this device right now.'}
                </p>
              </div>
              {!required && (
                <button
                  type="button"
                  onClick={() => {
                    haptic?.(6);
                    onClose?.();
                  }}
                  aria-label="Close"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <form onSubmit={handleJoinByUsername} className="mb-3.5">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <At className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => {
                      setUsernameInput(e.target.value);
                      setMatchError('');
                    }}
                    placeholder="Enter invite @username…"
                    className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] pr-3 pl-8 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none select-text"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!usernameInput.trim()}
                  className="h-10 shrink-0 rounded-xl bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40"
                >
                  Pair
                </button>
              </div>
              {matchError && (
                <p className="m-0 mt-1.5 text-[11px] font-medium text-red-400">{matchError}</p>
              )}
            </form>

            <div className="space-y-2.5">
              {profileList.map((p) => {
                const selected = !required && currentMe === p.id;
                const entry = presence?.[p.id];
                const isOtherActive =
                  entry?.deviceId &&
                  entry.deviceId !== deviceId &&
                  entry.online &&
                  Date.now() - (entry.lastSeenAt || 0) < 90_000;
                const statusText = formatPresenceStatus(entry, deviceId);

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      haptic?.(10);
                      onSelect(p.id);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.985] ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                        : 'border-[var(--border-subtle)] bg-[var(--input-bg)] hover:border-[var(--accent)]/45'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarChip
                        src={p.avatarUrl}
                        name={p.displayName}
                        size="h-11 w-11"
                        textSize="text-[16px]"
                        isPartner={p.id === 'anvesha'}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-editorial text-[17px] font-medium italic text-[var(--text-primary)]">
                            {p.displayName}
                          </span>
                          <span className="font-mono-num text-[11px] text-[var(--accent)]">
                            @{p.username}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--text-muted)]">
                          {entry?.platform === 'Laptop' ? (
                            <Laptop className="h-3 w-3 shrink-0" />
                          ) : (
                            <DeviceMobile className="h-3 w-3 shrink-0" />
                          )}
                          <span className={isOtherActive ? 'text-emerald-500' : ''}>{statusText}</span>
                        </div>
                      </div>
                    </div>

                    {selected && (
                      <CheckCircle className="h-5 w-5 shrink-0 text-[var(--accent)]" weight="fill" />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
