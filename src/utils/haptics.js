import { useCallback, useMemo, useState } from 'react';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const HAPTICS_PREF_KEY = 'agnnu_haptics_enabled_v1';

const isCapacitorNative = () =>
  typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

export function getHapticsEnabled() {
  try {
    const raw = localStorage.getItem(HAPTICS_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled) {
  try {
    localStorage.setItem(HAPTICS_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function fallbackVibrate(ms) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore vibration errors
    }
  }
}

export async function hapticLight() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate(6);
}

export async function hapticMedium() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate(12);
}

export async function hapticHeavy() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Heavy });
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate(22);
}

export async function hapticSuccess() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.notification({ type: NotificationType.Success });
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate([10, 36, 14]);
}

export async function hapticWarning() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.notification({ type: NotificationType.Warning });
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate([18, 40, 18]);
}

export async function hapticSelection() {
  if (!getHapticsEnabled()) return;
  if (isCapacitorNative()) {
    try {
      await Haptics.selectionChanged();
      return;
    } catch {
      // Fallback
    }
  }
  fallbackVibrate(5);
}

/**
 * Legacy-compatible numeric dispatcher (`haptic(ms)`), mapping durations cleanly
 * onto Capacitor Haptics on native Android.
 */
export function triggerHaptic(ms = 8) {
  if (!getHapticsEnabled()) return;
  if (ms >= 20) return hapticWarning();
  if (ms >= 14) return hapticHeavy();
  if (ms >= 9) return hapticMedium();
  return hapticLight();
}

export function useHaptics() {
  const [enabled, setEnabledState] = useState(getHapticsEnabled);

  const setEnabled = useCallback((next) => {
    setHapticsEnabled(Boolean(next));
    setEnabledState(Boolean(next));
  }, []);

  return useMemo(
    () => ({
      enabled,
      setEnabled,
      light: hapticLight,
      medium: hapticMedium,
      heavy: hapticHeavy,
      success: hapticSuccess,
      warning: hapticWarning,
      selection: hapticSelection,
      trigger: triggerHaptic
    }),
    [enabled, setEnabled]
  );
}
