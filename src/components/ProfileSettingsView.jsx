import './editorial.css';
import './settings.css';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useSectionSwipe } from './gestures/GesturePrimitives.jsx';
import { BottomSheet } from './ui/BottomSheet';
import {
  ArrowsClockwise,
  Camera,
  Check,
  CircleNotch,
  Copy,
  Fingerprint,
  Images,
  Key,
  LockSimple,
  ShareNetwork,
  UserSwitch,
  WifiSlash,
  X
} from '@phosphor-icons/react';
import {
  BUILT_IN_WALLPAPERS,
  THEME_OPTIONS
} from '../data/themesAndWallpapers.js';
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { buildProfileInviteUrl } from '../services/appApi.js';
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
import { SyncEngine } from '../services/offline/SyncEngine.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import { getNativeBackgroundSyncStatus } from '../utils/notifications.js';
import AvatarChip from './AvatarChip.jsx';
import SettingsIcon from './SettingsIcon.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';

const CameraCaptureModal = lazy(() => import('./CameraCaptureModal.jsx'));

const SETTINGS_SECTIONS = [
  { id: 'account', label: 'Account', icon: 'account' },
  { id: 'appearance', label: 'Appearance', icon: 'appearance' },
  { id: 'device', label: 'Device', icon: 'settings' }
];

const AUTO_LOCK_OPTIONS = [
  { mins: -1, label: 'Always' },
  { mins: 1, label: '1 min' },
  { mins: 10, label: '10 min' },
  { mins: 0, label: 'Off' }
];

function SettingsCard({ title, icon, action, notificationAnchor, children }) {
  return (
    <section className="settings-card" data-notification-anchor={notificationAnchor}>
      <header className="settings-card-header">
        <SettingsIcon name={icon} />
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

function SettingsRow({ icon, label, description, children }) {
  return (
    <div className="settings-row">
      <SettingsIcon name={icon} />
      <div className="settings-row-copy">
        <span>{label}</span>
        {description && <small>{description}</small>}
      </div>
      {children}
    </div>
  );
}

function SettingsToggle({ label, enabled, onClick, toggleRef, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={enabled} aria-label={label} ref={toggleRef}
      className="settings-toggle" onClick={onClick} disabled={disabled}>
      <span aria-hidden="true" />
    </button>
  );
}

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
  initialSection,
  notificationFocus,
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
  const syncError = useAppStore((s) => s.lastError);
  const pendingActions = useAppStore((s) => s.pendingActionsCount);
  const perfTelemetry = useAppStore((s) => s.perfTelemetry);
  const [profileError, setProfileError] = useState('');
  const [inviteError, setInviteError] = useState('');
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
  const [section, setSection] = useState('account');
  const notificationToggleRef = useRef(null);
  const closeRef = useRef(null);
  const bodyRef = useRef(null);
  const focusNotifications = useRef(false);
  const settingsNotice = open && ['settings', 'update'].includes(notificationFocus?.target) ? notificationFocus : null;
  useNotificationHighlight(settingsNotice, settingsNotice?.target, bodyRef);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const openNotifications = initialSection === 'notifications';
    focusNotifications.current = openNotifications;
    setSection(openNotifications || initialSection === 'device' ? 'device' : 'account');
    bodyRef.current?.scrollTo(0, 0);
    const frame = requestAnimationFrame(() => {
      if (!openNotifications) closeRef.current?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open, initialSection]);

  useEffect(() => {
    if (!open || section !== 'device' || !focusNotifications.current) return;
    focusNotifications.current = false;
    notificationToggleRef.current?.focus({ preventScroll: true });
  }, [open, section, initialSection]);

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
    setInviteError('');
    const cleanPartnerUser = normalizeUsername(partnerUserDraft || partnerProfile.username);
    if (cleanPartnerUser.length < 3) {
      setInviteError('Username needs at least 3 characters.');
      return;
    }
    if (cleanPartnerUser === normalizeUsername(myProfile.username)) {
      setInviteError(`Use a different @username from @${myProfile.username}.`);
      return;
    }
    haptic?.(10);
    if (cleanPartnerUser !== partnerProfile.username) {
      await updatePartnerProfile(partnerKey, { username: cleanPartnerUser });
    }
    const message = `Open Agnnu as @${cleanPartnerUser}: ${buildProfileInviteUrl(cleanPartnerUser)}`;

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

  const handleCopyCode = async () => {
    haptic?.(6);
    try {
      await navigator.clipboard.writeText(coupleState.pairing.code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      flashProfile('Could not copy the code');
    }
  };

  const handleNewCode = async () => {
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
  };

  const handleBackgroundSync = async () => {
    haptic?.(8);
    setBgBusy(true);
    try {
      const updated = await onToggleBgSync?.();
      if (updated) setBgStatus(updated);
    } finally {
      setBgBusy(false);
    }
  };

  const handleUpdateCheck = async () => {
    if (!isOnline) {
      onRequireInternet?.('check for updates');
      return;
    }
    haptic?.(6);
    setCheckingUpdate(true);
    setUpdateCheckStatus('Checking…');
    try {
      const result = await onCheckUpdates?.();
      setUpdateCheckStatus(result?.available ? 'Update ready' : 'Up to date');
      if (result?.available) onClose?.();
    } finally {
      setCheckingUpdate(false);
    }
  };

  const selectSection = (id) => {
    haptic?.(5);
    setSection(id);
    bodyRef.current?.scrollTo(0, 0);
  };
  const sectionSwipe = useSectionSwipe((direction) => {
    const index = SETTINGS_SECTIONS.findIndex(({ id }) => id === section);
    const next = SETTINGS_SECTIONS[index + direction];
    if (!camOpen && next) selectSection(next.id);
  });

  const pairing = coupleState?.pairing;
  const isNative = isNativeAppPlatform();

  return (
    <>
      <BottomSheet
        open={open}
        portal={false}
        label="Settings"
        layer={40}
        className="settings-experience"
        bodyClassName="settings-body"
        bodyRef={bodyRef}
        bodyGestures={sectionSwipe}
        manageFocus={false}
        onBack={false}
        onClose={onClose}
        onDragClose={() => {
          haptic?.(6);
          onClose?.();
        }}
        header={(
          <header className="settings-header">
            <div className="settings-title-row">
              <SettingsIcon name="settings" />
              <h2>Settings</h2>
              <button type="button" ref={closeRef} aria-label="Close settings" className="tray-close" onClick={() => {
                haptic?.(6);
                onClose?.();
              }}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <nav className="settings-section-nav" aria-label="Settings sections">
              {SETTINGS_SECTIONS.map(({ id, label, icon }) => (
                <button key={id} type="button" aria-pressed={id === section} onClick={() => selectSection(id)}>
                  <SettingsIcon name={icon} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </header>
        )}
      >
        {!isOnline && (
          <div className="settings-offline" role="status">
            <WifiSlash size={17} aria-hidden="true" />
            <span>Offline. Device settings are available.</span>
          </div>
        )}

        {section === 'account' && (
          <>
            <div className="settings-card settings-account-hero">
              <CardArtwork src="/us-cards/editorial-sky.webp" opacity={0.5} />
              <div className="settings-account-summary">
                <AvatarChip src={myProfile.avatarUrl} name={myDisplayName} size="size-14"
                  textSize="text-lg" isPartner={me === 'anvesha'} />
                <div className="settings-account-name">
                  <strong>{myDisplayName}</strong>
                  {myProfile.username && <span>@{myProfile.username}</span>}
                </div>
                <button type="button" className="settings-action" aria-label="Switch profile" onClick={() => {
                  haptic?.(6);
                  onClose?.();
                  onSwitchIdentity?.();
                }}>
                  <UserSwitch size={16} aria-hidden="true" /> Switch
                </button>
              </div>
            </div>

            <SettingsCard title="Edit profile" icon="account"
              action={profileMsg && <span role="status" className="settings-feedback">{profileMsg}</span>}>
              <form onSubmit={handleSaveMyProfile} className="settings-form">
                <div className="settings-form-fields">
                  <label>Display name
                    <input type="text" value={profileNameDraft} onChange={(event) => setProfileNameDraft(event.target.value)}
                      placeholder="Name" />
                  </label>
                  <label>Username
                    <input type="text" value={profileUserDraft} autoCapitalize="none" spellCheck={false}
                      onChange={(event) => {
                        setProfileUserDraft(event.target.value);
                        setProfileError('');
                      }} placeholder="Username" />
                  </label>
                </div>
                {profileError && <p role="alert" className="settings-error">{profileError}</p>}
                <div className="settings-form-actions">
                  <div className="settings-inline-actions" role="group" aria-label="Profile photo">
                    <button type="button" className="settings-action" disabled={uploadingAvatar} onClick={() => {
                      if (!isOnline) {
                        onRequireInternet?.('upload a new avatar photo');
                        return;
                      }
                      haptic?.(8);
                      setCamOpen(true);
                    }} aria-label="Take avatar photo">
                      <Camera size={16} aria-hidden="true" /> Camera
                    </button>
                    <label className="settings-action settings-file-button" onClick={(event) => {
                      if (!isOnline) {
                        event.preventDefault();
                        onRequireInternet?.('upload a gallery photo');
                      }
                    }}>
                      {uploadingAvatar ? <CircleNotch size={16} className="animate-spin" /> : <Images size={16} aria-hidden="true" />}
                      {uploadingAvatar ? 'Saving…' : 'Gallery'}
                      <input type="file" accept="image/*" aria-label="Choose profile photo" disabled={uploadingAvatar}
                        onChange={async (event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          await uploadAvatarFile(file);
                        }} />
                    </label>
                  </div>
                  <button type="submit" className="settings-action settings-primary">Save profile</button>
                </div>
              </form>
            </SettingsCard>

            <SettingsCard title="Partner pairing" icon="pairing" action={
              <button type="button" className="settings-action" aria-expanded={showInvite} onClick={() => setShowInvite((value) => !value)}>
                {showInvite ? 'Hide invite' : 'Invite link'}
              </button>
            }>
              <div className="settings-pairing-code">
                <div>
                  {pairing?.code && <strong className="font-mono-num">{pairing.code}</strong>}
                  <p>{pairing?.pairedAt ? `Connected with ${partnerName}` : pairing?.code ? 'Share this code with your partner' : 'No pairing code yet'}</p>
                </div>
                <div className="settings-inline-actions">
                  {pairing?.code && (
                    <button type="button" className="settings-action" onClick={handleCopyCode}>
                      {codeCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      {codeCopied ? 'Copied' : 'Copy'}
                    </button>
                  )}
                  <button type="button" className="settings-action settings-primary" disabled={codeBusy} onClick={handleNewCode}>
                    {codeBusy ? 'Creating…' : 'New code'}
                  </button>
                </div>
              </div>
              {showInvite && (
                <>
                  <div className="settings-invite">
                    <label>Partner username
                      <input type="text" value={partnerUserDraft} autoCapitalize="none" spellCheck={false}
                        onChange={(event) => {
                          setPartnerUserDraft(event.target.value);
                          setInviteError('');
                        }} />
                    </label>
                    <button type="button" className="settings-action settings-primary" onClick={handleSharePartnerInvite}>
                      <ShareNetwork size={16} aria-hidden="true" /> Share
                    </button>
                  </div>
                  {inviteError && <p role="alert" className="settings-error">{inviteError}</p>}
                </>
              )}
            </SettingsCard>
          </>
        )}

        {section === 'appearance' && (
          <>
            <SettingsCard title="App theme" icon="appearance">
              {themePref === 'weather' && <p className="text-sm text-[var(--text-muted)]">Local sky follows your hourly forecast. Android refreshes it in the background for your last known area. Up to 72 hours are saved for offline use.</p>}
              <div className="settings-theme-grid" role="group" aria-label="App theme">
                {THEME_OPTIONS.map((option) => (
                  <button key={option.id} type="button" data-theme-option={option.id} aria-pressed={themePref === option.id}
                    onClick={() => {
                      haptic?.(6);
                      onChangeTheme(option.id);
                    }}>
                    <span className="settings-theme-preview" aria-hidden="true">
                      <i /><i /><i />
                      {themePref === option.id && <Check size={14} />}
                    </span>
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
            </SettingsCard>

            <SettingsCard title="Wallpaper" icon="wallpaper"
              action={appearanceMsg && <span role="status" className="settings-feedback">{appearanceMsg}</span>}>
              <div className="settings-wallpaper-grid" role="group" aria-label="Wallpaper">
                {BUILT_IN_WALLPAPERS.map((wallpaper) => (
                  <button key={wallpaper.id} type="button" aria-pressed={activeWallpaper.id === wallpaper.id} onClick={() => {
                    haptic?.(8);
                    if (themePref === 'weather') onChangeTheme(wallpaper.isDark ? 'dark' : 'light');
                    onChangeWallpaper?.({ id: wallpaper.id, customUrl: null });
                    flashAppearance(wallpaper.name);
                  }}>
                    <span className="settings-wallpaper-preview" style={{ background: wallpaper.preview }} aria-hidden="true">
                      {activeWallpaper.id === wallpaper.id && <Check size={14} />}
                    </span>
                    <span>{wallpaper.name}</span>
                  </button>
                ))}
              </div>
              <div className="settings-appearance-row">
                <span>Backdrop blur</span>
                <div className="settings-segment" role="group" aria-label="Backdrop blur">
                  {[{ id: 'crisp', label: 'Crisp' }, { id: 'soft', label: 'Soft' }].map(({ id, label }) => (
                    <button key={id} type="button" aria-pressed={bgStyle === id} onClick={() => {
                      haptic?.(5);
                      onChangeBgStyle?.(id);
                    }}>{label}</button>
                  ))}
                </div>
              </div>
            </SettingsCard>

            {onOpenArrangeTiles && (
              <SettingsCard title="Us layout" icon="layout">
                <div className="settings-appearance-row">
                  <span>Rearrange Us cards</span>
                  <button type="button" className="settings-action" onClick={() => {
                    haptic?.(8);
                    onClose?.();
                    onOpenArrangeTiles();
                  }}>Customize</button>
                </div>
              </SettingsCard>
            )}
          </>
        )}

        {section === 'device' && (
          <>
            <SettingsCard title="Notifications & sync" icon="sync" notificationAnchor="settings">
              <SettingsRow icon="notifications" label="Notifications" description="Alerts on this device">
                <SettingsToggle label="Notifications" enabled={notifEnabled} onClick={onToggleNotif} toggleRef={notificationToggleRef} />
              </SettingsRow>
              <SettingsRow icon="sync" label="Background sync" description={bgSyncEnabled
                ? bgStatus.native
                  ? bgStatus.running ? 'Syncing battery, charging and location' : 'Starts when the device is awake'
                  : 'Syncs while Agnnu is open'
                : 'Paused on this device'}>
                <SettingsToggle label="Background sync" enabled={bgSyncEnabled} onClick={handleBackgroundSync} disabled={bgBusy} />
              </SettingsRow>
              {bgStatus.native && !bgStatus.ignoringBatteryOptimizations && (
                <div className="settings-offline">
                  <span>Allow unrestricted battery use for background alerts and location.</span>
                  <button type="button" className="settings-action" onClick={async () => {
                    const next = await onRequestBatteryUnrestricted?.();
                    if (next) setBgStatus(next);
                  }}>Allow</button>
                </div>
              )}
            </SettingsCard>

            <SettingsCard title="Privacy & security" icon="privacy">
              <SettingsRow icon="location" label="Live GPS distance" description={locationError || (locationPermStatus === 'granted'
                ? sharingLocation ? 'Sharing distance with your partner' : 'Paused on this device'
                : 'Location permission is required')}>
                <button type="button" className="settings-action" onClick={() => {
                  if (!isOnline && !sharingLocation) {
                    onRequireInternet?.('share live GPS distance');
                    return;
                  }
                  onToggleLocation();
                }}>
                  {locationPermStatus !== 'granted' ? 'Allow GPS' : sharingLocation ? 'Pause' : 'Resume'}
                </button>
              </SettingsRow>
              <SettingsRow icon="privacy" label="Auto-lock">
                <div className="settings-segment" role="group" aria-label="Auto-lock">
                  {AUTO_LOCK_OPTIONS.map(({ mins, label }) => (
                    <button key={mins} type="button" aria-pressed={autoLockMins === mins} onClick={() => {
                      haptic?.(5);
                      onChangeAutoLockMins?.(mins);
                    }}>{label}</button>
                  ))}
                </div>
              </SettingsRow>
              <div className="settings-lock-actions">
                <div className="settings-inline-actions">
                  {onLock && <button type="button" className="settings-action" onClick={() => {
                    onClose?.();
                    onLock();
                  }}><LockSimple size={15} aria-hidden="true" /> Lock now</button>}
                  {onOpenChangePin && <button type="button" className="settings-action" onClick={() => {
                    haptic?.(6);
                    onOpenChangePin();
                  }}><Key size={15} aria-hidden="true" /> Change PIN</button>}
                  <button type="button" className="settings-action" disabled={!bioSupported || bioBusy} aria-pressed={bioEnabled}
                    onClick={handleToggleBioSetting}>
                    <Fingerprint size={15} aria-hidden="true" /> {bioBusy ? 'Checking…' : bioEnabled ? 'Biometrics on' : 'Biometrics off'}
                  </button>
                </div>
                {bioMsg && <p className="settings-feedback" role="status">{bioMsg}</p>}
              </div>
            </SettingsCard>

            <SettingsCard title="App preferences" icon="settings" notificationAnchor="update">
              <SettingsRow icon="haptics" label="Haptic feedback" description="Vibration for gestures and celebrations">
                <SettingsToggle label="Haptic feedback" enabled={hapticsEnabled} onClick={() => {
                  const next = !hapticsEnabled;
                  toggleHapticsEnabled(next);
                  if (next) haptic?.(8);
                }} />
              </SettingsRow>
              <SettingsRow icon="updates" label="Version & updates"
                description={`v${CURRENT_APP_VERSION} · Build ${CURRENT_APP_BUILD}`}>
                {isNative ? availableUpdate ? (
                  <button type="button" className="settings-action settings-primary" onClick={() => {
                    haptic?.(8);
                    onClose?.();
                    onOpenUpdateModal?.();
                  }}>Update</button>
                ) : (
                  <button type="button" className="settings-action" disabled={checkingUpdate} onClick={handleUpdateCheck}>
                    <ArrowsClockwise size={15} className={checkingUpdate ? 'animate-spin' : undefined} aria-hidden="true" />
                    {checkingUpdate ? 'Checking…' : 'Check updates'}
                  </button>
                ) : <span className="settings-platform">Web</span>}
              </SettingsRow>
              <div className="settings-version-status">
                <span>{{
                  cached: 'Saved on this device', syncing: 'Syncing changes…', synced: 'Cloud sync connected',
                  offline: 'Offline', error: 'Cloud sync paused'
                }[syncStatus]}</span>
                {pendingActions > 0 && <span>{pendingActions} pending {pendingActions === 1 ? 'change' : 'changes'}</span>}
                {syncError && <span role="status">{syncError}</span>}
                {syncStatus === 'error' && (
                  <button type="button" className="settings-action" onClick={() => SyncEngine.manualRetry().catch(() => {})}>
                    Retry sync
                  </button>
                )}
                {isNative && updateCheckStatus && <span role="status">{updateCheckStatus}</span>}
                {perfTelemetry?.lastSyncOperation && <span>
                  {perfTelemetry.lastSyncOperation.feature.toLowerCase().replaceAll('_', ' ')} · {perfTelemetry.lastSyncOperation.success ? 'Synced' : 'Attempt failed'} ·
                  {' '}{perfTelemetry.lastSyncOperation.queueMs} ms queued · {perfTelemetry.lastSyncOperation.elapsedMs} ms processing
                </span>}
                {perfTelemetry?.bootMs != null && (
                  <span>Startup {perfTelemetry.bootMs} ms{perfTelemetry.workerActive ? ' · Worker active' : ''}</span>
                )}
              </div>
            </SettingsCard>
          </>
        )}
      </BottomSheet>
      {open && camOpen && (
        <Suspense fallback={null}>
          <CameraCaptureModal
            open={camOpen}
            title="Take profile photo"
            onClose={() => setCamOpen(false)}
            onCapture={uploadAvatarFile}
            haptic={haptic}
          />
        </Suspense>
      )}
    </>
  );
}
