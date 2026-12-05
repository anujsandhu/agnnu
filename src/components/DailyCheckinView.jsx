import HeroCloudMovie from './HeroCloudMovie.jsx';
import './editorial.css';
import './daily.css';
import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRinging,
  CalendarPlus,
  Camera,
  CaretLeft,
  CaretRight,
  CheckCircle,
  CircleNotch,
  X
} from '@phosphor-icons/react';
import { launchConfetti } from '../utils/confetti.js';
import { M3_LIGHTBOX_MOTION, M3_TOAST_MOTION, m3CardProps } from '../utils/androidMotion.js';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import Premium3DIcon from './Premium3DIcon.jsx';

const CameraCaptureModal = lazy(() => import('./CameraCaptureModal.jsx'));
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { sendCouplePing, submitDailyCheckin } from '../services/firestore.js';
import { CheckinsRepo, LocalDatabase } from '../services/offline/index.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { getIstParts, getIstDateKey, getUpcomingOccasions } from '../utils/istTime.js';
import { addToPhoneCalendar, openGoogleCalendar } from '../utils/calendarIntegration.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import { useNotificationHighlight } from '../utils/useNotificationHighlight.js';
import { useTypingReporter } from '../utils/typingIndicator.js';
import { getDailyPhoto } from '../utils/dailyPhoto.js';
import DailyWeatherCard from './DailyWeatherCard.jsx';

function formatClockIst(ts) {
  if (!ts) return '';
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
}

function formatDayShort(dateKey) {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(
      new Date(Date.UTC(y, m - 1, d))
    );
  } catch {
    return dateKey;
  }
}

function getPhotoArchive(record) {
  return ['anuj', 'anvesha'].flatMap((role) => {
    const name = role === 'anuj' ? 'Anuj' : 'Anvesha';
    const photos = ['morning', 'evening'].flatMap((slot) => {
      const entry = record?.[slot]?.[role];
      const src = sanitizeImageUrl(entry?.imageUrl);
      return src ? [{ entry, src, label: `${name} ${slot === 'morning' ? 'Morning' : 'Evening'}` }] : [];
    });
    return photos.length === 1 ? [{ ...photos[0], label: name }] : photos;
  });
}

const DailyCheckinView = memo(function DailyCheckinView({
  me,
  notificationFocus,
  profiles,
  onOpenSettings,
  onSwitchMe,
  checkins,
  specialDates = [],
  loading = false,
  isOnline = true,
  onRequireInternet,
  onTrackActivity,
  onSaveDailyToAlbum,
  myLocation,
  partnerLocation,
  haptic
}) {
  const [noteDraft, setNoteDraft] = useState('');
  useEffect(() => {
    if (notificationFocus?.share) setNoteDraft(notificationFocus.share.text);
  }, [notificationFocus]);
  const [uploadingSlot, setUploadingSlot] = useState(null); // 'morning' | 'evening' | null
  const [cameraSlot, setCameraSlot] = useState(null); // 'morning' | 'evening' | null
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [toast, setToast] = useState('');
  const [localTodayEntries, setLocalTodayEntries] = useState([]);
  const { notifyTyping, stopTyping } = useTypingReporter(me, 'daily');

  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setClock(Date.now());
    const interval = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const todayKey = getIstDateKey(clock);
  const { hour } = getIstParts(clock);
  const dayIcon = hour >= 6 && hour < 18 ? 'morning' : 'evening';
  const [calYear, setCalYear] = useState(() => Number(todayKey.slice(0, 4)) || new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => (Number(todayKey.slice(5, 7)) || 1) - 1);
  const [selectedCalDay, setSelectedCalDay] = useState(todayKey);
  const dailyNotice = notificationFocus?.target === 'checkin' ? notificationFocus : null;
  const isPastNotice = dailyNotice?.dateKey && dailyNotice.dateKey !== todayKey;
  useEffect(() => {
    if (!dailyNotice) return;
    setLightboxPhoto(null);
    if (isPastNotice) {
      setCalYear(Number(dailyNotice.dateKey.slice(0, 4)));
      setCalMonth(Number(dailyNotice.dateKey.slice(5, 7)) - 1);
      setSelectedCalDay(dailyNotice.dateKey);
    }
  }, [dailyNotice, isPastNotice]);
  useNotificationHighlight(dailyNotice, isPastNotice ? 'daily-calendar' : 'daily');
  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = profiles?.[me] || {};
  const partnerProfile = profiles?.[partnerKey] || {};
  const myName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (me === 'anuj' ? 'Anvesha' : 'Anuj');

  useEffect(() => {
    let current = true;
    const refresh = () => {
      CheckinsRepo.listByDate(todayKey)
        .then((rows) => {
          if (current) setLocalTodayEntries(rows || []);
        })
        .catch(() => {});
    };
    refresh();
    const unsubscribe = LocalDatabase.subscribe('checkins', refresh);
    return () => {
      current = false;
      unsubscribe();
    };
  }, [todayKey]);

  const todayRecord = useMemo(() => {
    const remote = checkins.find((c) => c.dateKey === todayKey) || { dateKey: todayKey, morning: {}, evening: {} };
    const merged = {
      ...remote,
      morning: { ...(remote.morning || {}) },
      evening: { ...(remote.evening || {}) }
    };
    for (const row of localTodayEntries) {
      if (row?.dateKey !== todayKey || !merged[row.slot] || !row.who || !row.imageUrl) continue;
      if (!merged[row.slot]?.[row.who]?.imageUrl) {
        merged[row.slot][row.who] = { imageUrl: row.imageUrl, note: row.note || '', at: row.at || row.clientCreatedAt };
      }
    }
    return merged;
  }, [checkins, localTodayEntries, todayKey]);

  const historyDays = useMemo(
    () => checkins.filter((c) => c.dateKey !== todayKey).slice(0, 14),
    [checkins, todayKey]
  );

  const checkinsByDateKey = useMemo(() => {
    const map = new Map();
    for (const day of checkins) {
      if (day?.dateKey) map.set(day.dateKey, day);
    }
    if (todayRecord?.dateKey) map.set(todayRecord.dateKey, todayRecord);
    return map;
  }, [checkins, todayRecord]);

  const occasionsByMonthDay = useMemo(() => {
    const list = getUpcomingOccasions(specialDates);
    const map = new Map();
    for (const occ of list) {
      const key = `${occ.month}-${occ.day}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(occ);
    }
    return map;
  }, [specialDates]);

  const photoCalendarCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const record = checkinsByDateKey.get(dateKey) || null;
      const thumb = sanitizeImageUrl(
        record?.evening?.[partnerKey]?.imageUrl ||
        record?.morning?.[partnerKey]?.imageUrl ||
        record?.evening?.[me]?.imageUrl ||
        record?.morning?.[me]?.imageUrl ||
        ''
      );
      const occasions = occasionsByMonthDay.get(`${calMonth + 1}-${d}`) || [];
      cells.push({ day: d, dateKey, record, thumb, occasions });
    }
    return cells;
  }, [calYear, calMonth, checkinsByDateKey, occasionsByMonthDay, partnerKey, me]);

  const selectedCalInfo = useMemo(() => {
    const found = photoCalendarCells.find((c) => c && c.dateKey === selectedCalDay);
    if (found) return found;
    const [, m, d] = String(selectedCalDay || todayKey).split('-').map(Number);
    return {
      day: d || 1,
      dateKey: selectedCalDay || todayKey,
      record: checkinsByDateKey.get(selectedCalDay) || null,
      thumb: '',
      occasions: occasionsByMonthDay.get(`${m}-${d}`) || []
    };
  }, [photoCalendarCells, selectedCalDay, todayKey, checkinsByDateKey, occasionsByMonthDay]);

  // A day is complete when both people have a photo in either legacy slot.
  const streakCount = useMemo(() => {
    let count = 0;
    for (const day of checkins) {
      if (getDailyPhoto(day, 'anuj') && getDailyPhoto(day, 'anvesha')) count += 1;
      else if (day.dateKey !== todayKey) break;
    }
    return count;
  }, [checkins, todayKey]);

  const myPhoto = getDailyPhoto(todayRecord, me);
  const partnerPhoto = getDailyPhoto(todayRecord, partnerKey);
  // Legacy storage key only. The display icon changes independently.
  const photoSlot = 'morning';

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  useEffect(() => {
    if (!lightboxPhoto) return undefined;
    const onBack = (e) => {
      e.preventDefault();
      setLightboxPhoto(null);
    };
    window.addEventListener('agnnu:back', onBack);
    return () => window.removeEventListener('agnnu:back', onBack);
  }, [lightboxPhoto]);

  const handleUploadPhoto = async (slot, file) => {
    if (!file || uploadingSlot || myPhoto) return;
    haptic?.(12);
    setUploadingSlot(slot);
    try {
      const { src, img } = await compressImageForCache(file);
      let finalUrl = src;
      let cloudinaryPublicId = null;
      if (isOnline && isCloudinaryConfigured()) {
        try {
          const uploaded = await uploadToCloudinary(src);
          finalUrl = uploaded.secureUrl;
          cloudinaryPublicId = uploaded.publicId;
        } catch (err) {
          console.warn('Cloudinary daily photo upload queued offline:', err);
        }
      }

      const note = noteDraft.trim();
      let syncedRemote = false;
      if (isOnline && finalUrl !== src) {
        try {
          await submitDailyCheckin({
            dateKey: todayKey,
            slot,
            who: me,
            imageUrl: finalUrl,
            note
          });
          syncedRemote = true;
        } catch {
          syncedRemote = false;
        }
      }
      await CheckinsRepo.submit({
        dateKey: todayKey,
        slot,
        who: me,
        localDataUrl: src,
        note,
        remoteUrl: finalUrl !== src ? finalUrl : null,
        cloudinaryPublicId,
        alreadySynced: syncedRemote
      });
      setNoteDraft('');
      if (onSaveDailyToAlbum) {
        onSaveDailyToAlbum({ localDataUrl: src, finalUrl, img, cloudinaryPublicId, slot, dateKey: todayKey })
          .catch(() => {});
      }

      launchConfetti({
        particleCount: 32,
        spread: 60,
        origin: { y: 0.35 },
        colors: ['#eab6aa', '#ffffff', '#e47d99']
      });
      if (syncedRemote) {
        onTrackActivity?.('sent_photo', 'Daily photo 📸', { target: 'checkin', dateKey: todayKey });
      }
      showToast(syncedRemote ? 'Daily photo shared' : 'Photo saved · Waiting to sync');
    } catch {
      showToast('Could not save the photo. Try again.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const openCameraForSlot = (slot) => {
    if (myPhoto || uploadingSlot) return;
    haptic?.(8);
    setCameraSlot(slot);
  };

  const handleNudgePartner = async () => {
    if (!isOnline) {
      onRequireInternet?.('send a daily photo reminder to your partner');
      return;
    }
    haptic?.(12);
    try {
      await sendCouplePing(me, 'Daily photo reminder 📸', { target: 'checkin', dateKey: todayKey });
      showToast(`Alert sent to ${partnerName}`);
    } catch {
      showToast('Could not send the reminder. Try again.');
    }
  };

  const selectedPhotos = getPhotoArchive(selectedCalInfo.record);


  return (
    <section className="daily-experience relative z-10 flex h-full min-w-0 w-full flex-col text-[var(--text-primary)]">
      <header className="daily-topbar">
        <div className="daily-topbar-inner">
          <h1 className="daily-topbar-title">Daily</h1>
          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              (onOpenSettings || onSwitchMe)?.();
            }}
            aria-label="Open profile and settings"
            className="daily-profile-button"
          >
            <AvatarChip src={myProfile.avatarUrl} name={myName} size="size-9" isPartner={me === 'anvesha'} />
          </button>
        </div>
      </header>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            {...M3_TOAST_MOTION}
            className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4.5 py-2 text-[12.5px] font-semibold text-[var(--accent-ink)] shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Content with Pull-to-Refresh */}
      <PullToRefresh
        onRefresh={() => new Promise((r) => setTimeout(r, 350))}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-[calc(env(safe-area-inset-bottom,0px)+104px)] md:px-6 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="daily-dashboard">
          <motion.section {...m3CardProps(0)} className="daily-card daily-hero" data-notification-anchor="daily" aria-labelledby="daily-current-checkin">
            <div className="daily-hero-banner">
            <HeroCloudMovie />
              <div className="daily-hero-meta">
                <span>{formatDayShort(todayKey)}</span>
                <span>{streakCount}d streak</span>
              </div>
              <Premium3DIcon name={dayIcon} size={47} />
              <h2 id="daily-current-checkin">Today’s photo</h2>
              {myPhoto ? (
                <span className="daily-done"><CheckCircle size={16} weight="fill" aria-hidden="true" /> Photo submitted</span>
              ) : (
                <p>One photo each today</p>
              )}
            </div>
            {(!myPhoto || !partnerPhoto) && <div className="daily-hero-controls">
              {!myPhoto && <div className="daily-capture-row">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value);
                    if (e.target.value.trim()) notifyTyping();
                    else stopTyping();
                  }}
                  onBlur={stopTyping}
                  aria-label="Optional photo note"
                  placeholder="Add a note (optional)"
                  className="app-input h-11 min-w-0 px-3 text-base placeholder:text-[var(--text-muted)] select-text"
                />
                <button
                  type="button"
                  disabled={Boolean(uploadingSlot)}
                  onClick={() => notificationFocus?.share?.file ? handleUploadPhoto(photoSlot, notificationFocus.share.file) : openCameraForSlot(photoSlot)}
                  className="daily-capture-button"
                >
                  {uploadingSlot === photoSlot
                    ? <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
                    : <Camera size={17} weight="fill" aria-hidden="true" />}
                  {notificationFocus?.share?.file ? "Post shared photo" : "Add photo"}
                </button>
              </div>}
              {!partnerPhoto && (
                <button type="button" onClick={handleNudgePartner} className="daily-reminder">
                  <BellRinging size={17} aria-hidden="true" />
                  Remind {partnerName}
                </button>
              )}
            </div>}
          </motion.section>

          <DailyWeatherCard
            me={me}
            partnerName={partnerName}
            myLocation={myLocation}
            partnerLocation={partnerLocation}
            isOnline={isOnline}
            onFeedback={showToast}
          />

          <motion.section {...m3CardProps(1)} className="daily-card daily-panel" aria-labelledby="daily-photos-title">
            <div className="relative z-10">
              <div className="daily-panel-heading">
                <h3 id="daily-photos-title" className="m-0 text-[15px] font-semibold">Today’s photos</h3>
              </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { key: me, name: `${myName} (You)`, entry: myPhoto?.entry, isSelf: true },
                      { key: partnerKey, name: partnerName, entry: partnerPhoto?.entry, isSelf: false }
                    ].map((card) => {
                      const safeUrl = sanitizeImageUrl(card.entry?.imageUrl);
                      return (
                        <div
                          key={card.key}
                          className="daily-photo-tile"
                        >
                          {loading && !safeUrl ? (
                            <SkeletonBlock className="daily-photo-aspect w-full rounded-none" />
                          ) : safeUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxPhoto({
                                  src: safeUrl,
                                  title: `${card.name} · Daily photo`,
                                  note: card.entry?.note,
                                  at: card.entry?.at
                                });
                              }}
                              className="relative daily-photo-aspect w-full overflow-hidden text-left"
                            >
                              <img src={safeUrl} alt={card.name} className="h-full w-full object-cover" />
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2.5 text-white">
                                <div className="text-[11.5px] font-semibold">{card.name}</div>
                                {card.entry?.note && (
                                  <div className="truncate text-[10.5px] text-white/85">{card.entry.note}</div>
                                )}
                                <div className="text-[10px] text-white/70">
                                  {formatClockIst(card.entry?.at)}
                                </div>
                              </div>
                            </button>
                          ) : card.isSelf ? (
                            <button
                              type="button"
                              onClick={() => openCameraForSlot(photoSlot)}
                              className="flex daily-photo-aspect w-full flex-col items-center justify-center gap-2 p-3 text-center text-[var(--text-muted)]"
                            >
                              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                                <Camera className="h-5 w-5" weight="duotone" />
                              </span>
                              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                                {card.name}
                              </span>
                              <span className="text-[10.5px]">Take your photo</span>
                            </button>
                          ) : (
                            <div className="flex daily-photo-aspect w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-[var(--text-muted)]">
                              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                                {card.name}
                              </span>
                              <span className="text-[10.5px]">Pending today</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
            </div>
          </motion.section>

          {/* Interactive Photo Calendar (check-in memories + special days & reminders) */}
          <motion.div {...m3CardProps(3)} className="daily-card daily-panel daily-calendar" data-notification-anchor="daily-calendar">
            <div className="relative z-10">
              <div className="daily-panel-heading">
                <div className="flex min-w-0 items-center gap-2">
                  <Premium3DIcon name="calendar" size={34} />
                  <div>
                    <h3 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
                      Photo calendar
                    </h3>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Daily photos &amp; special day reminders
                    </div>
                  </div>
                </div>
                <div className="daily-calendar-month">
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(5);
                      const dt = new Date(calYear, calMonth - 1, 1);
                      setCalYear(dt.getFullYear());
                      setCalMonth(dt.getMonth());
                    }}
                    aria-label="Previous month"
                    className="daily-calendar-arrow"
                  >
                    <CaretLeft className="h-3.5 w-3.5" weight="bold" />
                  </button>
                  <span className="daily-calendar-month-label">
                    {new Date(calYear, calMonth, 1).toLocaleDateString([], { month: 'short', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      haptic?.(5);
                      const dt = new Date(calYear, calMonth + 1, 1);
                      setCalYear(dt.getFullYear());
                      setCalMonth(dt.getMonth());
                    }}
                    aria-label="Next month"
                    className="daily-calendar-arrow"
                  >
                    <CaretRight className="h-3.5 w-3.5" weight="bold" />
                  </button>
                </div>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--text-muted)]">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {photoCalendarCells.map((cell, idx) => {
                  if (!cell) return <div key={`c-empty-${idx}`} className="aspect-square" />;
                  const isSelected = selectedCalDay === cell.dateKey;
                  const isToday = todayKey === cell.dateKey;
                  const hasSpecial = cell.occasions.length > 0;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      aria-label={formatDayShort(cell.dateKey)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      onClick={() => {
                        haptic?.(6);
                        setSelectedCalDay(cell.dateKey);
                      }}
                      className={`relative aspect-square overflow-hidden rounded-xl border text-[11px] font-semibold transition active:scale-95 cursor-pointer ${
                        isSelected
                          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/50'
                          : hasSpecial
                            ? 'border-[var(--accent)]/60 bg-[var(--accent-tint)]'
                            : isToday
                              ? 'border-[var(--border-strong)] bg-[var(--surface-well)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-well)]/70'
                      }`}
                    >
                      {cell.thumb ? (
                        <>
                          <img loading="lazy" decoding="async" src={cell.thumb} alt={cell.dateKey} className="h-full w-full object-cover" />
                          <span className="font-mono-num absolute top-0.5 left-1 rounded bg-black/55 px-1 text-[9px] text-white">
                            {cell.day}
                          </span>
                        </>
                      ) : (
                        <span className="font-mono-num flex h-full w-full items-center justify-center text-[var(--text-primary)]">
                          {cell.day}
                        </span>
                      )}
                      {hasSpecial && (
                        <span className="absolute right-0.5 bottom-0.5 text-[10px] leading-none" title={cell.occasions[0].title}>
                          {cell.occasions[0].emoji || '💝'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Photo Calendar Day Details */}
              <div className="app-well mt-3 space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                    {formatDayShort(selectedCalInfo.dateKey)}
                  </span>
                  <span className="daily-calendar-status text-[11px] text-[var(--text-muted)]">
                    {selectedCalInfo.occasions.length > 0
                      ? `${selectedCalInfo.occasions.length} special occasion`
                      : selectedPhotos.length > 0
                        ? 'Photos saved'
                        : 'No photo yet'}
                  </span>
                </div>

                {selectedCalInfo.occasions.map((occ) => (
                  <div
                    key={occ.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-tint)] px-3 py-2"
                  >
                    <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {occ.emoji || '💝'} {occ.title}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          haptic?.(8);
                          openGoogleCalendar(occ);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-card-strong)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--text-primary)] cursor-pointer"
                      >
                        <CalendarPlus className="h-3 w-3 text-[var(--accent)]" weight="bold" />
                        <span>Google Cal</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          haptic?.(8);
                          await addToPhoneCalendar(occ);
                          showToast('Added to Phone Calendar 📅');
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-card-strong)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        <span>Phone Cal</span>
                      </button>
                    </div>
                  </div>
                ))}

                {selectedPhotos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedPhotos.map(({ entry, label, src }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            src,
                            title: `${formatDayShort(selectedCalInfo.dateKey)} · ${label}`,
                            note: entry.note,
                            at: entry.at
                          })
                        }
                        className="h-11 w-11 overflow-hidden rounded-xl border border-[var(--border-subtle)] cursor-pointer"
                      >
                        <img src={src} alt={label} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Past Days Check-In Log */}
          {historyDays.length > 0 && (
            <motion.div {...m3CardProps(4)} className="daily-card daily-panel">
              <div className="relative z-10">
              <h3 className="m-0 mb-3 text-[15px] font-semibold text-[var(--text-primary)]">
                Recent days
              </h3>
              <div className="space-y-2.5">
                {historyDays.map((day) => (
                  <div
                    key={day.dateKey}
                    className="app-well flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      {formatDayShort(day.dateKey)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[
                        { entry: day.morning?.anuj, label: 'Anuj Morning' },
                        { entry: day.morning?.anvesha, label: 'Anvesha Morning' },
                        { entry: day.evening?.anuj, label: 'Anuj Evening' },
                        { entry: day.evening?.anvesha, label: 'Anvesha Evening' }
                      ].map((cell, idx) => {
                        const safe = sanitizeImageUrl(cell.entry?.imageUrl);
                        return safe ? (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setLightboxPhoto({
                                src: safe,
                                title: `${formatDayShort(day.dateKey)} · ${cell.label}`,
                                note: cell.entry?.note,
                                at: cell.entry?.at
                              });
                            }}
                            className="h-10 w-10 overflow-hidden rounded-xl border border-[var(--border-subtle)]"
                          >
                            <img loading="lazy" decoding="async" src={safe} alt={cell.label} className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <span
                            key={idx}
                            title={`${cell.label} missed`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]"
                          >
                            —
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              </div>
            </motion.div>
          )}
        </div>
      </PullToRefresh>

      {/* In-app daily photo camera */}
      {Boolean(cameraSlot) && (
        <Suspense fallback={null}>
          <CameraCaptureModal
            open={Boolean(cameraSlot)}
            title="Daily check-in photo"
            onClose={() => setCameraSlot(null)}
            onCapture={(file) => {
              const slot = cameraSlot || photoSlot;
              return handleUploadPhoto(slot, file);
            }}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Lightbox */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {lightboxPhoto && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[110] flex flex-col bg-[#0B090B] text-white"
              >
                <div
                  className="flex items-center justify-between px-4 pb-3"
                  style={{ paddingTop: 'calc(env(safe-area-inset-top, 10px) + 12px)' }}
                >
                  <div>
                    <div className="font-editorial text-[16px] italic">{lightboxPhoto.title}</div>
                    <div className="text-[11px] text-white/60">
                      {lightboxPhoto.note || formatClockIst(lightboxPhoto.at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(null)}
                    aria-label="Close"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div
                  className="flex min-h-0 flex-1 items-center justify-center p-4"
                  style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 18px)' }}
                >
                  <motion.img
                    {...M3_LIGHTBOX_MOTION}
                    src={lightboxPhoto.src}
                    alt={lightboxPhoto.title}
                    className="max-h-full max-w-full rounded-2xl object-contain"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
});

export default DailyCheckinView;
