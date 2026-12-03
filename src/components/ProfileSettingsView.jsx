import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import {
  ArrowsClockwise,
  ArrowsDownUp,
  At,
  Bell,
  BellSlash,
  Camera,
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  Fingerprint,
  Images,
  Key,
  LockSimple,
  NavigationArrow,
  ShareNetwork,
  Sparkle,
  UserSwitch,
  WifiSlash
} from '@phosphor-icons/react';
import {
  BUILT_IN_WALLPAPERS,
  THEME_OPTIONS
} from '../data/themesAndWallpapers.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import {
  createSecretPairingCode,
  normalizeUsername,
  updatePartnerProfile
} from '../services/firestore.js';
import {
  disableBiometricLock,
  enableBiometricLock,
  hasBiometricEnabled,
  isBiometricSupported
} from '../utils/appLock.js';
import { CURRENT_APP_BUILD, CURRENT_APP_VERSION, isNativeAppPlatform } from '../utils/appUpdater.js';
import { useAppStore } from '../store/useAppStore.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { getNativeBackgroundSyncStatus } from '../utils/notifications.js';
import AvatarChip from './AvatarChip.jsx';
import { LockHeart3D, Palette3D, ShieldLock3D, SparkStar3D } from './Icons3D.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';

const CameraCaptureModal = lazy(() => import('./CameraCaptureModal.jsx'));

async function prepareAvatarUploadUrl(file) {
  const { src: localDataUrl } = await compressImageForCache(file, { maxDim: 720, quality: 0.9 });
  if (!isCloudinaryConfigured()) return localDataUrl;
  try {
    const uploaded = await uploadToCloudinary(localDataUrl);
    return uploaded.secureUrl || localDataUrl;
  } catch (err) {
    console.warn('Avatar upload failed, using compressed image:', err);
    return localDataUrl;
  }
}

export default function ProfileSettingsView({
  open,
  me,
  deviceId = '',
  coupleState,
  isOnline = true,
  onRequireInternet,
  sharingLocation,
  locationPermStatus = 'prompt',
  locationError,
  onToggleLocation,
  notifEnabled,
  onToggleNotif,
  bgSyncEnabled = true,
  onToggleBgSync,
  onRequestBatteryUnrestricted,
  themePref,
  onChangeTheme,
  deviceWallpaper,
  onChangeWallpaper,
  bgStyle,
  onChangeBgStyle,
  autoLockMins,
  onChangeAutoLockMins,
  onLock,
  onOpenChangePin,
  availableUpdate = null,
  onCheckUpdates,
  onOpenUpdateModal,
  onOpenArrangeTiles,
  onSwitchIdentity,
  onClose,
  haptic
}) {
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [profileUserDraft, setProfileUserDraft] = useState('');
  const [partnerUserDraft, setPartnerUserDraft] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckStatus, setUpdateCheckStatus] = useState('');
  const hapticsEnabled = useAppStore((s) => s.hapticsEnabled);
  const toggleHapticsEnabled = useAppStore((s) => s.toggleHapticsEnabled);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const perfTelemetry = useAppStore((s) => s.perfTelemetry);
  const [profileError, setProfileError] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [appearanceMsg, setAppearanceMsg] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricEnabled());
  const [bioBusy, setBioBusy] = useState(false);
  const [bioMsg, setBioMsg] = useState('');
  const [bgStatus, setBgStatus] = useState({
    running: false,
    enabled: true,
    ignoringBatteryOptimizations: true,
    native: false
  });
  const [bgBusy, setBgBusy] = useState(false);
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setBioEnabled(hasBiometricEnabled());
    setBioMsg('');
    isBiometricSupported()
      .then((ok) => {
        if (alive) setBioSupported(Boolean(ok));
      })
      .catch(() => {
        if (alive) setBioSupported(false);
      });
    getNativeBackgroundSyncStatus()
      .then((st) => {
        if (alive && st) setBgStatus(st);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, bgSyncEnabled]);

  const handleToggleBioSetting = async () => {
    if (bioBusy) return;
    haptic?.(8);
    setBioMsg('');
    if (bioEnabled) {
      disableBiometricLock();
      setBioEnabled(false);
      setBioMsg('Biometric unlock turned off');
      return;
    }
    setBioBusy(true);
    try {
      await enableBiometricLock();
      setBioEnabled(true);
      setBioMsg('Fingerprint / Face unlock enabled');
    } catch (err) {
      setBioMsg(err?.message || 'Could not enable biometric unlock on this device');
    } finally {
      setBioBusy(false);
    }
  };

  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = coupleState?.profiles?.[me] || {
    displayName: me === 'anuj' ? 'Anuj' : 'Anvesha',
    username: me === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov',
    avatarUrl: null
  };
  const partnerProfile = coupleState?.profiles?.[partnerKey] || {
    displayName: partnerKey === 'anuj' ? 'Anuj' : 'Anvesha',
    username: partnerKey === 'anuj' ? 'anuj_18nov' : 'anvesha_18nov',
    avatarUrl: null
  };
  const myDisplayName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (partnerKey === 'anuj' ? 'Anuj' : 'Anvesha');
  const activeWallpaper = deviceWallpaper || { id: BUILT_IN_WALLPAPERS[0].id };

  useEffect(() => {
    setProfileNameDraft(myProfile.displayName || '');
    setProfileUserDraft(myProfile.username || '');
  }, [me, myProfile.displayName, myProfile.username]);

  useEffect(() => {
    setPartnerUserDraft(partnerProfile.username || '');
  }, [partnerKey, partnerProfile.username]);

  const flashProfile = (text) => {
    setProfileMsg(text);
    setTimeout(() => setProfileMsg(''), 2200);
  };

  const flashAppearance = (text) => {
    setAppearanceMsg(text);
    setTimeout(() => setAppearanceMsg(''), 2000);
  };

  const uploadAvatarFile = async (file) => {
    if (!file) return;
    if (!isOnline) {
      onRequireInternet?.('upload and sync your profile photo');
      return;
    }
    haptic?.(10);
    setUploadingAvatar(true);
    try {
      const finalUrl = await prepareAvatarUploadUrl(file);
      await updatePartnerProfile(me, { avatarUrl: finalUrl });
      flashProfile('Photo saved');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveMyProfile = async (e) => {
    e.preventDefault();
    if (!isOnline) {
      onRequireInternet?.('sync your name and @username with your partner');
      return;
    }
    setProfileError('');
    const cleanName = profileNameDraft.trim() || (me === 'anuj' ? 'Anuj' : 'Anvesha');
    const cleanUser = normalizeUsername(profileUserDraft);
    if (cleanUser.length < 3) {
      setProfileError('Username needs at least 3 characters.');
      return;
    }
    if (cleanUser === normalizeUsername(partnerProfile.username)) {
      setProfileError(`@${cleanUser} is used by ${partnerName}.`);
      return;
    }
    haptic?.(8);
    flashProfile('Saved');
    await updatePartnerProfile(me, { displayName: cleanName, username: cleanUser });
  };

  const handleSharePartnerInvite = async () => {
    if (!isOnline) {
      onRequireInternet?.('send a partner invite');
      return;
    }
    setProfileError('');
    const cleanPartnerUser = normalizeUsername(partnerUserDraft || partnerProfile.username);
    if (cleanPartnerUser.length < 3) {
      setProfileError('Username needs at least 3 characters.');
      return;
    }
    if (cleanPartnerUser === normalizeUsername(myProfile.username)) {
      setProfileError(`Use a different @username from @${myProfile.username}.`);
      return;
    }
    haptic?.(10);
    if (cleanPartnerUser !== partnerProfile.username) {
      await updatePartnerProfile(partnerKey, { username: cleanPartnerUser });
    }
    const webInviteUrl =
      typeof window !== 'undefined' && window.location.protocol.startsWith('http')
        ? `${window.location.origin}/?u=${encodeURIComponent(cleanPartnerUser)}`
        : '';
    const message = webInviteUrl
      ? `Open Agnnu as @${cleanPartnerUser}: ${webInviteUrl}`
      : `Open Agnnu with our pairing code as @${cleanPartnerUser}.`;

    if (navigator.share) {
      try {
        await navigator.share({ title: `${partnerName}'s Invite`, text: message });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(message);
      flashProfile('Invite copied');
    } catch {
      flashProfile(`Share @${cleanPartnerUser}`);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/65 md:items-center md:p-4"
        >
          <motion.section
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36, mass: 0.85 }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 320 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 75 || info.velocity.y > 380) {
                haptic?.(6);
                onClose?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            aria-label="Settings"
            className="flex h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-strong)] bg-[var(--surface-card-strong)] text-[var(--text-primary)] shadow-[var(--shadow-strong)] md:h-auto md:max-h-[88dvh] md:rounded-[28px]"
          >
            {/* Draggable Header Bar */}
            <div
              onPointerDown={(e) => {
                if (e.target.closest('button')) return;
                dragControls.start(e);
              }}
              style={{ touchAction: 'none' }}
              className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-5 pt-2.5 pb-3.5 select-none"
            >
              <div className="mb-2.5 flex cursor-grab justify-center active:cursor-grabbing">
                <span className="h-1 w-11 rounded-full bg-[var(--text-muted)]/35" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-editorial m-0 text-[21px] font-medium italic text-[var(--text-primary)]">
                    Settings
                  </h2>
                  <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                    {myDisplayName} · @{myProfile.username}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(6);
                      onClose();
                      onSwitchIdentity?.();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 text-[11.5px] font-semibold text-[var(--text-primary)] active:scale-95 cursor-pointer"
                  >
                    <UserSwitch className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Switch</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Uncluttered Settings Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-4.5 py-4 pb-[calc(env(safe-area-inset-bottom,12px)+22px)]">
              {!isOnline && (
                <div
                  className="flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[11.5px] text-[var(--text-primary)]"
                  style={{
                    border: '1px solid rgba(224, 168, 101, 0.32)',
                    background: 'rgba(224, 168, 101, 0.1)'
                  }}
                >
                  <WifiSlash className="h-4 w-4 shrink-0 text-[var(--status-warning)]" weight="bold" />
                  <span>Offline mode · Local settings &amp; PIN active.</span>
                </div>
              )}

              {/* 1. Profile */}
              <div className="app-card relative overflow-hidden p-4">
                <CardArtwork src="/us-cards/hero.webp" opacity={0.18} />
                <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <SparkStar3D className="h-7 w-7 shrink-0" />
                    <h3 className="m-0 text-[13.5px] font-semibold">Profile</h3>
                  </div>
                  {profileMsg && <span className="text-[11px] font-medium text-[var(--accent)]">{profileMsg}</span>}
                </div>

                <div className="mb-3 flex items-center gap-3">
                  <AvatarChip
                    src={myProfile.avatarUrl}
                    name={myDisplayName}
                    size="h-12 w-12"
                    textSize="text-[17px]"
                    isPartner={me === 'anvesha'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-semibold">{myDisplayName}</div>
                    <div className="font-mono-num text-[11px] text-[var(--accent)]">@{myProfile.username}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => {
                        if (!isOnline) {
                          onRequireInternet?.('upload a new avatar photo');
                          return;
                        }
                        haptic?.(8);
                        setCamOpen(true);
                      }}
                      aria-label="Take avatar photo"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--accent)]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                    </button>
                    <label
                      onClick={(e) => {
                        if (!isOnline) {
                          e.preventDefault();
                          onRequireInternet?.('upload a gallery photo');
                        }
                      }}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[11px] font-medium"
                    >
                      {uploadingAvatar ? (
                        <CircleNotch className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Images className="h-3.5 w-3.5 text-[var(--accent)]" />
                      )}
                      <span>{uploadingAvatar ? 'Saving' : 'Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        disabled={uploadingAvatar}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          await uploadAvatarFile(file);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <form onSubmit={handleSaveMyProfile} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    type="text"
                    value={profileNameDraft}
                    onChange={(e) => setProfileNameDraft(e.target.value)}
                    placeholder="Name"
                    className="h-9 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[12px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                  />
                  <div className="relative min-w-0">
                    <At className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={profileUserDraft}
                      onChange={(e) => {
                        setProfileUserDraft(e.target.value);
                        setProfileError('');
                      }}
                      placeholder="username"
                      className="font-mono-num h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] pr-2.5 pl-7 text-[11.5px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 shrink-0 rounded-xl bg-[var(--accent)] px-3.5 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
                  >
                    Save
                  </button>
                </form>

                {profileError && <p className="m-0 mt-1.5 text-[11px] font-medium text-red-400">{profileError}</p>}
                </div>
              </div>

              {/* 2. Partner Pairing */}
              <div className="app-card relative overflow-hidden p-4">
                <CardArtwork src="/us-cards/whisper.webp" opacity={0.18} />
                <div className="relative z-10">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <LockHeart3D className="h-7 w-7 shrink-0" />
                    <h3 className="m-0 text-[13.5px] font-semibold">Partner pairing</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInvite((v) => !v)}
                    className="text-[11px] font-medium text-[var(--accent)]"
                  >
                    {showInvite ? 'Hide invite' : 'Invite link'}
                  </button>
                </div>

                <div className="app-well flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="font-mono-num text-[16px] font-bold tracking-[0.2em] text-[var(--text-primary)]">
                      {coupleState?.pairing?.code || '------'}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {coupleState?.pairing?.pairedAt
                        ? `Connected with ${partnerName}`
                        : coupleState?.pairing?.code
                          ? 'Share once with your partner'
                          : 'Generate a 6-character code'}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {coupleState?.pairing?.code && (
                      <button
                        type="button"
                        onClick={async () => {
                          haptic?.(6);
                          try {
                            await navigator.clipboard?.writeText(coupleState.pairing.code);
                            setCodeCopied(true);
                            setTimeout(() => setCodeCopied(false), 1800);
                          } catch {
                            // Ignore
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-[11px] font-medium"
                      >
                        {codeCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{codeCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={codeBusy}
                      onClick={async () => {
                        if (!isOnline) {
                          onRequireInternet?.('create a secret pairing code');
                          return;
                        }
                        haptic?.(8);
                        setCodeBusy(true);
                        try {
                          await createSecretPairingCode({ hostId: me, deviceId });
                          flashProfile('New code created');
                        } finally {
                          setCodeBusy(false);
                        }
                      }}
                      className="inline-flex h-8 items-center rounded-full bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                    >
                      {codeBusy ? 'Wait…' : 'New'}
                    </button>
                  </div>
                </div>

                {showInvite && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <At className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={partnerUserDraft}
                        onChange={(e) => {
                          setPartnerUserDraft(e.target.value);
                          setProfileError('');
                        }}
                        placeholder="partner_username"
                        className="font-mono-num h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] pr-2.5 pl-7 text-[11.5px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSharePartnerInvite}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)]"
                    >
                      <ShareNetwork className="h-3.5 w-3.5" weight="bold" />
                      <span>Share</span>
                    </button>
                  </div>
                )}
                </div>
              </div>

              {/* 3. Controls & Security (Clean Divided Rows) */}
              <div className="app-card relative overflow-hidden p-4">
                <CardArtwork src="/us-cards/alarm.webp" opacity={0.18} />
                <div className="relative z-10">
                <div className="mb-2 flex items-center gap-2.5">
                  <ShieldLock3D className="h-7 w-7 shrink-0" />
                  <h3 className="m-0 text-[13.5px] font-semibold">Privacy &amp; controls</h3>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <span className="text-[12.5px]">Notifications</span>
                    <button
                      type="button"
                      onClick={onToggleNotif}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                        notifEnabled
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                      }`}
                    >
                      {notifEnabled ? <Bell className="h-3.5 w-3.5" weight="fill" /> : <BellSlash className="h-3.5 w-3.5" />}
                      <span>{notifEnabled ? 'On' : 'Off'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <div className="text-[12.5px]">Live GPS distance</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        {locationPermStatus === 'granted'
                          ? sharingLocation
                            ? 'Starts automatically whenever Location is allowed'
                            : 'Paused on this device'
                          : 'Allow Location once to share automatically'}
                      </div>
                      {locationError && <div className="text-[10.5px] text-red-400">{locationError}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isOnline && !sharingLocation) {
                          onRequireInternet?.('share live GPS distance');
                          return;
                        }
                        onToggleLocation();
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        sharingLocation
                          ? 'bg-emerald-600 text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]'
                      }`}
                    >
                      <NavigationArrow className="h-3.5 w-3.5" weight={sharingLocation ? 'fill' : 'regular'} />
                      <span>
                        {locationPermStatus !== 'granted'
                          ? 'Allow GPS'
                          : sharingLocation
                            ? 'Auto · On'
                            : 'Paused'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12.5px]">Background activity &amp; live sync</div>
                        <div className="text-[10.5px] text-[var(--text-muted)]">
                          {bgStatus.native
                            ? bgSyncEnabled
                              ? bgStatus.running
                                ? 'Active · Live battery, charging & GPS sync'
                                : 'Enabled · Starts when awake'
                              : 'Paused on this device'
                            : bgSyncEnabled
                              ? 'Enabled · Syncs while app is open'
                              : 'Paused'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={bgBusy}
                        onClick={async () => {
                          haptic?.(8);
                          setBgBusy(true);
                          try {
                            const updated = await onToggleBgSync?.();
                            if (updated) setBgStatus(updated);
                          } finally {
                            setBgBusy(false);
                          }
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          bgSyncEnabled
                            ? 'bg-emerald-600 text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{bgBusy ? '…' : bgSyncEnabled ? 'Active · On' : 'Paused'}</span>
                      </button>
                    </div>

                    {bgStatus.native && !bgStatus.ignoringBatteryOptimizations && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px]">
                        <span className="text-[var(--text-primary)]">
                          Allow unrestricted battery so live GPS &amp; alerts never sleep
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = await onRequestBatteryUnrestricted?.();
                            if (next) setBgStatus(next);
                          }}
                          className="shrink-0 rounded-full bg-[var(--accent)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--accent-ink)] cursor-pointer"
                        >
                          Allow
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px]">Auto-lock</span>
                      <div className="grid grid-cols-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] p-0.5 text-[10.5px]">
                        {[
                          { mins: -1, label: 'Always' },
                          { mins: 1, label: '1m' },
                          { mins: 10, label: '10m' },
                          { mins: 0, label: 'Off' }
                        ].map((opt) => (
                          <button
                            key={opt.mins}
                            type="button"
                            onClick={() => {
                              haptic?.(5);
                              onChangeAutoLockMins?.(opt.mins);
                            }}
                            className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                              autoLockMins === opt.mins
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11.5px] text-[var(--text-muted)]">
                        {bioMsg || 'Biometric & PIN'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {onLock && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onLock();
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[11px] font-medium"
                          >
                            <LockSimple className="h-3 w-3" />
                            <span>Lock</span>
                          </button>
                        )}
                        {onOpenChangePin && (
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(6);
                              onOpenChangePin();
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 text-[11px] font-medium"
                          >
                            <Key className="h-3 w-3" />
                            <span>PIN</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!bioSupported || bioBusy}
                          onClick={handleToggleBioSetting}
                          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium disabled:opacity-45 ${
                            bioEnabled
                              ? 'border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[var(--accent)]'
                              : 'border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Fingerprint className="h-3 w-3" />
                          <span>{bioBusy ? '...' : bioEnabled ? 'Bio On' : 'Bio Off'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {onOpenArrangeTiles && (
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2.5">
                      <span className="text-[12.5px]">Rearrange Us cards</span>
                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(8);
                          onClose?.();
                          onOpenArrangeTiles?.();
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[11px] font-semibold text-[var(--accent)]"
                      >
                        <ArrowsDownUp className="h-3.5 w-3.5" weight="bold" />
                        <span>Customize</span>
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2.5">
                    <div>
                      <div className="text-[12.5px]">Haptic feedback</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        Tactile vibration for gestures &amp; celebrations
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !hapticsEnabled;
                        toggleHapticsEnabled(next);
                        if (next) haptic?.(8);
                      }}
                      className={`inline-flex h-8 items-center rounded-full px-3 text-[11px] font-semibold cursor-pointer ${
                        hapticsEnabled
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                      }`}
                    >
                      {hapticsEnabled ? 'Haptics On' : 'Haptics Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5">
                    <div>
                      <div className="font-mono-num text-[11.5px] font-medium">
                        v{CURRENT_APP_VERSION} (#{CURRENT_APP_BUILD}) · {syncStatus}
                      </div>
                      {perfTelemetry?.bootMs != null && (
                        <div className="font-mono-num text-[10px] text-[var(--text-muted)]">
                          Boot {perfTelemetry.bootMs}ms {perfTelemetry.workerActive ? '· Worker active' : ''}
                        </div>
                      )}
                      {isNativeAppPlatform() && updateCheckStatus && (
                        <div className="text-[10.5px] text-[var(--text-muted)]">{updateCheckStatus}</div>
                      )}
                    </div>

                    {isNativeAppPlatform() ? (
                      availableUpdate ? (
                        <button
                          type="button"
                          onClick={() => {
                            haptic?.(8);
                            onClose?.();
                            onOpenUpdateModal?.();
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--accent-ink)]"
                        >
                          <Sparkle className="h-3.5 w-3.5" weight="fill" />
                          <span>Update</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={checkingUpdate}
                          onClick={async () => {
                            if (!isOnline) {
                              onRequireInternet?.('check for updates');
                              return;
                            }
                            haptic?.(6);
                            setCheckingUpdate(true);
                            setUpdateCheckStatus('Checking…');
                            try {
                              const res = await onCheckUpdates?.();
                              setUpdateCheckStatus(res?.available ? 'Update ready!' : 'Up to date');
                              if (res?.available) onClose?.();
                            } finally {
                              setCheckingUpdate(false);
                            }
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[11px] font-medium"
                        >
                          <ArrowsClockwise className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                          <span>Check updates</span>
                        </button>
                      )
                    ) : (
                      <span className="rounded-full bg-[var(--input-bg)] px-2.5 py-0.5 text-[10.5px] text-[var(--text-muted)]">
                        Web
                      </span>
                    )}
                  </div>
                </div>
                </div>
              </div>

              {/* 4. Theme & Non-Personal Backdrops */}
              <div className="app-card relative overflow-hidden p-4">
                <CardArtwork src="/us-cards/mood.webp" opacity={0.18} />
                <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Palette3D className="h-7 w-7 shrink-0" />
                    <h3 className="m-0 text-[13.5px] font-semibold">Appearance</h3>
                  </div>
                  {appearanceMsg && <span className="text-[11px] font-medium text-[var(--accent)]">{appearanceMsg}</span>}
                </div>

                <div
                  className="grid grid-cols-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1"
                  role="group"
                  aria-label="App theme"
                >
                  {THEME_OPTIONS.map((opt) => {
                    const active = themePref === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          onChangeTheme(opt.id);
                        }}
                        className={`h-8 rounded-lg px-1 text-[11.5px] font-medium whitespace-nowrap transition-all ${
                          active
                            ? 'bg-[var(--accent)] font-semibold text-[var(--accent-ink)] shadow-sm'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[var(--text-muted)]">Backdrop blur</span>
                  <div className="grid grid-cols-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] p-0.5 text-[10.5px]">
                    {[
                      { id: 'crisp', label: 'Crisp' },
                      { id: 'soft', label: 'Soft' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptic?.(5);
                          onChangeBgStyle?.(opt.id);
                        }}
                        className={`rounded-md px-2.5 py-0.5 font-medium transition-colors ${
                          bgStyle === opt.id ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2">
                  {BUILT_IN_WALLPAPERS.map((wp) => {
                    const isSelected = activeWallpaper.id === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          haptic?.(8);
                          onChangeWallpaper?.({ id: wp.id, customUrl: null });
                          flashAppearance(wp.name);
                        }}
                        className={`relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl p-1.5 text-left transition-transform active:scale-95 ${
                          isSelected
                            ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-transparent'
                            : 'border border-[var(--border-subtle)]'
                        }`}
                        style={{ background: wp.preview }}
                      >
                        {wp.imageUrl && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/65 to-transparent" />
                        )}
                        {isSelected && (
                          <CheckCircle
                            className="absolute top-1.5 right-1.5 h-3.5 w-3.5 text-white drop-shadow"
                            weight="fill"
                          />
                        )}
                        <span
                          className={`relative truncate text-[9.5px] font-semibold leading-tight ${
                            wp.isDark || wp.imageUrl ? 'text-white/95 drop-shadow-sm' : 'text-[#2b141b]/85'
                          }`}
                        >
                          {wp.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                </div>
              </div>
            </div>

            {camOpen && (
              <Suspense fallback={null}>
                <CameraCaptureModal
                  open={camOpen}
                  title="Click profile photo"
                  onClose={() => setCamOpen(false)}
                  onCapture={uploadAvatarFile}
                  haptic={haptic}
                />
              </Suspense>
            )}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
