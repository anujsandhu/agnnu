import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  WifiSlash,
  X
} from '@phosphor-icons/react';
import {
  BUILT_IN_WALLPAPERS,
  THEME_OPTIONS
} from '../data/themesAndWallpapers.js';
import { getCloudinaryInfo, isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import {
  createSecretPairingCode,
  getFirebaseProjectId,
  normalizeUsername,
  subscribeFirestoreStatus,
  updatePartnerProfile
} from '../services/firestore.js';
import {
  disableBiometricLock,
  enableBiometricLock,
  hasBiometricEnabled,
  isBiometricSupported
} from '../utils/appLock.js';
import { CURRENT_APP_BUILD, CURRENT_APP_VERSION, isNativeAppPlatform } from '../utils/appUpdater.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import AvatarChip from './AvatarChip.jsx';
import CameraCaptureModal from './CameraCaptureModal.jsx';

async function prepareUploadUrl(file, { maxDim, quality, label }) {
  const { src: localDataUrl } = await compressImageForCache(file, { maxDim, quality });
  if (!isCloudinaryConfigured()) return localDataUrl;
  try {
    const uploaded = await uploadToCloudinary(localDataUrl);
    return uploaded.secureUrl || localDataUrl;
  } catch (err) {
    console.warn(`${label} upload failed, keeping local image:`, err);
    return localDataUrl;
  }
}

export default function ProfileSettingsView({
  open,
  me,
  deviceId = '',
  coupleState,
  portraits = [],
  isOnline = true,
  onRequireInternet,
  sharingLocation,
  locationError,
  onToggleLocation,
  notifEnabled,
  onToggleNotif,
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
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckStatus, setUpdateCheckStatus] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [appearanceMsg, setAppearanceMsg] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingWallpaper, setUploadingWallpaper] = useState(false);
  const [camTarget, setCamTarget] = useState(null); // 'avatar' | 'wallpaper' | null
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [cloudStatus, setCloudStatus] = useState({ status: 'connecting', error: '' });
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricEnabled());
  const [bioBusy, setBioBusy] = useState(false);
  const [bioMsg, setBioMsg] = useState('');
  const cloudinaryInfo = getCloudinaryInfo();
  const firebaseProjectId = getFirebaseProjectId();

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
    return () => {
      alive = false;
    };
  }, [open]);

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

  useEffect(() => subscribeFirestoreStatus(setCloudStatus), []);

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

  const activeWallpaper = deviceWallpaper || { id: BUILT_IN_WALLPAPERS[0].id, customUrl: null };
  const safeCustomWallpaperUrl = sanitizeImageUrl(activeWallpaper.customUrl);
  const customAlbumPhotos = useMemo(() => portraits.filter((p) => p.isCustom).slice(0, 6), [portraits]);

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
      const finalUrl = await prepareUploadUrl(file, { maxDim: 720, quality: 0.9, label: 'Avatar' });
      await updatePartnerProfile(me, { avatarUrl: finalUrl });
      flashProfile('Photo saved');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const uploadWallpaperFile = async (file) => {
    if (!file) return;
    if (!isOnline) {
      onRequireInternet?.('upload custom cloud wallpapers');
      return;
    }
    haptic?.(10);
    setUploadingWallpaper(true);
    try {
      const finalUrl = await prepareUploadUrl(file, { maxDim: 2048, quality: 0.92, label: 'Wallpaper' });
      onChangeWallpaper?.({ id: 'custom', customUrl: finalUrl });
      flashAppearance('Updated on device');
    } finally {
      setUploadingWallpaper(false);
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
      setProfileError('Username needs at least 3 letters/numbers.');
      return;
    }
    if (cleanUser === normalizeUsername(partnerProfile.username)) {
      setProfileError(`@${cleanUser} is already taken by ${partnerName}.`);
      return;
    }
    haptic?.(8);
    flashProfile('Profile saved');
    await updatePartnerProfile(me, { displayName: cleanName, username: cleanUser });
  };

  const handleSharePartnerInvite = async () => {
    if (!isOnline) {
      onRequireInternet?.('send or update a partner invite');
      return;
    }
    setProfileError('');
    const cleanPartnerUser = normalizeUsername(partnerUserDraft || partnerProfile.username);
    if (cleanPartnerUser.length < 3) {
      setProfileError('Invite @username needs at least 3 letters/numbers.');
      return;
    }
    if (cleanPartnerUser === normalizeUsername(myProfile.username)) {
      setProfileError(`Invite @username must be different from yours (@${myProfile.username}).`);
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
      ? `Open our private app with your username @${cleanPartnerUser} (PIN: 1225): ${webInviteUrl}`
      : `Open our app and enter your unique username @${cleanPartnerUser} (PIN: 1225). You can change your username & photo anytime in Profile Settings.`;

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
      flashProfile(`Invite for @${cleanPartnerUser} copied`);
    } catch {
      flashProfile(`Send @${cleanPartnerUser} to ${partnerName}`);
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
            onClick={(e) => e.stopPropagation()}
            aria-label="Profile & System Settings"
            className="flex h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-strong)] bg-[var(--surface-card-strong)] text-[var(--text-primary)] shadow-[var(--shadow-strong)] md:h-auto md:max-h-[88dvh] md:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4.5 pt-3.5 pb-3">
              <div className="min-w-0">
                <h2 className="font-editorial m-0 text-[21px] font-medium italic text-[var(--text-primary)]">
                  Profile &amp; Settings
                </h2>
                <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                  Saved on {myDisplayName}&apos;s device · @{myProfile.username}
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 text-[11.5px] font-semibold text-[var(--text-primary)] active:scale-95"
                >
                  <UserSwitch className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Switch</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close profile and settings"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-muted)] active:scale-95"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Settings Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-4.5 py-4 pb-[calc(env(safe-area-inset-bottom,12px)+18px)]">
              {!isOnline && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3 text-[11.5px] leading-snug text-[var(--text-primary)]">
                  <WifiSlash className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" weight="bold" />
                  <div>
                    <span className="font-semibold">Offline mode:</span> Theme, preset wallpapers, notifications &amp; PIN lock work offline. You have to turn on your internet for Profile sync, Secret Code, GPS, and cloud photos.
                  </div>
                </div>
              )}

              {/* Profile Photo, Name & @username */}
              <div className="app-card p-4.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="m-0 text-[13.5px] font-semibold">Profile &amp; @username</h3>
                  {profileMsg && <span className="text-[11px] font-medium text-[var(--accent)]">{profileMsg}</span>}
                </div>

                <div className="mb-3.5 flex items-center gap-3">
                  <AvatarChip
                    src={myProfile.avatarUrl}
                    name={myDisplayName}
                    size="h-14 w-14"
                    textSize="text-[20px]"
                    isPartner={me === 'anvesha'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold">{myDisplayName}</div>
                    <div className="font-mono-num text-[11.5px] text-[var(--accent)]">@{myProfile.username}</div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => {
                          if (!isOnline) {
                            onRequireInternet?.('upload and sync a new avatar photo');
                            return;
                          }
                          haptic?.(8);
                          setCamTarget('avatar');
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[10.5px] font-medium"
                      >
                        <Camera className="h-3 w-3 text-[var(--accent)]" />
                        <span>Click photo</span>
                      </button>
                      <label
                        onClick={(e) => {
                          if (!isOnline) {
                            e.preventDefault();
                            onRequireInternet?.('upload a gallery avatar photo');
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[10.5px] font-medium"
                      >
                        {uploadingAvatar ? (
                          <CircleNotch className="h-3 w-3 animate-spin" />
                        ) : (
                          <Images className="h-3 w-3 text-[var(--accent)]" />
                        )}
                        <span>{uploadingAvatar ? 'Saving…' : 'Gallery'}</span>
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
                </div>

                <form onSubmit={handleSaveMyProfile} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={profileNameDraft}
                      onChange={(e) => setProfileNameDraft(e.target.value)}
                      placeholder="Your name"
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
                  </div>

                  {profileError && <p className="m-0 text-[11px] font-medium text-red-400">{profileError}</p>}

                  <button
                    type="submit"
                    className="flex h-8 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[11.5px] font-semibold active:scale-[0.985]"
                  >
                    Save my profile
                  </button>
                </form>

                {/* Real-Time One-Time Secret Code */}
                <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
                      <Key className="h-3.5 w-3.5 text-[var(--accent)]" weight="duotone" />
                      <span>Real-time secret code</span>
                    </div>
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      Entered once per device
                    </span>
                  </div>

                  <div className="app-well flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="font-mono-num text-[16px] font-bold tracking-[0.2em] text-[var(--text-primary)]">
                        {coupleState?.pairing?.code || 'Not set'}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {coupleState?.pairing?.pairedAt
                          ? 'Paired & saved · live synced'
                          : coupleState?.pairing?.code
                            ? 'Live · Share once with partner'
                            : 'Tap New code to generate'}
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
                              // Ignore clipboard restrictions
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
                            onRequireInternet?.('generate a new secret pairing code');
                            return;
                          }
                          haptic?.(8);
                          setCodeBusy(true);
                          try {
                            await createSecretPairingCode({ hostId: me, deviceId });
                            flashProfile('New secret code created');
                          } finally {
                            setCodeBusy(false);
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent)] px-3 text-[11px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                      >
                        {codeBusy ? 'Wait…' : 'New code'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Partner Invite */}
                <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="mb-2 flex items-center gap-2">
                    <AvatarChip
                      src={partnerProfile.avatarUrl}
                      name={partnerName}
                      size="h-6 w-6"
                      textSize="text-[10px]"
                      isPartner={partnerKey === 'anvesha'}
                    />
                    <span className="text-[11.5px] font-medium">Invite {partnerName} with @username</span>
                  </div>
                  <div className="flex items-center gap-2">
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
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
                    >
                      <ShareNetwork className="h-3.5 w-3.5" weight="bold" />
                      <span>Send invite</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* System Settings */}
              <div className="app-card p-4.5">
                <h3 className="m-0 mb-3 text-[14.5px] font-semibold">System settings</h3>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-[var(--text-primary)]">Notifications &amp; alerts</span>
                    <button
                      type="button"
                      onClick={onToggleNotif}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${notifEnabled
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                        }`}
                    >
                      {notifEnabled ? <Bell className="h-3.5 w-3.5" weight="fill" /> : <BellSlash className="h-3.5 w-3.5" />}
                      <span>{notifEnabled ? 'On' : 'Off'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12px] text-[var(--text-primary)]">Share GPS distance</div>
                      {locationError && <div className="text-[10.5px] text-red-400">{locationError}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isOnline && !sharingLocation) {
                          onRequireInternet?.('share live GPS distance with your partner');
                          return;
                        }
                        onToggleLocation();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${sharingLocation
                        ? 'bg-emerald-600 text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-primary)]'
                        }`}
                    >
                      <NavigationArrow className="h-3.5 w-3.5" weight={sharingLocation ? 'fill' : 'regular'} />
                      <span>{sharingLocation ? 'Sharing' : 'Off'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] text-[var(--text-primary)]">Auto-lock timer</span>
                      {onLock && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onLock();
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <LockSimple className="h-3 w-3" />
                          <span>Lock now</span>
                        </button>
                      )}
                    </div>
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
                          className={`rounded-md px-1.5 py-0.5 font-medium transition-colors ${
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

                  {/* Biometric & PIN Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-primary)]">
                        <Fingerprint className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>Fingerprint / Biometric lock</span>
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        {bioSupported
                          ? bioEnabled
                            ? 'Prompt biometrics automatically on lock'
                            : 'Tap to unlock with device fingerprint or face'
                          : 'Set up phone screen lock / fingerprint to enable'}
                      </div>
                      {bioMsg && (
                        <div className="mt-0.5 text-[10.5px] text-[var(--accent)]">{bioMsg}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onOpenChangePin && (
                        <button
                          type="button"
                          onClick={() => {
                            haptic?.(6);
                            onOpenChangePin();
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]/40"
                        >
                          <Key className="h-3 w-3" />
                          <span>Change PIN</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!bioSupported || bioBusy}
                        onClick={handleToggleBioSetting}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-45 ${
                          bioEnabled
                            ? 'border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--input-bg)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Fingerprint className="h-3 w-3" />
                        <span>{bioBusy ? '...' : bioEnabled ? 'On' : 'Off'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Rearrange Us Tiles (Inside Settings, Not in Navbar) */}
                  {onOpenArrangeTiles && (
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <div>
                        <div className="text-[12px] font-medium text-[var(--text-primary)]">
                          Rearrange Us tiles
                        </div>
                        <div className="text-[10.5px] text-[var(--text-muted)]">
                          Drag &amp; drop to reorder your Us cards
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(8);
                          onClose?.();
                          onOpenArrangeTiles?.();
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[11.5px] font-semibold text-[var(--accent)] active:scale-95"
                      >
                        <ArrowsDownUp className="h-3.5 w-3.5" weight="bold" />
                        <span>Drag &amp; move</span>
                      </button>
                    </div>
                  )}

                  {/* App Version & Play Store Updates (Native App Only) */}
                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12.5px] font-medium text-[var(--text-primary)]">
                          App version
                        </div>
                        <div className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
                          Installed v{CURRENT_APP_VERSION} (#{CURRENT_APP_BUILD}) · Old versions supported
                        </div>
                      </div>
                      {!isNativeAppPlatform() && (
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                          Web
                        </span>
                      )}
                    </div>

                    {isNativeAppPlatform() && (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {availableUpdate
                            ? `Update ${availableUpdate.version ? `v${availableUpdate.version}` : 'ready'} on Play Store`
                            : updateCheckStatus || 'Managed by Google Play'}
                        </span>

                        {availableUpdate ? (
                          <button
                            type="button"
                            onClick={() => {
                              haptic?.(8);
                              onClose?.();
                              onOpenUpdateModal?.();
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-ink)] active:scale-95"
                          >
                            <Sparkle className="h-3.5 w-3.5" weight="fill" />
                            <span>Update available</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={checkingUpdate}
                            onClick={async () => {
                              if (!isOnline) {
                                onRequireInternet?.('check for Google Play updates');
                                return;
                              }
                              haptic?.(6);
                              setCheckingUpdate(true);
                              setUpdateCheckStatus('Checking…');
                              try {
                                const res = await onCheckUpdates?.();
                                if (res?.available) {
                                  setUpdateCheckStatus('Update available!');
                                  onClose?.();
                                } else {
                                  setUpdateCheckStatus(`Up to date (v${CURRENT_APP_VERSION})`);
                                }
                              } finally {
                                setCheckingUpdate(false);
                              }
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-[11.5px] font-medium text-[var(--text-primary)] active:scale-95 disabled:opacity-60"
                          >
                            <ArrowsClockwise className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                            <span>{checkingUpdate ? 'Checking…' : 'Check updates'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Live Cloud & Media Status */}
                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    <div className="mb-1.5 text-[12px] font-medium text-[var(--text-primary)]">
                      Cloud &amp; media status
                    </div>
                    <div className="app-well space-y-1.5 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-muted)]">
                          Firestore{firebaseProjectId ? ` (${firebaseProjectId})` : ''}
                        </span>
                        <span
                          className={`font-semibold ${cloudStatus.status === 'connected'
                            ? 'text-emerald-500'
                            : cloudStatus.status === 'error'
                              ? 'text-amber-500'
                              : 'text-[var(--accent)]'
                            }`}
                        >
                          {cloudStatus.status === 'connected'
                            ? 'Connected'
                            : cloudStatus.status === 'error'
                              ? `Error: ${cloudStatus.error}`
                              : cloudStatus.status === 'connecting'
                                ? 'Connecting…'
                                : 'Local mode'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-muted)]">
                          Cloudinary{cloudinaryInfo.cloudName ? ` (${cloudinaryInfo.cloudName})` : ''}
                        </span>
                        <span
                          className={`font-semibold ${cloudinaryInfo.configured ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                            }`}
                        >
                          {cloudinaryInfo.configured
                            ? `Ready · ${cloudinaryInfo.preset}`
                            : 'Inline fallback'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Per-Device Appearance & Wallpapers */}
              <div className="app-card p-4.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="m-0 text-[14.5px] font-semibold">Theme &amp; wallpaper</h3>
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
                        className={`h-8 rounded-lg px-1 text-[11.5px] font-medium whitespace-nowrap transition-all ${active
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
                  <p className="m-0 text-[11px] text-[var(--text-muted)]">Background style</p>
                  <div className="grid grid-cols-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] p-0.5 text-[10.5px]">
                    {[
                      { id: 'crisp', label: 'Crisp' },
                      { id: 'soft', label: 'Soft blur' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          haptic?.(5);
                          onChangeBgStyle?.(opt.id);
                        }}
                        className={`rounded-md px-2 py-0.5 font-medium transition-colors ${bgStyle === opt.id
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'text-[var(--text-muted)]'
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2">
                  {BUILT_IN_WALLPAPERS.map((wp) => {
                    const isSelected = activeWallpaper.id === wp.id && !safeCustomWallpaperUrl;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          haptic?.(8);
                          onChangeWallpaper?.({ id: wp.id, customUrl: null });
                          flashAppearance(wp.name);
                        }}
                        className={`relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl p-1.5 text-left transition-transform active:scale-95 ${isSelected
                          ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-transparent'
                          : 'border border-[var(--border-subtle)]'
                          }`}
                        style={{ background: wp.preview }}
                      >
                        {wp.imageUrl && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/65 to-transparent" />
                        )}
                        {isSelected && (
                          <CheckCircle
                            className="absolute top-1.5 right-1.5 h-3.5 w-3.5 text-white drop-shadow"
                            weight="fill"
                          />
                        )}
                        <span
                          className={`relative truncate text-[9.5px] font-semibold leading-tight ${wp.isDark || wp.imageUrl ? 'text-white/95 drop-shadow-sm' : 'text-[#2b141b]/85'
                            }`}
                        >
                          {wp.name}
                        </span>
                      </button>
                    );
                  })}

                  {customAlbumPhotos.map((photo) => {
                    const safeSrc = sanitizeImageUrl(photo.src);
                    if (!safeSrc) return null;
                    const isSelected = safeCustomWallpaperUrl === safeSrc;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => {
                          haptic?.(6);
                          onChangeWallpaper?.({ id: 'custom', customUrl: safeSrc });
                          flashAppearance('Updated on device');
                        }}
                        className={`relative flex aspect-[4/3] overflow-hidden rounded-xl transition-transform active:scale-95 ${isSelected
                          ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-transparent'
                          : 'border border-[var(--border-subtle)]'
                          }`}
                      >
                        <img src={safeSrc} alt={photo.label || 'Album photo'} className="h-full w-full object-cover" />
                        {isSelected && (
                          <CheckCircle
                            className="absolute top-1.5 right-1.5 h-3.5 w-3.5 text-white drop-shadow"
                            weight="fill"
                          />
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={uploadingWallpaper}
                    onClick={() => {
                      if (!isOnline) {
                        onRequireInternet?.('upload a camera photo as cloud wallpaper');
                        return;
                      }
                      haptic?.(8);
                      setCamTarget('wallpaper');
                    }}
                    className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] p-1 text-center active:scale-95 disabled:opacity-45"
                  >
                    <Camera className="h-4 w-4 text-[var(--accent)]" weight="duotone" />
                    <span className="text-[9.5px] font-medium">Camera</span>
                  </button>

                  <label
                    onClick={(e) => {
                      if (!isOnline) {
                        e.preventDefault();
                        onRequireInternet?.('upload a gallery photo as cloud wallpaper');
                      }
                    }}
                    className={`relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--input-bg)] p-1 text-center ${safeCustomWallpaperUrl && !customAlbumPhotos.some((p) => sanitizeImageUrl(p.src) === safeCustomWallpaperUrl)
                      ? 'ring-2 ring-[var(--accent)]'
                      : ''
                      }`}
                  >
                    {uploadingWallpaper ? (
                      <CircleNotch className="h-4 w-4 animate-spin text-[var(--accent)]" />
                    ) : (
                      <Images className="h-4 w-4 text-[var(--accent)]" weight="duotone" />
                    )}
                    <span className="text-[9.5px] font-medium">{uploadingWallpaper ? 'Saving…' : 'Gallery'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={uploadingWallpaper}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        await uploadWallpaperFile(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <CameraCaptureModal
              open={Boolean(camTarget)}
              title={camTarget === 'avatar' ? 'Click profile photo' : 'Wallpaper camera'}
              onClose={() => setCamTarget(null)}
              onCapture={(file) =>
                camTarget === 'avatar' ? uploadAvatarFile(file) : uploadWallpaperFile(file)
              }
              haptic={haptic}
            />
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
