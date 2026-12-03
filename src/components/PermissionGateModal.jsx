import { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Alarm,
  BatteryCharging,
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
  requestBackgroundLocationPermission,
  requestBatteryUnrestrictedPermission,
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
      desc: 'Required to show your live distance & map pin to each other',
      state: status.location,
      Icon: MapPin,
      request: requestLocationPermission
    },
    ...(isNative
      ? [
          {
            id: 'locationBackground',
            title: 'Location: Allow all the time',
            desc: 'Mandatory so partner location updates even when the app is minimized',
            state: status.locationBackground || status.location,
            Icon: MapPin,
            request: requestBackgroundLocationPermission
          },
          {
            id: 'battery',
            title: 'Phone info & unrestricted battery',
            desc: 'Mandatory to keep battery %, charging state & background sync live',
            state: status.battery || 'prompt',
            Icon: BatteryCharging,
            request: requestBatteryUnrestrictedPermission
          }
        ]
      : []),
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
  const needsAlwaysLoc = isNative && (status.locationBackground || status.location) !== 'granted';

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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/84 px-4 text-[var(--text-primary)]"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 16px) + 18px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 18px)'
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <ShieldCheck className="h-9 w-9 shrink-0 text-[var(--accent)]" weight="duotone" />
          <div className="min-w-0">
            <h2 className="font-editorial m-0 text-[20px] font-medium italic text-[var(--text-primary)]">
              Permissions required
            </h2>
            <p className="m-0 mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">
              Both members must allow all permissions (including Allow all the time location &amp; phone status)
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5">
          {items.map((item) => {
            const granted = item.state === 'granted';
            const denied = item.state === 'denied';
            const ItemIcon = item.Icon;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3"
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
                <div className="flex min-w-0 items-center gap-3">
                  <ItemIcon
                    className={`h-6.5 w-6.5 shrink-0 ${granted ? 'text-emerald-500' : 'text-[var(--accent)]'}`}
                    weight="duotone"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold leading-tight text-[var(--text-primary)]">{item.title}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">{item.desc}</div>
                  </div>
                </div>

                {granted ? (
                  <CheckCircle className="h-5 w-5 shrink-0 text-emerald-500" weight="fill" />
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleGrantSingle(item)}
                    className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--accent-ink)] disabled:opacity-50 cursor-pointer"
                  >
                    {busyKey === item.id ? 'Wait…' : 'Allow'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="shrink-0 space-y-2 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4">
          {(hasDenied || needsAlwaysLoc) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-[var(--text-primary)]">
              <WarningCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" weight="fill" />
              <span>
                {isNative
                  ? 'In Android App Permissions → Location, select "Allow all the time" and set Battery to "Unrestricted", then tap Recheck.'
                  : 'Blocked by browser settings. Enable Camera, Location, and Notifications in site settings, then tap Recheck.'}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={Boolean(busyKey)}
            onClick={handleGrantAll}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[13px] font-semibold text-[var(--accent-ink)] active:scale-[0.985] disabled:opacity-60 cursor-pointer"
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

          {(hasDenied || needsAlwaysLoc) && isNative && (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => {
                haptic?.(6);
                openNativeAppSettings();
              }}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/12 text-[12px] font-semibold text-amber-500 active:scale-[0.985] cursor-pointer"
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
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[12.5px] font-medium text-[var(--text-primary)] active:scale-[0.985] cursor-pointer"
          >
            <span>Recheck</span>
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
