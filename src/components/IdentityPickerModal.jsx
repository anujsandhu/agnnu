import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle, DeviceMobile, Laptop, X } from '@phosphor-icons/react';

function formatPresenceStatus(entry, currentDeviceId) {
  if (!entry?.lastSeenAt) return 'Not paired on a phone yet';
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
  onSelect,
  onClose,
  haptic
}) {
  const profiles = [
    {
      id: 'anuj',
      name: 'Anuj',
      initial: 'A',
      role: 'Chats, photos & location appear as Anuj',
      swatch: 'linear-gradient(135deg, #2d3247, #161822)'
    },
    {
      id: 'anvesha',
      name: 'Anvesha',
      initial: 'A',
      role: 'Chats, photos & location appear as Anvesha',
      swatch: 'linear-gradient(135deg, #9d2749, #2e0916)'
    }
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-md md:items-center"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-5 text-[var(--text-primary)] shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-editorial m-0 text-[22px] font-medium italic text-[var(--text-primary)]">
                  {required ? 'Who uses this device?' : 'This device belongs to'}
                </h2>
                <p className="m-0 mt-1 text-[12.5px] text-[var(--text-muted)]">
                  {required
                    ? 'Pick once so your messages, photos, and live GPS always show the right name.'
                    : 'Messages, album uploads, and GPS location are tagged with the selected owner.'}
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

            <div className="space-y-2.5">
              {profiles.map((p) => {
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
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[17px] font-semibold text-white shadow-sm"
                        style={{ background: p.swatch }}
                      >
                        {p.initial}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-editorial text-[17px] font-medium italic text-[var(--text-primary)]">
                            {p.name}
                          </span>
                          {selected && (
                            <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]">
                              This device
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">{p.role}</div>
                        <div className="mt-1 flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--accent)]">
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
