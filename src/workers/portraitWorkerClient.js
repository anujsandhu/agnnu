import { useAppStore } from '../store/useAppStore.js';

let singletonWorker = null;
let jobCounter = 0;
const pendingJobs = new Map();

function getPortraitWorker() {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  if (singletonWorker) return singletonWorker;

  try {
    singletonWorker = new Worker(new URL('./portraitWorker.js', import.meta.url), {
      type: 'module'
    });
    singletonWorker.onmessage = (event) => {
      const { jobId, ...payload } = event.data || {};
      const resolver = pendingJobs.get(jobId);
      if (resolver) {
        pendingJobs.delete(jobId);
        resolver(payload);
      }
    };
    singletonWorker.onerror = () => {
      pendingJobs.forEach((resolve) => resolve({ ok: false }));
      pendingJobs.clear();
    };
    useAppStore.getState().recordPerfTelemetry({ workerActive: true });
    return singletonWorker;
  } catch {
    return null;
  }
}

/**
 * Sends sampled RGBA pixels to the singleton Living Portrait Web Worker
 * using Transferable ArrayBuffers for zero-copy overhead.
 */
export function processPortraitPixelsInWorker({ boxCols, boxRows, vignetteStrength, imgData }) {
  const worker = getPortraitWorker();
  if (!worker || !imgData?.buffer) {
    return Promise.resolve({ ok: false });
  }
  const jobId = ++jobCounter;
  const copy = new Uint8ClampedArray(imgData);
  return new Promise((resolve) => {
    pendingJobs.set(jobId, resolve);
    worker.postMessage(
      {
        jobId,
        boxCols,
        boxRows,
        vignetteStrength,
        rgbaBuffer: copy.buffer
      },
      [copy.buffer]
    );
  });
}

export function warmPortraitWorker() {
  return Boolean(getPortraitWorker());
}
