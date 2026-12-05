import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from './ui/BottomSheet';
import {
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  DeviceMobile,
  Key,
  Laptop,
  ShareNetwork,
  Sparkle,
  WifiSlash
} from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';
import {
  createSecretPairingCode,
  joinBySecretCode,
  normalizeSecretCode
} from '../services/firestore.js';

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
  lockedRole = null,
  deviceId,
  presence,
  profiles,
  pairing = null,
  isOnline = true,
  onRequireInternet,
  onSelect,
  onClose,
  haptic
}) {
  const [mode, setMode] = useState('enter'); // 'enter' | 'share'
  const [codeInput, setCodeInput] = useState('');
  const [selectedHost, setSelectedHost] = useState(() => (currentMe === 'anvesha' ? 'anvesha' : 'anuj'));
  const [preferredJoinId, setPreferredJoinId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [pairedFlash, setPairedFlash] = useState(false);
  const hostCreatedAtRef = useRef(0);

  const profileList = ['anuj', 'anvesha'].map((id) => {
    const p = profiles?.[id] || {};
    return {
      id,
      displayName: p.displayName || (id === 'anuj' ? 'Anuj' : 'Anvesha'),
      username: p.username || (id === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov'),
      avatarUrl: p.avatarUrl || null
    };
  });

  // Real-time auto-complete on Host's phone when Partner enters the shared secret code
  useEffect(() => {
    if (!open || !required || mode !== 'share') return;
    if (
      pairing?.code &&
      pairing?.pairedAt &&
      pairing?.hostDeviceId === deviceId &&
      pairing.pairedAt >= (pairing.createdAt || 0) &&
      (pairing.createdAt || 0) >= hostCreatedAtRef.current
    ) {
      setPairedFlash(true);
      const t = setTimeout(() => {
        onSelect(pairing.hostId === 'anvesha' ? 'anvesha' : 'anuj', {
          pairingCode: pairing.code
        });
      }, 650);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, required, mode, pairing, deviceId, onSelect]);

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!isOnline) {
      onRequireInternet?.('verify the secret code and connect with your partner');
      return;
    }
    const clean = normalizeSecretCode(codeInput);
    if (!clean || clean.length < 4) {
      setMatchError('Enter the 6-character secret code shared by your partner.');
      return;
    }

    setBusy(true);
    setMatchError('');
    try {
      const res = await joinBySecretCode({
        code: clean,
        deviceId,
        preferredId: preferredJoinId
      });
      if (!res.ok) {
        haptic?.(20);
        setMatchError(res.error || 'Could not match that secret code.');
        return;
      }
      haptic?.(12);
      setCodeInput('');
      onSelect(res.assignedId, { pairingCode: res.pairing?.code || clean });
    } catch {
      setMatchError('Connection error while checking code — try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateCode = async () => {
    if (!isOnline) {
      onRequireInternet?.('create a real-time secret code');
      return;
    }
    haptic?.(10);
    setBusy(true);
    setMatchError('');
    try {
      const created = await createSecretPairingCode({ hostId: selectedHost, deviceId });
      hostCreatedAtRef.current = created.createdAt || Date.now();
    } catch {
      setMatchError('Unable to create code right now. Check your internet.');
    } finally {
      setBusy(false);
    }
  };

  const activeLiveCode = pairing?.code || '';

  const handleCopyCode = async () => {
    if (!activeLiveCode) return;
    haptic?.(8);
    try {
      await navigator.clipboard?.writeText(activeLiveCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleShareCode = async () => {
    if (!activeLiveCode) return;
    haptic?.(8);
    const shareText = `Open Agnnu and enter our one-time secret code: ${activeLiveCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Agnnu Secret Code', text: shareText });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyCode();
  };

  const handleContinueAsHost = async () => {
    if (!activeLiveCode) {
      await handleGenerateCode();
    }
    haptic?.(10);
    onSelect(selectedHost, { pairingCode: activeLiveCode || undefined });
  };

  const lockedOwnerName =
    lockedRole === 'anuj' || lockedRole === 'anvesha'
      ? profileList.find((p) => p.id === lockedRole)?.displayName || (lockedRole === 'anuj' ? 'Anuj' : 'Anvesha')
      : null;

  return (
    <BottomSheet
      open={open}
      portal={false}
      title={required ? 'Connect with Secret Code' : 'Switch device profile'}
      description={required
        ? 'One-time secret pairing — connects you in real time and never asks again.'
        : lockedOwnerName
          ? `This phone is paired to ${lockedOwnerName}. The other profile stays on their own device so GPS and alerts stay accurate.`
          : 'Choose who is using this device right now.'}
      layer={50}
      onClose={required ? undefined : onClose}
      onDragClose={() => {
        haptic?.(6);
        onClose?.();
      }}
    >
      {required ? (
        <>
          <div
            className="mb-3.5 grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'enter'}
              onClick={() => {
                haptic?.(6);
                setMode('enter');
                setMatchError('');
              }}
              className={`h-8 rounded-lg text-[12px] font-semibold transition-all ${
                mode === 'enter'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Enter Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'share'}
              onClick={() => {
                haptic?.(6);
                setMode('share');
                setMatchError('');
              }}
              className={`h-8 rounded-lg text-[12px] font-semibold transition-all ${
                mode === 'share'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Create &amp; Share Code
            </button>
          </div>

          {!isOnline && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11.5px] font-medium text-amber-400">
              <WifiSlash className="h-4 w-4 shrink-0" />
              <span>Turn on your internet to connect with your partner&apos;s secret code.</span>
            </div>
          )}

          {mode === 'enter' ? (
            <form onSubmit={handleJoinByCode} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-medium text-[var(--text-muted)]">
                  Who are you? (optional — auto-detects from code)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {profileList.map((p) => {
                    const picked = preferredJoinId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          setPreferredJoinId((prev) => (prev === p.id ? null : p.id));
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                          picked
                            ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                            : 'border-[var(--border-subtle)] bg-[var(--input-bg)]'
                        }`}
                      >
                        <AvatarChip
                          src={p.avatarUrl}
                          name={p.displayName}
                          size="h-7 w-7"
                          textSize="text-[11px]"
                          isPartner={p.id === 'anvesha'}
                        />
                        <span className="truncate text-[12.5px] font-semibold">{p.displayName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="relative">
                  <Key className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => {
                      setCodeInput(e.target.value.toUpperCase());
                      setMatchError('');
                    }}
                    placeholder="Enter 6-character code (e.g. 7K4M9P)"
                    maxLength={12}
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="font-mono-num h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] pr-3 pl-10 text-[14px] font-semibold tracking-[0.16em] text-[var(--text-primary)] placeholder:tracking-normal placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none select-text"
                  />
                </div>
                {matchError && (
                  <p className="m-0 mt-1.5 text-[11.5px] font-medium text-red-400">{matchError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={busy || !codeInput.trim()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] active:scale-[0.985] disabled:opacity-45"
              >
                {busy ? (
                  <>
                    <CircleNotch className="h-4 w-4 animate-spin" />
                    <span>Connecting…</span>
                  </>
                ) : (
                  <>
                    <Sparkle className="h-4 w-4" weight="fill" />
                    <span>Connect Once</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-medium text-[var(--text-muted)]">
                  I am using this device as:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {profileList.map((p) => {
                    const picked = selectedHost === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          setSelectedHost(p.id);
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                          picked
                            ? 'border-[var(--accent)] bg-[var(--accent)]/12'
                            : 'border-[var(--border-subtle)] bg-[var(--input-bg)]'
                        }`}
                      >
                        <AvatarChip
                          src={p.avatarUrl}
                          name={p.displayName}
                          size="h-7 w-7"
                          textSize="text-[11px]"
                          isPartner={p.id === 'anvesha'}
                        />
                        <span className="truncate text-[12.5px] font-semibold">{p.displayName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeLiveCode ? (
                <div className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent)]/8 p-3.5 text-center">
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">
                    Your real-time secret code
                  </div>
                  <div className="font-mono-num mt-1 text-[26px] font-bold tracking-[0.26em] text-[var(--text-primary)] select-all">
                    {activeLiveCode}
                  </div>

                  <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium">
                    {pairedFlash ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500">
                        <CheckCircle className="h-3.5 w-3.5" weight="fill" />
                        Connected in real time!
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[var(--accent)]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" />
                        Live · Waiting for partner to enter code…
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11.5px] font-medium"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareCode}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11.5px] font-medium"
                    >
                      <ShareNetwork className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGenerateCode}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11.5px] font-medium text-[var(--text-muted)]"
                    >
                      New code
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGenerateCode}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[13px] font-semibold text-[var(--accent)] active:scale-[0.985]"
                >
                  {busy ? <CircleNotch className="h-4 w-4 animate-spin" /> : <Key className="h-4 w-4" weight="duotone" />}
                  <span>Create Secret Code</span>
                </button>
              )}

              {matchError && (
                <p className="m-0 text-[11.5px] font-medium text-red-400">{matchError}</p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleContinueAsHost}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] active:scale-[0.985] disabled:opacity-50"
              >
                <span>{activeLiveCode ? 'Continue into app (code stays active)' : 'Generate & Enter App'}</span>
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-2.5">
          {profileList.map((p) => {
            const effectiveCurrent = lockedRole || currentMe;
            const selected = effectiveCurrent === p.id;
            const isLockedOther = Boolean(lockedRole && p.id !== lockedRole);
            const entry = presence?.[p.id];
            const isOtherActive =
              entry?.deviceId &&
              entry.deviceId !== deviceId &&
              entry.online &&
              Date.now() - (entry.lastSeenAt || 0) < 90_000;
            const statusText = isLockedOther
              ? 'Paired to partner phone'
              : formatPresenceStatus(entry, deviceId);

            return (
              <button
                key={p.id}
                type="button"
                disabled={isLockedOther}
                onClick={() => {
                  if (isLockedOther) return;
                  haptic?.(10);
                  onSelect(p.id);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  isLockedOther
                    ? 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--input-bg)] opacity-55'
                    : selected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12 active:scale-[0.985]'
                      : 'border-[var(--border-subtle)] bg-[var(--input-bg)] hover:border-[var(--accent)]/45 active:scale-[0.985]'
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
                      <span className="truncate">{statusText}</span>
                      {isOtherActive && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      )}
                    </div>
                  </div>
                </div>

                {selected ? (
                  <CheckCircle className="h-5 w-5 shrink-0 text-[var(--accent)]" weight="fill" />
                ) : isLockedOther ? (
                  <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                    Locked
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
                    Select
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
}
