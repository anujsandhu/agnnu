import './editorial.css';
import './app-lock.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Backspace, Fingerprint } from '@phosphor-icons/react';
import privacyIcon from '../assets/settings/privacy.webp?inline';
import {
  clearFailedPinAttempts,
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
import { triggerHaptic as haptic } from '../utils/haptics.js';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

const COPY = {
  setup: { title: 'Create your PIN', detail: 'Choose a 4-digit PIN for Agnnu.' },
  confirm: { title: 'Confirm your PIN', detail: 'Enter the same four digits again.' },
  'verify-old': { title: 'Enter your current PIN', detail: 'Verify your PIN before choosing a new one.' },
  'bio-offer': { title: 'Enable biometric unlock', detail: 'Use your fingerprint or face to unlock Agnnu.' },
  unlock: { title: 'Agnnu is locked', detail: 'Enter your 4-digit PIN to continue.' }
};

export default function AppLock({ initialMode = 'unlock', onUnlock, onCancelChange }) {
  // Modes: 'setup' -> 'confirm' -> ('bio-offer') | 'unlock' | 'verify-old'
  const [stage, setStage] = useState(initialMode === 'change' ? 'verify-old' : initialMode);
  const [changingPin, setChangingPin] = useState(initialMode === 'change');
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
  const titleRef = useRef(null);
  const reducedMotion = useReducedMotion();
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
    setChangingPin(initialMode === 'change');
    setDraftPin('');
    updatePin('');
    setErrorMsg('');
  }, [initialMode, updatePin]);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [stage]);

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
    updatePin('');
  }, [updatePin]);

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
          setErrorMsg('Use your 4-digit PIN.');
      }
    } catch {
      setErrorMsg('Biometric unlock was cancelled. Enter your PIN.');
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
            triggerError('PINs did not match. Try again.');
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

        if (stage === 'unlock' || stage === 'verify-old') {
          if (cooldownSec > 0) return;
          const valid = await verifyPin(completed);
          if (!valid) {
            const waitMs = recordFailedPinAttempt();
            if (waitMs > 0) {
              const secs = Math.ceil(waitMs / 1000);
              setCooldownSec(secs);
              triggerError('Too many incorrect attempts.');
            } else {
              triggerError('Incorrect PIN');
            }
            return;
          }
          clearFailedPinAttempts();
          if (stage === 'verify-old') {
            updatePin('');
            setErrorMsg('');
            setStage('setup');
            return;
          }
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
        void handleCompletePin(next);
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
    if (stage !== 'bio-offer' || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMsg('');
    try {
      await enableBiometricLock();
      setBioEnabled(true);
      haptic(12);
      onUnlock?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not enable biometric unlock.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleCancelChange = () => {
    if (busyRef.current) return;
    if (initialMode === 'change' && onCancelChange) {
      onCancelChange();
      return;
    }
    updatePin('');
    setDraftPin('');
    setErrorMsg('');
    setChangingPin(false);
    setStage('unlock');
  };

  const containKeyboardFocus = (event) => {
    if (event.key !== 'Tab') return;
    const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
    const first = buttons[0];
    const last = buttons.at(-1);
    if (!first) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && (event.target === first || event.target === titleRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const copy = COPY[stage];
  const title = stage === 'setup' && changingPin ? 'Create a new PIN' : copy.title;
  const keypadDisabled = busy || cooldownSec > 0;
  const showBiometrics = stage === 'unlock' && bioAvailable && bioEnabled;
  const status = cooldownSec > 0 ? `Too many incorrect attempts. Try again in ${cooldownSec}s.` : errorMsg;

  return (
    <div className="app-lock-experience" role="dialog" aria-modal="true" aria-labelledby="app-lock-title"
      aria-describedby="app-lock-help" data-stage={stage} onKeyDown={containKeyboardFocus}>
      <header className="app-lock-heading">
        <img src={privacyIcon} className="app-lock-icon" width={112} height={112} alt="" draggable={false} />
        <h1 id="app-lock-title" ref={titleRef} tabIndex={-1}>{title}</h1>
        <p id="app-lock-help">{copy.detail}</p>
      </header>

      {stage !== 'bio-offer' && (
        <motion.div key={shakeTick} className="app-lock-progress"
          animate={shakeTick > 0 && !reducedMotion ? { x: [0, -7, 7, -4, 4, 0] } : undefined}
          transition={{ duration: 0.28 }}
          role="group" aria-label={`${pin.length} of 4 digits entered`}>
          {[0, 1, 2, 3].map((index) => (
            <span key={index} data-filled={index < pin.length || undefined} aria-hidden="true" />
          ))}
        </motion.div>
      )}

      <p className="app-lock-status" role="status" aria-live="polite" data-error={Boolean(status) || undefined}>
        {status || (busy ? 'Checking…' : '')}
      </p>

      {stage === 'bio-offer' ? (
        <div className="app-lock-enrollment">
          <button type="button" className="app-lock-primary" disabled={busy} onClick={handleEnableBio}>
            <Fingerprint size={20} aria-hidden="true" /> Enable biometrics
          </button>
          <button type="button" className="app-lock-link" disabled={busy} onClick={() => onUnlock?.()}>Skip for now</button>
        </div>
      ) : (
        <>
          <div className="app-lock-keypad" role="group" aria-label="PIN keypad">
            {KEYPAD.map((key) => {
              if (key === 'bio') {
                return showBiometrics ? (
                  <button key={key} type="button" className="app-lock-key app-lock-key-action"
                    disabled={busy} onClick={tryBiometricUnlock} aria-label="Unlock with biometrics">
                    <Fingerprint size={23} aria-hidden="true" />
                  </button>
                ) : <span key={key} aria-hidden="true" />;
              }
              if (key === 'del') {
                return (
                  <button key={key} type="button" className="app-lock-key app-lock-key-action"
                    disabled={busy || !pin.length} onClick={handleBackspace} aria-label="Delete digit">
                    <Backspace size={23} aria-hidden="true" />
                  </button>
                );
              }
              return (
                <button key={key} type="button" className="app-lock-key font-mono-num"
                  disabled={keypadDisabled} onClick={() => pressDigit(key)}>
                  {key}
                </button>
              );
            })}
          </div>

          {(stage === 'unlock' || changingPin) && (
            <div className="app-lock-footer">
              {showBiometrics && <span>Fingerprint or face unlock is ready</span>}
              {changingPin ? (
                <button type="button" className="app-lock-link" disabled={busy} onClick={handleCancelChange}>Cancel</button>
              ) : (
                <button type="button" className="app-lock-link" disabled={keypadDisabled} onClick={() => {
                  updatePin('');
                  setErrorMsg('');
                  setChangingPin(true);
                  setStage('verify-old');
                }}>Change PIN</button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
