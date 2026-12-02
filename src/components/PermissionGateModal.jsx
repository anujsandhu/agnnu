import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Alarm,
  ArrowsClockwise,
  Bell,
  Camera,
  CheckCircle,
  CircleNotch,
  GearSix,
  MapPin,
  ShieldCheck,
  WarningCircle
} from '@phosphor-icons/react';
import {
  openNativeAppSettings,
  requestAlarmPermission,
  requestAllMandatoryPermissions,
  requestCameraPermission,
  requestLocationPermission,
  requestNotificationAccess
} from '../utils/notifications.js';
import { isNativeAppPlatform } from '../utils/appUpdater.js';

export default function PermissionGateModal({ status, onRefreshStatus, haptic }) {
  const [busyKey, setBusyKey] = useState(null);
  const isNative = isNativeAppPlatform();

  const items = [
    {
      id: 'camera',
      title: 'Camera',
      desc: 'Required for mandatory morning & evening photo check-ins',
      state: status.camera,
      Icon: Camera,
      request: requestCameraPermission
    },
    {
      id: 'location',
      title: 'Live location (GPS)',
      desc: 'Required to show how far apart you two are',
      state: status.location,
      Icon: MapPin,
      request: requestLocationPermission
    },
    {
      id: 'notifications',
      title: 'Push notifications',
      desc: 'Required for daily photo reminders & partner alerts',
      state: status.notifications,
      Icon: Bell,
      request: async () => ((await requestNotificationAccess()) ? 'granted' : 'denied')
    },
    ...(isNative
      ? [
          {
            id: 'alarms',
            title: 'Alarms & reminders',
            desc: 'Required for exact partner wake-up buzz & daily reminder alarms',
            state: status.alarms || 'granted',
            Icon: Alarm,
            request: requestAlarmPermission
          }
        ]
      : [])
  ];

  const hasDenied = items.some((item) => item.state === 'denied');

  const handleGrantSingle = async (item) => {
    if (busyKey) return;
    haptic?.(8);
    setBusyKey(item.id);
    try {
      await item.request();
      await onRefreshStatus();
    } finally {
      setBusyKey(null);
    }
  };

  const handleGrantAll = async () => {
    if (busyKey) return;
    haptic?.(10);
    setBusyKey('all');
    try {
      await requestAllMandatoryPermissions();
      await onRefreshStatus();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/82 p-5 text-[var(--text-primary)]"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[var(--accent)]"
            style={{ background: 'var(--accent-tint)' }}
          >
            <ShieldCheck className="h-6 w-6" weight="duotone" />
          </div>
          <div>
            <h2 className="font-editorial m-0 text-[20px] font-medium italic text-[var(--text-primary)]">
              Permissions required
            </h2>
            <p className="m-0 mt-0.5 text-[12px] text-[var(--text-muted)]">
              All mandatory permissions are required to use the app
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => {
            const granted = item.state === 'granted';
            const denied = item.state === 'denied';
            const ItemIcon = item.Icon;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl p-3"
                style={{
                  border: granted
                    ? '1px solid rgba(90, 192, 142, 0.35)'
                    : denied
                      ? '1px solid rgba(224, 112, 124, 0.35)'
                      : '1px solid var(--border-subtle)',
                  background: granted
                    ? 'rgba(90, 192, 142, 0.08)'
                    : denied
                      ? 'rgba(224, 112, 124, 0.08)'
                      : 'var(--surface-well)'
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      granted
                        ? 'bg-emerald-500/18 text-emerald-500'
                        : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                    }`}
                  >
                    <ItemIcon className="h-4.5 w-4.5" weight="duotone" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text-primary)]">{item.title}</div>
                    <div className="text-[11px] leading-snug text-[var(--text-muted)]">{item.desc}</div>
                  </div>
                </div>

                {granted ? (
                  <CheckCircle className="h-5 w-5 shrink-0 text-emerald-500" weight="fill" />
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleGrantSingle(item)}
                    className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-ink)] disabled:opacity-50"
                  >
                    {busyKey === item.id ? 'Wait…' : 'Allow'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {hasDenied && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-[var(--text-primary)]">
            <WarningCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" weight="fill" />
            <span>
              Blocked by system settings. Enable Camera, Location, Notifications, and Alarms in your phone&apos;s App Permissions (or browser site settings), then tap Recheck.
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={handleGrantAll}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] active:scale-[0.985] disabled:opacity-60"
          >
            {busyKey === 'all' ? (
              <>
                <CircleNotch className="h-4 w-4 animate-spin" />
                <span>Requesting permissions…</span>
              </>
            ) : (
              <span>Allow all permissions</span>
            )}
          </button>

          {hasDenied && isNative && (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => {
                haptic?.(6);
                openNativeAppSettings();
              }}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/12 text-[12px] font-semibold text-amber-500 active:scale-[0.985]"
            >
              <GearSix className="h-4 w-4" weight="bold" />
              <span>Open App Settings</span>
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={() => {
              haptic?.(6);
              onRefreshStatus();
            }}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--input-bg)] text-[12px] font-medium text-[var(--text-muted)]"
          >
            <ArrowsClockwise className="h-3.5 w-3.5" />
            <span>Recheck permissions</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
