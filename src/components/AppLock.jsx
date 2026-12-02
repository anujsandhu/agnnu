import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Backspace, Fingerprint, LockSimple, ShieldCheck } from '@phosphor-icons/react';
import {
  clearFailedPinAttempts,
  disableBiometricLock,
  enableBiometricLock,
  getLockCooldownRemainingMs,
  hasBiometricEnabled,
  hashPin,
  isBiometricSupported,
  recordFailedPinAttempt,
  setLocalPinHash,
  unlockWithBiometric,
  verifyPin
} from '../utils/appLock.js';
import { saveRemoteLockHash } from '../services/firestore.js';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

const haptic = (ms = 8) => {
  if (navigator.vibrate) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore
    }
  }
};

export default function AppLock({ initialMode = 'unlock', onUnlock, onCancelChange }) {
  // Modes: 'setup' -> 'confirm' -> ('bio-offer') | 'unlock' | 'verify-old'
  const [stage, setStage] = useState(initialMode === 'change' ? 'verify-old' : initialMode);
  const [pin, setPin] = useState('');
  const [draftPin, setDraftPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [shakeTick, setShakeTick] = useState(0);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricEnabled());
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const pinRef = useRef('');
  const autoBioPromptedRef = useRef(false);
  const onUnlockRef = useRef(onUnlock);
  const [cooldownSec, setCooldownSec] = useState(() =>
    Math.ceil(getLockCooldownRemainingMs() / 1000)
  );

  const updatePin = useCallback((nextValue) => {
    const resolved = typeof nextValue === 'function' ? nextValue(pinRef.current) : nextValue;
    pinRef.current = resolved;
    setPin(resolved);
    return resolved;
  }, []);

  useEffect(() => {
    setStage(initialMode === 'change' ? 'verify-old' : initialMode);
  }, [initialMode]);

  useEffect(() => {
    onUnlockRef.current = onUnlock;
  }, [onUnlock]);

  useEffect(() => {
    if (cooldownSec <= 0) return undefined;
    const id = setInterval(() => {
      const rem = Math.ceil(getLockCooldownRemainingMs() / 1000);
      setCooldownSec(rem);
      if (rem <= 0) setErrorMsg('');
    }, 500);
    return () => clearInterval(id);
  }, [cooldownSec]);

  useEffect(() => {
    let alive = true;
    isBiometricSupported().then((ok) => {
      if (alive) setBioAvailable(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const triggerError = useCallback((msg) => {
    haptic(28);
    setErrorMsg(msg);
    setShakeTick((t) => t + 1);
    pinRef.current = '';
    setTimeout(() => setPin(''), 260);
  }, []);

  const tryBiometricUnlock = useCallback(async () => {
    if (!bioAvailable || !bioEnabled || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMsg('');
    try {
      const ok = await unlockWithBiometric();
      if (ok) {
        haptic(10);
        onUnlockRef.current?.();
      } else {
        setErrorMsg('Use your 4-digit PIN');
      }
    } catch {
      setErrorMsg('Fingerprint cancelled — enter PIN');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [bioAvailable, bioEnabled]);

  // Auto-prompt fingerprint ONCE per lock screen appearance
  useEffect(() => {
    if (stage !== 'unlock') {
      autoBioPromptedRef.current = false;
      return undefined;
    }
    if (!bioAvailable || !bioEnabled || autoBioPromptedRef.current) {
      return undefined;
    }
    autoBioPromptedRef.current = true;
    const id = setTimeout(() => {
      tryBiometricUnlock();
    }, 260);
    return () => clearTimeout(id);
  }, [stage, bioAvailable, bioEnabled, tryBiometricUnlock]);

  const handleCompletePin = useCallback(
    async (completed) => {
      busyRef.current = true;
      setBusy(true);
      try {
        if (stage === 'setup') {
          setDraftPin(completed);
          updatePin('');
          setErrorMsg('');
          setStage('confirm');
          return;
        }

        if (stage === 'confirm') {
          if (completed !== draftPin) {
            triggerError("PINs didn't match — try again");
            setDraftPin('');
            setStage('setup');
            return;
          }
          const hashed = await hashPin(completed);
          setLocalPinHash(hashed);
          saveRemoteLockHash(hashed).catch(() => {});
          haptic(12);
          if (bioAvailable && !bioEnabled) {
            updatePin('');
            setStage('bio-offer');
          } else {
            onUnlock?.();
          }
          return;
        }

        if (stage === 'verify-old') {
          const valid = await verifyPin(completed);
          if (!valid) {
            triggerError('Wrong current PIN');
            return;
          }
          updatePin('');
          setErrorMsg('');
          setStage('setup');
          return;
        }

        if (stage === 'unlock') {
          if (cooldownSec > 0) return;
          const valid = await verifyPin(completed);
          if (!valid) {
            const waitMs = recordFailedPinAttempt();
            if (waitMs > 0) {
              const secs = Math.ceil(waitMs / 1000);
              setCooldownSec(secs);
              triggerError(`Too many attempts — wait ${secs}s`);
            } else {
              triggerError('Incorrect PIN');
            }
            return;
          }
          clearFailedPinAttempts();
          haptic(10);
          onUnlock?.();
        }
      } catch (err) {
        triggerError(err?.message || 'Unable to verify PIN');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [stage, draftPin, bioAvailable, bioEnabled, cooldownSec, onUnlock, triggerError, updatePin]
  );

  const pressDigit = useCallback(
    (d) => {
      if (busyRef.current || cooldownSec > 0 || pinRef.current.length >= 4) return;
      haptic(6);
      setErrorMsg('');
      const next = updatePin((prev) => (prev.length >= 4 ? prev : prev + d));
      if (next.length === 4) {
        setTimeout(() => handleCompletePin(next), 90);
      }
    },
    [cooldownSec, updatePin, handleCompletePin]
  );

  const handleBackspace = useCallback(() => {
    if (busyRef.current || !pinRef.current.length) return;
    haptic(4);
    updatePin((p) => p.slice(0, -1));
  }, [updatePin]);

  useEffect(() => {
    if (stage === 'bio-offer') return undefined;
    const onKeyDown = (e) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, pressDigit, handleBackspace]);

  const handleEnableBio = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await enableBiometricLock();
      setBioEnabled(true);
      haptic(12);
      onUnlock?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Fingerprint setup skipped');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBioInUnlock = async () => {
    if (bioEnabled) {
      disableBiometricLock();
      setBioEnabled(false);
      setErrorMsg('Fingerprint lock turned off');
    } else {
      await handleEnableBio();
    }
  };

  const titleText =
    stage === 'setup'
      ? 'Create a 4-Digit PIN'
      : stage === 'confirm'
        ? 'Confirm Your PIN'
        : stage === 'verify-old'
          ? 'Enter Current PIN'
          : stage === 'bio-offer'
            ? 'Enable Fingerprint Unlock'
            : 'Locked for Anvesha';

  const subtitleText =
    stage === 'setup'
      ? 'Keep this private space protected on your phone'
      : stage === 'confirm'
        ? 'Re-enter your 4-digit passcode'
        : stage === 'verify-old'
          ? 'Verify your current PIN to set a new one'
          : stage === 'bio-offer'
            ? 'Unlock faster with your Android fingerprint or face'
            : 'Enter your 4-digit PIN to open';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#121113] px-6 text-[#F6F1EE] md:justify-center md:gap-8"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 16px) + 42px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 28px)'
      }}
    >
      {/* Header */}
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-2xl border border-[#D98A99]/25 bg-[#1A181B] text-[#D98A99] shadow-md">
          {stage === 'bio-offer' ? (
            <Fingerprint className="h-6 w-6" weight="duotone" />
          ) : stage === 'setup' || stage === 'confirm' ? (
            <ShieldCheck className="h-6 w-6" weight="duotone" />
          ) : (
            <LockSimple className="h-5 w-5" weight="duotone" />
          )}
        </div>

        <h1 className="font-editorial text-[24px] font-medium italic tracking-tight text-[#F6F1EE]">
          {titleText}
        </h1>
        <p className="mt-1.5 max-w-[260px] text-[12.5px] leading-relaxed text-[#A69CA0]">
          {subtitleText}
        </p>

        {stage !== 'bio-offer' && (
          <motion.div
            key={shakeTick}
            animate={shakeTick > 0 ? { x: [0, -10, 10, -7, 7, 0] } : undefined}
            transition={{ duration: 0.35 }}
            className="mt-7 flex items-center gap-4"
            aria-label="Passcode progress"
          >
            {[0, 1, 2, 3].map((i) => {
              const filled = i < pin.length;
              return (
                <motion.span
                  key={i}
                  animate={{
                    scale: filled ? [1, 1.24, 1.12] : 1
                  }}
                  transition={{ type: 'spring', stiffness: 600, damping: 24 }}
                  className={`h-3.5 w-3.5 rounded-full border transition-colors duration-150 ${
                    filled
                      ? 'border-[#D98A99] bg-[#D98A99] shadow-[0_0_12px_rgba(217,138,153,0.55)]'
                      : 'border-white/25 bg-transparent'
                  }`}
                />
              );
            })}
          </motion.div>
        )}

        <div className="mt-4 min-h-[18px] text-[12px] font-medium text-[#E0707C]">
          {cooldownSec > 0 ? `Too many wrong PIN attempts · wait ${cooldownSec}s` : errorMsg}
        </div>
      </div>

      {/* Biometric Offer Stage vs Keypad */}
      {stage === 'bio-offer' ? (
        <div className="flex w-full max-w-[300px] flex-col gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleEnableBio}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D98A99] text-[14px] font-semibold text-[#180D11] active:scale-[0.98] cursor-pointer"
          >
            <Fingerprint className="h-5 w-5" />
            <span>Use Fingerprint</span>
          </button>
          <button
            type="button"
            onClick={() => onUnlock?.()}
            className="h-11 w-full rounded-2xl border border-white/15 bg-[#1A181B] text-[13px] font-medium text-[#A69CA0] active:scale-[0.98] cursor-pointer"
          >
            Skip for Now
          </button>
        </div>
      ) : (
        <div className="flex w-full max-w-[290px] flex-col items-center gap-5">
          <div className="grid w-full grid-cols-3 gap-3.5">
            {KEYPAD.map((key) => {
              if (key === 'bio') {
                const showBioBtn = stage === 'unlock' && bioAvailable && bioEnabled;
                return (
                  <div key="bio" className="flex items-center justify-center">
                    {showBioBtn && (
                      <motion.button
                        whileTap={{ scale: 0.9 }}
                        type="button"
                        onClick={tryBiometricUnlock}
                        aria-label="Unlock with fingerprint"
                        className="flex h-[68px] w-[68px] items-center justify-center rounded-full border border-[#D98A99]/30 bg-[#1A181B] text-[#D98A99] cursor-pointer"
                      >
                        <Fingerprint className="h-6 w-6" />
                      </motion.button>
                    )}
                  </div>
                );
              }

              if (key === 'del') {
                return (
                  <div key="del" className="flex items-center justify-center">
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={handleBackspace}
                      aria-label="Delete digit"
                      className="flex h-[68px] w-[68px] items-center justify-center rounded-full text-[#A69CA0] active:bg-white/10 cursor-pointer"
                    >
                      <Backspace className="h-5 w-5" />
                    </motion.button>
                  </div>
                );
              }

              return (
                <div key={key} className="flex items-center justify-center">
                  <motion.button
                    whileTap={{ scale: 0.92, backgroundColor: 'rgba(217,138,153,0.18)' }}
                    type="button"
                    onClick={() => pressDigit(key)}
                    className="flex h-[68px] w-[68px] items-center justify-center rounded-full border border-white/10 bg-[#1A181B] text-[24px] font-medium text-[#F6F1EE] cursor-pointer"
                  >
                    {key}
                  </motion.button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-5 text-[12px] text-white/50">
            {stage === 'unlock' && bioAvailable && !bioEnabled && (
              <button type="button" onClick={handleToggleBioInUnlock} className="underline underline-offset-4">
                Enable Fingerprint
              </button>
            )}
            {stage === 'unlock' && (
              <button
                type="button"
                onClick={() => {
                  updatePin('');
                  setErrorMsg('');
                  setStage('verify-old');
                }}
                className="underline underline-offset-4"
              >
                Change PIN
              </button>
            )}
            {(stage === 'verify-old' || initialMode === 'change') && (
              <button
                type="button"
                onClick={() => {
                  if (initialMode === 'change' && onCancelChange) {
                    onCancelChange();
                  } else {
                    updatePin('');
                    setErrorMsg('');
                    setStage('unlock');
                  }
                }}
                className="underline underline-offset-4"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
