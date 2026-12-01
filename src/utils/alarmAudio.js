let sharedCtx = null;

function getAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function primeAlarmAudio() {
  try {
    getAudioContext();
  } catch {
    // Ignore autoplay errors
  }
}

/**
 * Plays an urgent couple buzzer tone burst (dual-tone bell/chime + gentle buzzer).
 */
function playBuzzerBurst() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 880, start: 0, dur: 0.16 },
      { freq: 1108.73, start: 0.18, dur: 0.16 },
      { freq: 880, start: 0.42, dur: 0.16 },
      { freq: 1108.73, start: 0.6, dur: 0.24 }
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Ignore if audio context is blocked by OS
  }
}

function triggerVibrationBurst() {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate([450, 180, 450, 180, 650]);
    } catch {
      // Ignore
    }
  }
}

/**
 * Starts continuous buzzer sound and/or vibration according to mode:
 * 'both' | 'ring' | 'vibrate'. Returns a stop() function.
 */
export function startAlarmFeedback(mode = 'both', { maxDurationMs = 45000 } = {}) {
  const shouldRing = mode === 'both' || mode === 'ring';
  const shouldVibrate = mode === 'both' || mode === 'vibrate';
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    if (shouldRing) playBuzzerBurst();
    if (shouldVibrate) triggerVibrationBurst();
  };

  tick();
  const intervalId = setInterval(tick, 2200);
  const autoStopId = setTimeout(() => stop(), maxDurationMs);

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(intervalId);
    clearTimeout(autoStopId);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }

  return stop;
}
