import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRinging,
  Camera,
  CheckCircle,
  CircleNotch,
  X
} from '@phosphor-icons/react';
import { Camera3D, Flame3D, MoonEvening3D, SunMorning3D } from './Icons3D.jsx';
import { launchConfetti } from '../utils/confetti.js';
import { M3_LIGHTBOX_MOTION, M3_TOAST_MOTION, m3CardProps } from '../utils/androidMotion.js';
import AvatarChip from './AvatarChip.jsx';
import { SkeletonBlock } from './Skeletons.jsx';
import { PullToRefresh } from './gestures/PullToRefresh.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';

const CameraCaptureModal = lazy(() => import('./CameraCaptureModal.jsx'));
import { isCloudinaryConfigured, uploadToCloudinary } from '../services/cloudinary.js';
import { sendCouplePing, submitDailyCheckin } from '../services/firestore.js';
import { CheckinsRepo, LocalDatabase } from '../services/offline/index.js';
import { compressImageForCache } from '../utils/imageCache.js';
import { getCurrentCheckinSlot, getIstDateKey } from '../utils/istTime.js';
import { sanitizeImageUrl } from '../utils/sanitizeUrl.js';
import { useTypingReporter } from '../utils/typingIndicator.js';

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

export default function DailyCheckinView({
  me,
  profiles,
  onOpenSettings,
  onSwitchMe,
  checkins,
  loading = false,
  isOnline = true,
  onRequireInternet,
  onTrackActivity,
  onSaveDailyToAlbum,
  haptic
}) {
  const [noteDraft, setNoteDraft] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState(null); // 'morning' | 'evening' | null
  const [cameraSlot, setCameraSlot] = useState(null); // 'morning' | 'evening' | null
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [toast, setToast] = useState('');
  const [localTodayEntries, setLocalTodayEntries] = useState([]);
  const { notifyTyping, stopTyping } = useTypingReporter(me, 'daily');

  const todayKey = getIstDateKey();
  const activeSlot = getCurrentCheckinSlot();
  const partnerKey = me === 'anuj' ? 'anvesha' : 'anuj';
  const myProfile = profiles?.[me] || {};
  const partnerProfile = profiles?.[partnerKey] || {};
  const myName = myProfile.displayName || (me === 'anuj' ? 'Anuj' : 'Anvesha');
  const partnerName = partnerProfile.displayName || (me === 'anuj' ? 'Anvesha' : 'Anuj');

  useEffect(() => {
    const refresh = () => {
      CheckinsRepo.listByDate(todayKey)
        .then((rows) => setLocalTodayEntries(rows || []))
        .catch(() => {});
    };
    refresh();
    return LocalDatabase.subscribe('checkins', refresh);
  }, [todayKey]);

  const todayRecord = useMemo(() => {
    const remote = checkins.find((c) => c.dateKey === todayKey) || { dateKey: todayKey, morning: {}, evening: {} };
    const merged = {
      ...remote,
      morning: { ...(remote.morning || {}) },
      evening: { ...(remote.evening || {}) }
    };
    for (const row of localTodayEntries) {
      if (!row?.slot || !row?.who || !row?.imageUrl) continue;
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

  // Consecutive days where at least both morning OR both evening completed together
  const streakCount = useMemo(() => {
    let count = 0;
    for (const day of checkins) {
      const mDone = Boolean(day.morning?.anuj?.imageUrl && day.morning?.anvesha?.imageUrl);
      const eDone = Boolean(day.evening?.anuj?.imageUrl && day.evening?.anvesha?.imageUrl);
      if (mDone && eDone) count += 1;
      else if (day.dateKey !== todayKey) break;
    }
    return count;
  }, [checkins, todayKey]);

  const mySlotDone = Boolean(todayRecord?.[activeSlot]?.[me]?.imageUrl);
  const partnerSlotDone = Boolean(todayRecord?.[activeSlot]?.[partnerKey]?.imageUrl);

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
    if (!file || uploadingSlot) return;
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
      setNoteDraft('');
      let syncedRemote = false;
      if (isOnline) {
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
      await Promise.all([
        CheckinsRepo.submit({
          dateKey: todayKey,
          slot,
          who: me,
          localDataUrl: src,
          note,
          remoteUrl: finalUrl !== src ? finalUrl : null,
          cloudinaryPublicId,
          alreadySynced: syncedRemote
        }).catch(() => {}),
        onSaveDailyToAlbum?.({
          localDataUrl: src,
          finalUrl,
          img,
          cloudinaryPublicId,
          slot,
          dateKey: todayKey
        })
      ]);

      launchConfetti({
        particleCount: 32,
        spread: 60,
        origin: { y: 0.35 },
        colors: ['#eab6aa', '#ffffff', '#e47d99']
      });
      onTrackActivity?.('sent_photo', `${slot === 'morning' ? 'Morning' : 'Evening'} photo 📸`);
      showToast(`${slot === 'morning' ? 'Morning' : 'Evening'} photo checked in`);
    } finally {
      setUploadingSlot(null);
    }
  };

  const openCameraForSlot = (slot) => {
    haptic?.(8);
    setCameraSlot(slot);
  };

  const handleNudgePartner = async () => {
    if (!isOnline) {
      onRequireInternet?.('send a daily photo reminder to your partner');
      return;
    }
    haptic?.(12);
    const label = activeSlot === 'morning'
      ? 'Mandatory Morning photo reminder 📸'
      : 'Mandatory Evening photo reminder 📸';
    await sendCouplePing(me, label);
    showToast(`Alert sent to ${partnerName}`);
  };

  const slots = [
    {
      id: 'morning',
      title: 'Morning check-in',
      windowText: 'Mandatory · 5 AM – 4 PM IST',
      Icon: SunMorning3D,
      artSrc: '/us-cards/quicknotes.webp'
    },
    {
      id: 'evening',
      title: 'Evening check-in',
      windowText: 'Mandatory · 4 PM – Midnight',
      Icon: MoonEvening3D,
      artSrc: '/us-cards/whisper.webp'
    }
  ];

  return (
    <section className="relative z-10 flex h-full w-full flex-col bg-transparent text-[var(--text-primary)]">
      {/* Solid Flagship Top Navbar */}
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 10px)' }}
      >
        <div className="mx-auto flex min-h-[40px] w-full max-w-6xl items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="font-editorial m-0 truncate text-[22px] font-medium italic tracking-tight text-[var(--text-primary)]">
              Daily
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/25 bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--accent)]">
              <Flame3D className="h-4 w-4" />
              <span>{streakCount}d streak</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              haptic?.(6);
              (onOpenSettings || onSwitchMe)?.();
            }}
            aria-label="Open profile and settings"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-card-strong)] p-0 text-[12px] font-semibold text-[var(--text-primary)] shadow-sm active:scale-95 cursor-pointer sm:w-auto sm:gap-2 sm:py-1 sm:pr-3 sm:pl-1.5"
          >
            <AvatarChip
              src={myProfile.avatarUrl}
              name={myName}
              size="h-7 w-7"
              textSize="text-[10px]"
              isPartner={me === 'anvesha'}
            />
            <span className="hidden sm:inline">{myName}</span>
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
        className="flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+104px)] md:px-6 md:pt-5 md:pb-[112px]"
        style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto w-full max-w-5xl space-y-4">
          {/* Today's Mandatory Task Hero Card */}
          <motion.div {...m3CardProps(0)} className="app-card-strong relative overflow-hidden p-4.5 md:p-5">
            <CardArtwork src="/us-cards/hero.webp" opacity={0.22} />
            <div className="relative z-10">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Camera3D className="h-8 w-8 shrink-0" active />
                <div>
                  <h2 className="font-editorial m-0 text-[20px] font-medium italic text-[var(--text-primary)]">
                    {activeSlot === 'morning' ? 'Morning photo task' : 'Evening photo task'}
                  </h2>
                  <p className="m-0 mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                    {mySlotDone
                      ? `Your ${activeSlot} photo is submitted`
                      : `Required before ${activeSlot === 'morning' ? '4:00 PM' : 'midnight'}`}
                  </p>
                </div>
              </div>
              {mySlotDone ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{ background: 'rgba(90, 192, 142, 0.14)', color: 'var(--status-success)' }}
                >
                  <CheckCircle className="h-3.5 w-3.5" weight="fill" />
                  <span>Done</span>
                </span>
              ) : (
                <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent-ink)]">
                  Mandatory
                </span>
              )}
            </div>

            <div className="mt-3.5 flex items-center gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  if (e.target.value.trim()) notifyTyping();
                  else stopTyping();
                }}
                onBlur={stopTyping}
                placeholder={`Short note for your ${activeSlot} photo…`}
                className="app-input h-11 min-w-0 flex-1 rounded-2xl px-3.5 text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
              <button
                type="button"
                disabled={Boolean(uploadingSlot)}
                onClick={() => openCameraForSlot(activeSlot)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4.5 text-[13px] font-semibold text-[var(--accent-ink)] shadow-sm active:scale-95 disabled:opacity-50"
              >
                {uploadingSlot === activeSlot ? (
                  <CircleNotch className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4.5 w-4.5" weight="fill" />
                )}
                <span>{mySlotDone ? 'Retake' : 'Add photo'}</span>
              </button>
            </div>

            {!partnerSlotDone && (
              <button
                type="button"
                onClick={handleNudgePartner}
                className="app-well mt-3 flex h-10 w-full items-center justify-center gap-2 text-[12.5px] font-semibold text-[var(--accent)] active:scale-[0.985]"
              >
                <BellRinging className="h-4 w-4" weight="duotone" />
                <span>Send mandatory photo alert to {partnerName}</span>
              </button>
            )}
            </div>
          </motion.div>

          {/* Morning & Evening Side-by-Side Photo Slots */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {slots.map((slot, slotIdx) => {
              const SlotIcon = slot.Icon;
              const slotData = todayRecord?.[slot.id] || {};
              const myEntry = slotData[me];
              const partnerEntry = slotData[partnerKey];
              const isCurrentWindow = activeSlot === slot.id;

              return (
                <motion.div
                  key={slot.id}
                  {...m3CardProps(slotIdx + 1)}
                  className={`app-card relative overflow-hidden p-4.5 ${
                    isCurrentWindow ? '!border-[var(--accent)]/50' : ''
                  }`}
                >
                  <CardArtwork src={slot.artSrc} opacity={0.22} />
                  <div className="relative z-10">
                  <div className="mb-3.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <SlotIcon className="h-8 w-8 shrink-0" />
                      <div>
                        <h3 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
                          {slot.title}
                        </h3>
                        <div className="text-[11.5px] text-[var(--text-muted)]">{slot.windowText}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(uploadingSlot)}
                      onClick={() => openCameraForSlot(slot.id)}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 text-[11.5px] font-semibold text-[var(--text-primary)] active:scale-95"
                    >
                      <Camera className="h-3.5 w-3.5 text-[var(--accent)]" weight="fill" />
                      <span>{myEntry?.imageUrl ? 'Update' : 'Click'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { key: me, name: `${myName} (You)`, entry: myEntry, isSelf: true },
                      { key: partnerKey, name: partnerName, entry: partnerEntry, isSelf: false }
                    ].map((card) => {
                      const safeUrl = sanitizeImageUrl(card.entry?.imageUrl);
                      return (
                        <div
                          key={card.key}
                          className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-well)]"
                        >
                          {loading && !safeUrl ? (
                            <SkeletonBlock className="aspect-[3/4] w-full rounded-none" />
                          ) : safeUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxPhoto({
                                  src: safeUrl,
                                  title: `${card.name} · ${slot.title}`,
                                  note: card.entry?.note,
                                  at: card.entry?.at
                                });
                              }}
                              className="relative aspect-[3/4] w-full overflow-hidden text-left"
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
                              onClick={() => openCameraForSlot(slot.id)}
                              className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 p-3 text-center text-[var(--text-muted)]"
                            >
                              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                                <Camera className="h-5 w-5" weight="duotone" />
                              </span>
                              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                                {card.name}
                              </span>
                              <span className="text-[10.5px]">Tap to click photo</span>
                            </button>
                          ) : (
                            <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-[var(--text-muted)]">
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
                </motion.div>
              );
            })}
          </div>

          {/* Past Days Check-In Log */}
          {historyDays.length > 0 && (
            <motion.div {...m3CardProps(3)} className="app-card relative overflow-hidden p-4.5">
              <CardArtwork src="/us-cards/specialdays.webp" opacity={0.2} />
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
                            <img src={safe} alt={cell.label} className="h-full w-full object-cover" />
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

      {/* In-App Camera for Morning / Evening Check-In */}
      {Boolean(cameraSlot) && (
        <Suspense fallback={null}>
          <CameraCaptureModal
            open={Boolean(cameraSlot)}
            title={cameraSlot === 'morning' ? 'Morning check-in photo' : 'Evening photo check-in'}
            onClose={() => setCameraSlot(null)}
            onCapture={(file) => {
              const slot = cameraSlot || activeSlot;
              return handleUploadPhoto(slot, file);
            }}
            haptic={haptic}
          />
        </Suspense>
      )}

      {/* Lightbox */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-4">
              <motion.img
                {...M3_LIGHTBOX_MOTION}
                src={lightboxPhoto.src}
                alt={lightboxPhoto.title}
                className="max-h-full max-w-full rounded-2xl object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
