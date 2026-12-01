let confettiLoader = null;

/**
 * Fires confetti lazily without bundling canvas-confetti into the initial entry chunk.
 */
export async function launchConfetti(options) {
  try {
    if (!confettiLoader) {
      confettiLoader = import('canvas-confetti').then((mod) => mod.default || mod);
    }
    const confetti = await confettiLoader;
    confetti(options);
  } catch {
    // Ignore confetti errors in SSR or restricted environments
  }
}
